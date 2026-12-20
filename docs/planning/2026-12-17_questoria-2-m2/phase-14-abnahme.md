# Phase 14 – Schlussprobe und Abnahme auf questoria.info

## Kontext

[Kontrakt und finale Akzeptanzkriterien](README.md) · Masterplan § 9 M2: „Spielbarer Slice“, „Abnahme“, „Zusätzliche Community-Abnahme“ · Report-Backs der Phasen 1–13 · Probe-Skripte unter `tools/m2/probes/` · M1 Phase 10 als Muster für Nachweise.

## Akzeptanzkriterien

Die finalen Akzeptanzkriterien der README sind auf questoria.info belegt, jeder Punkt mit Probe, Ergebnis und Datum im Report-Back. Was nicht belegbar war, steht dort als offen mit Grund, nicht als erledigt.

## Umsetzung

- [x] Vorher sichern (`deploy.cmd backup`). 20.12.2026, siehe Report-Back.
- [ ] Rest der M1-Schlussprobe aus [Phase 2b](phase-2b-m1-server.md#report-back) (Entscheidung 17.12.2026), sobald Phase 4 Medien auf den Server bringt: offene Zeilen aus [Phase 2](phase-2-release.md) (Welt von A einreichen, Veröffentlichen ohne und mit Recht, Änderung nach Review, Rückrollen hin und zurück, Aktivierung mit vorhandenem Zielordner, Spiel im Browser mit Screenshots, lokale CLI `export`/`preview-import`), Station 3 aus [Phase 2a](phase-2a-chatgpt.md) (Connector neu anlegen, aus ChatGPT einreichen, veröffentlichen, spielen), Entwurf aus Claude Code ([Phase 1](phase-1-remote.md)), `m1-access.mjs` erneut mit `--a-release` (Manifest, Medium, parallele Spielstände 200/409), danach `deploy.cmd backup` und `restore-probe.ps1` mit echter Welt. Zum Schluss im M1-Archiv den Absatz „Abschluss auf questoria.info“ und `STATE.md`.
- [ ] Gesammelte Probe (README → Betrieb): zuerst die Strato-Grenzen aus Phase 4 messen und in `get_capabilities` eintragen, dann die offenen Zeilen „Deploy …“/„Proben …“ der Phasen 4 bis 13 in Phasenreihenfolge gegen questoria.info abarbeiten, Report-Back in der jeweiligen Phasen-Datei. Wo ein Punkt unten ohnehin geprüft wird, genügt ein Verweis. Code-Fixes sammeln, committen, Sascha einen Deploy-Befehl nennen, danach nur die betroffenen Punkte wiederholen.
- [ ] Spielbarer Slice: A baut aus claude.ai (Phase 13) eine neue Welt mit Kanon, zwei Gebieten, drei Missionen, Illustrationen, Icons und Sprachaufnahmen, mindestens ein Bild über die Auftrags-Queue, Vorschau, Review, Veröffentlichen, Community. B und C spielen im Browser mit getrennten Spielständen. B reicht einen Beitrag ein (Mission plus Belohnung im vorhandenen Belohnungsformat plus Asset). A prüft per Vorschau, übernimmt, veröffentlicht. C spielt die neue Mission ohne Fortschrittsverlust. B legt eine eigene Welt an. Ein Agent kompiliert ein Gebäude und lädt es in den M0-Viewer.
- [ ] Sicherheitsliste aus der Masterplan-Abnahme als Probe-Skript `tools/m2/probes/acceptance.mjs` mit Ausgabe je Punkt `[n/m] <Punkt>: ok|FEHLER <Befund>`: unterbrochener Upload, ungültiges Bild und SVG, Pfadtraversal in Asset-ID und Upload-Schlüssel, SSRF bei `import_asset`, abgelaufenes und widerrufenes Token, Veröffentlichung ohne Recht, gleichzeitige Entwurfsänderung, fehlerhafte Aktivierung, Asset ohne Sitzung und ohne Weltzugriff bei bekannter Adresse, dritter Account ohne Einblick in private Welt und Metadaten, Widerruf eines Grants, Sperre einer Community-Welt mit direkter Asset-Adresse, Spielrecht ohne Entwurfs- und Asset-Rechte, fremde Profil-ID im Spielstand, Teilen durch einen nicht berechtigten Agenten, Rollback und Reaktivierung, laufendes Level während einer Veröffentlichung zu Ende spielen. Aus M1 übernommen: B als Contributor erhält keine Entwurfsrechte an fremden Welten (Cursor und fremde Spielstände belegt [Phase 2b](phase-2b-m1-server.md)).
- [ ] Zusätzliche Community-Abnahme aus dem Masterplan Punkt für Punkt (B ändert nichts bei A, B genehmigt nicht selbst, Ablehnen, Änderungen anfordern, exakte Revision, Konflikt nach paralleler Änderung, Lizenzfehler, Merge ohne Publish, Publish mit Credits, gesperrte Welt, erratene Vorschau).
- [ ] Finale Akzeptanzkriterien der README abhaken, Report-Back mit Belegen. README-Bottom-Sektionen füllen (Summary, Files touched, Commits, Deviations, Follow-ups).
- [ ] Masterplan § 9 M2: Arbeitspakete abhaken, Abweichungen (z. B. synchrones `import_asset`, Musik nur als Upload) in einem Satz je Paket nennen. `STATE.md` auf abgeschlossen setzen, Plan nach `docs/archive/2026-12/` (bzw. aktueller Monat) verschieben.

## Report-Back

**20.12.2026 · Lauf 1, angehalten nach der Vorbereitung.**

- Sicherung: `deploy.cmd backup` gelaufen, Abzug geprüft, liegt unter `BACKUP_DIR\2026-12-20_1250`. `storage/` auf dem Server enthält nur eine Datei unter `storage/probe/` (89 Bytes).
- Strato-Grenzen laut `diag.php`: PHP 8.5.14, `memory_limit` 512M, `max_execution_time` 240, `post_max_size` und `upload_max_filesize` je 128M, `open_basedir` leer, `fileinfo` und `curl` geladen. Die Vorgaben aus Phase 4 (8, 10, 20 MiB) liegen unter diesen Grenzen. Die PUT-Messung mit 5, 10 und 20 MiB und die GD-/WebP-Prüfung stehen aus, weil die Upload-Route auf dem Server fehlt.
- 🔴 **Blocker: Das Backend auf questoria.info steht auf dem Stand von Phase 2a.** Die Discovery (`/.well-known/oauth-authorization-server` und `/.well-known/oauth-protected-resource/mcp`) bietet nur `content:read`, `draft:write`, `preview:read`, `release:submit`, `release:publish` und `release:rollback` an. Im Server-Ordner `backend/src` liegt `Scopes.php` vom 17.12.2026 15:54. `Authoring/AssetUploads.php` fehlt, die letzte Migration ist `028_release_reviews.sql`. Der Deploy vor Phase 13 hat das Backend also nicht erreicht. Ohne diesen Deploy ist keine Probe der Phasen 4 bis 13 möglich.
- Ebenfalls fehlen in `deploy.env` die Werte `OPERATOR_USER_IDS` und `ASSET_IMPORT_HOSTS`. Ohne sie bietet der Server weder `moderation:decide` noch `import_asset` an. Damit sind die Moderation aus Phase 11 und die SSRF-Prüfung nicht prüfbar.
- `tools/m2/probes/lib.mjs`: `ALL_SCOPES` nennt jetzt alle Rechte, die der Server Nicht-Betreibern anbietet. Vorher waren es nur die sechs Rechte aus M1. Gegen den jetzigen Server lehnt `/oauth/authorize` diese Liste mit `invalid_scope` ab. Das ist der Beleg für den Blocker.
