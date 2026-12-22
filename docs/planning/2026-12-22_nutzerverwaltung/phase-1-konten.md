# Phase 1 · Konten, Anmeldung und Verwaltung im Backend

## Kontext

[Kontrakt](README.md) · `backend/public/index.php`, B/Controllers/{AuthController,AccountController,ProfileController,SetupController}.php, B/Services/{AuthService,ContentFileService}.php, B/Repositories/{UserRepository,ProfileRepository}.php, B/Validators/{LoginValidator,CreateUserValidator,ProfileValidator}.php, B/OAuth/{Consent,Connections}.php, B/Auth/{Scopes,Audit}.php, B/Authoring/AssetValidator.php (Bildprüfung mit GD), [ADR-008](../../decisions/008-zugang-und-sitzung.md), `docs/conventions/php.md`. Vault: `topics/strato-shared-hosting.md` (keine Transaktion um DDL).

## Umsetzung

- [ ] ADR-046 „Ein Nutzer ist ein Spieler“ anlegen (042–045 sind im Plan persönliche Aufgaben vergeben): ersetzt in ADR-008 das Eltern-Login pro Gerät und den Satz zum fehlenden Verwaltungsweg. Offene Registrierung bleibt ausgeschlossen. ADR-008 mit Verweis versehen.
- [ ] Migration nach Kontrakt. Sie muss nach einem Abbruch erneut laufen können.
- [ ] `AuthService::login(string $login, …)`: mit `@` nach E-Mail suchen, sonst nach Anmeldename. Leerlauf-Hash und einheitliche Meldung „Name oder Passwort stimmt nicht“ behalten. Sperre erst nach richtigem Passwort melden (403, „Dieses Konto ist gesperrt“). `LoginValidator` nimmt `login` oder `email`, keine Formatprüfung der Adresse mehr.
- [ ] Fehlversuche in `AuthService` zählen, damit auch die Zustimmungsseite in `Consent` geschützt ist. Schlüssel ist SHA-256 aus kleingeschriebenem Login und `REMOTE_ADDR`, Fenster 15 Minuten, ab 10 Fehlern 429 ohne Passwortprüfung. Erfolg löscht den Eintrag, alte Einträge beim Schreiben entfernen.
- [ ] `AuthService::userFromToken`: 401, wenn `blocked_at` gesetzt ist oder `iat` kleiner als `sessions_from`. `publicUser` nach Kontrakt um `email` und `is_admin` erweitern. `role` vorerst weiter mitliefern, damit offene Tabs funktionieren.
- [ ] `UserRepository::endAccess(int $id)`: `sessions_from` auf jetzt, alle `mcp_tokens` des Nutzers `revoked = 1`, offene `oauth_codes` (`pending`, `approved`) auf `denied`. Aufrufen beim Sperren und beim Zurücksetzen durch den Betreiber. Beim eigenen Passwortwechsel nur `sessions_from` setzen und danach ein Cookie mit gleichem oder späterem `iat` ausstellen, verbundene Apps bleiben.
- [ ] `Consent`: Feld „Name oder E-Mail“ statt nur E-Mail, 403 und 429 verständlich anzeigen.
- [ ] `ProfileController::index`: Zeile des Nutzers liefern, bei mehreren die mit der kleinsten Nummer, bei keiner unter Sperre der `users`-Zeile eine mit Anzeigename gleich Anmeldename anlegen. `update` nur für diese Zeile. `create` und `delete` samt Routen entfernen.
- [ ] Feste Bilder: `ProfileValidator` akzeptiert als `avatar` nur Namen aus einer Konstante, die der Liste `AVAILABLE_AVATARS` im Frontend entspricht, oder `null`. Unveränderter Bestandswert bleibt erlaubt.
- [ ] Eigenes Bild, `PUT /api/profiles/{id}/avatar`: höchstens 2 MB, Typ aus dem Inhalt, höchstens 4096 Pixel je Seite vor dem Dekodieren prüfen, mit GD auf 512 × 512 mittig zuschneiden und als PNG neu schreiben (entfernt Ortsangaben aus Handyfotos). Ablage `backend/storage/avatars/<32 Hex>.png`, erst schreiben, dann Zeile ändern, dann die alte eigene Datei löschen. `storage/` ist in der Sicherung enthalten.
- [ ] `ContentFileService`: 32-stellige Hex-Namen aus `storage/avatars` liefern, aber nur dem Nutzer, dessen Zeile darauf zeigt, und dem Betreiber. Sonst 404. Feste Bilder wie bisher.
- [ ] `AccountController`: E-Mail und Passwort nach Kontrakt, beide verlangen das aktuelle Passwort. Das falsche aktuelle Passwort ergibt 422, nicht 401, sonst wirft `session-expired.interceptor.ts` den Nutzer raus.
- [ ] `B/Controllers/UserAdminController.php` mit den fünf Admin-Routen. Eine private Methode `requireOperator()` steht am Anfang jeder Methode und antwortet 404. Anmeldename 2–50 Zeichen ohne `@` und ohne Leerzeichen am Rand. Anlegen von Nutzer und Profilzeile in einer Transaktion. Sperren, Löschen und Umbenennen von Betreibern über diese Seite ergibt 409, das eigene Bild und der eigene Anzeigename bleiben änderbar.
- [ ] Löschen: in einer Transaktion `world_grants` des Nutzers entfernen, dann `users`. Scheitert der Fremdschlüssel (`23000`), zurückrollen und 409 „Dieser Nutzer hat eigene Welten oder Beiträge. Sperre ihn stattdessen.“ Danach das eigene Bild löschen.
- [ ] Weltzugriff des Betreibers nach Kontrakt: `B/Authoring/Access.php::visibleRelease` lässt Betreiber ohne Besitz, Freigabe und Community zu, auch bei `blocked = 1`, aber nur für Spielersitzungen und lesende MCP-Aufrufe. `contributable` und `contributionDraft` nutzen dieselbe Methode und behalten die strenge Prüfung, sonst dürfte der Betreiber zu fremden privaten Welten beitragen. `role` liefert `operator` statt `community`. `B/Services/ContentService.php::themes`: gleiche Regel in der Abfrage, neue Beziehung und Filter `operator`. Medien laufen über dieselbe Prüfung. [ADR-029](../../decisions/029-geschuetzte-auslieferung.md), Critical Rule 6 in `AGENTS.md` und `docs/operations/moderation.md` im selben Commit ergänzen.
- [ ] Jede Admin-Änderung über `Audit` protokollieren (`user.create`, `user.update`, `user.password`, `user.block`, `user.unblock`, `user.delete`), nie mit Passwort oder E-Mail.
- [ ] `POST /api/setup/user` bleibt für den ersten Nutzer einer leeren Installation, antwortet aber 404, sobald ein Nutzer existiert. `docs/knowledge/erster-account.md` entsprechend kürzen.

## Abnahmekriterien

- [ ] Gegen die Wegwerf-Datenbank: Anlegen ohne E-Mail, Anmelden mit Name und mit E-Mail, doppelte Namen auch in anderer Schreibweise 409.
- [ ] Sperren und Zurücksetzen beenden Sitzung und MCP-Zugriff mit dem nächsten Aufruf. Eigener Passwortwechsel meldet andere Geräte ab, das eigene nicht.
- [ ] Alle Admin-Routen antworten einem normalen Nutzer 404, ohne Sitzung 401. Fremdes eigenes Bild antwortet 404.
- [ ] Private Welt von Nutzer B ohne Freigabe: Der Betreiber erhält Katalogeintrag, Manifest, Episode und Medium, Nutzer C überall 404. Beitrag, Entwurf und Veröffentlichen an dieser Welt bleiben dem Betreiber verwehrt.
- [ ] Löschen eines Nutzers mit Welt ergibt 409 und ändert nichts, ohne Welt verschwinden Spielstände und Bild.
- [ ] Eine Textdatei mit Bildendung, ein Bild über 2 MB und ein übergroßes Bild werden mit verständlicher Meldung abgelehnt.
- [ ] Die Migration läuft zweimal, `composer lint` ist grün.

## Report-Back
