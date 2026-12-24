# Nutzerverwaltung, Spielkonzepte und Leitfäden

Abgeschlossen am 24.12.2026, auf questoria.info ausgeliefert. Freigegeben (Spielkonzepte und Leitfäden, Phasen 4–6, am 23.12.2026). Start nach dem [Probestück](../2026-12-22_probestueck/README.md) und dem Abschluss von [M3](../2026-12-20_questoria-2-m3/README.md), vor dem [Spielausbau](../../../planning/2026-12-24_spielausbau/README.md), dem [Nachtatelier](../../../planning/2026-12-22_nachtatelier-kapitel-1/README.md) und den [persönlichen Aufgaben](../../../planning/2026-12-22_persoenliche-aufgaben/README.md).

Ziel: Ein Nutzer ist ein Spieler. Die Profilauswahl entfällt. Der Betreiber legt Nutzer mit Passwort in der Oberfläche an und verwaltet sie. Jeder Nutzer bearbeitet sein eigenes Profil samt Bild und Passwort. Der Betreiber sieht und spielt außerdem alle veröffentlichten Welten, auch private anderer Nutzer.

Dazu: Jeder Nutzer arbeitet mit seinem Agenten (MCP) oder im Browser an Spielkonzepten in Markdown samt Bildern und Tönen, bevor eine Welt entsteht. Gemeinsame Leitfäden (Ablauf, Designregeln, Konzeptvorlage, Asset-Quellen) liest jeder Agent; Creator schlagen Änderungen vor, der Betreiber gibt sie im Browser frei, der Verlauf nennt wer.

| Nr. | Phase | Komplexität | Stand |
|---|---|---|---|
| 1 | [Konten, Anmeldung und Verwaltung im Backend](phase-1-konten.md) | heikel | complete |
| 2 | [Mein Profil statt Profilauswahl](phase-2-profil.md) | standard | complete |
| 3 | [Seite „Nutzer“ für den Betreiber](phase-3-nutzer.md) | standard | complete |
| 4 | [Spielkonzepte speichern und per MCP bearbeiten](phase-4-konzepte.md) | heikel | complete |
| 5 | [Leitfäden mit Vorschlägen und Freigabe](phase-5-leitfaeden.md) | heikel | complete |
| 6 | [Seiten „Spielkonzepte“ und „Designregeln“](phase-6-oberflaeche.md) | standard | complete |
| 7 | [Auslieferung auf questoria.info](phase-7-betrieb.md) | standard | complete |

Jede Phase liest diese Datei, die eigene Phase, offene [Befunde](FINDINGS.md), [AGENTS.md](../../../../AGENTS.md) und die dort genannten Konventionen. B steht für `backend/src/`, A für `frontend/src/app/`.

## Kontrakt

### Modell

`users` ist der Nutzer, `player_profiles` bleibt als interne Zeile mit Anzeigename und Bild, genau eine je Nutzer. Spielstände, Statistik und Erfolge hängen unverändert an deren Nummer. Die Tabelle wird nicht aufgelöst, das brächte nur Risiko für Spielstände.

Betreiber ist, wer in `OPERATOR_USER_IDS` steht (`Scopes::isOperator`). Die Spalte `users.role` steuert nichts und bleibt unberührt.

### Weltzugriff des Betreibers

Auftrag vom 22.12.2026: Der Admin sieht alles, ohne dass ihm jemand eine Welt teilt. Bisher war das bewusst nicht so ([Moderation](../../../operations/moderation.md): „Das Betreiberrecht gibt kein zusätzliches Spielrecht“). Für Betreiber entfallen beim Spielen und Lesen veröffentlichter Welten die Prüfungen auf Besitz, Freigabe und Community. Release und Status werden weiter geprüft. Im Katalog tragen Welten, die nur dadurch sichtbar sind, `relation: 'operator'`. Der Zugriff wird über `Scopes::isOperator` je Anfrage bestimmt und nie als Freigabe gespeichert. Schreibende Vorgänge, fremde Entwürfe, privater Kanon und Freigaben bleiben beim Eigentümer.

