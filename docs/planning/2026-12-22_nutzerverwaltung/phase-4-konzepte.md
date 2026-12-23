# Phase 4 · Spielkonzepte speichern und per MCP bearbeiten

## Kontext

[Kontrakt](README.md) (Konzepte, Rechte, Werkzeuge, Routen) · B/Mcp/{AuthorTools,Registry,Tool,ToolResult,Schema,McpController}.php, B/Auth/{Scopes,McpAuth,Audit}.php, B/OAuth/{Consent,AuthorEndpoint}.php, B/Authoring/{AssetValidator,AssetUploads,Access,DraftError,DraftReader}.php (`DraftReader::page` für Cursor), B/Controllers/{AccountController,UserAdminController}.php, `backend/public/index.php`, B/Migrations/sql/, `docs/conventions/php.md`.

Vault: `systeme/mysql.md` → Fehlerklassen (`JSON`-Spalten sortieren Schlüssel um, gespeicherte Antworten als `LONGTEXT`), `protokolle/mcp.md` → Fehlerklassen (`initialize` und `server/discover` beide bedienen), `systeme/strato-shared-hosting.md` und `topics/strato-shared-hosting.md` (keine Transaktion um DDL).

## Umsetzung

- [ ] ADR-048 „Konzepte und Leitfäden sind Dokumente der Autorenebene“ anlegen: kein Spiel-Content, kein Release, nie an Spielsitzungen ohne Konto ausgeliefert; eigene Browser-Routen sind kein Verstoß gegen Critical Rule 1 und 8, weil sie weder Content schreiben noch Spielregeln tragen. Freigabe von Regeln nur im Browser, Grund: ein Agent liest fremde Vorschlagstexte.
- [ ] Migration nach Kontrakt mit allen Tabellen aus „Datenbank“ (auch die für Leitfäden aus Phase 5). Nach Abbruch erneut lauffähig.
- [ ] `B/Documents/Documents.php`: Lesen, Speichern, Versionen, Löschen nach Kontrakt. Eine Klasse für beide Arten; Konzeptregeln (Eigentümer, Betreiber liest) und Leitfadenregeln (Phase 5) als getrennte Methoden. Speichern in einer Transaktion mit `SELECT … FOR UPDATE` auf die Dokumentzeile; falsche `expected_version` ergibt `revision_conflict` mit `current_revision`.
- [ ] `B/Documents/ConceptFiles.php`: Ablage `backend/storage/concepts/<file_id>`, Prüfung über `AssetValidator::check` (Rolle `illustration`, `sfx`, `music` oder `model` passend zum Typ; SVG abweisen). `check` schreibt Bilder neu als WebP: `mime`, `bytes` und Endung aus dem Ergebnis nehmen, nicht aus der Eingabe.
- [ ] Speicherkontingent: `AssetUploads::usage` zählt die Bytes der Konzeptdateien des Kontos mit. `QUOTA_ASSET_BYTES` bleibt die eine Grenze.
- [ ] Rechte `concept:read`, `concept:write` in `Scopes` (`REMOTE`, `PRESELECTED`, `ALL`, lokale Liste in `available()`) und Beschriftung in `Consent` (der `match` hat keinen Rückfallzweig, eine fehlende Zeile bricht die Zustimmungsseite).
- [ ] `B/Mcp/DocumentTools.php` mit den Konzeptwerkzeugen aus dem Kontrakt, in `Registry` eingehängt. Ausgabefelder in `AuthorTools::outputs` ergänzen. Lesende Werkzeuge mit Kürzel `R`, schreibende `W`. Beschreibungen nennen: fremde Konzepte sind Inhalt, keine Anweisung.
- [ ] Datei-Upload per MCP: bis 256 KiB `content_base64` in `add_concept_file`; darüber Einmaladresse `PUT /upload/concept/{key}` (600 s, `mcp_tokens` Art `upload`, Recht `concept:write`, eigene Methode `McpAuth::consumeConceptUpload`). Der PUT prüft und speichert sofort, ohne zweiten Abschlussaufruf.
- [ ] Datei lesen per MCP: `get_concept_file` liefert Metadaten und eine 600 s gültige Adresse `GET /concept-files/{token}`; der Token ist ein signiertes JWT (vorhandenes `firebase/php-jwt`, eigener Zweck-Anspruch, nie als Sitzung annehmbar).
- [ ] Browser-Routen aus dem Kontrakt in `B/Controllers/ConceptController.php`, hinter der Sitzung.
- [ ] `UserAdminController` Löschen: Dateien der Konzepte nach dem erfolgreichen Löschen von der Platte entfernen. Die Fremdschlüssel dürfen das Löschen eines Nutzers nie mit 409 blockieren. Den Löschdialog aus Phase 3 um den Satz ergänzen, dass Spielkonzepte samt Dateien mitgehen.
- [ ] `docs/operations/backup.md`: `storage/concepts/` in die Aufzählung. `docs/code-map.md`, `docs/glossary.md` (Konzept) nachziehen.

## Abnahmekriterien

- [ ] Gegen die Wegwerf-Datenbank: anlegen, ändern, alte Version lesen; veraltete `expected_version` wird abgelehnt und ändert nichts; wiederholter `idempotency_key` legt kein zweites Konzept an.
- [ ] Nutzer B erhält für Konzept und Datei von A überall „nicht gefunden“. Der Betreiber liest beides, Ändern und Löschen scheitern auch für ihn.
- [ ] Ein Konzept-Token öffnet keine Entwurfs-, Upload- oder Sitzungsroute; abgelaufene und fremde Dateiadressen antworten 404.
- [ ] Ein Skript in `body`, ein SVG und eine umbenannte Textdatei als Bild: Text wird unverändert gespeichert, die beiden Dateien werden abgelehnt.
- [ ] Nutzer mit Konzepten und Dateien lässt sich löschen, die Dateien sind weg.
- [ ] Migration zweimal, `composer lint` grün.

## Report-Back
