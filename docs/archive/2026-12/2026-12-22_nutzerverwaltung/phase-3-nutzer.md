# Phase 3 · Seite „Nutzer“ für den Betreiber

Status: complete

## Kontext

[Kontrakt](README.md) (Admin-Routen) · A/ui/avatar-picker/ aus Phase 2, A/services/auth.service.ts (`is_admin`), A/features/profile/ als Muster für Aufbau und Stil, `docs/conventions/{angular,typescript,css}.md`. Kein Entwurf vorhanden, der Aufbau steht unten.

## Umsetzung

- [x] `A/services/user-admin.service.ts` und Route `/users` mit `admin.guard.ts`. Wer kein Betreiber ist, landet in der Galaxie. Die Sperre leistet der Server, der Wächter ist nur Bequemlichkeit.
- [x] Seite `/users`, höchstens 800 Pixel breit, Kopf „Nutzer“ mit Knopf „Neuer Nutzer“. Darunter eine Liste, je Zeile Bild, Anzeigename, Anmeldename, zuletzt angemeldet („noch nie“ möglich), Kennzeichen „Admin“ oder „Gesperrt“. Die Zeile öffnet das Bearbeiten. Bei schmalem Bildschirm werden Zeilen zu Karten.
- [x] Dialog „Neuer Nutzer“: Anmeldename, Passwort mit Anzeigen-Schalter und Knopf „Vorschlagen“ (drei zufällige deutsche Wörter mit Zahl, erzeugt mit `crypto.getRandomValues`), optional Anzeigename und E-Mail. Nach dem Anlegen einmalig eine Karte mit Adresse, Anmeldename und Passwort und dem Knopf „Kopieren“, mit Hinweis „Das Passwort wird danach nicht mehr angezeigt.“
- [x] Dialog „Nutzer bearbeiten“: Bild, Anzeigename, Anmeldename, E-Mail, „Neues Passwort setzen“, „Sperren“ oder „Entsperren“, „Löschen“. Sperren und Passwort nennen die Folge: „Wird überall sofort abgemeldet, auch in verbundenen Apps.“ Löschen verlangt das Eintippen des Anmeldenamens und nennt, dass der Spielstand mitgeht. 409 zeigt die Meldung des Servers und bietet „Sperren“ an.
- [x] Klein die Nummer aus `profile_id` mit Info-Knopf: „Diese Nummer nennst du Claude oder ChatGPT, wenn Aufgaben für diesen Nutzer angepasst werden sollen.“ Dieselbe Zeile auf „Mein Profil“. Beides erst mit dem Plan persönliche Aufgaben einblenden, hier nur den Platz in der Vorlage vorsehen, kein leeres Element.
- [x] Bei Betreibern fehlen „Sperren“, „Löschen“ und das Feld Anmeldename. Das eigene Passwort ändert der Betreiber unter „Mein Profil“.
- [x] Galaxie: `WorldRelation` in A/models/content.types.ts und `GalaxyFilterId` in A/features/main-hub/galaxy-filter/ um `operator` ergänzen. Filter „Alle Nutzer“ nur bei `is_admin`. Fremde private Welten tragen den Namen des Eigentümers und das Kennzeichen „Privat“, gesperrte „Gesperrt“.
- [x] Menüeintrag „Nutzer“ in der Kopfleiste, nur bei `is_admin`. `docs/code-map.md` ergänzen.

## Abnahmekriterien

- [x] Vollständiger Weg im Browser: anlegen, kopieren, in zweitem Browserfenster anmelden, spielen, Passwort neu setzen (zweites Fenster fliegt raus), sperren, entsperren, löschen.
- [x] Doppelter Name, zu kurzes Passwort und Netzfehler zeigen eine verständliche Meldung, Eingaben bleiben stehen.
- [x] Ein normaler Nutzer sieht weder Menüeintrag noch Seite noch den Filter „Alle Nutzer“.
- [x] Der Betreiber öffnet und spielt im Browser eine private Welt eines anderen Nutzers ohne Freigabe.
- [x] Ein Erstnutzer kann ohne Erklärung einen Nutzer anlegen: höchstens zwei Pflichtfelder, ein Hauptknopf.
- [x] Bedienbar mit Tastatur und bei 360 Pixel Breite. `npm run lint` und `npm run build` sind grün.

## Report-Back

- „Nutzer“ öffnet die Verwaltung über das Profilmenü. Die Liste zeigt Anmeldung, Bild und Kontostatus. Der Passwortvorschlag besteht aus drei deutschen Wörtern und acht Ziffern. Die Zugangsdaten verschwinden beim Schließen. Die Nummer des Spielprofils bleibt bis zu den persönlichen Aufgaben ausgeblendet.
- Der Betreiber kann fremde private und gesperrte Welten im Filter „Alle Nutzer“ erkennen und öffnen. Der Katalog liefert dafür den Sperrstatus zusätzlich zur Beziehung und zur Sichtbarkeit.
- Browserprobe bei 360 Pixeln mit zwei getrennten Sitzungen gegen PHP und eine isolierte MySQL-8.4-Datenbank. Geprüft sind Anlegen, Kopierinhalt, Spiel, Bild- und Namensänderung, Passwortwechsel, Sitzungswiderruf, Sperre, Entsperren, Löschkonflikt, Löschung samt Spielstand sowie Menü- und API-Zugriff. Typecheck, Angular-Lint, Build und PHP-Lint sind grün. Der Build meldet weiterhin Größenwarnungen für bestehende Stylesheets.
- 🟡 Die Browserprobe hat den geschriebenen Text der Zwischenablage abgefangen. Die reale Systemzwischenablage und verbundene Apps wurden in dieser Phase nicht erneut geprüft. Auslieferung in Phase 7.
