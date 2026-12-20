# Questoria 2.0 – M2 · Welten auf questoria.info veröffentlichen, teilen und gemeinsam erweitern

[Masterplan § 9 M2](../../../planning/QUESTORIA_2_MASTERPLAN.md) · [M1-Plan](../2026-12-16_questoria-2-m1/README.md) · [ADR-026–033](../../../decisions/). Stand 17.12.2026. Umgeplant 17.12.2026: M1 ist lokal abgenommen, auf questoria.info aber noch nicht spielbar. Zuerst schließen die Phasen 1, 2, 2a und 2b M1 auf dem Server ab und binden ChatGPT an; erst danach folgen die Phasen 4 bis 14. Die Reihenfolge der Tabelle ist verbindlich, jede Phase baut auf den Ergebnissen der vorherigen auf. Gegen questoria.info wird gesammelt geprobt, nicht je Phase: einmal in Phase 2b für M1, einmal in Phase 14 für den Rest (siehe Betrieb).

| Nr. | Phase | Komplexität | Stand |
|---|---|---|---|
| 3 | [Sichern und wiederherstellen](phase-3-backup.md) | standard | complete |
| 1 | [Remote-Zugang und verbundene Apps](phase-1-remote.md) | heikel | ausgeliefert, Reste in 2b belegt, Entwurf aus Claude Code in 14 |
| 2 | [Veröffentlichen und zurückrollen auf dem Server](phase-2-release.md) | heikel | ausgeliefert, Serverprobe in 14 (braucht Medien aus 4) |
| 2a | [ChatGPT anbinden und eine Welt bauen lassen](phase-2a-chatgpt.md) | standard | verbunden, Veröffentlichen in 14 |
| 2b | [Schlussprobe M1 auf questoria.info](phase-2b-m1-server.md) | heikel | Teilprobe 17.12.2026, Rest in 14 |
| 4 | [Medien hochladen, importieren und prüfen](phase-4-assets.md) | heikel | complete, Messung und Serverprobe in 14 |
| 5 | [Auftrags-Queue und Desktop-Worker](phase-5-worker.md) | heikel | complete, Serverprobe in 14 |
| 6 | [Teilen, Community und Galaxie-Suche](phase-6-community.md) | heikel | complete, Serverprobe in 14 |
| 7 | [Entwurfsvorschau](phase-7-vorschau.md) | standard | complete, Serverprobe in 14 |
| 8 | [Weltkanon und Beitragsrichtlinie](phase-8-kanon.md) | standard | complete, Serverprobe in 14 |
| 9 | [Beiträge anlegen und einreichen](phase-9-beitraege.md) | heikel | complete, Serverprobe in 14 |
| 10 | [Beiträge prüfen, übernehmen und veröffentlichen](phase-10-review.md) | heikel | complete, Serverprobe in 14 |
| 11 | [Melden, Moderation und Quoten](phase-11-moderation.md) | heikel | complete, Serverprobe in 14 |
| 12 | [Gebäudegenerator als Scene-Compiler-Probe](phase-12-scene.md) | heikel | complete, Serverprobe in 14 |
| 13 | [Chat-Clients verbinden und Toolkit abgleichen](phase-13-clients.md) | standard | complete, Claude-Code-OAuth separat, Werkzeugproben in 14 |
| 14 | [Schlussprobe und Abnahme auf questoria.info](phase-14-abnahme.md) | heikel | complete, Slice aus dem Chat-Client als Follow-up |

Nach Phase 2 ist die erste per MCP gebaute Welt auf questoria.info spielbar. Nach Phase 2a baut ChatGPT Welten (ohne eigene Bilder bis Phase 4). Phase 2b hat die Zugriffsgrenzen belegt; Veröffentlichen geht auf dem Server erst mit Medien aus Phase 4, deshalb schließt M1 auf dem Server erst mit Phase 14 ab (Entscheidung 17.12.2026). Nach Phase 5 liefern Online-Agenten Aufträge, die dein Rechner abarbeitet. Nach Phase 6 gibt es die Community-Galaxie.

## Kontrakt

### Betrieb

