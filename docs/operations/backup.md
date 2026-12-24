# Sichern und wiederherstellen

Strato hat keine Kommandozeile. Deshalb kommt die Datenbank über einen tokengeschützten Endpunkt (`GET /api/backup/db`) und `backend/storage/` per WinSCP. Beides holt `deploy.cmd backup` in einem Lauf.

## Einrichtung (einmalig)

In `deploy.env` (nie im Git, Vorlage `deploy.env.example`):

| Wert | Bedeutung |
|---|---|
| `BACKUP_TOKEN` | Lange Zufallsfolge, eigenständig. `deploy.cmd backend` schreibt sie nach `backend/.env` auf dem Server. Ohne passenden Kopf `X-Backup-Token` antwortet der Endpunkt mit 404, auch wenn der Wert fehlt. |
| `BACKUP_DIR` | Lokaler Zielordner, Vorgabe `%USERPROFILE%\Questoria-Backups`. Nur für das Ziel `backup` nötig, er geht nie auf den Server und gehört in kein Repository. |

Der Endpunkt gehört zum Backend. Nach dem ersten Eintragen von `BACKUP_TOKEN` einmal `deploy.cmd backend` ausführen.

## Sichern

`deploy.cmd backup` (Doppelklick oder `cmd /c ".\deploy.cmd backup < NUL"`). Ergebnis unter `BACKUP_DIR\JJJJ-MM-TT_hhmm\`:

- `db.sql.gz`: alle Tabellen mit `DROP TABLE IF EXISTS`, `CREATE TABLE` und `INSERT` in Blöcken zu 500 Zeilen, aus einer einzigen Momentaufnahme. Das Skript prüft den Abzug sofort (vollständiges gzip, Ende-Zeichen am Schluss) und nennt Tabellenzahl, Größe und SHA256.
- `storage/`: Kopie von `backend/storage/` (Entwürfe, Quarantäne, Pakete, Releases, Builds, hochgeladene Profilbilder, Dateien der Spielkonzepte unter `concepts/`).

Der Abzug enthält nur, was die Datenbank selbst speichert: Passwort-Hashes und Token-Hashes, keine Klartext-Geheimnisse. Er ist trotzdem personenbezogen (Benutzernamen, Mail-Adressen, Spielstände) und bleibt außerhalb des Repositorys.

**Wann sichern:** vor jedem Deploy, der eine Migration mitbringt (`AUTO_MIGRATE` wendet sie beim ersten API-Aufruf an). Außerdem vor jedem größeren Veröffentlichen oder Zurückrollen.

## Wiederherstellen lokal (Probe)

Prüft eine Sicherung, ohne den Server anzufassen. Lokale MySQL 8.4 muss laufen.

```powershell
$env:RESTORE_DB_PASS = '<Passwort des lokalen MySQL-Nutzers>'
powershell -NoProfile -ExecutionPolicy Bypass -File tools\backup\restore-probe.ps1 -BackupDir "$env:USERPROFILE\Questoria-Backups\<Ordner>" -Port <Port>
```

`restore-probe.ps1` legt die Datenbank `questoria_restore_probe` frisch an (eine vorhandene wird verworfen), spielt `db.sql.gz` ein und ruft `tools/backup/check-restore.php` auf. Das nennt die Zeilen je Tabelle, Welten mit Owner und Grants, und vergleicht jede Release-Datei in `storage/` mit dem Hash im Manifest (und dem Asset-Datensatz). Es läuft nur gegen Loopback und endet bei jeder Abweichung mit Code 1.

## Wiederherstellen auf dem Server

1. Datenbank: in phpMyAdmin im Strato-Kundenmenü die Zieldatenbank wählen und `db.sql.gz` über „Importieren“ einspielen. Der Abzug löscht und legt jede Tabelle neu an. Ist die Datei zu groß für den Import, vorher lokal entpacken und in Stücken einspielen.
2. Dateien: den Ordner `storage/` der Sicherung per WinSCP nach `<REMOTE_BACKEND_PATH>storage/` hochladen (Ziel überschreiben).
3. `deploy.cmd backend` danach nur ausführen, wenn der Codestand zum Abzug passt: Migrationen, die der Abzug nicht kennt, würden beim ersten Aufruf erneut angewendet.
4. Probe: `https://questoria.info/api/health` (`db_connected: true`), Anmeldung, eine Welt öffnen.

## Grenzen

- Der Abzug ist logisch (SQL-Text), keine Datei-Kopie der Datenbank. Sehr große Medientabellen gibt es nicht, Medien liegen im Dateisystem.
- Bricht der Server mitten im Abzug ab, ist der Statuscode schon 200. Das Skript erkennt es am fehlenden Ende-Zeichen und meldet den Abzug als unbrauchbar.
- Zwischen Datenbank-Abzug und Datei-Abzug liegen Sekunden. Wer in dieser Zeit eine Datei hochlädt, kann Datei ohne Datensatz oder umgekehrt sichern. Die Restore-Probe zeigt jede solche Abweichung.
