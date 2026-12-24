# P1b · Items, Stoffknöpfe und Musik

Eingeschoben am 23.12.2026 auf Saschas Wunsch nach der Probe von P1: schickere Knöpfe, Items wie in klassischen Jump and Runs und Hintergrundmusik beim Laufen. Alles entsteht im Probelevel, P2 übernimmt es in die drei Abschnitte.

## Kontext

[Regeln und Kontrakt](README.md) · [P1](phase-1-bewegung.md) · `A/features/events/platformer/`, `A/features/probe/`, `tools/platformer/probe.cjs`.

## Umsetzung

- [x] **Nähkästchen** (`?`, `M`, `F`, `G` im Level): Block in der Luft, öffnet sich einmal beim Anspringen von unten. `?` gibt drei Fäden, die anderen ein Item. Das Item springt im Bogen voraus, damit auch eine weiterrennende Figur es trifft, kehrt an Wänden und Abgründen um und geht nie verloren.
- [x] **Nadelmagnet** (acht Sekunden): zieht Fäden im Umkreis von 4,5 Kacheln an.
- [x] **Flitzeschuhe** (acht Sekunden): 1,5-faches Lauftempo, weiteste Lücke acht statt fünf Kacheln, Faden als Spur.
- [x] **Riesenknopf** (acht Sekunden): 1,6-fache Größe, faltet Schnittlinge im Vorbeilaufen, bricht Kisten (`x`) auf. Wächst erst, wenn der Platz reicht.
- [x] Wirkungen lassen sich verbinden, erneutes Einsammeln frischt auf, in den letzten zwei Sekunden blinken sie. Kein neuer Knopf, keine zusätzliche Anzeige.
- [x] Probelevel auf 140 Spalten verlängert: Magnet am Anfang, Riesenknopf vor dem Haus mit Kisten, Flitzeschuhe vor der Lücke von sechs Kacheln (mit Trittbrett für den Weg ohne).
- [x] Steuerung, Pause und Menü als genähte Stoffknöpfe, die beim Drücken sichtbar nachgeben. Fadenzahl als Stoffschild, neue Zahlen hüpfen.
- [x] Musik als eigene WebAudio-Schleife, sechzehn Takte in C-Dur. Bass und Akkorde laufen immer, Melodie und Rassel beim Laufen, mit Flitzeschuhen schneller. Schalter „Musik“ im Pausenmenü, wird gemerkt.
- [x] Farben des Nachtateliers für die gezeichneten Formen (Petrol, Senfgelb, Rot). Umschalter und die beiden nicht gewählten Einstellungen entfernt.
- [x] Nach Freigabe ausliefern, Sascha spielt auf dem Telefon.

## Abnahmekriterien

- [x] Das Level ist ohne jedes Item zu schaffen, verlieren kann man weiterhin nicht.
- [x] Gleiche Eingaben ergeben mit und ohne Items bei jeder Bildrate denselben Verlauf.
- [x] In der Pause, nach dem Verlassen und mit ausgeschalteter Musik ist es still.
- [ ] Sascha hat Items, Knöpfe und Musik auf dem Telefon gespielt und bestätigt.

## Report-Back

Umgesetzt am 23.12.2026.

- `node tools/platformer/probe.cjs`: alles erreicht. Jedes Kästchen geht vom Boden aus auf, jede Wirkung dauert 8,00 Sekunden, der Durchgang mit sieben Fäden öffnet sich nur für die große Figur. Der Hauptweg ohne Items dauert 21,9 Sekunden ohne Sturz.
- Kopfloser Chrome gegen den Build: Zwei-Finger-Steuerung, Unterbrechungen, zehnmaliges Öffnen und Verlassen und Tastaturlauf mit allen drei Items bis zum Ausgang bestanden. 59 Bilder je Sekunde am Rechner in Telefongröße. Musikpegel gemessen: hörbar beim Laufen und Stehen, null in der Pause und ausgeschaltet.
- `npm run lint` und `npm run build` sind grün.
- Ungeprüft: Klang der Musik mit dem Ohr, Bildrate auf Saschas Telefon, Safari.
