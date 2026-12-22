# P1 · Laufen und Springen, Probe mit dem Daumen

## Kontext

[Regeln und Kontrakt](README.md) · [Phase 3](../2026-12-22_neue-spielmodi/phase-3-bewegung.md) und [Phase 4](../2026-12-22_neue-spielmodi/phase-4-spiel.md) der neuen Spielmodi als Vorarbeit, davon gelten Kollision, Steuerung und Pausenverhalten, **nicht** Tore, Fragen, Hilfe und Autorenanbindung · `A/ui/galaxy-canvas/galaxy-canvas.ts` (Canvas, Größe, Schleife), `A/features/events/pokemon-catch/pokemon-catch.ts` (Zeiger außerhalb von Angular, Aufräumen), `A/app.routes.ts`, `docs/conventions/{angular,typescript,css}.md`, [ADR-017](../../decisions/017-vollbild-doktrin.md). Fehlerklassen: `knowledge/sprachen/typescript.md` und `knowledge/frameworks/css-architecture.md` gelesen, für diese Phase keine einschlägig.

## Umsetzung

- [ ] ADR-047 (für diesen Zweck reserviert): 2D-Canvas ohne Bibliothek, Level aus Textzeilen, Kachelkoordinaten, feste Rechenschritte. Alternativen PixiJS und Babylon mit Grund der Ablehnung.
- [ ] `A/features/events/platformer/level.ts`: `parseLevel(rows)` mit 10 bis 40 Zeilen und 20 bis 160 Spalten, alle gleich lang. Zeichen `.` Luft, `#` Block, `=` von unten durchspringbar, `~` Markise, `^` Dachrinne mit Sturz, `o` Faden, `*` Knopf, `w` Schnittling, `C` Haltepunkt, `S` Start, `Z` Ausgang. Falsche Form wirft einen Fehler mit Zeile und Spalte.
- [ ] `physics.ts`: `step(state, input, level, tuning)` rechnet genau 1/60 Sekunde, ohne Uhr, DOM oder Zufall, und gibt Ereignisse zurück (`jump`, `land`, `bounce`, `thread`, `button`, `checkpoint`, `fall`, `exit`). Körper 0,8 × 1,4 Kacheln, erst waagerecht, dann senkrecht auflösen, höchste Fallgeschwindigkeit 20.
- [ ] Verzeihende Steuerung: Sprung noch 0,1 Sekunden nach der Kante, Tipp bis 0,12 Sekunden vor der Landung zählt, Loslassen kürzt den Sprung auf 45 Prozent. Stößt der Kopf mit weniger als 0,3 Kacheln an eine Ecke, rutscht die Figur daran vorbei.
- [ ] Markise federt mit Tempo 24 nach oben. Schnittling läuft mit 1,5 Kacheln je Sekunde und kehrt an Kante und Wand um. Von oben getroffen federt er mit 20 und faltet sich für drei Sekunden zusammen, von der Seite schiebt er die Figur nur weg.
- [ ] `tuning` mit drei Einstellungen für die Probe:

| Name | Lauftempo | Schwerkraft | Absprung | Sprunghöhe |
|---|---|---|---|---|
| gemütlich | 4,5 | 40 | 16 | 3,2 |
| flott | 6,5 | 44 | 17 | 3,3 |
| wild | 8 | 50 | 18,5 | 3,4 |

- [ ] `A/features/probe/probe.ts` mit Route `/probe` hinter `authGuard`. Canvas füllt die Bühne, sichtbar sind elf Zeilen im Querformat und mindestens zehn Spalten im Hochformat. Die Schleife läuft außerhalb von Angular, verarbeitet höchstens 0,1 Sekunden je Bild und zeichnet gemittelte Lagen.
- [ ] Kamera folgt weich mit einem Viertel Vorlauf in Laufrichtung, senkrecht erst nach der Landung oder wenn die Figur das mittlere Drittel verlässt.
- [ ] Steuerung: Pfeile oder A und D, Sprung mit Leertaste, Pfeil hoch oder W, Pause mit Escape. Am Finger zwei Flächen unten links und eine große unten rechts, je mindestens 72 Pixel, gleichzeitig bedienbar. Bei `pointercancel`, Fokusverlust und verdecktem Tab alle Eingaben lösen und pausieren.
- [ ] Rückmeldung schon mit einfachen Formen: Figur streckt sich beim Absprung und staucht bei der Landung, Staub, Faden fliegt zur Anzeige, kurzer Ton je Ereignis (WebAudio, Fadentöne steigen innerhalb von zwei Sekunden die Tonleiter hinauf). Bei reduzierter Bewegung nur Zustandswechsel und Ton.
- [ ] Probelevel mit 80 Spalten und 20 Zeilen: ebene Strecke, drei Lücken (1, 2, 3 Kacheln), Treppe aus Plattformen, Markise auf ein hohes Dach, zwei Schnittlinge, eine Fadenreihe im Sprungbogen, ein Knopf auf einem Umweg.
- [ ] Umschalter für die drei Einstellungen im Pausenmenü, dazu „Von vorn“. `?messen=1` zeigt Bilder je Sekunde und die langsamsten 5 Prozent.
- [ ] `tools/platformer/probe.cjs` rechnet für jede Einstellung die erreichbaren Abstände aus `step` und spielt das Probelevel mit festen Eingaben durch. Ein Messwerkzeug, kein Test-Setup.
- [ ] `docs/code-map.md` um beide Ordner ergänzen. Nach Freigabe Frontend ausliefern und Sascha die Adresse nennen.

## Abnahmekriterien

- [ ] Die Probe erreicht in allen drei Einstellungen den Ausgang, und dieselben Eingaben ergeben bei jeder Bildrate denselben Verlauf.
- [ ] Laufen halten und springen geht mit zwei Fingern. Nach einem Tabwechsel läuft keine Eingabe weiter.
- [ ] Zehnmal öffnen und verlassen hinterlässt keine laufende Schleife.
- [ ] Sascha hat auf dem Telefon gespielt und eine Einstellung gewählt. Seine Worte stehen im Report-Back, die gewählten Werte in der README. Sagt er „fühlt sich nicht gut an“, wird hier nachgebessert. Bis dahin meldet die Station nicht fertig.
- [ ] `npm run lint` und `npm run build` sind grün.

## Report-Back
