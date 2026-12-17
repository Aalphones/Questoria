# backend/ — Questoria REST-API und Autoren-MCP

## Geschützte Auslieferung

Der Katalog unter `GET /api/content/themes` liefert `installed_themes` mit `world_id` und `release_id`. Welt, Manifest, Episoden und Events benötigen den Queryparameter `release_id`. Bilder und Ton liegen unter `/content/worlds/{world_id}/{release_id}/{asset_id}`. Auch ältere Releases prüfen das aktuelle Spielrecht. Der Server bestätigt Cachetreffer und Teilabrufe erst nach der Prüfung.

Der Standardlauf von deploy.cmd überträgt Backend und Frontend. storage/ bleibt lokal. Vor einer späteren Umstellung muss das Webroot die Regel aus frontend/public/.htaccess mit mod_rewrite und dem API-Segment api verwenden. Alte öffentliche Content-Verzeichnisse separat außer Betrieb nehmen. Profilbilder mit `REMOTE_AVATAR_PATH=/avatars/` neben /backend/ und /public/ einrichten und aus dem Projektstamm in PowerShell separat mit `.\deploy.cmd avatars` übertragen. Nur PNG-Dateien aus data/avatars werden kopiert. Die URL /content/avatars/ bleibt erhalten. Engine-Ansagen kommen mit dem Backend.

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

Der Gesamtdeploy überträgt Backend, Brücke, Rewrite-Regeln, Schemakatalog und Kontoseite. Für questoria.info in `deploy.env` den Aussteller `MCP_ISSUER=https://questoria.info` und die exakten HTTPS-Rücksprungadressen unter `MCP_HTTPS_REDIRECTS` setzen. Startwert ist `https://claude.ai/api/mcp/auth_callback`. Optional enthält `OPERATOR_USER_IDS` die numerischen IDs der Betreiber, durch Kommas getrennt. Ohne Aussteller sind OAuth und MCP abgeschaltet. Der Schemakatalog liegt auf dem Server unter `backend/resources/v1/` außerhalb des Webroots.

Wegen Migration 028 zuerst in PowerShell im Projektstamm `cmd /c "deploy.cmd backup < NUL"` ausführen. Erst nach erfolgreicher Sicherung mit `cmd /c "deploy.cmd < NUL"` beide Teile ausliefern. Die erste passende Anfrage mit aktivem `AUTO_MIGRATE` ergänzt `release_reviews`, `release_requests` und `audit_log.reason`. Auch die lokale Entwicklung braucht Migration 028.