Der Katalog liefert außerdem `blocked` als Wahrheitswert für die Kennzeichnung „Gesperrt“. „Alle Nutzer“ zeigt die Welten mit `relation: 'operator'`.

### Datenbank

Eine Migration mit der nächsten freien Nummer:

- `users.email` wird nullbar, damit Kinder keine Adresse brauchen.
- `users.blocked_at` DATETIME null, `users.sessions_from` INT UNSIGNED, Vorgabe 0 (Unix-Zeit, ab der Sitzungen gelten).
- `login_failures`: `key_hash` CHAR(64) PK, `window_start` DATETIME, `failures` INT.

### Routen

Alle verlangen eine Sitzung. `/api/admin/*` antwortet Nichtbetreibern mit 404.

| Route | Eingabe | Antwort |
|---|---|---|
| `POST /api/auth/login` | `login` (Anmeldename oder E-Mail; `email` bleibt als alter Feldname gültig), `password` | `{user}`, 401 falsch, 403 gesperrt, 429 zu viele Versuche |
| `GET /api/auth/me` | – | `{user: {id, username, email, is_admin}}` |
| `GET /api/profiles` | – | `{profiles: [<genau eines>]}`, fehlt die Zeile, wird sie angelegt |
| `PATCH /api/profiles/{id}` | wie heute, `avatar` nur aus der festen Auswahl | `{profile}` |
| `PUT /api/profiles/{id}/avatar` | Rohdaten PNG, JPEG oder WebP bis 2 MB | `{profile}` mit neuem `avatar` |
| `PATCH /api/account` | `email` oder `null`, `current_password` | `{user}` |
| `PUT /api/account/password` | `current_password`, `new_password` | 204, neues Sitzungs-Cookie, andere Geräte abgemeldet |
| `GET /api/admin/users` | – | `{users: [{id, profile_id, username, email, display_name, avatar, is_admin, blocked, created_at, last_login}]}` |
| `POST /api/admin/users` | `username`, `password`, `display_name?`, `email?` | 201 `{user}`, 409 vergeben |
| `PATCH /api/admin/users/{id}` | `username?`, `display_name?`, `email?`, `avatar?`, `blocked?` | `{user}` |
| `PUT /api/admin/users/{id}/password` | `new_password` | 204 |
| `DELETE /api/admin/users/{id}` | – | 204, 409 wenn der Nutzer eigene Welten, Entwürfe, Beiträge, Medien, Aufträge oder Meldungen hat |

`POST /api/profiles` und `DELETE /api/profiles/{id}` entfallen.

### Konzepte und Leitfäden

Beides sind Dokumente mit Versionen. Kein Spiel-Content: kein Release, keine Wirkung auf Welten oder Spielstände.

| | Konzept | Leitfaden |
|---|---|---|
| Gehört | einem Nutzer | allen |
| Liest | Eigentümer, Betreiber | jeder angemeldete Nutzer und dessen Agenten |
| Ändert | nur der Eigentümer | Betreiber direkt im Browser, alle anderen über Vorschläge |
| Kennung | `document_id` (32 Hex) | zusätzlich fester `slug` |

Fremde Konzepte antworten Nichtbetreibern wie nicht vorhandene (`not_found`). Grenzen: `title` 120 Zeichen, `body` 131072 Byte, 100 Konzepte je Konto, 100 Versionen je Dokument (ältere entfallen), 30 Dateien je Konzept. Dateien: PNG, JPEG, WebP bis 8 MB, MP3, OGG, WAV bis 10 MB, GLB bis 20 MB, gezählt im vorhandenen Speicherkontingent des Kontos.

### Datenbank für Dokumente

Eine eigene Migration mit der nächsten freien Nummer. IDs `ascii_bin`, gespeicherte Antworten als `LONGTEXT`, nie `JSON`.

