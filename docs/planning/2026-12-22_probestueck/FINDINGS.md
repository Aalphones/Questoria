# Phasenübergreifende Befunde

Format je Eintrag `- [ ] → Phase N: Erkenntnis, Fundstelle und Konsequenz`.

- [ ] → Phase 2: `takenThreads`, `takenButtons`, `openedBoxes` und `brokenCrates` in `physics.ts` merken sich die Zellobjekte des geladenen Levels. Zum Speichern unter `questoria.probe.v1` in `spalte:zeile` übersetzen und beim Laden zurück.
- [ ] → Phase 2: Haltepunkte nicht auf eine Fläche legen, auf der ein Schnittling läuft. Er schiebt eine stehende Figur sonst wieder in den Sturz.
- [x] → Phase 2: Sascha hat „flott“ gewählt. Umschalter und die beiden anderen Einstellungen sind in P1b entfernt, `probe.cjs` rechnet nur noch flott.
- [ ] → Phase 2: Zwischen zwei Nähkästchen gehören mindestens drei Kacheln Abstand, sonst bleibt die Figur beim Sprung dazwischen hängen. Hinter einem Kästchen mit Item braucht es mindestens fünf Kacheln Boden, weil das Item so weit vorausspringt.
- [ ] → Phase 2: Der Spielstand in `questoria.probe.v1` enthält seit P1b nur `isMusicOn`. Beim Erweitern dieses Feld erhalten.
- [ ] → Phase 2: Mehr Parallax-Ebenen werden durch die Farbmaske doppelt gezeichnet (grau und farbig). Bildrate mit `?messen=1` auf dem Telefon messen, bevor weitere Ebenen dazukommen, sonst die Ebenen vorab auf eigene Flächen zeichnen.