- Ziel ist direkt questoria.info mit der Produktivdatenbank. Es gibt keinen Bestandsschutz (ADR-026). Vor jedem Deploy, der eine Migration mitbringt, wird gesichert (ab Phase 3 mit `deploy.cmd backup`, davor per phpMyAdmin-Export im Strato-Kundenmenü).
- Deploy: `cmd /c "deploy.cmd backend < NUL"` bzw. `frontend` oder ohne Angabe. Migrationen laufen über `AUTO_MIGRATE` beim ersten API-Aufruf. Deploys führt Sascha selbst aus, kein Agent startet `deploy.cmd` außer `deploy.cmd backup` (Entscheidung 17.12.2026).
- Proben gesammelt am Schluss (Entscheidung 17.12.2026): Eine Umsetzungsphase endet mit Commit und lokal grünem Build und Lint. Die Zeilen „Deploy …“ und „Probe …/Proben aus den Akzeptanzkriterien“ in den Phasen-Dateien bleiben dort offen und werden gesammelt abgearbeitet: Phase 2 und 2a in Phase 2b, Phasen 4 bis 13 in Phase 14. Was in 2b ohne veröffentlichte Welt nicht ging, läuft ebenfalls in Phase 14. Es gibt genau drei Deploys: nach 2a (für 2 und 2a), vor 13 (für 4 bis 12, mit Sicherung davor) und nach Fixes der Schlussproben. Die Akzeptanzkriterien jeder Phase gelten unverändert, sie werden nur später belegt.
- Accounts legt der Betreiber über `POST /api/setup/user` mit `X-Setup-Token` an (`backend/src/Controllers/SetupController.php`). Die Abnahme-Accounts A, B und C (ADR-028) entstehen so auf dem Server, mit je einem Spielerprofil.
- Betreiber-Accounts stehen in `OPERATOR_USER_IDS` (kommagetrennte `users.id`). Nur sie bekommen `moderation:decide` angeboten.
- Die lokale Umgebung (`questoria_m1_local`, `Scopes::local()`) bleibt Entwicklungsumgebung. Es gibt keinen zweiten produktiven Schreibweg. Lokale M1-Welten werden nicht auf den Server übertragen.
- Ablage auf dem Server außerhalb des Webroots unter `backend/storage/`: `drafts/` (Medien von Entwürfen), `quarantine/` (unfertige Uploads), `packages/` (geprüfte Pakete), `releases/<release_id>/` (unveränderlich), `builds/` (Scene-Builds). `deploy.cmd` spart `storage/` schon heute aus.

### Umgebungswerte (deploy.env → backend/.env, `deploy.cmd` schreibt sie ab der genannten Phase)

| Wert | Phase | Bedeutung |
|---|---|---|
| `MCP_ISSUER` | 1 | `https://questoria.info`, schaltet OAuth und `/mcp` ein |
| `MCP_HTTPS_REDIRECTS` | 1 | erlaubte HTTPS-Rücksprungadressen der Chat-Clients, kommagetrennt |
| `OPERATOR_USER_IDS` | 1 | Betreiber-Accounts |
| `QUOTA_ASSET_BYTES` | 4 | Speichergrenze je Account, Vorgabe 524288000 |
| `ASSET_IMPORT_HOSTS` | 4 | erlaubte Hosts für `import_asset`, leer = Werkzeug ausgeblendet |
| `BACKUP_TOKEN`, `BACKUP_DIR` | 3 | Schutz des Datenbank-Abzugs bzw. lokaler Zielordner der Sicherung (nur `deploy.env`) |
| `QUOTA_JOBS_PER_DAY` | 5 | Aufträge je Account und Tag, Vorgabe 50 |
| `QUOTA_JOBS_GLOBAL_PER_DAY` | 11 | Aufträge aller Accounts je Tag, Vorgabe 300 |

### Scopes

`backend/src/Auth/Scopes.php` bietet auf dem Server die Scopes an, deren Werkzeuge bis zur jeweiligen Phase gebaut sind. Neu: `jobs:work` (Aufträge abholen und abliefern) und `moderation:decide` (nur Betreiber). `probe:upload` entfällt in Phase 4. Auf der Zustimmungsseite (`backend/src/OAuth/Consent.php`) wählt der Mensch jeden Scope einzeln an. Vorausgewählt sind `content:read`, `draft:write`, `assets:write`, `preview:read`, `release:submit`, `contribution:create`, `contribution:submit` und `world:report`. Nicht vorausgewählt sind `release:publish`, `release:rollback`, `world:share`, `world:share:revoke`, `community:publish`, `contribution:review`, `contribution:merge`, `jobs:work` und `moderation:decide`. Scopes begrenzen ein Token, der Objektbesitz entscheidet zusätzlich (ADR-028).

