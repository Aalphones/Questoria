# Phasenübergreifende Befunde

Format je Eintrag `- [ ] → Phase N: Erkenntnis, Fundstelle und Konsequenz`.

- [x] → Phase 2: `takenThreads`, `takenButtons`, `openedBoxes` und `brokenCrates` in `physics.ts` merken sich die Zellobjekte des geladenen Levels. Zum Speichern unter `questoria.probe.v1` in `spalte:zeile` übersetzen und beim Laden zurück. `brokenCrates` wird bewusst nicht gespeichert, siehe Report-Back.
- [x] → Phase 2: Haltepunkte nicht auf eine Fläche legen, auf der ein Schnittling läuft. Er schiebt eine stehende Figur sonst wieder in den Sturz.
- [x] → Phase 2: Sascha hat „flott“ gewählt. Umschalter und die beiden anderen Einstellungen sind in P1b entfernt, `probe.cjs` rechnet nur noch flott.
- [x] → Phase 2: Zwischen zwei Nähkästchen gehören mindestens drei Kacheln Abstand, sonst bleibt die Figur beim Sprung dazwischen hängen. Hinter einem Kästchen mit Item braucht es mindestens fünf Kacheln Boden, weil das Item so weit vorausspringt.
- [x] → Phase 2: Der Spielstand in `questoria.probe.v1` enthält seit P1b nur `isMusicOn`. Beim Erweitern dieses Feld erhalten.
- [x] → Phase 2: Mehr Parallax-Ebenen werden durch die Farbmaske doppelt gezeichnet (grau und farbig). Bildrate mit `?messen=1` auf dem Telefon messen, bevor weitere Ebenen dazukommen, sonst die Ebenen vorab auf eigene Flächen zeichnen. Ebenen und Häuser liegen seit P2 auf eigenen Flächen, gezeichnet wird die Szene nur einmal.
- [x] → Phase 3: Der Atelier-Dialog in `probe.html` und `probe.ts` (`offers`, `enterAtelier`, `repair`) ist ein Platzhalter und entfällt. Schnittstelle zum Spiel bleibt: `atelierEntered` hält die Schleife an, `ProbeGame.leaveAtelier` übernimmt die geflickten Stücke und setzt Romy vor die Ateliertür.
- [x] → Phase 3: Der Spielstand liegt in `probe-store.ts` (`ProbeSave`) und wird von `ProbeGame` geführt, ein eigenes `probe-state.ts` mit Fäden und Haltepunkt wäre doppelt. Fadenzahl entsteht aus den Funden, für Preise fehlt noch ein Feld für Ausgegebenes.
- [x] → Phase 3: Die Zeile „Such dir eins aus“ steht im Platzhalter-Dialog, „Alles bunt. Fast alles.“ fehlt noch ganz. Die übrigen Zeilen stehen in `probe-lines.ts`.
- [x] → Phase 4: Häuser zeichnet `HouseArtist` in vorab gerechnete Streifen von zehn Spalten (`ProbeScenery`), Hintergrund und Vordergrund liegen auf eigenen Flächen. Bilder lassen sich dort je Haus und Ebene einsetzen, ohne die Schleife zu ändern.
- [ ] → Phase 4: Mit dem Schirm trägt ein Sprung elf statt fünf Kacheln weit. Nach jeder Änderung an Turm oder Hof `tools/platformer/probe.cjs` laufen lassen, ein höheres Kästchen als Trittstufe reichte schon, um eine Hofstrecke ohne Laterne zu öffnen.
- [x] → Phase 4: Stücke, Romy, Zwirn, Einrichtung und Fensterblick im Atelier sind eigene Bausteine aus SVG und CSS (`probe/atelier/*-art/`, `probe/town/`). Bilder lassen sich je Baustein einsetzen, Vorschau und Schluss nutzen dieselben.
- [ ] → Phase 4: `atelier.scss` liegt über der Warnschwelle des Builds (5,72 kB statt 4 kB). Mit Bildern sollten gezeichnete Formen wie Tisch und Tür entfallen.
- [x] → Phase 4b: Turm und Hof setzen ihre Häuser weiter aus Spalten zusammen (`probe-scenery.ts`, `paintFacades`): in der Vorschau stehen im Turm dreimal dasselbe Haus nebeneinander und zweimal übereinander. Sascha will keine gestapelten oder angeschnittenen Häuser; auf den Dächern steht deshalb seit `659c6ce` jedes Haus als ganzes Bild (`Section.buildings`). Sobald die Welt Bilder liefert, wird das in Turm und Hof sichtbar: vorher ansehen und wie die Dächer lösen oder Sascha zeigen.
- [x] → Phase 4b: Hochladen nur die Bilder, deren Name in `assets.ts` steht (53). Das Bauskript im Scratchpad legt zusätzlich `facade.row.a.webp` an, die ist unbenutzt.
- [ ] → Phase 5: Mit Bildern steht im Turm unten weiter dreimal dasselbe Haus nebeneinander, im Hof wiederholt sich die Rückwand sichtbar als Raster (`probe-scenery.ts`, `paintFacades` und `paintShadedFacade`). Ansichten liegen als Artefakte „probestueck-turm-mit-bildern“ und „probestueck-hof-mit-bildern“ bei Sascha, Umbau nur nach Urteil.
- [ ] → Phase 5: Auf dem Telefon noch ungeprüft sind das Halten beim Flicken, die Musik des Plattenspielers, das Tempo von Kamerablick und Farbwelle und ein durchgehender Lauf durch beide Orte.
- [ ] → Phase 5: Im Atelier sind Tisch und Tür noch gezeichnet, die Laterne ist um ein Mehrfaches größer als Romy. Nur Optik, erst nach Saschas Urteil anfassen.
