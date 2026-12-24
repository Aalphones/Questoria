# Phase 1 · Konten, Anmeldung und Verwaltung im Backend

**Status:** complete · 24.12.2026

## Kontext

[Kontrakt](README.md) · `backend/public/index.php`, B/Controllers/{AuthController,AccountController,ProfileController,SetupController}.php, B/Services/{AuthService,ContentFileService}.php, B/Repositories/{UserRepository,ProfileRepository}.php, B/Validators/{LoginValidator,CreateUserValidator,ProfileValidator}.php, B/OAuth/{Consent,Connections}.php, B/Auth/{Scopes,Audit}.php, B/Authoring/AssetValidator.php (Bildprüfung mit GD), [ADR-008](../../../decisions/008-zugang-und-sitzung.md), `docs/conventions/php.md`. Vault: `topics/strato-shared-hosting.md` (keine Transaktion um DDL).

## Umsetzung

- [x] ADR-046 „Ein Nutzer ist ein Spieler“ anlegen (042–045 sind im Plan persönliche Aufgaben vergeben): ersetzt in ADR-008 das Eltern-Login pro Gerät und den Satz zum fehlenden Verwaltungsweg. Offene Registrierung bleibt ausgeschlossen. ADR-008 mit Verweis versehen.
- [x] Migration nach Kontrakt. Sie muss nach einem Abbruch erneut laufen können.
- [x] `AuthService::login(string $login, …)`: mit `@` nach E-Mail suchen, sonst nach Anmeldename. Leerlauf-Hash und einheitliche Meldung „Name oder Passwort stimmt nicht“ behalten. Sperre erst nach richtigem Passwort melden (403, „Dieses Konto ist gesperrt“). `LoginValidator` nimmt `login` oder `email`, keine Formatprüfung der Adresse mehr.
- [x] Fehlversuche in `AuthService` zählen, damit auch die Zustimmungsseite in `Consent` geschützt ist. Schlüssel ist SHA-256 aus kleingeschriebenem Login und `REMOTE_ADDR`, Fenster 15 Minuten, ab 10 Fehlern 429 ohne Passwortprüfung. Erfolg löscht den Eintrag, alte Einträge beim Schreiben entfernen.
- [x] `AuthService::userFromToken`: 401, wenn `blocked_at` gesetzt ist oder `iat` kleiner als `sessions_from`. `publicUser` nach Kontrakt um `email` und `is_admin` erweitern. `role` vorerst weiter mitliefern, damit offene Tabs funktionieren.
- [x] `UserRepository::endAccess(int $id)`: `sessions_from` auf jetzt, alle `mcp_tokens` des Nutzers `revoked = 1`, offene `oauth_codes` (`pending`, `approved`) auf `denied`. Aufrufen beim Sperren und beim Zurücksetzen durch den Betreiber. Beim eigenen Passwortwechsel nur `sessions_from` setzen und danach ein Cookie mit gleichem oder späterem `iat` ausstellen, verbundene Apps bleiben.
- [x] `Consent`: Feld „Name oder E-Mail“ statt nur E-Mail, 403 und 429 verständlich anzeigen.
- [x] `ProfileController::index`: Zeile des Nutzers liefern, bei mehreren die mit der kleinsten Nummer, bei keiner unter Sperre der `users`-Zeile eine mit Anzeigename gleich Anmeldename anlegen. `update` nur für diese Zeile. `create` und `delete` samt Routen entfernen.
- [x] Feste Bilder: `ProfileValidator` akzeptiert als `avatar` nur Namen aus einer Konstante, die der Liste `AVAILABLE_AVATARS` im Frontend entspricht, oder `null`. Unveränderter Bestandswert bleibt erlaubt.
- [x] Eigenes Bild, `PUT /api/profiles/{id}/avatar`: höchstens 2 MB, Typ aus dem Inhalt, höchstens 4096 Pixel je Seite vor dem Dekodieren prüfen, mit GD auf 512 × 512 mittig zuschneiden und als PNG neu schreiben (entfernt Ortsangaben aus Handyfotos). Ablage `backend/storage/avatars/<32 Hex>.png`, erst schreiben, dann Zeile ändern, dann die alte eigene Datei löschen. `storage/` ist in der Sicherung enthalten.
- [x] `ContentFileService`: 32-stellige Hex-Namen aus `storage/avatars` liefern, aber nur dem Nutzer, dessen Zeile darauf zeigt, und dem Betreiber. Sonst 404. Feste Bilder wie bisher.
- [x] `AccountController`: E-Mail und Passwort nach Kontrakt, beide verlangen das aktuelle Passwort. Das falsche aktuelle Passwort ergibt 422, nicht 401, sonst wirft `session-expired.interceptor.ts` den Nutzer raus.
- [x] `B/Controllers/UserAdminController.php` mit den fünf Admin-Routen. Eine private Methode `requireOperator()` steht am Anfang jeder Methode und antwortet 404. Anmeldename 2–50 Zeichen ohne `@` und ohne Leerzeichen am Rand. Anlegen von Nutzer und Profilzeile in einer Transaktion. Sperren, Löschen und Umbenennen von Betreibern über diese Seite ergibt 409, das eigene Bild und der eigene Anzeigename bleiben änderbar.
- [x] Löschen: in einer Transaktion `world_grants` des Nutzers entfernen, dann `users`. Scheitert der Fremdschlüssel (`23000`), zurückrollen und 409 „Dieser Nutzer hat eigene Welten oder Beiträge. Sperre ihn stattdessen.“ Danach das eigene Bild löschen.
- [x] Weltzugriff des Betreibers nach Kontrakt: `B/Authoring/Access.php::visibleRelease` lässt Betreiber ohne Besitz, Freigabe und Community zu, auch bei `blocked = 1`, aber nur für Spielersitzungen und lesende MCP-Aufrufe. `contributable` und `contributionDraft` nutzen dieselbe Methode und behalten die strenge Prüfung, sonst dürfte der Betreiber zu fremden privaten Welten beitragen. `role` liefert `operator` statt `community`. `B/Services/ContentService.php::themes`: gleiche Regel in der Abfrage, neue Beziehung und Filter `operator`. Medien laufen über dieselbe Prüfung. [ADR-029](../../../decisions/029-geschuetzte-auslieferung.md), Critical Rule 6 in `AGENTS.md` und `docs/operations/moderation.md` im selben Commit ergänzen.
- [x] Jede Admin-Änderung über `Audit` protokollieren (`user.create`, `user.update`, `user.password`, `user.block`, `user.unblock`, `user.delete`), nie mit Passwort oder E-Mail.
- [x] `POST /api/setup/user` bleibt für den ersten Nutzer einer leeren Installation, antwortet aber 404, sobald ein Nutzer existiert. `docs/knowledge/erster-account.md` entsprechend kürzen.