### MCP-Werkzeuge nach Phase

Die Signaturen folgen Masterplan § 5.2. Fehlervertrag und Idempotenz gelten wie in M1: ToolResult mit `isError`, `code`, `path`, `message`, `hint`; fremd und unbekannt ergeben dasselbe `not_found`.

| Phase | Werkzeuge | Scope |
|---|---|---|
| 1 | alle M1-Werkzeuge, jetzt remote | wie M1 |
| 2 | `submit_for_review`, `publish_release`, `list_releases`, `rollback_release` | `release:submit`, `release:publish`, `content:read`, `release:rollback` |
| 4 | `prepare_asset_upload`, `finalize_asset_upload`, `import_asset` | `assets:write` |
| 5 | `request_asset_generation`, `get_job_status`, `list_jobs` · `claim_job`, `complete_job`, `fail_job` | `assets:write` bzw. `content:read` · `jobs:work` |
| 6 | `get_world_access`, `share_world`, `list_world_shares`, `revoke_world_share`, `leave_shared_world`, `set_world_visibility` | `content:read`, `world:share`, `world:share:revoke`, `community:publish` |
| 7 | `preview_draft`, `get_preview_report` | `preview:read` |
| 8 | `set_contribution_policy`, `deprecate_content`, neue Kinds `world_bible`, `story_arc`, `story_fact` | `draft:write` |
| 9 | `begin_contribution`, `submit_contribution`, `list_contributions`, `get_contribution`, `withdraw_contribution` | `contribution:create`, `contribution:submit`, `content:read` |
| 10 | `review_contribution`, `merge_contribution`, `rebase_contribution` | `contribution:review`, `contribution:merge`, `contribution:create` |
| 11 | `report_world` · `list_reports`, `decide_report` | `world:report` · `moderation:decide` |
| 12 | `list_scene_generators`, `get_generator_schema`, `compile_scene`, `get_scene_build` | `content:read`, `assets:write` |

### Spieler-API und Oberflächen (Sitzung `qst_session`, nie mit MCP-Token)

- `GET /api/account/apps` → `{apps: [{family, client_name, client_host, scopes[], connected_at, last_used_at}]}`, `DELETE /api/account/apps/{family}` → 204, fremd oder unbekannt 404 (Phase 1).
- `GET /api/content/themes?scope=all|own|shared|community&q=&cursor=` → `{installed_themes: [...], next_cursor}`, je Eintrag zusätzlich `galaxy_slot`, `visibility`, `owner_name` und `relation` (`own`, `shared`, `community`) (Phase 6). `get_world_access` liefert dem Owner zusätzlich `policy_revision` für `set_world_visibility`.
- `POST /api/reports` mit `{world_id, release_id, category, reason}` → 201 (Phase 11).
- Vorschau: `/draft-preview/{token}` lädt das Spiel mit Vorschau-Endpunkten unter `/api/draft-preview/{token}/…` (Info, `themes/{id}`, `manifest`, `episodes/{id}`, `events/{id}`, `media/{asset_id}`, `POST report`), ohne Spielstand (Phase 7). Der Name `draft-preview` vermeidet Verwechslung mit der lokalen Vorschau aus M1.
- Neue Angular-Oberflächen ohne Entwurf, nach den vorhandenen Design-Tokens (`docs/design/`): Kontoseite `features/account/` mit verbundenen Apps (Phase 1), Filter und Suche in der Galaxie (Phase 6), Melden-Knopf im Weltpanel (Phase 11). Beitragsprüfung und Moderation laufen nur über MCP.

### Aufträge (ADR-033)

