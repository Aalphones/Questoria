# Phase 3 · Jump and Run: Regeln und Bewegung

## Kontext

[Kontrakt](README.md#platformer) mit Sprungwerten · [ADR-004](../../../decisions/004-event-engine.md), [ADR-032](../../../decisions/032-renderer-licht-und-25d.md), `A/services/variation.ts` als Muster für reine Regeln, `docs/conventions/typescript.md`. Diese Phase baut nur Rechenregeln ohne Angular und ohne Oberfläche. Der Eventtyp erscheint noch nirgends.

## Umsetzung

- [ ] ADR-047 (042 bis 046 sind durch geparkte Pläne vergeben): 2D-Canvas ohne Bibliothek, Level aus Textzeilen, Kachelkoordinaten neben den Prozentwerten der Karten und den Metern der 3D-Szenen, feste Rechenschritte. Alternativen PixiJS und Babylon mit Grund der Ablehnung.
- [ ] `A/features/events/platformer/level.ts`: `parseLevel(config)` liefert Kacheln, Start, Ziel, Haltepunkte, Sammelstücke (ID `spalte:zeile`), Hindernisse mit Laufbereich und Tore mit Auslöser, Antwortflächen und Schranke. Falsche Form wirft einen Fehler mit Zeile und Spalte.
- [ ] `physics.ts`: Konstanten aus dem Kontrakt und `step(state, input, level)` für genau 1/60 Sekunde ohne Zugriff auf Uhr, DOM oder Zufall. Körper 0,8 breit und 1,4 hoch. Je Schritt erst waagerecht, dann senkrecht bewegen und auflösen.
- [ ] Beschleunigung 60, Bremsen 70, höchste Fallgeschwindigkeit 20. Loslassen im Steigen kürzt das Tempo nach oben auf 45 Prozent. Ein Sprung gelingt noch 0,1 Sekunden nach Verlassen der Kante, ein Tipp bis 0,12 Sekunden vor der Landung zählt.
- [ ] `=` trägt nur von oben und nur, wenn die Füße im vorigen Schritt darüber waren. Geschlossene Schranken sind fest. Antwortblöcke sind fest und zählen die Standzeit, die beim Verlassen auf null geht. Nach einer Antwort muss die Figur den Block verlassen, bevor er erneut zählt.
- [ ] Hindernisse laufen mit 1,5 Kacheln je Sekunde und kehren an Kante, Wand, Schranke und Stachel um. Ihre Berührungsfläche ist 0,7 Kacheln groß.
- [ ] `step` gibt Ereignisse zurück (`jump`, `land`, `item`, `checkpoint`, `hurt`, `gate`, `answer`, `goal`), damit Ton und Anzeige nichts selbst erkennen müssen. `gate` kommt je Tor einmal.
- [ ] `helpTarget(state, level)`: nächster Haltepunkt, höchstens der Auslöser des nächsten geschlossenen Tors. Steht die Figur in einem geschlossenen Tor, führt die Hilfe reihum auf die Antwortblöcke, damit die Frage ohne Sprung beantwortbar ist. Nach dem letzten Haltepunkt ist es das Ziel.
- [ ] `tools/platformer/probe.cjs`: übersetzt die Regeln wie `tools/m3/build.cjs`, vergleicht die Sprungtabelle beider Tempi aus `step` mit den erlaubten Werten und spielt das Level aus dem Kontrakt mit festen Eingaben ins Ziel. Ein Messwerkzeug, kein Test-Setup.

## Abnahmekriterien

- [ ] Die Probe bestätigt jeden erlaubten Abstand aus dem Stand und erreicht im Beispiellevel das Ziel.
- [ ] Dieselben Eingaben ergeben denselben Verlauf, unabhängig davon, in wie großen Zeitstücken gerechnet wird.
- [ ] Bei höchster Fallgeschwindigkeit fällt die Figur durch keine Fläche von einer Kachel Dicke.
- [ ] Ungleich lange Zeilen, zwei Starts und ein Tor ohne Schranke melden Zeile und Spalte. `npm run lint` und `npm run build` sind grün.

## Report-Back
