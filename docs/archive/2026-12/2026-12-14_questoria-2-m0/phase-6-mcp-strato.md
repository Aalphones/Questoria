# 6 · PHP-MCP mit OAuth und Strato-Probe

## Kontext

- [README](README.md): „Festgelegt am 15.12.2026“, „Von mir gesetzt“ (kein stdio).
- ADR-027 (Autorenebene), ADR-028 (Besitz, Testmodell A/B/C), ADR-029 (geschützte Auslieferung), ADR-030 (Release-Schnitt) aus Phase 2; ADR-002, ADR-003, ADR-008.
- [Masterplan](../../../planning/QUESTORIA_2_MASTERPLAN.md) § 5.2 (Toolnamen), § 5.3 (Fehlervertrag), § 5.5 (Asset-Übertragung), § 5.6 (Scopes, Release-Import), § 9 M0 (letzte zwei Arbeitspakete).
- Questoria-Backend: `backend/public/index.php` (FastRoute), `backend/src/` (Controllers, Middleware, Services, Repositories), `backend/src/Migrations/AutoMigrator.php` und `backend/src/Migrations/sql/`, `backend/public/content-gate.php`, `backend/README.md`, `backend/serve.cmd`, `deploy.cmd`.
- Vorlage Garage: `C:\Users\sasch\develop\Garage\app\src\Mcp\` (Protocol, Registry, Tool, ToolResult, Schema, McpController; **nicht** `Tools/` mit den Fachwerkzeugen), `...\src\OAuth\` (alle Dateien), `...\src\Auth\McpAuth.php`, `...\src\Auth\Scopes.php`, `...\app\migrations\003_token.sql` und `005_oauth.sql`, Routen in `...\app\index.php`. Bei Abweichungen DISPATCH (`C:\Users\sasch\develop\Blog`) und Tresor (`C:\Users\sasch\develop\Tresor`) vergleichen.
- Vault: `~/.claude/knowledge/topics/strato-shared-hosting.md` vor jedem Strato-Schritt lesen; für PHP führt der Vault keine Fehlerklassen; Windows-Fallen `.cmd` mit Zugangsdaten (`windows.md` → „Batch: Zugangsdaten & Zeilenenden“), falls `deploy.cmd` angefasst wird.

## Abnahme

- Lokal (`backend\serve.cmd` auf einem freien Port, nicht 8000/4200): OAuth-Metadaten unter `/.well-known/oauth-authorization-server` und `/.well-known/oauth-protected-resource`, dynamische Client-Registrierung, Anmeldung mit einem bestehenden Questoria-Konto, Token mit Scope `content:read`.
- MCP-Endpunkt `/mcp` (Streamable HTTP): `initialize`, `tools/list` und das lesende Werkzeug `get_capabilities` antworten; Ausgabe nennt Engine-Version, die tatsächlich registrierten Eventtypen aus `frontend/src/app/features/episode/event-type-map.ts` (Liste im PHP von Hand gepflegt, Datei als Quelle im Kommentar), Status `available`, und dass Autorenschreibwerkzeuge noch fehlen.
- Zugriff scheitert mit Masterplan-Fehlercode `NOT_AUTHORIZED` bzw. HTTP 401: ohne Token, mit reinem Spieler-Sitzungscookie, mit abgelaufenem Token, nach Widerruf des Tokens.
- Zwei Prüfwerkzeuge für die Bildübertragung (nur Scope `probe:upload`, nur an Testkonten vergeben): `probe_image_transfer` (Base64-Bild bis 256 KB) und `probe_upload_url` (einmalige Adresse, 10 min gültig, `PUT` bis 5 MB). Beide schreiben ausschließlich nach `storage/probe/` außerhalb des Webroots, prüfen Bildtyp durch Dekodieren statt Dateiendung, und antworten mit SHA-256, Größe und Maßen. Kein Weg schreibt in Content.
- Claude Code verbindet sich lokal per `claude mcp add --transport http` (danach den Schlüssel in `~/.claude.json` prüfen, Vault `windows.md` → „MCP local scope“), ruft `get_capabilities` und überträgt ein Testbild über beide Prüfwerkzeuge; Prüfsumme stimmt. Codex wird gleich geprüft, falls installiert; sonst „nicht geprüft“.
- Strato-Probe durchgeführt oder als offen benannt (siehe letzter Arbeitsschritt). Keine Zugangsdaten in Dateien, Logs oder Bericht.
- Spieler-API, `content-gate.php` und vorhandene Routen verhalten sich unverändert.

## Arbeitsschritte

- [x] **Übernahme aus Garage:** Mcp-Kern, OAuth, `McpAuth`, `Scopes` nach `backend/src/Mcp/`, `backend/src/OAuth/`, `backend/src/Auth/` übernehmen, Namespace auf `App\…` umstellen, Garage-Fachwerkzeuge, -Konten und -Schlüssel nicht übernehmen. Routen in `backend/public/index.php` (FastRoute) eintragen. Garage-Migrationen für Token und OAuth als nächste freie Nummern unter `backend/src/Migrations/sql/` anpassen (Tabellennamen, Fremdschlüssel auf die vorhandene Benutzertabelle). Scopes aus ADR-027 plus `probe:upload` registrieren.
- [x] **Werkzeuge:** `get_capabilities` (lesend) und die beiden Prüfwerkzeuge aus der Abnahme. Fehlerantworten im Format aus Masterplan § 5.3 (`ok`, `code`, `issues[]` mit `severity`, `code`, `path`, `message`, `suggested_action`); keine Pfade, Stacktraces oder Zugangsdaten in Antworten. `storage/probe/` in `.gitignore`.
- [x] **Lokale Probe:** Ablauf aus der Abnahme mit Claude Code; Negativfälle per `curl` (ohne Token, Spielercookie, abgelaufen, widerrufen). Ergebnisse als Tabelle im Report-Back.
- [x] **Einrichtung dokumentieren** in `backend/README.md`: Umgebungsvariablen (nur Namen), Migration, Client-Anmeldung für Claude Code, Codex, claude.ai (Custom Connector) und ChatGPT; Hinweis, dass claude.ai und ChatGPT eine öffentlich erreichbare HTTPS-Adresse brauchen und deshalb erst in Phase 7 gegen den Strato-Testbereich geprüft werden.
- [x] **Strato-Probe – lokaler Ersatzpfad gewählt, Fernprobe offen** (Wegwerf-Skripte unter `tools/m0/strato-probe/`, nicht Teil des Backends): Vorher im Chat Zielordner und Datenbank nennen und auf Saschas Go warten. Ziel ist ein eigener Unterordner mit eigener Datenbank, getrennt vom Spiel; fehlt ein solches Ziel, lokal abschließen und die Fernprobe in FINDINGS.md als offen eintragen. Inhalt der Probe:
  1. PHP-Grenzen auslesen (`upload_max_filesize`, `post_max_size`, `max_execution_time`, `memory_limit`) und tatsächliche Uploads mit 1, 5 und 20 MB messen.
  2. Schreibrechte außerhalb des Webroots: Datei in einen Staging-Ordner neben dem Webroot schreiben und lesen.
  3. Release-Zeiger: Releases A und B als Ordner mit `manifest.json` (Dateiliste mit SHA-256) im Staging; Upload von B absichtlich abbrechen → Zeiger bleibt A; B vollständig → Hashes prüfen → Zeiger per Schreiben in Temp-Datei plus `rename` auf B; Rückweg auf A. Jede Stufe per Abruf belegen.
  4. Geschützter Abruf über ein Gate-Skript nach dem Muster von `content-gate.php`: anonym → 401, Testsitzung Konto A mit Zugriff → 200, Testsitzung Konto C ohne Freigabe → 403, Welt gesperrt → 403. Freigaben in einer Probe-Tabelle `m0_probe_grants`.
  5. Sicherung des Staging-Ordners und der Probe-Tabelle separat wiederherstellen.
  6. MCP-Endpunkt im Testbereich erreichbar machen, damit Phase 7 claude.ai und ChatGPT prüfen kann.
  Nach der Probe Probe-Skripte im Testbereich belassen bis Phase 7, danach laut Phase 8 entfernen.
- [x] Prüfweg und Befunde unten im Report-Back, Folgeaufgaben in FINDINGS.md. Commit direkt auf `master`: `feat(backend): MCP-Endpunkt mit OAuth und Prüfwerkzeugen`.

## Report-Back

**16.12.2026 · Lokal abgeschlossen.** Für Strato ist kein isoliertes Paar aus Zielordner und Datenbank hinterlegt. Kein Fernzugriff und kein Deploy. Die Strato-Probe einschließlich Abrufzeiten bleibt offen.

Das Backend lief über `backend\serve.cmd 18761` mit PHP 8.5.9, GD und einer getrennten lokalen MySQL-8.4.9-Instanz. Alle 13 Migrationen waren eingetragen. Zwei zuvor angelegte Questoria-Konten nutzten dieselbe Anmeldung wie das Spiel. Nur eines war für die Bildprobe freigegeben. Der Garage-Kern wurde für die vorhandenen Benutzer und FastRoute angepasst. Die Registrierung erfolgt dynamisch statt über externe Client-Metadaten. Die M0-Kennung der Engine lautet `2.0.0-m0`.

| Prüfung | Beobachtung |
|---|---|
| Beide Discovery-Dokumente, Clientregistrierung, Anmeldeformular, Zustimmung und Code-Austausch | 200, 200, 201, 200, 303, 200 |
| Falscher PKCE-Verifier | 400 `invalid_grant` |
| `initialize`, `tools/list`, `get_capabilities` | Je 200. Genau drei Werkzeuge für das Testkonto, neun verfügbare Eventtypen, keine Autoren-Schreibwerkzeuge |
| Ohne Bearer | 401 `NOT_AUTHORIZED` |
| Nur Spielercookie | 401 `NOT_AUTHORIZED`. Dasselbe Cookie lieferte auf `/api/auth/me` 200 |
| Nur OAuth-Bearer auf `/api/auth/me` | 401 |
| Ablaufzeit des lokalen Zugriffstokens in der Datenbank zurückgesetzt | 401 `NOT_AUTHORIZED`, nach Erneuerung 200 |
| Erneuertes Token widerrufen | 401 `NOT_AUTHORIZED`, auch beim vorher ausgestellten PUT |
| Konto außerhalb der Testliste fordert beide Scopes an | Nur `content:read` erhalten. Aufruf von `probe_upload_url` liefert den Werkzeugfehler `NOT_AUTHORIZED` |
| Ungültiges Bild, 262145 Byte inline, 5242881 Byte im PUT | `INVALID_IMAGE`, `ASSET_LIMIT_EXCEEDED`, HTTP 413 |
| Zweiter PUT auf dieselbe Adresse | 401 `NOT_AUTHORIZED` |

Die HTTP-Proben liefen mit PHP-cURL. Claude Code 2.1.346 meldete nach lokaler Registrierung und OAuth-Anmeldung „Connected“. Die CLI führte die drei Werkzeugaufrufe mit lokal vorgegebenen Modellantworten aus. Codex 0.177.4 nutzte die OAuth-Anmeldung und die Werkzeugaufrufe des App-Servers. Bei beiden Clients übernahm ein lokales Hilfsskript den binären PUT an die erhaltene Adresse. Beide Wege lieferten für das PNG (3 × 2 Pixel, 89 Byte) dieselbe SHA-256-Prüfsumme wie die Quelle, `c333a3faa95e4b35a2a821fb4b537694f11cf62247ec172f5ac5b4d42861f232`. Die Anleitung steht in [backend/README.md](../../../../backend/README.md). Der PHP-Linter meldete keine Abweichung.