Der Desktop-Worker setzt bei `claim_job` optional `without_references=true`. So bleiben Aufträge mit eigenen Referenzmedien für Claude Code verfügbar. Eine leere Abholung liefert `job_id: null`. Abholen und Abschließen erfolgen in derselben OAuth-Verbindung. Der Upload trägt die Auftrags-ID in `metadata.prompt_ref`. `get_job_status` liefert die fertigen IDs als `asset_ids`.

Ein Auftrag hat `job_id`, Account, Welt, Entwurf mit Revision, `type` (`image`, `speech`, `scene_compile`), Eingabe, Status `pending → claimed → ready | failed | cancelled`, eine Leihfrist (`lease_until`, 15 Minuten) und höchstens drei Versuche. Abholen darf nur ein Token desselben Accounts mit `jobs:work`. Abgeliefert wird über `prepare_asset_upload`/`finalize_asset_upload` und danach `complete_job(job_id, asset_ids[])`. Ein Auftrag, dessen Leihfrist abläuft, wird wieder `pending`. Musik ist kein Auftragstyp, Musik kommt nur als Upload mit Lizenz und Herkunft.

## Von mir gesetzt

- Owner prüft eigene private Releases selbst: `submit_for_review` friert Revision und Prüfhash ein, `publish_release` mit `release:publish` ist die Zustimmung des Owners. Kein zentraler Betreiber-Review. Grund: Masterplan § 5.7 und Abnahme „Veröffentlichung ohne Recht“ verlangen nur getrennte Rechte zwischen Agent und Owner.
- Teilen per Benutzername. Ein unbekannter Name ergibt `not_found`. Grund: privater Kreis, den der Betreiber anlegt, kein Einladungs-Mailweg vorhanden.
- Galaxie-Position: `worlds.galaxy_slot` wird bei der ersten Aktivierung vergeben und nie neu verwendet. Grund: Sichtbarkeitswechsel anderer Welten dürfen Planeten nicht verschieben.
- Scene Compiler und Worker laufen lokal in Node mit `@gltf-transform/core`, kein Blender in M2 (kein Bake-Muss). Festgehalten in ADR-033.
- Beitragsentwürfe nutzen dieselben Tabellen wie Owner-Entwürfe. Die Fremdschlüssel, die heute nur Owner-Entwürfe und Owner-Assets zulassen, ersetzt Phase 9 durch die Prüfungen in `Access`. Grund: ein Kern für Validierung, Diff und Paket.
- Backup: Datenbank über einen tokengeschützten Endpunkt als gzip-SQL, `storage/` per WinSCP, beides über `deploy.cmd backup`. Restore wird lokal gegen eine frische Datenbank geprüft. Grund: Strato hat keine Kommandozeile, und ein Export von Hand im Kundenmenü würde vergessen.
- ChatGPT in Phase 2a baut Welten nur aus Text und vorhandenen Medien. Braucht eine Mission vor Phase 4 Medien, ergänzt die Probe sie auf dem Weg aus Phase 2. Grund: Upload aus dem Chat gibt es erst mit Phase 4, und das Ziel war „verbinden und Welt bauen“, nicht Bilder.
- Die Pokémon-Welt kehrt nicht zurück (Entscheidung 17.12.2026). Die erste Welt auf questoria.info entsteht per MCP.
- Musik gibt es in M2 nur als Upload mit Lizenz und Herkunft, nicht als Auftrag (ADR-033).
- `import_asset` arbeitet synchron in PHP und liefert direkt eine `asset_id` statt einer Job-ID. Grund: Ein Import braucht keine Grafikkarte, und Strato hat keine Hintergrundprozesse.
- Ohne automatisierte Tests: die Kriterien jeder Phase werden mit Proben gegen questoria.info belegt (Skripte unter `tools/m2/probes/` mit dem JS-MCP-SDK, wie in M1 Phase 10), gesammelt in Phase 2b bzw. 14, Ergebnis im Report-Back der jeweiligen Phase.

## Finale Akzeptanzkriterien

