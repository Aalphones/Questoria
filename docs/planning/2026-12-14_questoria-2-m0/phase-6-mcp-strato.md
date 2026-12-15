# 6 · PHP-MCP mit OAuth und Strato-Probe

## Kontext

- [README](README.md): „Festgelegt am 15.12.2026“, „Von mir gesetzt“ (kein stdio).
- ADR-027 (Autorenebene), ADR-028 (Besitz, Testmodell A/B/C), ADR-029 (geschützte Auslieferung), ADR-030 (Release-Schnitt) aus Phase 2; ADR-002, ADR-003, ADR-008.
- [Masterplan](../QUESTORIA_2_MASTERPLAN.md) § 5.2 (Toolnamen), § 5.3 (Fehlervertrag), § 5.5 (Asset-Übertragung), § 5.6 (Scopes, Release-Import), § 9 M0 (letzte zwei Arbeitspakete).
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

- [ ] **Übernahme aus Garage:** Mcp-Kern, OAuth, `McpAuth`, `Scopes` nach `backend/src/Mcp/`, `backend/src/OAuth/`, `backend/src/Auth/` übernehmen, Namespace auf `App\…` umstellen, Garage-Fachwerkzeuge, -Konten und -Schlüssel nicht übernehmen. Routen in `backend/public/index.php` (FastRoute) eintragen. Garage-Migrationen für Token und OAuth als nächste freie Nummern unter `backend/src/Migrations/sql/` anpassen (Tabellennamen, Fremdschlüssel auf die vorhandene Benutzertabelle). Scopes aus ADR-027 plus `probe:upload` registrieren.
- [ ] **Werkzeuge:** `get_capabilities` (lesend) und die beiden Prüfwerkzeuge aus der Abnahme. Fehlerantworten im Format aus Masterplan § 5.3 (`ok`, `code`, `issues[]` mit `severity`, `code`, `path`, `message`, `suggested_action`); keine Pfade, Stacktraces oder Zugangsdaten in Antworten. `storage/probe/` in `.gitignore`.
- [ ] **Lokale Probe:** Ablauf aus der Abnahme mit Claude Code; Negativfälle per `curl` (ohne Token, Spielercookie, abgelaufen, widerrufen). Ergebnisse als Tabelle im Report-Back.
- [ ] **Einrichtung dokumentieren** in `backend/README.md`: Umgebungsvariablen (nur Namen), Migration, Client-Anmeldung für Claude Code, Codex, claude.ai (Custom Connector) und ChatGPT; Hinweis, dass claude.ai und ChatGPT eine öffentlich erreichbare HTTPS-Adresse brauchen und deshalb erst in Phase 7 gegen den Strato-Testbereich geprüft werden.
- [ ] **Strato-Probe** (Wegwerf-Skripte unter `tools/m0/strato-probe/`, nicht Teil des Backends): Vorher im Chat Zielordner und Datenbank nennen und auf Saschas Go warten. Ziel ist ein eigener Unterordner mit eigener Datenbank, getrennt vom Spiel; fehlt ein solches Ziel, lokal abschließen und die Fernprobe in FINDINGS.md als offen eintragen. Inhalt der Probe:
  1. PHP-Grenzen auslesen (`upload_max_filesize`, `post_max_size`, `max_execution_time`, `memory_limit`) und tatsächliche Uploads mit 1, 5 und 20 MB messen.
  2. Schreibrechte außerhalb des Webroots: Datei in einen Staging-Ordner neben dem Webroot schreiben und lesen.
  3. Release-Zeiger: Releases A und B als Ordner mit `manifest.json` (Dateiliste mit SHA-256) im Staging; Upload von B absichtlich abbrechen → Zeiger bleibt A; B vollständig → Hashes prüfen → Zeiger per Schreiben in Temp-Datei plus `rename` auf B; Rückweg auf A. Jede Stufe per Abruf belegen.
  4. Geschützter Abruf über ein Gate-Skript nach dem Muster von `content-gate.php`: anonym → 401, Testsitzung Konto A mit Zugriff → 200, Testsitzung Konto C ohne Freigabe → 403, Welt gesperrt → 403. Freigaben in einer Probe-Tabelle `m0_probe_grants`.
  5. Sicherung des Staging-Ordners und der Probe-Tabelle separat wiederherstellen.
  6. MCP-Endpunkt im Testbereich erreichbar machen, damit Phase 7 claude.ai und ChatGPT prüfen kann.
  Nach der Probe Probe-Skripte im Testbereich belassen bis Phase 7, danach laut Phase 8 entfernen.
- [ ] Prüfweg und Befunde unten im Report-Back, Folgeaufgaben in FINDINGS.md. Commit direkt auf `master`: `feat(backend): MCP-Endpunkt mit OAuth und Prüfwerkzeugen`.

## Report-Back
