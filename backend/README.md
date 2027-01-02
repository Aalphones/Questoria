# backend/ — Questoria REST-API und Autoren-MCP

## Geschützte Auslieferung

Der Katalog unter `GET /api/content/themes?scope=all|own|shared|community|operator&q=&cursor=` liefert `installed_themes` mit `world_id`, `release_id`, `galaxy_slot`, `visibility`, `owner_name`, `relation` und `blocked`, sortiert nach festem Galaxie-Platz, je Seite 50 Einträge und `next_cursor`. Der Filter `operator` erfasst gesperrte und fremde private Welten, die nur über das Betreiberrecht im Katalog stehen. `q` sucht bis 60 Zeichen im Titel, der Cursor gilt nur für dasselbe Konto, denselben Filter und dieselbe Suche. Welt, Manifest, Episoden und Events benötigen den Queryparameter `release_id`. Bilder und Ton liegen unter `/content/worlds/{world_id}/{release_id}/{asset_id}`. Auch ältere Releases prüfen das aktuelle Spielrecht. Der Server bestätigt Cachetreffer und Teilabrufe erst nach der Prüfung.

Der Standardlauf von deploy.cmd überträgt Backend und Frontend. Die taggesteuerte [Produktionseinspielung](../docs/operations/deploy.md) verwendet denselben Abgleich, lässt die vorhandene Server-.env unverändert und bestätigt zwischen Backend und Frontend die Migrationen. storage/ bleibt lokal. Vor einer späteren Umstellung muss das Webroot die Regel aus frontend/public/.htaccess mit mod_rewrite und dem API-Segment api verwenden. Alte öffentliche Content-Verzeichnisse separat außer Betrieb nehmen. Profilbilder mit `REMOTE_AVATAR_PATH=/avatars/` neben /backend/ und /public/ einrichten und aus dem Projektstamm in PowerShell separat mit `.\deploy.cmd avatars` übertragen. Nur PNG-Dateien aus data/avatars werden kopiert. Die URL /content/avatars/ bleibt erhalten. Engine-Ansagen kommen mit dem Backend.

## Spielstände ab M3

Zuerst das Backend mit Versionsschutz ausliefern (es nimmt v2 bis v6 an und lehnt unbekannte Fassungen sowie Rückstufungen ab). Erst danach das Frontend mit v6 aktivieren. Der Gesamtlauf `deploy.cmd` lädt das Backend vor dem Frontend hoch. Vorhandene Stände wechseln beim Speichern einzeln, ohne Stadtursprünge, Gebäude, Straßen oder Land zu verändern. Es gibt keine Tabellenmigration. Bei 422 mit `update_required` die App aktualisieren. Tabs mit lokalen Konflikten aus dem alten Frontend geöffnet lassen und dort neu laden, dann übernimmt das Journal sie. Nach dem ersten v6-Schreibvorgang muss der Versionsschutz auch bei einem Frontend-Rückweg aktiv bleiben. Ältere Clients dürfen diese Stände nicht bearbeiten. Ein vollständiger Rückweg braucht einen kompatiblen Programmstand und eine passende Sicherung. Siehe [ADR-034](../docs/decisions/034-spielstand-und-konflikte.md).

## Lokale Entwicklervorschau

Nur im separaten Entwicklungskatalog questoria_m1_local mit gleichnamigem Datenbanknutzer, 127.0.0.1 auf Port 3306, lokalem MCP_ISSUER, APP_ENV=local und Migration 028 arbeiten. Vor dem Umstieg lokale Schreibzugriffe stoppen und die Datenbank sichern. Version 2 nutzt ausschließlich savegames_v2. Version 1 bleibt in savegames inaktiv. Rückkehr nur mit passender Sicherung und zugehörigem Programmstand. Die Vorschau verwendet die Release-Tabellen dieser Datenbank und liest ältere lokale Pakete und Releases weiterhin aus `backend/storage/preview/`. Die CLI prüft das Passwort des lokalen Kontos a oder b aus QUESTORIA_LOCAL_A bzw. QUESTORIA_LOCAL_B. Zugangsdaten nur im Prozess bereitstellen. MCP bietet lokal den Export über export_draft(draft_id, revision, hash) mit content:read und preview:read an.