- `documents`: `document_id` PK, `kind` concept|guide, `owner_id` null (Konzept: Eigentümer, `ON DELETE CASCADE`; Leitfaden: null), `slug` VARCHAR(60) null UNIQUE, `title`, `summary` VARCHAR(300) null, `version` INT, `world_id` null, `archived_at` null, `created_at`, `updated_at`.
- `document_versions`: PK `(document_id, version)`, `title`, `body` MEDIUMTEXT, `note` VARCHAR(500), `author_id` null (`ON DELETE SET NULL`), `author_name`, `approved_by_name` null, `source` browser|mcp, `created_at`.
- `document_files`: `file_id` PK (32 Hex mit Endung), `document_id` (Cascade), `name`, `mime`, `bytes`, `sha256`, `origin` null, `license` null, `status` pending|ready, `token_hash` null, `created_at`.
- `guide_proposals`: `proposal_id` PK, `document_id` null, `slug`, `title`, `summary`, `body`, `base_version`, `note`, `author_id` null (`SET NULL`), `author_name`, `status` open|approved|rejected, `decided_by_name` null, `decided_at` null, `reason` null, `created_at`.
- `document_requests`: PK `(user_id, idempotency_key)`, `request_hash`, `response` LONGTEXT.

### MCP-Werkzeuge für Dokumente

Rechte: `concept:read` und `concept:write`, `guide:propose` (alle vorausgewählt). Leitfäden lesen genügt `content:read`. Antworten nennen Kontonummern, nie Namen oder E-Mail.

| Werkzeug | Eingabe | Ergebnis |
|---|---|---|
| `list_concepts` | `all?` (nur Betreiber), `cursor?` | Kennung, Titel, Version, Welt, Kontonummer, geändert |
| `get_concept` | `concept_id`, `version?` | Markdown, Dateiliste, Versionsliste |
| `save_concept` | `concept_id?`, `expected_version` (0 = neu), `title`, `body`, `note?`, `world_id?` (eigene Welt), `idempotency_key` | Kennung, neue Version |
| `add_concept_file` | `concept_id`, `name`, `mime`, `bytes`, `content_base64?`, `origin?`, `license?` | `file_id`, ohne Inhalt Einmaladresse für PUT |
| `get_concept_file` | `concept_id`, `file_id` | Metadaten, Leseadresse für 600 Sekunden |
| `list_guides` | – | `slug`, Titel, Zusammenfassung, Version, geändert |
| `get_guide` | `slug`, `version?` | Markdown und Verlauf |
| `propose_guide_change` | `slug`, `title`, `summary`, `body`, `base_version` (0 = neuer Leitfaden), `note`, `idempotency_key` | `proposal_id`, Status |
| `list_guide_proposals` | `cursor?` | eigene Vorschläge mit Status und Grund |

Löschen kann kein Werkzeug. Freigeben kann kein Werkzeug.

Die Kennung eines Konzepts heißt in allen Antworten `concept_id`. `get_concept` nennt mit `version` die gelesene und mit `current_version` die neueste Fassung.

### Browser-Routen für Dokumente

Alle verlangen eine Sitzung.

- `GET /api/concepts` (`?all=1` nur Betreiber), `POST /api/concepts`, `GET|PUT|DELETE /api/concepts/{id}`, `GET /api/concepts/{id}/versions/{version}`
- `PUT /api/concepts/{id}/files?name=…` (Rohdaten), `GET|DELETE /api/concepts/{id}/files/{fileId}`
  - Liste: `{concepts: [{concept_id, title, version, world_id, account_id, owner_name, updated_at}]}`. Einzelnes Konzept, Anlegen (201) und Ändern: `{concept: {…, body, current_version, versions, files}}`. Alte Fassung: `{version: {version, title, body, note, source, created_at}}`. Datei-Upload: 201 `{file: {file_id, name, mime, bytes, origin, license, created_at}}`. Löschen: 204.
  - Anlegen und Ändern senden `title`, `body`, `note?`, `world_id?` (leer oder `null` löst die Verknüpfung, ohne Angabe bleibt sie), Ändern zusätzlich `expected_version`.
  - Fehler: 404 fremd oder unbekannt, 403 Betreiber will ändern, 409 veraltete Version oder Stückzahl erreicht, 413 Datei oder Kontingent zu groß, 422 ungültige Eingabe.