- [ ] A lässt per MCP aus einem Chat-Client eine zusammenhängende Welt mit zwei Gebieten, drei Missionen, Illustrationen, Icons und Sprachaufnahmen erstellen, mindestens ein Bild davon über die Auftrags-Queue, und veröffentlicht sie als Community-Welt auf questoria.info. B und C finden und spielen sie mit getrennten Spielständen. Kein Frontend- oder Backend-Release für diesen Inhalt. — Offen, Follow-up (Entscheidung 20.12.2026: Abschluss ohne Slice). Die Bausteine sind einzeln belegt: Welt mit zwei Gebieten und drei Missionen per MCP, Medien per Upload, Bild und Sprache über die Auftrags-Queue, Veröffentlichen, Community, getrennte Spielstände von B und C.
- [x] B reicht einen Beitrag mit einer anschließenden Mission und einer Belohnung samt eigenem Asset ein. A lehnt einen Beitrag ab, fordert bei einem zweiten Änderungen an und übernimmt genau die neue Revision. Nach paralleler Owner-Änderung wird ein Konflikt gemeldet. Nach Merge ohne Publish bleibt C auf dem alten Release, nach Publish spielt C die neue Mission ohne Fortschrittsverlust. Das Manifest nennt B als Mitwirkenden. B legt eine eigene Welt an. — 20.12.2026, `acceptance.mjs` Punkte 47–58; die Spielstände von C über die API, nicht im Browser.
- [x] Unterbrochener Upload, ungültiges Bild oder SVG, Pfadtraversal, SSRF, abgelaufenes Token, Veröffentlichung ohne Recht, gleichzeitige Entwurfsänderung und fehlerhafte Aktivierung lassen den Live-Stand unverändert. Ohne Sitzung oder passenden Weltzugriff ist kein Asset abrufbar, auch nicht mit bekannter Adresse. Nach Widerruf eines Grants bzw. Sperre einer Welt werden neue Anfragen verweigert. Rollback und Reaktivierung funktionieren, ein laufendes Level endet auf seinem Release. — 20.12.2026, `acceptance.mjs` Punkte 1–40, 61; abgelaufenes Token nach Ablauf mit HTTP 401 abgewiesen. Weiterleitung über einen erlaubten Import-Host nicht prüfbar.
- [x] Jeder Account sieht seine verbundenen Apps samt Scopes und letztem Zugriff und trennt jede einzeln. Danach wird das Token sofort abgewiesen. — 20.12.2026, `acceptance.mjs` Punkt 23.
- [x] Ein Agent steuert den Gebäudegenerator mit eigenen Material-Assets. Gleiche Eingaben ergeben dieselbe Geometrie und einen Cache-Treffer, zu große Eingaben werden vor dem Rechnen abgelehnt. Das GLB läuft im isolierten M0-Viewer. — 20.12.2026, `jobs.mjs` und M0-Viewer, Report-Back Phase 12.
- [x] Toolkit (`data/_authoring/`), `AGENTS.md`, `docs/code-map.md` und die Anleitung zum Verbinden der Chat-Clients stimmen mit dem gebauten Stand überein. — Abgleich in Phase 13; die Fixes aus Phase 14 ändern kein Format. `docs/code-map.md` nennt jetzt `tools/m2/probes/`.

## Risiken und Konfidenz

- 🟡 Strato reicht den `Authorization`-Kopf hinter einer Umschreibung nicht immer durch. Prüfung in Phase 1: `curl -H "Authorization: Bearer x" https://questoria.info/mcp` muss 401 mit JSON vom Backend liefern, nicht die SPA-Seite.
- 🟡 Strato-Grenzen für Uploadgröße und Laufzeit sind ungemessen (M0 REPORT). Prüfung in Phase 14: Upload mit 5, 10 und 20 MiB gegen `prepare_asset_upload`, gemessene Grenzen in `get_capabilities` eintragen.
- 🟡 Ob ChatGPT mit deinem Abo einen eigenen Remote-MCP-Server mit Schreibwerkzeugen anbinden darf, ist nicht belegt; die Anbieter-Doku widerspricht sich (Stand 17.12.2026, Quellen in Phase 2a). Prüfung in Phase 2a an deinem Konto. claude.ai ist laut derselben Quelle für persönliche Pläne möglich.
- 🟡 Die OAuth-Zustimmung für neue Verbindungen erfolgt im Browser. ChatGPT wurde in Phase 2a verbunden und claude.ai in Phase 13 bestätigt. Die Werkzeugproben folgen in Phase 14.

## Summary