## Abnahmekriterien

- [x] Gegen die Wegwerf-Datenbank: Anlegen ohne E-Mail, Anmelden mit Name und mit E-Mail, doppelte Namen auch in anderer Schreibweise 409.
- [x] Sperren und Zurücksetzen beenden Sitzung und MCP-Zugriff mit dem nächsten Aufruf. Eigener Passwortwechsel meldet andere Geräte ab, das eigene nicht.
- [x] Alle Admin-Routen antworten einem normalen Nutzer 404, ohne Sitzung 401. Fremdes eigenes Bild antwortet 404.
- [x] Private Welt von Nutzer B ohne Freigabe: Der Betreiber erhält Katalogeintrag, Manifest, Episode und Medium, Nutzer C überall 404. Beitrag, Entwurf und Veröffentlichen an dieser Welt bleiben dem Betreiber verwehrt.
- [x] Löschen eines Nutzers mit Welt ergibt 409 und ändert nichts, ohne Welt verschwinden Spielstände und Bild.
- [x] Eine Textdatei mit Bildendung, ein Bild über 2 MB und ein übergroßes Bild werden mit verständlicher Meldung abgelehnt.
- [x] Die Migration läuft zweimal, `composer lint` ist grün.

## Report-Back

Umgesetzt und lokal mit PHP 8.5.9 und MySQL 8.4.9 gegen eine leere Wegwerf-Datenbank geprüft. Alle 39 Migrationen liefen durch, danach die SQL-Datei 039 erneut. `composer lint` meldete für 112 Dateien keine Korrekturen. Kein Deploy.

- Einrichtung einmalig mit 201, danach 404. Anmeldung per Name und E-Mail erfolgreich. Namenskonflikt trotz anderer Großschreibung und doppelte Adresse ergaben 409. Zehn Fehlversuche im Browser sperrten auch die OAuth-Anmeldung mit 429. Nach Ablauf war die Zustimmung wieder möglich.
- Beide Geräte waren nach administrativem Zurücksetzen oder Sperren abgemeldet. Der MCP-Zugriff scheiterte beim nächsten Aufruf. Offene Zustimmungen und alle drei Tokenarten waren widerrufen. Beim eigenen Passwortwechsel blieben die aktuelle Sitzung und die App gültig. Ein falsches aktuelles Passwort ergab 422.
- Alle fünf Verwaltungsrouten ergaben ohne Sitzung 401 und für normale Nutzer 404. Die sechs Verwaltungsaktionen erschienen im Audit nur mit Kontonummern. Sperren, Umbenennen und Löschen des Betreibers ergaben 409.
- Fehlende Profilzeile nachgetragen, von zwei Zeilen nur die kleinste angeboten. Fremder Bildabruf und Wechsel auf das zusätzliche Profil ergaben 404. Ein rechteckiges Bild kam als 512 × 512 Pixel großes PNG zurück. Text und 4097 Pixel Breite ergaben 422, mehr als 2 MiB ergaben 413. Beim Bildwechsel verschwand die Vorgängerdatei.
- Der Betreiber sah die private Welt ohne Freigabe mit `relation: operator` und erhielt Manifest, Episode und Medium. Das dritte Konto bekam eine leere Katalogliste und für die Einzelabrufe 404. Bei Weltsperre blieb das Medium für den Betreiber abrufbar, nach Rückzug war das Manifest auch für ihn gesperrt. Die MCP-Übersicht enthielt keinen privaten Kanon. Beitrag, Quellzugriff, Entwurf und Veröffentlichung wurden abgewiesen.
- Löschen mit eigener Welt ergab 409 und ließ die zuvor entfernte Freigabe durch Rollback bestehen. Beim Konto ohne Welt verschwanden Spielstand, Freigabe und Bild.

🟡 Der lokale Lauf belegt die Migration unter MySQL. Die Prüfung bestehender Profile und der Serverumgebung bleibt wie geplant bei Phase 7.
