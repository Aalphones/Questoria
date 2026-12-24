# ADR-047 · Laufen und Springen auf 2D-Canvas ohne Bibliothek

Angenommen am 23.12.2026 für das [Probestück](../archive/2026-12/2026-12-22_probestueck/README.md). Ergänzt [ADR-019](019-panzoom-ohne-bibliothek.md) und [ADR-032](032-renderer-licht-und-25d.md).

## Entscheidung

Spielszenen zum Laufen und Springen zeichnet der Browser auf eine 2D-Canvas-Fläche. Eine Spielbibliothek kommt nicht dazu.

- **Level sind Textzeilen**, ein Zeichen je Kachel (`parseLevel` in `features/events/platformer/level.ts`). Ein Level ist damit im Diff lesbar und ohne Editor änderbar. Eine falsche Form wirft einen Fehler mit Zeile und Spalte.
- **Koordinaten zählen in Kacheln**, x nach rechts, y nach unten, Bezugspunkt der Figur ist die Mitte zwischen den Füßen. Das ist ein dritter Koordinatenvertrag neben den Prozentwerten der Karten und den Metern der 3D-Szenen und gilt nur hier.
- **Feste Rechenschritte von 1/60 Sekunde.** `step` rechnet genau einen Schritt und kennt weder Uhr noch Bildschirm noch Zufall. `FixedStepClock` zerlegt jedes Bild in solche Schritte und verwirft, was über 0,1 Sekunden hinausgeht. Gezeichnet wird die gemittelte Lage zwischen zwei Schritten. Sprünge sind dadurch auf jedem Gerät gleich weit, und Reichweiten lassen sich mit `tools/platformer/probe.cjs` nachrechnen.
- **`step` meldet Ereignisse** (Absprung, Landung, Federn, Faden, Knopf, Haltepunkt, Sturz, Brücke, Tür, Kästchen, Kiste, Beginn und Ende einer Wirkung). Ton und Anzeige leiten nichts selbst her.

- **Kräfte sind Teil des Zustands, nicht des Levels.** Schirm und Laterne stehen in `skills`, ein Level enthält nur Aufwind und Leuchtflächen. Ohne die Kraft wirken diese Kacheln wie Luft, deshalb kann ein Ort sichtbar und trotzdem verschlossen sein.
- **Farbe entsteht durch Wegnehmen.** Die Szene wird einmal farbig gezeichnet, darüber liegt eine graue Fläche mit `globalCompositeOperation = 'saturation'`, in die jeder Faden ein Loch schneidet. `ctx.filter` fehlt in Safari, ein zweites graues Bild kostet doppelten Speicher.
- **Was sich nie bewegt, wird vorab gezeichnet:** Häuser in Streifen von zehn Spalten, jede Parallax-Ebene auf eigener Fläche.

## Alternativen

- **PixiJS:** schnelleres Zeichnen über WebGL, dafür eine neue Abhängigkeit und ein zweiter Renderer neben Babylon.js. Kollision und Sprunggefühl, der schwierige Teil, bringt es nicht mit. Sichtbar sind rund 300 Kacheln und eine Handvoll Figuren, dafür reicht das Canvas.
- **Babylon.js:** ist für 3D-Szenen gesetzt. Für eine flache Kachelwelt lädt es ein Vielfaches des Spielcodes, und der Start auf dem Telefon wird langsamer.
- **Fertige Physik (Matter.js, Planck):** rechnet Körper mit Masse und Reibung. Ein gutes Sprunggefühl braucht Regeln, die physikalisch falsch sind: Absprung kurz nach der Kante, gekürzter Sprung beim Loslassen, Vorbeirutschen an Ecken.

## Grenzen

- Die Farbmaske läuft auf Saschas Telefon flüssig (höchstens 33 Millisekunden in den langsamsten 5 Prozent, gemessen am 23.12.2026). Trägt das Canvas sie mit den Bildern aus P4 nicht mehr, wechseln Häuser als Ganzes die Farbe.
- Keine Schrägen und keine bewegten Plattformen. Beides verlangt eine andere Kollision.
