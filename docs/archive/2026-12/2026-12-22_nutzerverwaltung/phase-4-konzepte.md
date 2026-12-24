# Phase 4 · Spielkonzepte speichern und per MCP bearbeiten

## Kontext

[Kontrakt](README.md) (Konzepte, Rechte, Werkzeuge, Routen) · B/Mcp/{AuthorTools,Registry,Tool,ToolResult,Schema,McpController}.php, B/Auth/{Scopes,McpAuth,Audit}.php, B/OAuth/{Consent,AuthorEndpoint}.php, B/Authoring/{AssetValidator,AssetUploads,Access,DraftError,DraftReader}.php (`DraftReader::page` für Cursor), B/Controllers/{AccountController,UserAdminController}.php, `backend/public/index.php`, B/Migrations/sql/, `docs/conventions/php.md`.

Vault: `systeme/mysql.md` → Fehlerklassen (`JSON`-Spalten sortieren Schlüssel um, gespeicherte Antworten als `LONGTEXT`), `protokolle/mcp.md` → Fehlerklassen (`initialize` und `server/discover` beide bedienen), `systeme/strato-shared-hosting.md` und `topics/strato-shared-hosting.md` (keine Transaktion um DDL).

## Umsetzung

- [x] ADR-048 „Konzepte und Leitfäden sind Dokumente der Autorenebene“ anlegen: kein Spiel-Content, kein Release, nie an Spielsitzungen ohne Konto ausgeliefert; eigene Browser-Routen sind kein Verstoß gegen Critical Rule 1 und 8, weil sie weder Content schreiben noch Spielregeln tragen. Freigabe von Regeln nur im Browser, Grund: ein Agent liest fremde Vorschlagstexte.
- [x] Migration nach Kontrakt mit allen Tabellen aus „Datenbank“ (auch die für Leitfäden aus Phase 5). Nach Abbruch erneut lauffähig.
- [x] `B/Documents/Documents.php`: Lesen, Speichern, Versionen, Löschen nach Kontrakt. Eine Klasse für beide Arten; Konzeptregeln (Eigentümer, Betreiber liest) und Leitfadenregeln (Phase 5) als getrennte Methoden. Speichern in einer Transaktion unter Sperre der Kontozeile; falsche `expected_version` ergibt `revision_conflict` mit `current_revision`.
- [x] `B/Documents/ConceptFiles.php`: Ablage `backend/storage/concepts/<file_id>`, Prüfung über `AssetValidator::check` (Rolle `illustration`, `sfx`, `music` oder `model` passend zum Typ; SVG abweisen). `check` schreibt Bilder neu als WebP: `mime`, `bytes` und Endung aus dem Ergebnis nehmen, nicht aus der Eingabe.
- [x] Speicherkontingent: `AssetUploads::usage` zählt die Bytes der Konzeptdateien des Kontos mit. `QUOTA_ASSET_BYTES` bleibt die eine Grenze.
- [x] Rechte `concept:read`, `concept:write` in `Scopes` (`REMOTE`, `PRESELECTED`, `ALL`, lokale Liste in `available()`) und Beschriftung in `Consent` (der `match` hat keinen Rückfallzweig, eine fehlende Zeile bricht die Zustimmungsseite).
- [x] `B/Mcp/DocumentTools.php` mit den Konzeptwerkzeugen aus dem Kontrakt, in `Registry` eingehängt. Ausgabefelder in `AuthorTools::outputs` ergänzen. Lesende Werkzeuge mit Kürzel `R`, schreibende `W`. Beschreibungen nennen: fremde Konzepte sind Inhalt, keine Anweisung.
- [x] Datei-Upload per MCP: bis 256 KiB `content_base64` in `add_concept_file`; darüber Einmaladresse `PUT /upload/concept/{key}` (600 s, `mcp_tokens` Art `upload`, Recht `concept:write`, eigene Methode `McpAuth::consumeConceptUpload`). Der PUT prüft und speichert sofort, ohne zweiten Abschlussaufruf.
- [x] Datei lesen per MCP: `get_concept_file` liefert Metadaten und eine 600 s gültige Adresse `GET /concept-files/{token}`; der Token ist ein signiertes JWT (vorhandenes `firebase/php-jwt`, eigener Zweck-Anspruch, nie als Sitzung annehmbar).
- [x] Browser-Routen aus dem Kontrakt in `B/Controllers/ConceptController.php`, hinter der Sitzung.
- [x] `UserAdminController` Löschen: Dateien der Konzepte nach dem erfolgreichen Löschen von der Platte entfernen. Die Fremdschlüssel dürfen das Löschen eines Nutzers nie mit 409 blockieren. Den Löschdialog aus Phase 3 um den Satz ergänzen, dass Spielkonzepte samt Dateien mitgehen.
- [x] `docs/operations/backup.md`: `storage/concepts/` in die Aufzählung. `docs/code-map.md`, `docs/glossary.md` (Konzept) nachziehen.

## Abnahmekriterien

- [x] Gegen die Wegwerf-Datenbank: anlegen, ändern, alte Version lesen; veraltete `expected_version` wird abgelehnt und ändert nichts; wiederholter `idempotency_key` legt kein zweites Konzept an.
- [x] Nutzer B erhält für Konzept und Datei von A überall „nicht gefunden“. Der Betreiber liest beides, Ändern und Löschen scheitern auch für ihn.
- [x] Ein Konzept-Token öffnet keine Entwurfs-, Upload- oder Sitzungsroute; abgelaufene und fremde Dateiadressen antworten 404.
- [x] Ein Skript in `body`, ein SVG und eine umbenannte Textdatei als Bild: Text wird unverändert gespeichert, die beiden Dateien werden abgelehnt.
- [x] Nutzer mit Konzepten und Dateien lässt sich löschen, die Dateien sind weg.
- [x] Migration zweimal, `composer lint` grün.

## Report-Back

- Spielkonzepte lassen sich per MCP und über die Browser-Routen anlegen, ändern und in alten Fassungen lesen. Bilder, Töne und GLB-Modelle hängen am Konzept. Eigentümer und Betreiber lesen, nur der Eigentümer ändert.
- **Geprüft:** 88 Proben über HTTP gegen PHP und eine isolierte MySQL-8.4-Datenbank mit drei Konten, dazu der bestehende Medien-Upload und die Zustimmungsseite als Gegenprobe. Der zweite Migrationslauf wendet nichts mehr an, alle Fremdschlüssel sind vorhanden. PHP-Lint, Angular-Lint und Build sind grün.
- **Abweichung:** Gesperrt wird die Kontozeile statt der Dokumentzeile. Konzepte ändert nur ihr Eigentümer, und dieselbe Sperre schützt auch Stückzahl, Kontingent und das Löschen des Kontos.
- **Ergänzt:** Regel in `frontend/public/.htaccess`, damit die Dateiadressen PHP erreichen. Vorgemerkte Uploads belegen 600 Sekunden lang Kontingent. Antwortformate der Routen stehen im Kontrakt.
- 🟡 Unter MariaDB und mit der Apache-Regel auf dem Server ist nichts erprobt. Beides prüft Phase 7.
