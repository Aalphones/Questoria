# P2 · Dächer, Farbe und zwei Kräfte

## Kontext

[Regeln und Kontrakt](README.md) mit Fadentabelle · Ergebnis und gewählte Einstellung aus [P1](phase-1-bewegung.md) und Items aus [P1b](phase-1b-items.md) · `A/features/events/platformer/`, `A/features/probe/`, `docs/conventions/typescript.md`. Weiter mit einfachen Formen, aber schon in den Farben des Nachtateliers: warmes Abendlicht, tiefes Petrol, Senfgelb, Rot.

## Umsetzung

- [ ] `physics.ts` um zwei Kräfte erweitern. **Schirm:** Sprung in der Luft gehalten begrenzt das Fallen auf 2,5 Kacheln je Sekunde, in Aufwind (`u`) steigt die Figur mit 7. **Laterne:** Leuchtflächen (`l`) sind nur fest, wenn sie höchstens sechs Kacheln entfernt sind, und bleiben fest, solange die Figur darauf steht. Ohne die Kraft wirken `u` und `l` nicht.
- [ ] Neue Zeichen in `parseLevel`: `u`, `l`, `T` Tür zu einem anderen Abschnitt (Ziel in der Abschnittsdatei). Häuser stehen als Spaltenbereiche mit Namen neben den Zeilen, jeder Faden gehört zu genau einem Haus.
- [ ] Farbe: Die Szene wird einmal grau und einmal farbig gezeichnet, das farbige Bild durch eine Maske mit acht Pixeln je Kachel. Jeder Faden öffnet vier Kacheln weich innerhalb von 400 Millisekunden, bei reduzierter Bewegung sofort. Grau entsteht beim Laden über `globalCompositeOperation = 'saturation'` auf einer eigenen Fläche, nicht über `ctx.filter`.
- [ ] Sichtbarer Parallax (Wunsch aus der Probe von P1): mindestens vier Ebenen, etwa Himmel mit Mond und Wolken 5 Prozent, ferne Stadt 20, nahe Dächer 50, dazu ein Vordergrund mit Schornsteinen und Wäscheleinen, der schneller als die Figur vorbeizieht und nie Weg oder Schnittlinge verdeckt. Jede Ebene hat ihren eigenen Farbton, die ferne ist heller. Auch senkrecht wandern die Ebenen leicht mit. Bei reduzierter Bewegung stehen sie.
- [ ] Die Häuser bekommen schon als Formen eine eigene Silhouette: Giebel, Gauben, Erker, schiefe Schornsteine, unterschiedliche Fenster. Kein Haus gleicht dem Nachbarn.
- [ ] Ist ein Haus vollständig: ganze Fläche bunt, Fenster leuchtet, eine Silhouette winkt, eigener Dreiklang.
- [ ] Drei Abschnitte in `A/features/probe/levels.ts`:

| Abschnitt | Größe | Aufbau |
|---|---|---|
| Dächer | 130 × 22 | Fünf Häuser. **Zeigen:** ebenes Dach, Lücke von einer Kachel, erste Fäden. **Steigern:** Lücken von zwei und drei Kacheln, Kamine als Stufen, erster Schnittling. **Drehen:** Markise wirft auf ein höheres Dach, von dort sieht man Turmluke und Hof. **Abschließen:** Sprungfolge aus allem, dann die Tür zum Atelier. Zwei Geheimwege (unter der Traufe, über die Schornsteine) mit je einem Knopf und zusammen 15 Fäden |
| Turm | 45 × 38 | Nur mit Schirm. **Zeigen:** ein Aufwind über festem Boden. **Steigern:** von Aufwind zu Aufwind gleiten. **Drehen:** Aufwinde wechseln alle zwei Sekunden. **Abschließen:** freier Gleitflug vom Glockenstuhl über die ganze Stadt zurück aufs Dach, dabei eine lange Fadenreihe |
| Hof | 90 × 18 | Nur mit Laterne, außerhalb des Lichts fast schwarz. **Zeigen:** eine Leuchtfläche über festem Boden. **Steigern:** Wege, die erst beim Näherkommen auftauchen. **Drehen:** ein Schnittling trägt selbst ein Licht und macht Flächen fest, wo Romy nicht hinreicht. **Abschließen:** alle Laternen des Hofs springen nacheinander an, der Hof wird hell |

- [ ] Items aus P1b verteilen: Dächer mit allen dreien, je Item eine Stelle, die es belohnt (Fadenreihen für den Magneten, Kisten für den Riesenknopf, lange Gerade für die Flitzeschuhe). Turm und Hof höchstens Magnet und Fadenkästchen, damit Schirm und Laterne im Mittelpunkt bleiben. Mit Flitzeschuhen sind Lücken bis acht Kacheln springbar: Turmluke und Hof bleiben auch damit unerreichbar.
- [ ] Turmluke und Hofeinstieg liegen höchstens 25 Spalten vor der Ateliertür und sind beim ersten Lauf deutlich zu sehen. Ohne Kraft ist beides unerreichbar, kein Schild erklärt etwas.
- [ ] Haltepunkte höchstens 25 Spalten oder 12 Zeilen auseinander. Nach drei Stürzen zwischen denselben Haltepunkten spannt sich Zwirn als Brücke bis zum nächsten.
- [ ] Sprechblasen aus der README: am Kopf der Figur, höchstens zwei Zeilen, verschwinden nach Sprechdauer oder drei Sekunden, halten nie an.
- [ ] `tools/platformer/probe.cjs`: Jeder Abschnitt ist mit seiner Kraft durchspielbar und ohne sie nicht, auch nicht mit Items. Fäden und Knöpfe je Abschnitt entsprechen der Tabelle der README.
- [ ] Nach Freigabe ausliefern, Bildrate mit `?messen=1` auf Saschas Telefon ablesen lassen.

## Abnahmekriterien

- [ ] Hauptweg der Dächer ist in höchstens vier Minuten zu schaffen, ohne einen Sprung über drei Kacheln.
- [ ] Turm und Hof fühlen sich verschieden an: der eine besteht aus Gleiten, der andere aus Licht. Keiner enthält eine Strecke, die ohne seine Kraft gleich spielbar wäre.
- [ ] Eingefärbtes bleibt nach Tür, Sturz und Neuladen bunt.
- [ ] Mindestens 30 Bilder je Sekunde auch in den langsamsten 5 Prozent auf Saschas Telefon, sonst greift der Rückfall aus der README.
- [ ] `npm run lint` und `npm run build` sind grün.

## Report-Back
