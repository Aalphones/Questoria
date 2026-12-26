# Phase 2 · Drei Rollen und wirksame Rechte

## Kontext

[Kontrakt](README.md#kontrakt) · [ADR-054](../../../decisions/054-drei-rollen-und-alles-per-mcp.md), [ADR-046](../../../decisions/046-ein-nutzer-ist-ein-spieler.md). B/Auth/{Scopes,McpAuth}.php, B/OAuth/{Consent,Connections,GrantService}.php, B/Controllers/{UserAdminController,SetupController,ConceptController,GuideController}.php, B/Repositories/UserRepository.php, B/Services/AuthService.php, B/Mcp/AuthorTools.php (`identity`), B/Migrations/{MigrationRunner,AutoMigrator}.php samt `sql/039_user_accounts.sql` als Muster, `backend/public/index.php` (Routen). A: `app.routes.ts`, `routing/admin.guard.ts`, `features/users/`, `features/profile/`, `features/main-hub/`.

Fehlerklassen: Migrationen laufen beim ersten Aufruf nach dem Deploy von selbst und müssen nach einem Abbruch wiederholbar sein (Muster `PREPARE` wie in 039). Auf Strato kann phpMyAdmin die Fremdschlüsselprüfung erzwingen: in Fremdschlüssel-Reihenfolge arbeiten.

## Umsetzung

- [x] Migration mit der nächsten freien Nummer (heute 043): `users.disabled_scopes VARCHAR(1024) NOT NULL DEFAULT ''`. `users.role` in drei wiederholbaren Schritten umstellen: ENUM um `autor` erweitern; solange der Spaltentyp noch `elternteil` enthält, alle vorhandenen Konten auf `autor` setzen; ENUM auf `('autor','spieler')` mit Vorgabe `spieler` verkleinern. Jeder Schritt prüft den Spaltentyp in `information_schema`, damit ein zweiter Lauf keine Spieler zu Autoren macht.
- [x] `Scopes`: die sechs neuen Rechte in `ALL`, Obergrenzen je Rolle nach dem Kontrakt, `allowed($userId, $requested)` liest Rolle und `disabled_scopes` aus der Datenbank. Betreiber haben die volle Obergrenze, abgeschaltete Kontorechte wirken bei ihnen nicht. Unbekannte Konten bekommen nichts. Die lokale Teilmenge in `available()` um die neuen Rechte ergänzen.
- [x] Prüfen, dass jede Stelle, die Rechte bestimmt, über `Scopes::allowed` geht (McpAuth, Consent, GrantService, Connections, Uploadpfade in `McpAuth::claimUpload`). Ein Upload-Schlüssel darf ein abgeschaltetes Kontorecht nicht umgehen.
- [x] `Consent`: Beschriftungen für die sechs neuen Rechte. Konto ohne wirksames Recht bekommt „Dieses Konto darf nur spielen.“ statt der allgemeinen Meldung.
- [x] Konzept- und Leitfaden-Routen unter `/api/` antworten für Spieler mit 403, `/api/oauth`-Verbindungen bleiben erreichbar, damit alte Zugänge trennbar sind.
- [x] `UserAdminController`: Anlegen und Ändern nehmen `role` (`autor`, `spieler`) und `disabled_scopes` (nur Werte aus der Autor-Obergrenze) an. Betreiberkonten bleiben unveränderbar. Jede Änderung ins Protokoll. `SetupController` und `tools/m3/lib.php` verwenden `autor`.
- [x] `AuthorTools::identity`: `roles` ist `betreiber`, `autor` oder `spieler`.
- [x] A: Seite „Nutzer“ bekommt die Rollenwahl und je Recht einen Schalter mit kurzer Erklärung am i-Zeichen; die Vorgabe ist alles an. Für Spieler verschwinden Menüpunkte und Routen zu Konzepten, Leitfäden und verbundenen Apps (`authorGuard` neben `admin.guard.ts`).
- [x] AGENTS.md (Abschnitt Content-Repository, Critical Rule 6) und `docs/glossary.md` um die Rollen ergänzen.

## Abnahmekriterien

- [x] Die Migration läuft lokal zweimal ohne Fehler und ohne Rollenwechsel beim zweiten Lauf.
- [x] Die Berechnung der Rechte steht nur in `Scopes`; kein weiterer Vergleich auf `users.role` entscheidet über ein MCP-Werkzeug.
- [x] Ein Spielerkonto erhält lokal kein Token, ein Autorenkonto kein Betreiberrecht, auch wenn der Client es anfordert.
- [x] `composer lint` und `tools/check.ps1` sind grün.

## Report-Back

Umgesetzt am 26.12.2026, nicht ausgeliefert.

**Belegt:** Migration 044 lief auf MySQL zweimal ohne Rollenwechsel, auch nach einem Abbruch hinter jedem der drei Schritte. 33 Proben über HTTP und OAuth und 21 Browserproben (auch 390 px breit) liefen gegen das echte Backend mit Wegwerf-Datenbank: Ein Spielerkonto erhält kein Token, ein Autorenkonto trotz Anforderung kein Betreiberrecht, abgeschaltete Kontorechte wirken sofort. `composer lint` und `tools/check.ps1` sind grün. **Nicht belegt:** MariaDB auf questoria.info und echte Clients; das gehört zu Phase 8.

**Abweichungen vom Plan:**

- Die Migration trägt die Nummer 044, 043 war belegt.
- Die Verbindungsrouten heißen `/api/account/apps`, nicht `/api/oauth`. Für Spieler bleiben sie erreichbar, die Oberfläche zeigt sie ihnen aber nicht. Trennen kann ein zurückgestuftes Konto deshalb nur über die API; die Verbindungen sind ohnehin wirkungslos.
- Tokens tragen jetzt die volle Zustimmung statt der gerade wirksamen Rechte. Sonst wäre ein vorübergehend abgeschaltetes Kontorecht nach der nächsten Erneuerung bis zum neuen Verbinden weg.
- Vorbereitete Uploads und Leseadressen für Konzeptdateien prüfen das Kontorecht ebenfalls, sonst hätten sie bis zu zehn Minuten weiter gegolten.
- Die Beschriftungen im Browser stehen in `models/scopes.ts`, weil Kontoseite und Nutzerverwaltung sie teilen.

**Folge für Sascha:** Nach der Auslieferung sind alle vorhandenen Konten Autoren. Wer nur spielen soll, wird auf der Seite „Nutzer“ zurückgestuft.