Für die Spielvorschau im Backend-Ordner in PowerShell `.\serve.cmd` starten. In einem zweiten PowerShell-Fenster im Frontend-Ordner `npm.cmd start -- --configuration preview` ausführen und sich mit dem lokalen Spieleraccount anmelden. Der lokale Router akzeptiert zusätzlich das Präfix `/preview`. Beide Routen prüfen dieselben Spielrechte. `PLAYER_PREVIEW` ist entfallen.

PowerShell im Backend-Ordner mit der Entwurfsantwort in `$draft`. Für die erste Aktivierung ist `$basis` gleich `'none'`, danach die aktive Release-ID aus der vorherigen Importantwort. Für Folgeänderungen mit begin_draft auf dieser Basis starten.

```powershell
$v = php -d variables_order=EGPCS bin/authoring.php validate a $draft.draft_id $draft.revision full | ConvertFrom-Json
if ($LASTEXITCODE -ne 0) { throw 'Vollprüfung fehlgeschlagen' }
$paket = php -d variables_order=EGPCS bin/authoring.php export a $draft.draft_id $draft.revision $v.hash | ConvertFrom-Json
if ($LASTEXITCODE -ne 0) { throw 'Export fehlgeschlagen' }
$aktiv = php -d variables_order=EGPCS bin/authoring.php preview-import a $paket.package_id $basis | ConvertFrom-Json
if ($LASTEXITCODE -ne 0) { throw 'Import fehlgeschlagen' }
```

Die Paket-ID jedes Imports aufbewahren. Zum Rücksetzen die Paket-ID des früheren Imports in `$alt` einsetzen und `php -d variables_order=EGPCS bin/authoring.php preview-reset a $alt $aktiv.release_id` aufrufen. Das Ziel muss bereits importiert sein. Der Wechsel prüft den aktuellen Zeiger unter Sperre. Alle Release-Dateien und Paketmanifeste bleiben erhalten.

Für das lokale Spiel die Angular-Konfiguration `preview` verwenden. Der mitgelieferte Vorschau-Proxy erwartet das PHP-Backend auf Port 8000. Bei gemeinsamem Backend für OAuth und Spiel müssen der lokale `MCP_ISSUER` und die MCP-Verbindung denselben Ursprung verwenden. Der Vorschaukatalog zeigt den frisch importierten Stand. Die Etappenkarte öffnet neue Gebiete nach Abschluss der vorherigen Etappe, die Ortskarte öffnet die nächste Mission nach dem vorigen Missionsabschluss.

Zur Bereinigung lokale Importe und Exporte anhalten. Unter `storage/pending/` liegen dann nur abgebrochene Arbeiten. Nach einem Abbruch zwischen Umbenennen und Commit unter packages und releases nur eindeutig verwaiste Ordner nach Abgleich mit preview_packages.package_id bzw. world_releases.release_id entfernen. Bei fehlender Datenbankverbindung nichts löschen.

## Überblick

PHP 8.2, kein Framework. Wegfindung, Anmelde-Token, Konfiguration, Protokoll und
Eingabeprüfung kommen aus fünf kleinen Bibliotheken; Konventionen und Ziel-Layout
stehen in [docs/conventions/php.md](../docs/conventions/php.md).

## Wo das hier läuft

**Auf dem Server, nicht auf deinem Rechner:** <https://questoria.info/api/health>.
Gebaut wird lokal, betrieben wird auf dem Shared-Hosting-Paket — der Server hat
keinen Kommandozeilenzugang, dort lässt sich nichts installieren und nichts
starten. Begründung: [ADR-002](../docs/decisions/002-php-stack-und-betrieb.md).