M2 ist auf questoria.info ausgeliefert und per Skript abgenommen (20.12.2026). Autoren bauen Welten remote per MCP, laden und importieren geprüfte Medien, lassen Bilder, Sprache und Gebäude vom Desktop-Worker erzeugen, prüfen Entwürfe in der Vorschau, veröffentlichen, rollen zurück, teilen und geben Welten für die Community frei. Andere Konten reichen Beiträge ein, die der Owner prüft, übernimmt und mit Credits veröffentlicht. Melden, Sperren, Audit und Quoten sind aktiv. Sicherung und Wiederherstellung laufen über `deploy.cmd backup` und `restore-probe.ps1`. Nicht belegt ist der Slice aus einem Chat-Client mit Spiel im Browser (Follow-up).

## Files touched

- Backend: `backend/src/Auth/`, `backend/src/OAuth/`, `backend/src/Mcp/`, `backend/src/Authoring/` (Medien, Aufträge, Teilen, Vorschau, Kanon, Beiträge, Moderation, Releases), `backend/src/Scene/`, `backend/src/Controllers/`, Migrationen 027–037.
- Frontend: Kontoseite mit verbundenen Apps, Galaxie-Filter und -Suche, Entwurfsvorschau, Melden im Weltpanel.
- Werkzeuge: `tools/worker/` (Desktop-Worker, Gebäudegenerator), `tools/backup/`, `tools/m2/probes/`, `deploy.cmd` (Ziel `backup`).
- Doku: `data/_authoring/` (Toolkit, `CLIENTS.md`), `docs/operations/`, `docs/code-map.md`, `AGENTS.md`.

## Commits

ea2e8bf, c5c2457, b4f5a92, 74394d6, 7ff4816, af5f9a1, 102c7b2, 18ff248, 1e4a7d6, 5c498f9, 20de419, e0c2698, a746858, 1103226, cd808c7, 299cceb, f4b3268, 6ffecaf, 50ecdff, d01defe, ad35501, 668191e, 1f02e15, 9afe0ba, 866f4ed, 3a7dde5, ae0baaa, 69b0b26, e3c0d74 sowie die Abschluss-Commits dieser Phase.

## Deviations from plan

- `import_asset` arbeitet synchron und liefert direkt eine `asset_id`, keinen Auftrag.
- Musik kommt nur als Upload mit Lizenz und Herkunft, nicht als Auftrag.
- Der Deploy vor Phase 13 erreichte das Backend nicht; das Backend kam erst in Phase 14 auf den Server, danach ein zweiter Backend-Deploy mit den Fixes.
- In Phase 14 behoben: SVG wurde nie als SVG erkannt (`match(true)` mit `preg_match`), `LIBXML_NO_XXE` fehlt unter libxml < 2.13, Wikimedia verlangt einen User-Agent.
- Ein abgebrochener PUT erreicht PHP auf Strato nicht; die Einmaladresse bleibt nutzbar, `finalize_asset_upload` meldet `invalid_upload`. Kein Datenschaden.
- `get_asset` liefert Bytes nur bei aktiver Auftragsleihe; der GLB-Hash wurde gegen die lokale Worker-Kopie geprüft.
- Abschluss ohne Slice aus einem Chat-Client (Entscheidung 20.12.2026): Skriptbelege gelten als Abnahme.

## Follow-ups

- Slice aus claude.ai: Welt mit Kanon, Bildern, Icons und Sprache, B und C spielen im Browser mit Screenshots, Beitrag und Spiel nach dem Publish im Browser.
- ChatGPT: Station 3 aus Phase 2a, `offline_access` nach Neuanlage, `_meta["openai/fileParams"]`.
- Codex CLI: `get_identity` und ein Entwurf.
- Lokale CLI `export` und `preview-import` gegen einen Server-Release.
- Weiterleitung über einen erlaubten Import-Host (braucht einen steuerbaren Host in `ASSET_IMPORT_HOSTS`).
- Auftrags- und Speicherquote an der Grenze, abgelaufene Leihfrist, Claude Code als zweiter Abholer, Base64-Abruf großer Texturen.
- Browser-Belege: Galaxie vor und nach einem Sichtbarkeitswechsel, Vorschau mit Netzwerkprotokoll, Melden über das Weltpanel.
