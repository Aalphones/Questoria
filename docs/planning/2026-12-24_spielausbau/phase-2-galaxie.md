# Phase 2 · Galaxie und Seiten rund ums Konto

## Kontext

Bausteine aus Phase 1 · Entwurf: „Anmeldung“, „Galaxie“, „Mein Profil“ (`galaxie.js` nur als Anschauung) · A/ui/galaxy-canvas/ (bleibt technisch unverändert, [ADR-025](../../decisions/025-endlose-galaxiekarte.md)), A/features/main-hub/ mit `galaxy-filter`, `report-world`, `theme-card`, A/features/{auth,profile,account}/ und die in der Nutzerverwaltung entstandenen Seiten für Nutzer, Spielkonzepte und Designregeln, `_tokens.scss` Abschnitt „Galaxiekarte“, A/ui/galaxy-canvas/galaxy-palette.ts.

## Umsetzung

- [ ] Die Galaxie behält Spirale, Ziehen, Zoomen, Tiefenebenen, entdeckbare und installierte Welten. Geändert werden nur die Farben (dunkler Grund, Werte des Entwurfs in die `--color-galaxy-*`-Tokens) und was darüber liegt.
- [ ] Über der Karte: Menü oben links, Suche oben rechts, Heimkehr-Knopf nur bei Entfernung, unten links Name und Stand der gewählten Welt, unten rechts „Weiterspielen“ oder „Spielen“. `map-panel` und die Erfolgsliste entfallen hier.
- [ ] Ein Tipp auf eine Welt wählt sie und fliegt hin, der Hauptknopf oder ein zweiter Tipp öffnet sie. Beim Öffnen der Seite ist die zuletzt gespielte Welt gewählt.
- [ ] Suchblatt mit Titelsuche und „Alle, Meine, Geteilt, Community“ aus `galaxy-filter`. „Mehr“ neben dem Weltnamen öffnet Autor, Beschreibung, Erfolge und „Welt melden“.
- [ ] Ohne Welten steht in der Mitte ein Satz und der Knopf „Verbundene Apps“.
- [ ] Anmeldung, Mein Profil, Verbundene Apps, Nutzer, Spielkonzepte und Designregeln im neutralen Rahmen: Zurück oben links, Formulare als eine Spalte bis 380 Pixel, Listen in voller Breite. Inhalt und Abläufe bleiben. Auf jeder Seite rollt höchstens eine Fläche ([ADR-017](../../decisions/017-vollbild-doktrin.md)).

## Abnahmekriterien

- [ ] Alle Welten, die vorher auf der Galaxie zu sehen waren, stehen danach an derselben Stelle. Beleg: Bild vorher und nachher mit denselben Daten.
- [ ] Von der Anmeldung bis in die nächste Mission sind es bei gewählter Welt höchstens drei Tipps.
- [ ] Melden, Suchen, Filtern, Abmelden, Verbindung trennen, Nutzer anlegen und ein Konzept speichern funktionieren.
- [ ] Alle Seiten bei 844 × 390, 390 × 844, 1180 × 820 und 1600 × 900 ohne abgeschnittenen Knopf. `npm run lint` und `npm run build` sind grün.

## Report-Back