Der Programmcode liegt dabei **neben** dem ausgelieferten Bereich; im Webbereich
steht nur die Brücke aus `api-bridge/`
([ADR-003](../docs/decisions/003-backend-ausserhalb-des-webbereichs.md)).

Das Frontend wird lokal entwickelt und spricht gegen die API auf dem Server —
`frontend/proxy.conf.json` leitet `/api` beim Entwickeln dorthin weiter.

## Örtlich starten (zum Ausprobieren)

Mit dem portablen PHP aus `develop/.tools`:

```
composer install
copy .env.example .env
php -d variables_order=EGPCS -S localhost:8000 -t public dev-router.php
```

Dann `http://localhost:8000/api/health` aufrufen. Erwartet:

```json
{"status":"ok","php_version":"8.5.9","db_connected":false}
```

`db_connected: false` ist bei einem reinen Start ohne lokale Datenbank möglich. Für die MCP-Probe und den Serverbetrieb muss die jeweilige Datenbank erreichbar sein.

## Remote-Zugang und verbundene Apps

Der Gesamtdeploy überträgt Backend, Brücke, Rewrite-Regeln, Schemakatalog und Kontoseite. Für questoria.info in `deploy.env` den Aussteller `MCP_ISSUER=https://questoria.info` und die exakten HTTPS-Rücksprungadressen unter `MCP_HTTPS_REDIRECTS` setzen. Startwert ist `https://claude.ai/api/mcp/auth_callback`. Optional enthält `OPERATOR_USER_IDS` die numerischen IDs der Betreiber, durch Kommas getrennt. Ohne Aussteller sind OAuth und MCP abgeschaltet. Beide Schemakataloge liegen außerhalb des Webroots in `backend/resources/v1/` und `backend/resources/v2/`. Lokal haben die Verzeichnisse im Toolkit Vorrang. Die v2-Freigabe gilt zunächst nur für die isolierte lokale Umgebung. CLI-Export und lokaler Vorschau-Import behalten die Version des Entwurfs bei.

Wegen Migration 029 in PowerShell im Projektstamm mit `cmd /c ".\deploy.cmd < NUL"` beide Teile ausliefern. Die erste passende Anfrage mit aktivem `AUTO_MIGRATE` ergänzt `asset_uploads` und die Medienfelder für Typ, Größe und Anlagezeit. Auch die lokale Entwicklung braucht Migration 029.

Claude Code im Projektstamm über `claude mcp add --transport http questoria https://questoria.info/mcp` verbinden. Im Browser App, Rücksprungziel und die [angezeigten Rechte](../data/_authoring/CLIENTS.md) prüfen. Angezeigt werden alle Rechte des Kontos, die Zustimmung aktiviert sie sofort. Export und Vorschau-Import sind lokal.

Geprüfte Pakete liegen unter `backend/storage/packages/`, aktivierbare Versionen unter `backend/storage/releases/`. Der Server verschiebt das vollständige Verzeichnis vor dem Datenbank-Commit. Ein vorhandenes Ziel bricht den Vorgang ab. Der aktive Release, die Review- und Entwurfszustände, das Audit und die Wiederholungsantwort wechseln gemeinsam. Bei einem Abbruch nach dem Verschieben kann ein vollständiger, unreferenzierter Ordner bleiben. Vor dem Bereinigen alle Schreibzugriffe stoppen und die Datenbank wie bei lokalen Importen abgleichen.

Rechte einer App berechnet nur `Scopes::allowed`: Rolle des Kontos ohne die am Konto abgeschalteten Rechte (`users.disabled_scopes`), geschnitten mit der Zustimmung ohne die je Verbindung abgeschalteten. Der Server prüft das bei jedem Aufruf, Änderungen gelten sofort für bestehende Verbindungen. Betreiber haben immer alle Rechte, Spieler keine. `PATCH /api/admin/users/{id}` setzt `role` (`autor`, `spieler`) und `disabled_scopes`, abschaltbar sind die in `GET /api/admin/users` unter `author_scopes` genannten Rechte. Spieler erhalten von `/api/concepts` und `/api/guides` 403 ([ADR-054](../docs/decisions/054-drei-rollen-und-alles-per-mcp.md)).

