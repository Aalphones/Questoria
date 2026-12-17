# Phase 5 – Auftrags-Queue und Desktop-Worker

**Stand** · complete (lokale Umsetzung). Deploy und Abnahme folgen gemäß Betrieb.

## Kontext

[Kontrakt](README.md) · ADR-027 (Auftrags-Queue, Abschnitt „Erzeugung“), ADR-033 · Masterplan § 5.5 („Generierung“) · `backend/src/Mcp/AuthorTools.php`, `backend/src/Authoring/Assets.php`, Phase 4 (Upload-Werkzeuge) · Bildseite: `data/_authoring/image-prompts/GENERATING.md` (Abläufe `Krea2 Txt2Img` und `Flux2 Txt2Img` liegen in ComfyUI, Subgraph-Falle, Ausgabeort, `comfy run --workflow <datei> --wait --no-notify`), `MODEL_SETTINGS.md`, `BACKGROUNDS.md`, `SPRITES.md` · Sprachseite: `data/_authoring/voice-tools/README.md`, `SETUP.md`, `generate_orpheus.py`, `generate_kokoro.py`, `voices.json` · Skills `.claude/skills/krea2-bilder/`, `flux2-bilder/`, `vertonung/` · Critical Rule 9 (Stilsatz `art_style`). Vault-Fehlerklassen `sprachen/typescript`: `fetch` wirft bei HTTP-Fehlern nicht, immer `response.ok` prüfen; eine Lebendprüfung von ComfyUI geht auf `GET /system_stats`, nicht auf die Startseite.

## Akzeptanzkriterien

- Ein Agent stellt mit A `request_asset_generation` für ein Hintergrundbild und eine Sprachzeile ein. Der Worker auf diesem Rechner holt beide ab, erzeugt sie, lädt sie hoch und meldet sie fertig. `get_job_status` liefert danach `ready` mit den Asset-IDs, die Assets sind `ready` in der Welt.
- Ist der Worker aus, bleibt der Auftrag `pending`. Bricht der Worker nach dem Abholen ab, ist der Auftrag nach Ablauf der Leihfrist wieder abholbar. Nach drei Versuchen steht er auf `failed` mit Grund.
- Ein Token von B kann Aufträge von A weder sehen noch abholen noch abschließen. `complete_job` mit Assets einer anderen Welt oder eines anderen Entwurfs wird abgelehnt.
- Eine Claude-Code-Sitzung kann denselben Auftrag statt des Workers abholen und mit den Skills erledigen.
- Bildaufträge tragen den Stilsatz der Welt wörtlich im Prompt. Eine Welt ohne `art_style` bekommt `STYLE_REQUIRED`.
- Mehr als `QUOTA_JOBS_PER_DAY` Aufträge am Tag ergeben `BUDGET_EXCEEDED`.

## Umsetzung

