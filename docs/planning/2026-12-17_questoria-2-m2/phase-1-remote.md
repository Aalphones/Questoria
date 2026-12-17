# Phase 1 – Remote-Zugang und verbundene Apps

## Kontext

[Kontrakt](README.md) · ADR-027, ADR-028 · Vorlage Garage: `C:\Users\sasch\develop\Garage\app\src\OAuth\TokenIssuer.php` (Methoden `grants`, `disconnect`), `...\app\src\Api\OAuthController.php` (`grants`, `disconnect`), `...\web\js\grant.js` (Kontoseite). Questoria: `backend/src/Auth/Scopes.php`, `backend/src/Auth/McpAuth.php`, `backend/src/OAuth/*.php`, `backend/src/Mcp/Registry.php`, `backend/src/Authoring/Access.php`, `backend/src/Services/ContentService.php`, `backend/public/index.php`, `frontend/public/.htaccess`, `api-bridge/index.php`, `deploy.cmd`, `deploy.env.example`, `backend/.env.example`. Konventionen: `docs/conventions/php.md`, `angular.md`, `css.md`. Vault-Fehlerklasse `protokolle/mcp` („Server nach altem Schema gebaut“): `backend/src/Mcp/Protocol.php` kennt `2026-07-28` und drei ältere Fassungen, das bleibt so. Die zwei relevanten Strato-Fallen (DDL in Transaktion, SPA-Antwort mit 200 auf unbekannte Pfade) stehen unten in der Checkliste.

Chesterton: `Scopes::local()` sperrt seit M1 alle Autorenwerkzeuge, die Vorschau und den Katalog auf den lokalen Rechner, weil es auf dem Server weder Veröffentlichen noch Rechteverwaltung für mehrere Creator gab. Diese Phase hebt die Sperre für die Werkzeuge auf. Der Katalog bleibt bis Phase 2 leer, weil `ContentService::preview()` erst dort ersetzt wird.

## Akzeptanzkriterien

- `https://questoria.info/.well-known/oauth-authorization-server` liefert JSON mit `issuer = https://questoria.info`. `POST /mcp` ohne Token liefert 401 als JSON vom Backend, nicht die SPA-Seite.
- Claude Code meldet sich per OAuth an `https://questoria.info/mcp` an, sieht in `tools/list` die M1-Werkzeuge und legt einen Entwurf an. Ein Scope, der auf der Zustimmungsseite abgewählt wurde, fehlt im Token.
- Die Kontoseite zeigt die Verbindung mit Name, Host, Scopes, Verbindungszeit und letztem Zugriff. „Trennen“ widerruft alle Tokens dieser Verbindung. Der nächste MCP-Aufruf mit dem alten Token ergibt 401. `DELETE /api/account/apps/{family}` mit fremder oder erfundener Familie ergibt 404.
- Mehr als 120 MCP-Aufrufe je Token und Minute ergeben `RATE_LIMITED` mit `retry_after`. Trennen und Zustimmung stehen in `audit_log`.
- Lokal funktioniert alles wie in M1.

## Umsetzung