Unter „Verbundene Apps“ lädt die Spielersitzung über `GET /api/account/apps` die eigenen Verbindungen. `PATCH /api/account/apps/{family}` setzt ein erteiltes Recht mit `scope` und `enabled`. Die serverseitige Sperre gilt für die gesamte Verbindung und bleibt unabhängig von der Tokenrotation erhalten. `DELETE /api/account/apps/{family}` widerruft auch die Verlängerung. Jede Verbindung bekommt ein Refresh-Token für 60 Tage, das bei jeder Erneuerung ersetzt wird. Ein eingelöstes Token gilt noch 30 Sekunden, damit gleichzeitige Erneuerungen die Verbindung nicht beenden ([ADR-042](../docs/decisions/042-verbindungen-bleiben-bestehen.md)). Zustimmung, Rechteänderungen und Trennung stehen in `audit_log`.

Pro Verbindung und UTC-Kalenderminute sind 120 authentifizierte MCP-Anfragen erlaubt. Danach liefert der Server HTTP 429 mit `RATE_LIMITED` und `retry_after` in Sekunden. Für die manuelle Probe ein frisches, separates Lesetoken ausschließlich in der Prozessumgebung als `QUESTORIA_MCP_ACCESS` bereitstellen und zu Beginn einer Minute in PowerShell im Projektstamm `node tools/m2/probes/rate-limit.mjs` starten. Danach die Probeverbindung trennen.

## Meldungen und Quoten ab Migration 036

Im Weltpanel öffnet „Melden“ die Auswahl der betroffenen Welt. `POST /api/reports` erwartet mit Spielersitzung `world_id`, `release_id`, `category` und `reason` als JSON und liefert bei Erfolg HTTP 201 mit `report_id` und `status`. Die fünf Meldungen je Konto und UTC-Tag gelten zusammen mit `report_world`. Bei fehlendem Spielrecht folgt HTTP 404, bei ausgeschöpftem Kontingent HTTP 429 mit `RATE_LIMITED`. [Moderation und Entsperren](../docs/operations/moderation.md) laufen über MCP.

`get_identity.quotas` zeigt Speicher inklusive laufender Reservierungen, heutige Aufträge je Konto und insgesamt, Meldungen sowie MCP-Aufrufe der Verbindung. Die Anzahl der Medienaufträge ist nicht begrenzt; die Tageszahlen sind reine Anzeige. Ein erneuter Abruf mit identischem Wiederholungsschlüssel legt keinen weiteren Auftrag an.

## Weltmedien ab Migration 029

Vor dem gemeinsamen Backend- und Frontend-Deploy sichern. Für [Medien](../data/_authoring/ASSET_REQUIREMENTS.md) braucht PHP GD, Fileinfo, DOM und für den Import cURL. Die Rewrite-Regel für `PUT /upload/{key}` gehört zum Frontend. Upload-Adressen und Anfrageinhalte aus Protokollen heraushalten. Die Kontogrenze `QUOTA_ASSET_BYTES` beträgt standardmäßig 524288000 Bytes. `ASSET_IMPORT_HOSTS` enthält exakte, kommagetrennte DNS-Namen ohne Pfad oder Wildcards. Leer bleibt der Import ausgeblendet. Der Server prüft die aufgelösten Adressen vor jedem Abruf und bindet cURL an eine geprüfte Adresse. Das Zeitbudget beträgt 20 Sekunden. Abgelaufene Reservierungen zählen nicht mehr zur Quote. Jeder neue Upload räumt bis zu 50 über einen Tag alte Einträge samt Quarantänedateien auf.

## Lokaler Autoren-Zugang für M1

Für den isolierten Durchlauf müssen `APP_ENV=local`, `DB_HOST=127.0.0.1`, Port 3306 und jeweils `questoria_m1_local` als Datenbank und Datenbanknutzer gesetzt sein. Das Backend prüft die ausgewählte Datenbank und verlangt Loopback für Anfragen und Aussteller. Die Einrichtung der drei Testkonten erfolgt über `bin/local-accounts.php`.