- `GET /api/guides`, `GET /api/guides/{slug}`
- `PUT /api/admin/guides/{slug}`, `DELETE /api/admin/guides/{slug}` (archivieren), `GET /api/admin/guide-proposals`, `POST /api/admin/guide-proposals/{id}/decision` mit `{decision: approve|reject, reason?}`
  - Liste: `{guides: [{slug, title, summary, version, updated_at}]}`. Lesen und Speichern: `{guide: {slug, title, summary, body, version, current_version, updated_at, versions: [{version, title, note, source, account_id, created_at}]}}`, für Betreiber je Version zusätzlich `author_name` und `approved_by_name` (null bei direkter Änderung). Archivieren: 204.
  - Speichern sendet `title`, `summary`, `body`, `note?`, `expected_version` (0 = neu oder archiviert).
  - Vorschläge, nur offene: `{proposals: [{proposal_id, slug, title, summary, body, base_version, current_version, note, account_id, author_name, created_at}]}`. Entscheidung: `{proposal: {proposal_id, slug, status, version}}`, `version` ist bei Ablehnung null.
  - Fehler: 404 unbekannt oder kein Betreiber, 409 veraltete Version oder schon entschieden, 422 ungültige Eingabe.

## Finale Abnahmekriterien

- [x] Nach der Anmeldung landet jeder Nutzer direkt in der Galaxie. Eine Profilauswahl gibt es nirgends mehr.
- [x] Der Betreiber legt in der Oberfläche einen Nutzer mit Name und Passwort an, ohne E-Mail. Dieser meldet sich sofort damit an.
- [x] Der Betreiber ändert Name und Bild, setzt ein Passwort neu, sperrt, entsperrt und löscht. Ein gesperrter Nutzer ist auf allen Geräten und in allen verbundenen Apps sofort draußen.
- [x] Jeder Nutzer ändert Anzeigename, Bild, E-Mail und Passwort selbst. Ein eigenes Foto wird hochgeladen und zugeschnitten.
- [x] Ein normaler Nutzer sieht die Seite „Nutzer“ nicht und erhält auf deren Adressen 404.
- [x] Der Betreiber sieht in der Galaxie ohne Freigabe jede veröffentlichte Welt, erkennt fremde private als solche und kann sie spielen. Für normale Nutzer ändert sich nichts.
- [x] Saschas bestehender Nutzer behält Spielstand, Bild, Welten und verbundene Apps.
- [x] Ein Agent legt per MCP ohne Welt ein Konzept mit Bild an und ändert es; der Nutzer liest und bearbeitet es im Browser, frühere Fassungen bleiben abrufbar.
- [x] Ein anderer Nutzer erfährt nicht, dass das Konzept existiert. Der Betreiber liest es und kann es nicht ändern.
- [x] Ein neuer Agent wird beim Verbinden auf die Leitfäden hingewiesen und liest sie ohne weiteres Recht als `content:read`.
- [x] Ein Regelvorschlag wirkt erst nach Freigabe im Browser; der Verlauf nennt, wer vorgeschlagen und wer freigegeben hat.

## Unsicherste Stellen

- 🟡 **Nutzer mit mehreren Profilen.** Nur ein Profil bleibt sichtbar. Auf dem Screenshot vom 22.12.2026 hat Saschas Konto genau eines, weitere Konten sind ungeprüft. Phase 7 zählt vor dem Deploy und fragt nach, statt etwas zu löschen.
- 🟡 **Fehlendes Profilbild auf dem Server.** Ursache ungeklärt: kein Bild am Profil oder Bilder nicht hochgeladen. Phase 7 prüft beides.
- 🟡 **Gemeinsames Tablet.** Wer wechselt, muss sich ab- und anmelden. Die Sitzung hält 30 Tage.
- 🟡 **Dateien aus claude.ai und ChatGPT.** Über MCP gehen dort voraussichtlich nur kleine Dateien bis 256 KiB; größere lädt man im Browser hoch. Phase 7 prüft es.
- 🟡 **Ob Clients den Hinweis auf die Leitfäden zeigen,** ist nicht belegt. Phase 7 prüft es mit einem neuen Chat ohne weitere Vorgabe.
- 🟡 **Verbundene Apps müssen für die neuen Rechte neu angelegt werden.** Die persönlichen Aufgaben fügen später noch einmal Rechte hinzu.