- [x] Migration `030_jobs.sql`: `jobs (job_id CHAR(32) PK, user_id INT UNSIGNED, world_id, draft_id, draft_revision INT UNSIGNED, type ENUM('image','speech','scene_compile'), input LONGTEXT CHECK (JSON_VALID(input)), status ENUM('pending','claimed','ready','failed','cancelled'), attempts TINYINT UNSIGNED DEFAULT 0, lease_until DATETIME NULL, claimed_family CHAR(32) NULL, result LONGTEXT NULL, error VARCHAR(500) NULL, created_at, updated_at, INDEX(user_id, status, created_at))`, Fremdschlüssel auf `drafts(world_id, draft_id)`.
- [x] `backend/src/Authoring/Jobs.php` mit allen Abfragen. Leihfrist lazy: vor jedem `claim` `UPDATE jobs SET status = IF(attempts >= 3,'failed','pending'), error = IF(attempts >= 3,'lease_expired',error) WHERE status='claimed' AND lease_until < UTC_TIMESTAMP()`. Abholen atomar mit `SELECT … FOR UPDATE` in einer Transaktion.
- [x] Werkzeuge: `request_asset_generation(draft_id, type, role, prompt, voice?, references?, idempotency_key)` (Scope `assets:write`, eigener offener Entwurf; `image` verlangt `art_style` aus dem Welt-Objekt des Entwurfs und hängt ihn an `input.style_sentence`; `speech` verlangt `voice` aus `voices.json`-Namen oder Kokoro-Stimme; `references` sind eigene Asset-IDs). `get_job_status(job_id)` und `list_jobs(world_id?, status?, cursor?)` (Scope `content:read`, nur eigene). `claim_job(types[], idempotency_key)`, `complete_job(job_id, asset_ids[], idempotency_key)`, `fail_job(job_id, reason, retryable)` (Scope `jobs:work`, nur Aufträge desselben Accounts; `complete_job` prüft, dass jedes Asset zur Welt des Auftrags gehört, `ready` ist und nach dem Abholen entstand).
- [x] `Scopes::REMOTE` um `assets:write` (falls noch nicht in Phase 4) und `jobs:work` erweitern.
- [x] Worker `tools/worker/` (Node 22, ES-Module, kein Build): `package.json` mit `@modelcontextprotocol/sdk`. `worker.mjs`: einmalige OAuth-Anmeldung mit lokaler Rücksprungadresse `http://127.0.0.1:8765/callback` und Scopes `content:read assets:write jobs:work offline_access`, Tokens in `tools/worker/.tokens.json` (in `.gitignore`). Schleife alle 30 s: ComfyUI-Lebendprüfung `GET http://127.0.0.1:8188/system_stats` (`response.ok`); nur dann `claim_job(['image'])`. Sprache unabhängig davon `claim_job(['speech'])`. Jede Zeile Fortschritt als `[n/m] <was>` sofort ausgeben.
- [x] Bildauftrag im Worker: Ablauf je Rolle aus `GET /userdata/workflows%2F<Name>.json` holen (`Krea2 Txt2Img` für `background`, `map`, `card`, `answer_image`, `icon`; `Flux2 Txt2Img` für `sprite`), die **inneren** Knoten des Subgraphs setzen (Prompt = `style_sentence` + Prompt, Größe und Schritte nach `MODEL_SETTINGS.md`), als Datei unter `tools/worker/tmp/` speichern, `comfy run --workflow <datei> --wait --no-notify` aufrufen, Ergebnis über `GET /view?…` holen. Der Knotenzuschnitt je Ablauf steht in `tools/worker/workflows.mjs` als Tabelle Rolle → Ablauf, Knoten-IDs, Größe.
- [x] Sprachauftrag im Worker: `generate_orpheus.py` bzw. `generate_kokoro.py` mit einer einzeiligen Eingabe aufrufen (falls die Skripte nur Episodendateien lesen: in `voice_lines.py` eine Funktion für eine einzelne Zeile ergänzen und ein kleines Aufrufskript `voice-tools/generate_line.py --engine orpheus|kokoro --voice <v> --text <t> --out <datei>` anlegen). Ausgabe MP3.
- [x] Ablieferung: Datei bis 256 KiB inline, sonst `prepare_asset_upload` + PUT + `finalize_asset_upload` mit `origin` = `generated:<modell>`, `license` = `own`, `prompt_ref` = job_id, dann `complete_job`. Fehler → `fail_job` mit `retryable` je nach Ursache.
- [x] `tools/worker/README.md`: Start (`node worker.mjs`), erste Anmeldung, Voraussetzungen (ComfyUI läuft, Python-Umgebung aus `voice-tools/SETUP.md`), Abbruch, wo Fehler stehen.
- [x] Skills `krea2-bilder`, `flux2-bilder`, `vertonung` je um einen Abschnitt „Aufträge aus der Queue erledigen“ ergänzen: `list_jobs`/`claim_job`, mit dem Skill erzeugen, hochladen, `complete_job`. Damit kann Claude Code einen Auftrag übernehmen, den der Worker nicht schafft.
- [ ] Deploy backend. Proben aus den Akzeptanzkriterien (zwei Aufträge, Worker aus, Abbruch nach Abholen, fremder Account, Quote, Welt ohne Stilsatz) mit `tools/m2/probes/`.
- [x] Doku: `data/_authoring/README.md` (Aufträge), `docs/code-map.md` (`tools/worker/`), ADR-027 Abschnitt „Offener Punkt Musik“ auf ADR-033 verweisen. Phasenstand in README und `STATE.md`.

## Report-Back

Migration 030 speichert die Leihe pro OAuth-Verbindung und wiederholbare Antworten in `job_requests`. Die Zeit des Uploads wird in UTC mit Mikrosekunden erfasst. Der Abschluss verlangt die Auftrags-ID in `prompt_ref`, dieselbe Welt, denselben Entwurf und die passende Asset-Rolle. Der Worker lässt Aufträge mit Referenzen für Claude Code liegen.

PHP-Syntax und PHP-CS-Fixer, Node-Syntax, SDK-Import, Python-Einstieg, Typecheck, Frontend-Lint und Build lokal erfolgreich. Bestehende CSS-Budgetwarnungen. Alle sechs Bildrollen mit dem lokalen Comfy-Konverter ohne Rendering geprüft. Lokales Node 26.4.0, Node 22 nicht separat geprüft. Kokoro-Torch-Umgebung auf diesem Rechner nicht eingerichtet. Keine Migration ausgeführt, keine Anmeldung, keine Generierung, kein Deploy. Die Auftragsprobe folgt in Phase 14.
