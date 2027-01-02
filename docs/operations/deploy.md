# Produktion automatisch per Tag ausrollen

Questoria läuft bei Strato ohne Shell. Der GitHub-Workflow
`.github/workflows/deploy.yml` baut auf einem Windows-Runner und verwendet
denselben WinSCP-Abgleich wie `deploy.cmd`. Normale Pushes auf `master`
führen nur Lint und Build aus, **sie veröffentlichen nichts**.

## Einmalig einrichten

In GitHub unter **Settings → Environments** die Umgebung `production`
anlegen. Unter **Deployment branches and tags** alle Versionstags (Tag-Regel
`*`) erlauben, keine Branch-Regel hinzufügen. Wenn verfügbar, über ein
Tag-Ruleset das Erstellen, Ändern und Löschen der Tags auf den Betreiber beschränken. Für eine
vollautomatische Auslieferung keinen zusätzlichen Reviewer erzwingen.
Die Umgebung und ihre Secrets müssen vom Tarif des Repositories
unterstützt werden; ohne die erforderlichen Secrets bricht der Workflow vor
jedem Upload ab.

Diese fünf **Environment secrets** eintragen, nicht als Variablen oder in
einen Commit:

| Secret | Quelle (bestehende lokale `deploy.env`, nur selbst übertragen) |
|---|---|
| `STRATO_SFTP_HOST` | `SFTP_HOST`, Hostname optional mit Port |
| `STRATO_SFTP_USER` | `SFTP_USER`, ausschließlich nötiges SFTP-Konto |
| `STRATO_SFTP_PASSWORD` | `SFTP_PASSWORD` |
| `STRATO_SFTP_HOSTKEY` | `SFTP_HOSTKEY`, exakter bestätigter WinSCP-Fingerabdruck |
| `STRATO_MIGRATE_TOKEN` | Vorhandener `MIGRATE_TOKEN` der Serverkonfiguration |

Der Fingerabdruck wird in der **bereits vertrauenswürdigen** WinSCP-Verbindung
unter Strg+I (Server- und Protokollinformationen) kopiert. Kein Stern und keine
automatische Annahme eines neuen Schlüssels verwenden. Die Automatik erlaubt nur
SFTP, kein unverschlüsseltes FTP. Werte dürfen keine Zeilenumbrüche oder
doppelten Anführungszeichen enthalten.

Serverziel ist fest `https://questoria.info`, SFTP-Verzeichnisse
`/backend/` und `/public/`, API-Brücke `/public/api/` wie in der Vorlage.
Bestehende Produktion mit `/backend/.env` und dem bereits eingerichteten
Migrations-Token ist Voraussetzung. Bei abweichenden realen Pfaden diese vor
dem ersten Tag bewusst im Workflow und in der CI-Pfadprüfung anpassen.
**Keine komplette deploy.env, keine DB-Zugangsdaten, JWT-, Setup-, Diagnose-
oder Backup-Tokens in GitHub hinterlegen.** Die vorhandene Server-.env bleibt
bei diesem Upload unberührt. Für Konfigurationsänderungen weiterhin bewusst
den bisherigen lokalen `deploy.cmd backend`-Weg benutzen.

## Einen gewünschten Stand veröffentlichen

Nach grünem Lint/Build den aktuellen `master` mit einem neuen, eindeutigen Tag
wie `v1.0.0` oder `1.0.0` markieren und diesen Tag pushen. Alle Tags sind
Versionstags und lösen die Auslieferung aus, auch Vorabversionen. Der Tag
muss auf einem Commit der `master`-Historie liegen. Neuere Master-Commits
brechen den Build einer bereits markierten Version nicht ab. Der unveränderte
Tag und die Zugehörigkeit zur Master-Historie werden vor dem Upload erneut geprüft.
Tags nicht verschieben oder wiederverwenden. Der nächste Rollout braucht
eine neue Versionsnummer. Ein Tag außerhalb der Master-Historie oder ein
normaler Branch-Push startet keinen Produktionsupload.

## Reihenfolge und Abbruch

1. Node 22 und PHP 8.5 bereitstellen, Frontend linten und bauen, Composer
   linten und anschließend produktive Abhängigkeiten installieren.
2. Die [fest gepinnte WinSCP-Version](https://winscp.net/download/WinSCP-6.7.2-Portable.zip/download)
   per SHA-256 prüfen.
3. Bestehende Server-.env per SFTP-Stat prüfen (nicht herunterladen). Backend,
   Autoren-Schemas und API-Brücke synchronisieren. `storage/`, `logs/`,
   Server-.env, geschützte Inhalte und separate Avatare werden nicht gelöscht.
4. Über `POST /api/migrate` mit dem geschützten Token **sämtliche** SQL-Dateien
   dieses Stands bestätigen. Automatische und explizite Migrationen benutzen
   denselben MySQL-Lock. `GET /api/health` muss Datenbank und PHP 8.5 bestätigen.
5. Frontend hochladen; den kompletten Stand anhand der lokalen Service-Worker-
   Hashliste mit `verify-live.cjs` vergleichen.

Secrets werden ausschließlich im Upload-Schritt als Umgebungsvariablen
bereitgestellt, nicht in Skriptargumenten oder Protokollen ausgegeben.
WinSCP läuft mit festem Host-Schlüssel; seine temporäre Steuerdatei wird nach
jedem Transfer gelöscht. Keine neuen Deployment-Jobs unterbrechen einen bereits
laufenden: die gemeinsame Produktions-Concurrency erlaubt nur einen Lauf.
Nicht parallel manuell ausrollen.

Bei einem Fehler vor dem Frontend-Schritt bleibt das alte Frontend aktiv.
Eine Übertragung beim Shared Hosting ist nicht atomar; ein bereits begonnener
Backend- oder Frontend-Upload kann teilweise erfolgt sein. Der Workflow
meldet Fehler und versucht keinen automatischen Datenbank-Rollback (DDL
ist nicht transaktional). Fehler klären und den Stand vorwärts korrigieren.
Keine automatische Sicherung; wie bisher nur auf Saschas ausdrücklichen
Wunsch per `deploy.cmd backup`. Ein grüner Lauf bestätigt Upload, Migrationen,
Datenbank und den exakten Frontend-Build, nicht die Spielabnahme.

Der lokale `deploy.cmd` mit den bisherigen Zielen all/backend/frontend/
avatars/backup bleibt für manuelle Auslieferung und Änderungen der
Serverkonfiguration verfügbar.
