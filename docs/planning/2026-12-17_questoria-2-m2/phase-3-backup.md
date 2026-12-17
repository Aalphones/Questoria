# Phase 3 – Sichern und wiederherstellen

## Kontext

[Kontrakt](README.md) · `deploy.cmd` (Aufbau, WinSCP-Sitzung `:writeSession`, Zielauswahl), `deploy.env.example`, `backend/src/Controllers/MigrateController.php` (Muster für einen tokengeschützten Betriebsendpunkt mit 404 ohne Token), `backend/public/index.php`, `backend/src/Database/Connection.php`. Masterplan § 5.6 (Backup/Restore inklusive Rechte, Owner-Zuordnung und Manifeste testen).

Strato hat keine Kommandozeile. Deshalb kommt der Datenbank-Abzug über einen tokengeschützten Endpunkt und die Dateien per WinSCP.

## Akzeptanzkriterien

- `deploy.cmd backup` legt unter `BACKUP_DIR\<JJJJ-MM-TT_hhmm>\` einen gzip-SQL-Abzug aller Tabellen und eine Kopie von `backend/storage/` ab. Ohne gültigen `X-Backup-Token` antwortet der Endpunkt mit 404.
- Wiederherstellung lokal in eine frische Datenbank `questoria_restore_probe` plus kopiertem `storage/`: Welt, Releases, Grants, Owner und Manifeste stimmen. Die Welt aus Phase 2 ist lokal spielbar, die Hashes der Release-Dateien stimmen mit den Manifesten.
- Der Abzug enthält keine Klartext-Geheimnisse außer dem, was die Datenbank selbst speichert (Passwort-Hashes, Token-Hashes). Er landet nie im Repository.

## Umsetzung

- [x] `backend/src/Controllers/BackupController.php` (Dump-Logik in `Services/DatabaseDump.php`): `GET /api/backup/db` mit Kopf `X-Backup-Token` gegen `BACKUP_TOKEN` (`hash_equals`, sonst 404 wie `MigrateController`). Streamt `Content-Type: application/gzip`: für jede Tabelle aus `SHOW TABLES` `SHOW CREATE TABLE` und `INSERT`-Zeilen in Blöcken zu 500 Zeilen, Werte über `PDO::quote`, Binärspalten als `0x…`. Am Anfang `SET FOREIGN_KEY_CHECKS=0`, am Ende `=1`. Ungepuffert lesen (`PDO::MYSQL_ATTR_USE_BUFFERED_QUERY = false`) und über `deflate_init`/`deflate_add` schreiben, damit große Tabellen nicht im Speicher liegen. Route in die Liste der sitzungsfreien Routen in `backend/public/index.php` aufnehmen.
- [x] `deploy.cmd backup`: neues Ziel. Liest `BACKUP_DIR` (Pflicht für dieses Ziel, Vorgabe in `deploy.env.example`: `%USERPROFILE%\Questoria-Backups`) und `BACKUP_TOKEN`. Ruft `curl.exe -f -H "X-Backup-Token: …" -o "<ordner>\db.sql.gz" "!PUBLIC_BASE_URL!/api/backup/db"` auf, danach WinSCP `synchronize local "<ordner>\storage" "!REMOTE_BACKEND_PATH!storage"`. Fortschritt als `[n/2]`-Zeilen. Fehler bricht mit Klartext ab. `BACKUP_TOKEN` wird im Ziel `backend` nach `backend/.env` geschrieben.
- [x] `docs/operations/backup.md` (neu): Sichern, Wiederherstellen lokal und auf dem Server (Abzug in phpMyAdmin importieren, `storage/` per WinSCP hochladen), wann sichern (vor jedem Deploy mit Migration). Verweis in `backend/README.md` und im Doc-Index von `AGENTS.md`.
- [ ] Deploy backend, `deploy.cmd backup` ausführen, Wiederherstellung lokal prüfen wie in den Akzeptanzkriterien. Ergebnis mit Größen und Hash-Vergleich im Report-Back.
- [ ] Phasenstand in README und `STATE.md`.

## Report-Back

**Stand 17.12.2026 (Zwischenstand, Phase offen).** Code, Skript, Doku und Restore-Werkzeug sind fertig und committet (`0ed74eb`, die Nachricht nennt nur die `.env`-Vorlage, der Commit enthält alles). Es fehlt der Lauf gegen questoria.info: Der Deploy auf den Produktivserver wurde von der automatischen Prüfung abgelehnt und ist nicht erfolgt. `BACKUP_TOKEN` und `BACKUP_DIR` stehen in `deploy.env`.

Lokal belegt (MySQL 8.4.9 im Scratchpad, PHP-Entwicklungsserver, echter Endpunkt):

- Ohne und mit falschem Token antwortet `GET /api/backup/db` mit 404, mit Token 200 `application/gzip`.
- Abzug aller 20 Tabellen (26 Migrationen, 1200 Zeilen in `world_objects` über mehrere INSERT-Blöcke, Binärspalten `sha256` und `request_hash`, JSON, Umlaute, Emoji, Anführungszeichen und Backslash in Werten) in `questoria_restore_probe` eingespielt. `CHECKSUM TABLE` ist in allen 20 Tabellen identisch zur Quelle.
- `check-restore.php`: Welt, Release, Grant, Owner und Manifest stimmen, zwei Release-Dateien gegen Manifest geprüft. Eine veränderte Datei wird mit Code 1 gemeldet, ein abgeschnittener Abzug von `verify-backup.ps1` ebenfalls.
- Fund beim Test: Die erste Fassung hätte Spalten mit `DEFAULT_GENERATED` (zum Beispiel `created_at DEFAULT CURRENT_TIMESTAMP`) übersprungen; behoben, bevor sie committet wurde.
- Noch ungeprüft: Strato-Verhalten (Streaming/Pufferung, Laufzeitgrenze, `deflate_init` auf dem Server), der Lauf von `deploy.cmd backup` selbst (WinSCP, curl) und die Größen eines echten Abzugs.

🔴 Beim ersten Deploy bringt das Backend alle M1-Migrationen (012–026) auf die Produktivdatenbank, weil M1 nie deployt wurde. Der Plan verlangt davor eine Sicherung. Vorschlag: einmal mit `AUTO_MIGRATE=false` deployen, `deploy.cmd backup` ziehen (Stand vor M1), dann `AUTO_MIGRATE=true` und erneut deployen, danach ein zweites Backup für die Restore-Probe.
