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
- [x] Deploy backend, `deploy.cmd backup` ausführen, Wiederherstellung lokal prüfen wie in den Akzeptanzkriterien. Ergebnis mit Größen und Hash-Vergleich im Report-Back.
- [x] Phasenstand in README und `STATE.md`.

## Report-Back

**Stand 17.12.2026, Phase abgeschlossen.** Endpunkt, `deploy.cmd backup`, Doku und Restore-Werkzeug sind gebaut (`0ed74eb`, die Nachricht nennt nur die `.env`-Vorlage, der Commit enthält alles), auf questoria.info deployt und mit echten Sicherungen belegt.

**Ablauf auf dem Server:** Zweistufig, wie freigegeben. Backend mit `AUTO_MIGRATE=false` deployt, Sicherung gezogen, dann `AUTO_MIGRATE=true` erneut deployt und ein zweites Mal gesichert. Ohne Token antwortet der Endpunkt auf dem Server mit 404.

**Größen:** Sicherung 1342 (vor dem zweiten Deploy) und 1344 (danach), je `db.sql.gz` 4.140 Bytes mit 20 Tabellen, `storage/` 1 Datei mit 89 Bytes (`storage/probe/c333a3fa…`). SHA256 von 1344: `9ada9813c414b39cfa237b9f255ad347b62488ed262af388e9e2224d19172a14`. Die Probe-Datei hat den Hash, der ihr Dateiname ist.

**Restore-Probe (beide Sicherungen):** lokal in `questoria_restore_probe` (MySQL 8.4.9 im Scratchpad) ohne Fehler eingespielt. 26 Einträge in `schema_migrations` (die M1-Migrationen waren auf dem Server also schon angewendet, einen Stand vor M1 gab es nicht mehr), 1 Benutzer, 1 Profil, 2 Spielstände, 8 Erfolge, 2 Statistikzeilen. Produktiv gibt es noch keine Welt, kein Release und keinen Grant; die Welt aus Phase 2 existiert nicht.

**Deshalb synthetische Probe für Welt, Release, Grant, Owner und Manifest:** lokale Quell-Datenbank mit 20 Tabellen und 1200 Zeilen in `world_objects`, Binärspalten, JSON, Umlauten, Emoji, Anführungszeichen und Backslash, Sicherung über den echten Endpunkt (404 ohne und mit falschem Token), Restore in die Probe-Datenbank. `CHECKSUM TABLE` in allen 20 Tabellen identisch zur Quelle. `check-restore.php` bestätigt Welt, Owner, Grant, Release und die Release-Dateien gegen das Manifest; eine veränderte Datei endet mit Code 1, ein abgeschnittener Abzug wird von `verify-backup.ps1` abgewiesen. Sobald Phase 2 eine Welt auf dem Server hat, einmal `deploy.cmd backup` und `restore-probe.ps1` wiederholen.

**Funde:**
- Die erste Fassung des Dumps hätte Spalten mit `DEFAULT_GENERATED` (etwa `created_at`) übersprungen; vor dem Commit behoben.
- `BACKUP_DIR=%USERPROFILE%\...` wurde in `deploy.cmd` nicht aufgelöst, der Abzug landete in einem Ordner `%USERPROFILE%` im Repository und WinSCP fand den Zielordner nicht. Behoben (`ExpandEnvironmentVariables`), der Fehllauf-Abzug liegt unter `Questoria-Backups\2026-12-17_1342-vor-m1-unvollstaendig`.
- Der Commit `0ed74eb` trägt eine zu schmale Nachricht, weil ein abgebrochener Commit-Lauf den Index gefüllt ließ; nicht umgeschrieben, weil bereits gepusht.

🟡 Nicht belegt: Verhalten bei großen Tabellen (Strato-Laufzeitgrenze), weil der Abzug heute nur 4 KB groß ist. `deploy.env` enthält jetzt `BACKUP_TOKEN` und `BACKUP_DIR`.