- [ ] Migration `027_oauth_usage.sql`: `mcp_tokens` um `created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP` und `last_used_at DATETIME NULL` ergänzen. Tabelle `audit_log (id BIGINT AUTO_INCREMENT PK, user_id INT UNSIGNED NULL, action VARCHAR(60), target VARCHAR(200), created_at DATETIME DEFAULT CURRENT_TIMESTAMP, INDEX(user_id, created_at))`. Tabelle `mcp_rate (family CHAR(32), window_start DATETIME, calls INT UNSIGNED, PRIMARY KEY(family, window_start))`. DDL ohne umschließende Transaktion (Strato-Falle: MySQL committet DDL implizit).
- [ ] `backend/src/Auth/Audit.php`: `record(?int $userId, string $action, string $target): void`.
- [ ] `McpAuth::authenticate()`: `last_used_at` höchstens einmal je Minute aktualisieren (`UPDATE … WHERE last_used_at IS NULL OR last_used_at < UTC_TIMESTAMP() - INTERVAL 1 MINUTE`). Zähler in `mcp_rate` je Familie und Minute erhöhen; über 120 → `ToolResult::error('RATE_LIMITED', …)` mit `retry_after` in Sekunden. Zeilen älter als eine Stunde beim Zählen löschen.
- [ ] `backend/src/OAuth/Connections.php` nach Garage `TokenIssuer::grants/disconnect`: `list(int $userId)` gruppiert aktive, nicht widerrufene Tokens je `family` mit `oauth_clients.name`, Host der ersten Rücksprungadresse, Scopes des jüngsten Access-Tokens, `MIN(created_at)` und `MAX(last_used_at)`. `disconnect(int $userId, string $family)` prüft `^[0-9a-f]{32}$` und Besitz, setzt `revoked = 1` für die ganze Familie und schreibt `audit_log` (`oauth.disconnect`, `client:<client_id>`). Fremd = unbekannt = 404.
- [ ] Routen in `backend/public/index.php`: `GET /api/account/apps`, `DELETE /api/account/apps/{family}` über einen neuen `AccountController`, beide nur mit Spieler-Sitzung (bestehende Middleware).
- [ ] `Scopes::available()`: Ohne `Scopes::local()` gilt die Liste `REMOTE` = `content:read`, `draft:write`, `preview:read` (in Phase 2 kommen `release:*` dazu usw.). `moderation:decide` nur, wenn die `users.id` in `OPERATOR_USER_IDS` steht. `probe:upload` bleibt bis Phase 4 unverändert.
- [ ] `Registry`: Autorenwerkzeuge nicht mehr an `Scopes::local()` binden, sondern an die Scopes des Tokens. Lokale Sonderwerkzeuge (`LocalPreview`, `bin/authoring.php preview-import`) bleiben an `Scopes::local()` gebunden.
- [ ] `Consent.php`: Zustimmungsseite mit je einer Checkbox pro angefragtem und verfügbarem Scope, Vorauswahl laut Kontrakt, Klartext-Beschriftung je Scope (z. B. `release:publish` → „Welten veröffentlichen“). Nur angehakte Scopes landen in `oauth_codes.scope`. `audit_log` `oauth.consent`.
- [ ] `frontend/public/.htaccess`: vor der Content-Regel `RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]` und `RewriteRule ^(mcp|oauth/.*|\.well-known/oauth-(authorization-server|protected-resource)(/mcp)?)$ /api/index.php [END]`. Strato-Falle: unbekannte Pfade liefern sonst die SPA-Seite mit 200, deshalb den Inhalt der Antwort prüfen, nicht den Status.
- [ ] `ClientRegistry::register`: abgelehnte Rücksprungadressen mit Schema und Host (ohne Pfad und Query) per `error_log` protokollieren, damit Phase 13 die echten Adressen der Chat-Clients ablesen kann.
- [ ] `deploy.cmd`: `MCP_ISSUER`, `MCP_HTTPS_REDIRECTS`, `OPERATOR_USER_IDS` aus `deploy.env` in `backend/.env` schreiben, in einfachen Anführungszeichen, optional (fehlt der Wert, wird keine Zeile geschrieben). `deploy.env.example` und `backend/.env.example` mit Erklärung ergänzen. `MCP_HTTPS_REDIRECTS` startet mit `https://claude.ai/api/mcp/auth_callback`.
- [ ] Angular `features/account/`: Route `account` (mit Login-Wächter wie `profiles`), Einstieg über das Profilmenü. Liste der Apps als Karten: Name, Host, Scopes als Klartext-Chips, „verbunden am“, „zuletzt genutzt“ (oder „noch nie“). Knopf „Trennen“ mit Bestätigungsdialog („Die App verliert sofort den Zugriff. Neu verbinden geht jederzeit.“). Leerzustand: „Noch keine App verbunden“ plus ein Satz, wie man verbindet, mit ?-Symbol als Erklärung. `services/account.service.ts` mit `apps()` und `disconnect(family)`.
- [ ] Deploy backend und frontend. Probe gegen questoria.info: Discovery, 401 ohne Token, Anmeldung aus Claude Code (`claude mcp add --transport http questoria https://questoria.info/mcp`), Entwurf anlegen, Kontoseite, Trennen, 401 danach, Rate-Limit mit einem Skript unter `tools/m2/probes/`.
- [ ] Doku: `docs/code-map.md` (Feature `account`), `AGENTS.md` Content-Repository-Absatz (MCP auf dem Server aktiv), `backend/README.md` Betrieb. Phasenstand in README und `STATE.md`.

## Report-Back