Claude Code im Projektstamm über `claude mcp add --transport http questoria https://questoria.info/mcp` verbinden. Im Browser App und Rücksprungziel prüfen, anmelden und Rechte auswählen. Für Entwürfe Lesen und Schreiben erlauben. Die Verlängerung ohne erneute Anmeldung ist optional. Export und Vorschau-Import sind lokal. Für die [Veröffentlichung](../data/_authoring/README.md#auf-dem-server-veröffentlichen) die Verbindung mit den gewünschten Release-Rechten neu autorisieren. Nur das Einreichen ist davon vorausgewählt.

Geprüfte Pakete liegen unter `backend/storage/packages/`, aktivierbare Versionen unter `backend/storage/releases/`. Der Server verschiebt das vollständige Verzeichnis vor dem Datenbank-Commit. Ein vorhandenes Ziel bricht den Vorgang ab. Der aktive Release, die Review- und Entwurfszustände, das Audit und die Wiederholungsantwort wechseln gemeinsam. Bei einem Abbruch nach dem Verschieben kann ein vollständiger, unreferenzierter Ordner bleiben. Vor dem Bereinigen alle Schreibzugriffe stoppen und die Datenbank wie bei lokalen Importen abgleichen.

Die Profilauswahl und das Profilmenü führen zu „Verbundene Apps“. Nur eine Spielersitzung öffnet `GET /api/account/apps` und `DELETE /api/account/apps/{family}`. Trennen widerruft auch die Verlängerung. Zustimmung und Trennung stehen in `audit_log` mit Konto und Client-ID.

Pro Verbindung und UTC-Kalenderminute sind 120 authentifizierte MCP-Anfragen erlaubt. Danach liefert der Server HTTP 429 mit `RATE_LIMITED` und `retry_after` in Sekunden. Für die manuelle Probe ein frisches, separates Lesetoken ausschließlich in der Prozessumgebung als `QUESTORIA_MCP_ACCESS` bereitstellen und zu Beginn einer Minute in PowerShell im Projektstamm `node tools/m2/probes/rate-limit.mjs` starten. Danach die Probeverbindung trennen.

## Lokaler Autoren-Zugang für M1

Für den isolierten Durchlauf müssen `APP_ENV=local`, `DB_HOST=127.0.0.1`, Port 3306 und jeweils `questoria_m1_local` als Datenbank und Datenbanknutzer gesetzt sein. Das Backend prüft die ausgewählte Datenbank und verlangt Loopback für Anfragen und Aussteller. Die Einrichtung der drei Testkonten erfolgt über `bin/local-accounts.php`. Die M0-Bildprobe bleibt separat.

1. In PowerShell im Projektstamm für den lokalen Ursprung `MCP_ISSUER=http://127.0.0.1:18435` im Backend konfigurieren. Falls noch kein Server läuft, im Ordner `backend` mit `php -S 127.0.0.1:18435 dev-router.php` starten.
2. Für Claude Code im Projektstamm `claude mcp add --transport http --scope local questoria-m1 http://127.0.0.1:18435/mcp` und `claude mcp login questoria-m1` verwenden. Für Codex mit installierter CLI `codex mcp add questoria_m1 --url http://127.0.0.1:18435/mcp` und `codex mcp login questoria_m1 --scopes content:read,draft:write,preview:read` verwenden.
3. Im Browser die angezeigten Rechte und das Ziel prüfen. A und B in getrennten Clientprofilen anmelden. Mit `get_identity` das Konto und mit `get_capabilities` die verfügbaren Funktionen kontrollieren. Für bestehende Lesetokens ist eine neue Zustimmung zum Schreiben erforderlich.

Ein Aufruf darf höchstens 512 KiB umfassen. Listen enthalten bis zu 50 Einträge. Den zurückgegebenen Cursor nur mit demselben Konto, Kontext und Filter verwenden. M1 kennt keine Welt-Tags, daher liefert ein nicht leerer Tagfilter bei Welten keine Treffer. Medien unterstützen Tags. Bei Neuanlage mit `begin_draft` nur `purpose` angeben. Für `apply_changes` die erhaltene Revision verwenden und bei Wiederholung den ursprünglichen Schlüssel und Inhalt beibehalten. In `context` steht ausschließlich die Entwurfs- oder Release-ID. Vorschauen benötigen zusätzlich `preview:read`.

## Lokaler Autoren-Zugang für M0

Der MCP-Endpunkt ist nur aktiv, wenn `MCP_ISSUER` gesetzt ist. Die Spieler-Routen und der Content-Zugang bleiben getrennt. Für die lokale Probe braucht das Backend PHP 8.5 mit PDO MySQL und GD sowie eine eigene lokale MySQL-Datenbank. Vor dem Start den Datenbankhost prüfen. Die erste passende Anfrage kann Migrationen ausführen.

| Einstellung | Zweck |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS` | Lokale Datenbank mit einem bestehenden Questoria-Konto |
| `APP_ENV`, `JWT_SECRET`, `AUTO_MIGRATE` | Lokaler Betrieb, bestehende Anmeldelogik und automatische Migration |
| `MCP_ISSUER` | Ursprung des Servers einschließlich Port, ohne Pfad. HTTP nur auf Loopback. Host und Port der Clientadresse müssen übereinstimmen. |
| `MCP_PROBE_USER_IDS` | Kommagetrennte numerische IDs der Testkonten. Leer deaktiviert die Bildprobe. |
| `MCP_HTTPS_REDIRECTS` | Kommagetrennte, vollständig freigegebene HTTPS-Rücksprungadressen für entfernte Clients. Lokal genügen HTTP-Rücksprünge auf Loopback. |

Die Migrationen 012 und 013 ergänzen `mcp_tokens`, `oauth_clients` und `oauth_codes`. Auch für die Bildprobe ist inzwischen Migration 028 nötig. Bei abgeschalteter Automatik den vorhandenen Migrationsweg verwenden. `deploy.cmd` erstellt die Umgebung beim Deploy neu und richtet die M0-Bildprobe nicht ein.

### Clients verbinden

1. In PowerShell im Projektstamm `.\backend\serve.cmd 18761` starten. Für den folgenden Lauf muss der konfigurierte Ursprung zur Adresse `http://localhost:18761` passen. Der Aufruf ohne Port behält den bisherigen Standard.
2. Claude Code in PowerShell mit `claude mcp add --transport http --scope local questoria-m0 http://localhost:18761/mcp` registrieren und mit `claude mcp login questoria-m0` anmelden. Bei Windows auf den verwendeten Projektschlüssel in der lokalen Claude-Konfiguration achten.
3. Codex mit `codex mcp add questoria_m0 --url http://localhost:18761/mcp` registrieren und mit `codex mcp login questoria_m0 --scopes content:read,probe:upload` anmelden. Dafür muss die Codex-CLI im Suchpfad liegen.
4. Im Anmeldeformular Ziel und Rechte prüfen und mit dem Questoria-Konto zustimmen. Nur `content:read` schaltet `get_capabilities` frei. `probe:upload` setzt zusätzlich eine freigegebene Konto-ID voraus. Die Sitzung des Spiels genügt nicht. Mit `offline_access` kann der Client den einstündigen Zugriff erneuern. Der Widerruf über `POST /oauth/revoke` beendet die gesamte Verbindung einschließlich offener Upload-Adressen.

Die dynamische Registrierung unter `/oauth/register` nimmt öffentliche Clients an. Discovery liegt unter `/.well-known/oauth-authorization-server` und `/.well-known/oauth-protected-resource`. Der Code-Austausch nutzt PKCE mit S256 ([OAuth-Sicherheit, RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html)). `POST /mcp` spricht Streamable HTTP mit JSON-Antworten.

`probe_image_transfer` nimmt reines Base64 im Feld `image_base64` bis 256 KiB dekodiert an. `probe_upload_url` liefert eine vertrauliche Adresse für genau einen PUT innerhalb von zehn Minuten bis 5 MiB. Bereits ein fehlgeschlagener PUT verbraucht sie. Nur PNG, JPEG und WebP bis 16 Megapixel werden dekodiert. Beide Wege speichern die Originalbytes unter `backend/storage/probe/` außerhalb von `public/` und liefern SHA-256, Bytezahl, Breite, Höhe und MIME-Typ. Der Ordner gehört weder zum Content noch in den Webroot.

### Entfernte Clients in Phase 7

Erst nach Freigabe eines isolierten HTTPS-Ursprungs mit eigener Datenbank dort die Pfade `/.well-known/`, `/oauth/`, `/mcp` und `/probe/` an den Frontcontroller leiten. Authorization-Header durchreichen und die Protokollierung von Upload-Adressen, Rücksprungcodes und Anfragedaten ausschließen. Die bestehende Brücke unter `/api/` allein deckt diese Pfade nicht ab.

In claude.ai einen Custom Connector und in ChatGPT im Entwicklermodus eine App mit dem HTTPS-Endpunkt `/mcp` und OAuth einrichten. Die jeweilige Rücksprungadresse vorab exakt zulassen, dann anmelden und die Werkzeuge prüfen. Beide Dienste brauchen eine öffentlich erreichbare HTTPS-Adresse. Die Kompatibilität der Registrierung ist noch offen.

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

Vor jedem Deploy mit Migration sichern. Ablauf, Restore-Probe und
Wiederherstellung auf dem Server: [docs/operations/backup.md](../docs/operations/backup.md).

Beim ersten Mal `deploy.env.example` nach `deploy.env` kopieren und die
Zugangsdaten eintragen. Die Datei liegt nicht im Git und ist die einzige Stelle,
an der Geheimnisse stehen — `backend/.env` wird bei jedem Lauf daraus neu
geschrieben und kann deshalb nicht veralten.

## Stil prüfen

```
composer lint       meldet Abweichungen
composer lint:fix   räumt sie auf
```
