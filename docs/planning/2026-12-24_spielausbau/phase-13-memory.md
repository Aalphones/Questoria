# Phase 13 · Memory

## Kontext

[Kontrakt](README.md#memory) und [Checkliste je Typ](README.md#checkliste-je-neuem-eventtyp) · Muster ist `A/features/events/word-match/` (Aufbau, Aufgabenhülle, Rückmeldung) und `sorting/sorting.ts` (`trackInteraction`, Startwert aus dem Lauf) · `A/ui/{task-card,image-slot}/`, `A/services/{variation,narration.service}.ts`, `docs/conventions/{angular,typescript,css,php}.md`.

## Umsetzung

- [x] `memory.types.ts`: `isMemoryConfig`, Kartenansicht und die reine Funktion `isMistake(first, second, seen)`. Ein Fehler liegt vor, wenn die Karten nicht passen und der Partner der ersten Karte vor diesem Zug schon offen lag.
- [x] `memory.ts` in der Aufgabenhülle aus Phase 4 (Fragezeile oben, Karten in der Szene). Karten einmal mit `shuffle(…, seededRandom(eventSeed))` über `linkedSignal` mischen.
- [x] Ein passendes Paar bleibt offen und bekommt eine Paarnummer. Sonst schließen beide Karten nach 1200 Millisekunden, ein weiterer Tipp schließt sie sofort und öffnet die neue Karte. Dieselbe Karte zweimal antippen ist wirkungslos.
- [x] Gesichert werden `matched` (Paarnummern in Fundreihenfolge), `seen` (Kartennummern) und `mistakes`, einzelne offene Karten nicht. Timer beim Zerstören löschen.
- [x] Raster ohne Rollen für 6 bis 16 Karten: Spaltenzahl aus Kartenzahl und Seitenverhältnis der Fläche, Karte mindestens 64 Pixel breit, bei 360 Pixel Breite vier Spalten.
- [x] Jede Karte ist ein Knopf. Verdeckt heißt sie „Karte 5, verdeckt“, offen nennt sie ihren Text oder „Bild“, gefunden zusätzlich die Paarnummer. Der Dateiname wird nie genannt. Pfeiltasten bewegen den Fokus im Raster.
- [x] Umdrehen als Drehung, bei reduzierter Bewegung als einfacher Wechsel.
- [x] Alle 13 Punkte der Checkliste. `VariantRules::config` lehnt gleiche Karten verschiedener Paare mit `duplicate` ab. `MissionFlow::outcome`: `answer` sind die Paarnummern.

## Abnahmekriterien

- [x] Bild und Wort, Zahl und Menge sowie Bild und Bild spielen, mit 3 und mit 8 Paaren.
- [x] Zweimal Pech beim ersten Aufdecken kostet keinen Stern. Fünf Fehlgriffe auf bekannte Karten bei acht Paaren kosten ihn.
- [x] Neuladen nach zwei gefundenen Paaren zeigt dieselbe Anordnung mit beiden Paaren.
- [x] Zwei Paare mit demselben Wort werden mit genauer Stelle abgelehnt. Paare aus einem Datenpool spielen.
- [x] `composer lint`, `npm run lint` und `npm run build` sind grün, `tools/m3/run.sh` besteht.

## Report-Back

**Abgeschlossen am 25.12.2026.** Memory läuft im Aufgabenrahmen, speichert gefundene Paare und gesehene Karten und lässt sich mit Pfeiltasten und Enter bedienen. Autoren können feste Paare, Varianten und Datenpools verwenden.

**Entscheidung:** Die Nummer eines gefundenen Paars ist seine Position ab 1 in der aufgelösten Paarliste. Die Anzeige nutzt dieselbe Nummer, die in `answer` in Fundreihenfolge ausgegeben wird.

**Belegt:** Typecheck, beide Linter, Build, Python-Syntax und der M3-Beispiellauf sind grün. Die lokale Autorenprüfung mit MySQL hat beide dokumentierten Mechanikbeispiele, eine referenzierte Variante und einzeln gebundene Kartenfelder ohne Blocker geprüft. Ein doppeltes Wort und eine doppelte Bild-ID wurden jeweils am betroffenen Feld abgelehnt. Vier Edge-Proben gegen nachgebildete Spieler-API-Antworten decken 360 Pixel hochkant, 844 × 390 quer, Tablet und Desktop ab. Geprüft sind auch die Wiederaufnahme nach zwei Paaren, die Reihenfolge der Ergebniswerte, zwei Fehlversuche ohne Wertung, der Sternverlust nach fünf gezählten Fehlgriffen, Vorlesen und reduzierte Bewegung.

**Offen für Phase 17:** Echtes Touch-Gerät und Spielstandabgleich gegen die ausgelieferte Spieler-API. Kein Deploy in dieser Station.
