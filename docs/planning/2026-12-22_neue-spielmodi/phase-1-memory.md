# Phase 1 · Memory

## Kontext

[Kontrakt](README.md#memory) und [Checkliste je Typ](README.md#gemeinsam-für-alle-drei-typen) · Muster ist `A/features/events/word-match/` (Aufbau, Aufgabenhülle, Rückmeldung) und `sorting/sorting.ts` (`trackInteraction`, Startwert aus dem Lauf) · `A/ui/{task-card,image-slot}/`, `A/services/{variation,narration.service}.ts`, `docs/conventions/{angular,typescript,css,php}.md`, `docs/design/README.md`.

## Umsetzung

- [ ] `memory.types.ts`: `isMemoryConfig`, Kartenansicht und die reine Funktion `isMistake(first, second, seen)`. Ein Fehler liegt vor, wenn die Karten nicht passen und der Partner der ersten Karte vor diesem Zug schon offen lag.
- [ ] `memory.ts` in der Aufgabenhülle mit `[fill]="true"` und Auszeichnung „Aufgabe · Memory“. Karten einmal mit `shuffle(…, seededRandom(eventSeed))` über `linkedSignal` mischen.
- [ ] Ein passendes Paar bleibt offen und bekommt eine Paarnummer. Sonst schließen beide Karten nach 1200 Millisekunden, ein weiterer Tipp schließt sie sofort und öffnet die neue Karte. Dieselbe Karte zweimal antippen ist wirkungslos.
- [ ] Gesichert werden `matched` (Paarnummern in Fundreihenfolge), `seen` (Kartennummern) und `mistakes`, einzelne offene Karten nicht. Timer beim Zerstören löschen.
- [ ] Raster ohne Rollen für 6 bis 16 Karten: Spaltenzahl aus Kartenzahl und Seitenverhältnis der Fläche, Karte mindestens 64 Pixel breit, bei 360 Pixel Breite vier Spalten.
- [ ] Jede Karte ist ein Knopf. Verdeckt heißt sie „Karte 5, verdeckt“, offen nennt sie ihren Text oder „Bild“, gefunden zusätzlich die Paarnummer. Der Dateiname wird nie genannt. Pfeiltasten bewegen den Fokus im Raster.
- [ ] Umdrehen als Drehung, bei reduzierter Bewegung als einfacher Wechsel.
- [ ] Alle 13 Punkte der Checkliste. `VariantRules::config` lehnt gleiche Karten verschiedener Paare mit `duplicate` ab. `MissionFlow::outcome`: `answer` sind die Paarnummern.

## Abnahmekriterien

- [ ] Bild und Wort, Zahl und Menge sowie Bild und Bild spielen, mit 3 und mit 8 Paaren.
- [ ] Zweimal Pech beim ersten Aufdecken kostet keinen Stern. Fünf Fehlgriffe auf bekannte Karten bei acht Paaren kosten ihn.
- [ ] Neuladen nach zwei gefundenen Paaren zeigt dieselbe Anordnung mit beiden Paaren.
- [ ] Zwei Paare mit demselben Wort werden mit genauer Stelle abgelehnt. Paare aus einem Datenpool spielen.
- [ ] `composer lint`, `npm run lint` und `npm run build` sind grün, `tools/m3/run.sh` besteht.

## Report-Back
