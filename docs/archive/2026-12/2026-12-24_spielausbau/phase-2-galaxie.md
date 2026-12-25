# Phase 2 · Galaxie und Seiten rund ums Konto

## Kontext

Bausteine aus Phase 1 · Entwurf: „Anmeldung“, „Galaxie“, „Mein Profil“ (`galaxie.js` nur als Anschauung) · A/ui/galaxy-canvas/ (bleibt technisch unverändert, [ADR-025](../../../decisions/025-endlose-galaxiekarte.md)), A/features/main-hub/ mit `galaxy-filter`, `report-world`, `theme-card`, A/features/{auth,profile,account}/ und die in der Nutzerverwaltung entstandenen Seiten für Nutzer, Spielkonzepte und Designregeln, `_tokens.scss` Abschnitt „Galaxiekarte“, A/ui/galaxy-canvas/galaxy-palette.ts.

## Umsetzung

- [x] Die Galaxie behält Spirale, Ziehen, Zoomen, Tiefenebenen, entdeckbare und installierte Welten. Geändert werden nur die Farben (dunkler Grund, Werte des Entwurfs in die `--color-galaxy-*`-Tokens) und was darüber liegt.
- [x] Über der Karte: Menü oben links, Suche oben rechts, Heimkehr-Knopf nur bei Entfernung, unten links Name und Stand der gewählten Welt, unten rechts „Weiterspielen“ oder „Spielen“. `map-panel` und die Erfolgsliste entfallen hier.
- [x] Ein Tipp auf eine Welt wählt sie und fliegt hin, der Hauptknopf oder ein zweiter Tipp öffnet sie. Beim Öffnen der Seite ist die zuletzt gespielte Welt gewählt.
- [x] Suchblatt mit Titelsuche und „Alle, Meine, Geteilt, Community“ aus `galaxy-filter`. „Mehr“ neben dem Weltnamen öffnet Autor, Beschreibung, Erfolge und „Welt melden“.
- [x] Ohne Welten steht in der Mitte ein Satz und der Knopf „Verbundene Apps“.
- [x] Anmeldung, Mein Profil, Verbundene Apps, Nutzer, Spielkonzepte und Designregeln im neutralen Rahmen: Zurück oben links, Formulare als eine Spalte bis 380 Pixel, Listen in voller Breite. Inhalt und Abläufe bleiben. Auf jeder Seite rollt höchstens eine Fläche ([ADR-017](../../../decisions/017-vollbild-doktrin.md)).

## Abnahmekriterien

- [x] Alle Welten, die vorher auf der Galaxie zu sehen waren, stehen danach an derselben Stelle. Beleg: Bild vorher und nachher mit denselben Daten.
- [x] Von der Anmeldung bis in die nächste Mission sind es bei gewählter Welt höchstens drei Tipps.
- [x] Melden, Suchen, Filtern, Abmelden, Verbindung trennen, Nutzer anlegen und ein Konzept speichern funktionieren.
- [x] Alle Seiten bei 844 × 390, 390 × 844, 1180 × 820 und 1600 × 900 ohne abgeschnittenen Knopf. `npm run lint` und `npm run build` sind grün.

## Report-Back

Umgesetzt am 24.12.2026. Lint und Build grün. Sichtprobe und Bedienwege gegen eine API-Attrappe in den vier Größen, nicht gegen das echte Backend und nicht auf einem Gerät. Kein Deploy.

- **Galaxie:** dunkle Farben, Menü, Suche und Heimkehr oben, gewählte Welt unten links, Hauptknopf unten rechts. Kartenmitte und Maßstab sind gleich geblieben; die Karte füllt jetzt die ganze Höhe, deshalb sitzt alles um die halbe frühere Kopfleiste höher.
- **Rahmen der Kontoseiten:** neuer Baustein `ui/page-frame/`, Farben über `frame.neutral-theme`.
- **Höchstens drei Tipps:** Anmelden, „Weiterspielen“, Mission. Am Code geprüft (`openWorld` springt an die gespeicherte Stelle), nicht durchgespielt.

Abweichungen:

- Zoom-Knöpfe und Legende der Galaxie entfallen (Ecken-Regel). Gezoomt wird mit zwei Fingern oder Mausrad, per Tastatur nicht mehr.
- „Beschreibung“ unter „Mehr“ ist das Fach der Welt (`subject`), ein eigenes Beschreibungsfeld gibt es im Content nicht.
- Konzept, Leitfaden und Vorschlag behalten ihre Lesebreite; volle Breite haben die Listen.
- „Mein Profil“ hat zusätzlich „Designregeln“, „Nutzer“ (nur Betreiber) und „Abmelden“, weil die Kopfleiste auf Galaxie und Kontoseiten entfällt.
- Gemeldet wird die gewählte Welt, die Auswahlliste im Meldedialog entfällt.