1. In PowerShell im Projektstamm für den lokalen Ursprung `MCP_ISSUER=http://127.0.0.1:18435` im Backend konfigurieren. Falls noch kein Server läuft, im Ordner `backend` mit `php -S 127.0.0.1:18435 dev-router.php` starten.
2. Für Claude Code im Projektstamm `claude mcp add --transport http --scope local questoria-m1 http://127.0.0.1:18435/mcp` und `claude mcp login questoria-m1` verwenden. Für Codex mit installierter CLI `codex mcp add questoria_m1 --url http://127.0.0.1:18435/mcp` und `codex mcp login questoria_m1 --scopes content:read,draft:write,preview:read` verwenden.
3. Im Browser die angezeigten Rechte und das Ziel prüfen. A und B in getrennten Clientprofilen anmelden. Mit `get_identity` das Konto und mit `get_capabilities` die verfügbaren Funktionen kontrollieren. Für bestehende Lesetokens ist eine neue Zustimmung zum Schreiben erforderlich.

Ein Aufruf darf höchstens 512 KiB umfassen. Listen enthalten bis zu 50 Einträge. Den zurückgegebenen Cursor nur mit demselben Konto, Kontext und Filter verwenden. M1 kennt keine Welt-Tags, daher liefert ein nicht leerer Tagfilter bei Welten keine Treffer. Medien unterstützen Tags. Bei Neuanlage mit `begin_draft` nur `purpose` angeben. Für `apply_changes` die erhaltene Revision verwenden und bei Wiederholung den ursprünglichen Schlüssel und Inhalt beibehalten. In `context` steht ausschließlich die Entwurfs- oder Release-ID. Vorschauen benötigen zusätzlich `preview:read`.

## Nachsehen, was der Server kann

`GET /api/diag.php` mit dem Kopf `X-Diag-Token` (Wert aus `deploy.env`) meldet
PHP-Fassung, geladene Erweiterungen, Grenzwerte und den ausgelieferten
Basisordner. Ohne gültigen Token antwortet die Datei mit `404`. Ohne
Kommandozeilenzugang ist das die einzige Möglichkeit, auf den Server zu schauen.

## Auf den Server bringen

Aus dem Projektstamm, nicht von hier:

```
deploy.cmd            Backend und Frontend
deploy.cmd backend    nur das Backend
deploy.cmd frontend   nur das Frontend
deploy.cmd backup     Datenbank und storage/ vom Server nach BACKUP_DIR holen
```

Nach einem Frontend-Upload vergleicht `deploy.cmd` jede Datei aus `ngsw.json` mit dem Build auf dem Server (`tools/deploy/verify-live.cjs`) und bricht bei fehlenden oder abweichenden Dateien mit Fehler ab. Deploys laufen ohne vorherige Sicherung, `deploy.cmd backup` nur auf Saschas Verlangen. Ablauf, Restore-Probe und Wiederherstellung auf dem Server: [docs/operations/backup.md](../docs/operations/backup.md).

Zur Rolloutmeldung gehören ein Link zum wichtigsten Prüfbeleg für die technische Auslieferung und der Stand der fachlichen Prüfung. Wurde der betroffene Ablauf auf Produktion mit Anmeldung noch nicht geprüft, diesen Punkt als offen ausweisen. Bei Änderungen an der Autorenebene den betroffenen MCP-Aufruf und das geprüfte Ergebnis nennen.

Beim ersten Mal `deploy.env.example` nach `deploy.env` kopieren und die
Zugangsdaten eintragen. Die Datei liegt nicht im Git und ist die einzige Stelle,
an der Geheimnisse stehen — `backend/.env` wird bei jedem Lauf daraus neu
geschrieben und kann deshalb nicht veralten.

## Stil prüfen

```
composer lint       meldet Abweichungen
composer lint:fix   räumt sie auf
```
