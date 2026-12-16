# backend/ — Questoria REST-API und Autoren-MCP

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
php -S localhost:8000 -t public
```

Dann `http://localhost:8000/api/health` aufrufen. Erwartet:

```json
{"status":"ok","php_version":"8.5.9","db_connected":false}
```

`db_connected: false` ist bei einem reinen Start ohne lokale Datenbank möglich. Für die MCP-Probe und den Serverbetrieb muss die jeweilige Datenbank erreichbar sein.

## Lokaler Autoren-Zugang für M0

Der MCP-Endpunkt ist nur aktiv, wenn `MCP_ISSUER` gesetzt ist. Die Spieler-Routen und der Content-Zugang bleiben getrennt. Für die lokale Probe braucht das Backend PHP 8.5 mit PDO MySQL und GD sowie eine eigene lokale MySQL-Datenbank. Vor dem Start den Datenbankhost prüfen. Die erste passende Anfrage kann Migrationen ausführen.

| Einstellung | Zweck |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS` | Lokale Datenbank mit einem bestehenden Questoria-Konto |
| `APP_ENV`, `JWT_SECRET`, `AUTO_MIGRATE` | Lokaler Betrieb, bestehende Anmeldelogik und automatische Migration |
| `MCP_ISSUER` | Ursprung des Servers einschließlich Port, ohne Pfad. HTTP nur auf Loopback. Host und Port der Clientadresse müssen übereinstimmen. |
| `MCP_PROBE_USER_IDS` | Kommagetrennte numerische IDs der Testkonten. Leer lässt nur Lesen zu. |
| `MCP_HTTPS_REDIRECTS` | Kommagetrennte, vollständig freigegebene HTTPS-Rücksprungadressen für entfernte Clients. Lokal genügen HTTP-Rücksprünge auf Loopback. |

Die Migrationen 012 und 013 ergänzen `mcp_tokens`, `oauth_clients` und `oauth_codes`. Bei abgeschalteter Automatik den vorhandenen Migrationsweg verwenden. Die Spielertabellen bleiben unverändert. `deploy.cmd` erstellt die Umgebung beim Deploy neu und richtet den M0-Zugang nicht ein.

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
```

Beim ersten Mal `deploy.env.example` nach `deploy.env` kopieren und die
Zugangsdaten eintragen. Die Datei liegt nicht im Git und ist die einzige Stelle,
an der Geheimnisse stehen — `backend/.env` wird bei jedem Lauf daraus neu
geschrieben und kann deshalb nicht veralten.

## Stil prüfen

```
composer lint       meldet Abweichungen
composer lint:fix   räumt sie auf
```