## Von mir gesetzt

- Anmelden mit Anmeldename oder E-Mail, E-Mail ist freiwillig. Kinder brauchen keine Adresse.
- Kein Mailversand, kein „Passwort vergessen“. Der Betreiber setzt ein neues Passwort.
- Passwort mindestens 8 Zeichen wie bisher. Nach 10 Fehlversuchen je Name und Anschluss 15 Minuten Pause.
- Der Anmeldename ist nur durch den Betreiber änderbar, weil Teilen von Welten ihn verwendet.
- Betreiber können sich selbst und andere Betreiber weder sperren noch löschen.
- Eigene Profilbilder sehen nur der Nutzer selbst und der Betreiber.
- „Alles sehen“ heißt: veröffentlichte Welten aller Nutzer ansehen und spielen, auch gesperrte. Unveröffentlichte Entwürfe sind nicht enthalten. Sollen sie dazu, braucht es eine eigene Leseansicht.
- Zu den vier vorhandenen Bildern kommen acht neutrale dazu.
- Auch Sascha ändert Leitfäden per Agent nur als Vorschlag; direkt geht es im Browser. So kann kein eingeschleuster Text eine Regel setzen.
- Agenten löschen weder Konzepte noch Dateien; frühere Fassungen stellt man durch erneutes Speichern her.
- Konzepte und ihre Dateien verschwinden mit dem Nutzer. Der Regelverlauf behält den Anmeldenamen.
- Namen im Regelverlauf sieht im Browser nur der Betreiber, Agenten bekommen Kontonummern.
- Die Quellenliste für Assets zieht als Leitfaden um; die Datei im Repo verweist nur noch darauf.
- Die weltübergreifende Asset-Bibliothek bleibt [geparkt](../../../planning/2026-12-23_asset-bibliothek.md).

## Erwogene Alternative

`player_profiles` auflösen und alles an `users` hängen. Das Modell wäre sauberer, aber jeder Spielstand, jede Statistik und jede offline wartende Änderung müsste umgeschrieben werden. Der Nutzen für Spieler ist null.

## Summary

Ein Nutzer ist ein Spieler: keine Profilauswahl, Konten verwaltet der Betreiber in der Oberfläche, jeder pflegt sein Profil selbst. Spielkonzepte und gemeinsame Leitfäden gibt es per MCP und im Browser. Alles läuft auf questoria.info, alle finalen Kriterien sind dort mit Probekonten belegt ([Report-Back Phase 7](phase-7-betrieb.md#report-back)).

## Files touched

`backend/src/` (Auth, Konten, `Documents/`, `Mcp/DocumentTools.php`, Migrationen 039–041), `frontend/src/app/` (`features/users/`, `features/concepts/`, `features/guides/`, Profil, Galaxie), `frontend/public/.htaccess`, Doku unter `docs/` samt ADR-048.

## Commits

`65df1e2`, `bb94c24`, `d0eadbc`, `f4a9202`, `919a74c`, `52b14a3`, `a524817`, `89c01f5`, `23f6a90` und die Plan-Commits dazwischen.

## Deviations from plan

Ein zweiter Deploy am selben Tag, um die auf dem Server gefundenen Fehler zu beheben. Die Probewelt ließ sich nicht über die Oberfläche entfernen und wurde per SQL gelöscht.

## Follow-ups

- Kamera am echten Handy: eigenes Foto aufnehmen, zuschneiden, speichern.
- ChatGPT-Connector neu anlegen und Claude Code neu anmelden, damit Konzepte und Regelvorschläge verfügbar sind.
- ChatGPT und claude.ai: Hinweis auf die Leitfäden und Größe übertragbarer Dateien prüfen.
- Welten lassen sich in der Oberfläche nicht löschen, ein Konto mit Welt deshalb auch nicht.
