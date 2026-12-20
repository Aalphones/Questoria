# Phase 13 – Chat-Clients verbinden und Toolkit abgleichen

**Stand:** complete. Toolkit und Betriebsdoku aktualisiert. Der Gesamtdeploy für Phasen 4–12 ist laut Deploy-Station erledigt. Sascha übernimmt den offenen Claude-Code-Zugang separat. Die Werkzeugproben bleiben in Phase 14.

## Kontext

[Kontrakt](README.md) · ADR-027 (Messergebnis M0, offene Web-Clients) · Masterplan § 5.5 (ChatGPT-Dateiparameter `_meta["openai/fileParams"]`, „Vor Zusage … End-to-End-Test mit genau diesem Client“), § 5.7 („Client-Realität“, Stand 14.12.2026) · `backend/src/OAuth/ClientRegistry.php` (Protokoll abgelehnter Rücksprungadressen aus Phase 1), `deploy.env` (`MCP_HTTPS_REDIRECTS`), `data/_authoring/README.md`, `LLM_WORLD_BUILDER_PROMPT.md`, `JSON_SCHEMA_REFERENCE.md`, `ASSET_REQUIREMENTS.md`, `AGENTS.md`, `docs/code-map.md`, `docs/glossary.md`.

In dieser Phase muss Sascha einmal je Chat-Client die Anmeldung im Browser bestätigen. Alles andere läuft ohne ihn.

## Akzeptanzkriterien

- claude.ai ist als eigener Connector mit `https://questoria.info/mcp` verbunden. Aus einem Chat ruft Claude `get_capabilities` auf, lädt ein im Chat vorliegendes kleines Bild inline hoch und stellt einen Bildauftrag ein, den der Worker erledigt. Das Bild ist danach als Asset der Welt sichtbar.
- ChatGPT (verbunden seit [Phase 2a](phase-2a-chatgpt.md)): dieselbe Probe wie bei claude.ai ist belegt, oder die Ursache, warum Upload oder Auftrag mit diesem Konto nicht gehen, ist mit Quelle und Datum dokumentiert. Der Dateiparameter-Weg wird nur geprüft, wenn die Verbindung aus Phase 2a steht.
- Codex CLI und Claude Code verbinden sich remote und rufen `get_identity` auf.
- `data/_authoring/CLIENTS.md` beschreibt für jeden Client Schritt für Schritt das Verbinden, die nötigen Scopes und was mit Dateien geht und was nicht. Toolkit, `AGENTS.md` und Code-Map stimmen mit dem gebauten Stand überein.

## Umsetzung

- [x] claude.ai: Sascha fügt unter Einstellungen → Connectors einen eigenen Connector mit `https://questoria.info/mcp` hinzu und bestätigt die Anmeldung. Schlägt die Registrierung wegen der Rücksprungadresse fehl, Adresse aus dem Fehlerprotokoll (Phase 1) in `MCP_HTTPS_REDIRECTS` übernehmen, Deploy backend, erneut.
- [ ] Probe in claude.ai: `get_capabilities`, kleines Bild per `finalize_asset_upload` mit `content_base64`, `request_asset_generation`, Worker läuft, `get_job_status` bis `ready`. Ergebnis mit Asset-IDs im Report-Back. — Follow-up laut Entscheidung vom 20.12.2026 („Abschließen ohne Slice“).
- [ ] ChatGPT: Verbindung aus Phase 2a weiterverwenden (bei abgelaufener Anmeldung neu verbinden nach `CLIENTS.md`). Dieselbe Probe wie bei claude.ai; zusätzlich prüfen, ob ein im Chat erzeugtes Bild über `_meta["openai/fileParams"]` ohne Zwischenschritt ankommt. Bei Misserfolg Ursache dokumentieren, nichts zusagen. — Follow-up laut Entscheidung vom 20.12.2026 („Abschließen ohne Slice“).
- [x] Codex CLI remote verbinden. Vorhandener Eintrag `questoria` ist aktiv und die CLI meldet OAuth für `https://questoria.info/mcp`.
- [x] Claude Code remote verbinden (Sascha klärt den Zugang separat). Der direkte Eintrag `questoria` ist für `https://questoria.info/mcp` vorhanden. — 20.12.2026 verbunden (Konto A).
- [ ] Probe in Codex CLI und Claude Code: `get_identity` in Phase 14. — Claude Code 20.12.2026 belegt (`get_identity`, Entwurf angelegt), Codex CLI offen: Follow-up laut Entscheidung vom 20.12.2026 („Abschließen ohne Slice“).
- [x] `data/_authoring/CLIENTS.md` um die übrigen Clients ergänzen. `data/_authoring/README.md`: Gesamtablauf remote (Welt anlegen, Kanon, Gebiete, Missionen, Medien hochladen oder beauftragen, Vorschau, Review, Veröffentlichen, Teilen, Beiträge). `LLM_WORLD_BUILDER_PROMPT.md` auf die Remote-Werkzeuge umstellen. `AGENTS.md`, `docs/code-map.md` und Glossar nachziehen.
- [x] Phasenstand in README und `STATE.md`.

## Report-Back

- ChatGPT bleibt seit Phase 2a verbunden. claude.ai wurde per Browser-OAuth bestätigt. Codex CLI meldet `o_auth` für den bestehenden Remote-Eintrag. `claude mcp list` meldete nach dem Neustart für den direkten Eintrag weiterhin `Needs authentication`. `claude mcp login questoria` endete mit `Authentication timeout`. Sascha klärt den Zugang separat und hat den Abschluss der Station freigegeben.
- In dieser Phase wurden nur Verbindungen eingerichtet bzw. geprüft und die Dokumentation aktualisiert. Upload, Bildauftrag, ChatGPT-Dateiübergabe und beide `get_identity`-Aufrufe werden in Phase 14 belegt.
- Typecheck, Frontend- und PHP-Lint sowie Frontend-Build bestanden. Der Build meldet Warnungen zu bestehenden CSS-Budgets. Neue lokale Doku-Links und `git diff --check` geprüft.

**20.12.2026 · Werkzeugproben.** Claude Code: `get_identity` liefert Konto A, `begin_draft` und `apply_changes` legen einen Entwurf an. claude.ai, ChatGPT und Codex CLI wurden nicht geprobt; Sascha hat entschieden, M2 ohne Slice aus einem Chat-Client abzuschließen (Follow-up).
