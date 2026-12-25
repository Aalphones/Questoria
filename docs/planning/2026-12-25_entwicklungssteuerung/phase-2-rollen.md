# Phase 2 · Drei Rollen und wirksame Rechte

## Kontext

[Kontrakt](README.md#kontrakt) · [ADR-054](../../decisions/054-drei-rollen-und-alles-per-mcp.md), [ADR-046](../../decisions/046-ein-nutzer-ist-ein-spieler.md). B/Auth/{Scopes,McpAuth}.php, B/OAuth/{Consent,Connections,GrantService}.php, B/Controllers/{UserAdminController,SetupController,ConceptController,GuideController}.php, B/Repositories/UserRepository.php, B/Services/AuthService.php, B/Mcp/AuthorTools.php (`identity`), B/Migrations/{MigrationRunner,AutoMigrator}.php samt `sql/039_user_accounts.sql` als Muster, `backend/public/index.php` (Routen). A: `app.routes.ts`, `routing/admin.guard.ts`, `features/users/`, `features/profile/`, `features/main-hub/`.

Fehlerklassen: Migrationen laufen beim ersten Aufruf nach dem Deploy von selbst und müssen nach einem Abbruch wiederholbar sein (Muster `PREPARE` wie in 039). Auf Strato kann phpMyAdmin die Fremdschlüsselprüfung erzwingen: in Fremdschlüssel-Reihenfolge arbeiten.

## Umsetzung

- [ ] Migration mit der nächsten freien Nummer (heute 043): `users.disabled_scopes VARCHAR(1024) NOT NULL DEFAULT ''`. `users.role` in drei wiederholbaren Schritten umstellen: ENUM um `autor` erweitern; solange der Spaltentyp noch `elternteil` enthält, alle vorhandenen Konten auf `autor` setzen; ENUM auf `('autor','spieler')` mit Vorgabe `spieler` verkleinern. Jeder Schritt prüft den Spaltentyp in `information_schema`, damit ein zweiter Lauf keine Spieler zu Autoren macht.
- [ ] `Scopes`: die sechs neuen Rechte in `ALL`, Obergrenzen je Rolle nach dem Kontrakt, `allowed($userId, $requested)` liest Rolle und `disabled_scopes` aus der Datenbank. Betreiber haben die volle Obergrenze, abgeschaltete Kontorechte wirken bei ihnen nicht. Unbekannte Konten bekommen nichts. Die lokale Teilmenge in `available()` um die neuen Rechte ergänzen.
- [ ] Prüfen, dass jede Stelle, die Rechte bestimmt, über `Scopes::allowed` geht (McpAuth, Consent, GrantService, Connections, Uploadpfade in `McpAuth::claimUpload`). Ein Upload-Schlüssel darf ein abgeschaltetes Kontorecht nicht umgehen.
- [ ] `Consent`: Beschriftungen für die sechs neuen Rechte. Konto ohne wirksames Recht bekommt „Dieses Konto darf nur spielen.“ statt der allgemeinen Meldung.
- [ ] Konzept- und Leitfaden-Routen unter `/api/` antworten für Spieler mit 403, `/api/oauth`-Verbindungen bleiben erreichbar, damit alte Zugänge trennbar sind.
- [ ] `UserAdminController`: Anlegen und Ändern nehmen `role` (`autor`, `spieler`) und `disabled_scopes` (nur Werte aus der Autor-Obergrenze) an. Betreiberkonten bleiben unveränderbar. Jede Änderung ins Protokoll. `SetupController` und `tools/m3/lib.php` verwenden `autor`.
- [ ] `AuthorTools::identity`: `roles` ist `betreiber`, `autor` oder `spieler`.
- [ ] A: Seite „Nutzer“ bekommt die Rollenwahl und je Recht einen Schalter mit kurzer Erklärung am i-Zeichen; die Vorgabe ist alles an. Für Spieler verschwinden Menüpunkte und Routen zu Konzepten, Leitfäden und verbundenen Apps (`authorGuard` neben `admin.guard.ts`).
- [ ] AGENTS.md (Abschnitt Content-Repository, Critical Rule 6) und `docs/glossary.md` um die Rollen ergänzen.

## Abnahmekriterien

- [ ] Die Migration läuft lokal zweimal ohne Fehler und ohne Rollenwechsel beim zweiten Lauf.
- [ ] Die Berechnung der Rechte steht nur in `Scopes`; kein weiterer Vergleich auf `users.role` entscheidet über ein MCP-Werkzeug.
- [ ] Ein Spielerkonto erhält lokal kein Token, ein Autorenkonto kein Betreiberrecht, auch wenn der Client es anfordert.
- [ ] `composer lint` und `tools/check.ps1` sind grün.

## Report-Back
