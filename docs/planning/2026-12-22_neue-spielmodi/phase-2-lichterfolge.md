# Phase 2 · Lichterfolge

## Kontext

[Kontrakt](README.md#light_sequence) und [Checkliste je Typ](README.md#gemeinsam-für-alle-drei-typen) · Ergebnis von Phase 1 als Muster · `A/ui/task-card/`, `A/services/narration.service.ts` (`soundOn`, `stop`), `docs/conventions/{angular,typescript,css,php}.md`, `docs/design/README.md`.

## Umsetzung

- [ ] `A/services/game-sound.service.ts`: kurze erzeugte Töne über einen `AudioContext`, der erst bei der ersten Berührung entsteht. `tone(step)` für fünf Tonhöhen (262, 294, 330, 392, 440 Hertz, 250 Millisekunden, weicher Ein- und Ausklang) und `stop()`. Bei `soundOn() === false` stumm. Fehlt die Schnittstelle, läuft das Spiel ohne Ton weiter.
- [ ] `light-sequence.types.ts`: `isLightSequenceConfig` und Ansichtstypen.
- [ ] `light-sequence.ts` in der Aufgabenhülle, Auszeichnung „Aufgabe · Lichter“. Jedes Signal ist ein runder Knopf mit Symbol, Beschriftung, fester Farbe und eigenem Ton. Ohne `image` zeigt er eine von fünf Formen (Kreis, Dreieck, Quadrat, Raute, Sechseck). Farbe trägt nie allein die Bedeutung.
- [ ] `repeat`: Knopf „Zeig mir die Lichter“, danach leuchtet die Folge (600 Millisekunden an, 250 aus), die Signale sind so lange gesperrt. Danach „Jetzt du“. „Noch einmal zeigen“ ist jederzeit erlaubt und kostet nichts.
- [ ] `continue`: Reihe mit sichtbaren und leeren Plätzen, der nächste leere ist umrandet. Ein richtiger Tipp füllt ihn, ein falscher zeigt 900 Millisekunden „Schau noch einmal hin“.
- [ ] Gesichert werden `reached` (erreichte Länge oder gefüllte Plätze), `answers` und `mistakes`. Angefangene Eingaben einer Länge beginnen nach Neuladen von vorn.
- [ ] Reduzierte Bewegung: fester Rahmen und Nummer der Stelle statt Leuchtverlauf. Eine Live-Region nennt beim Zeigen das Signal.
- [ ] Timer und Töne enden beim Verlassen und bei verdecktem Tab. Bei der Rückkehr beginnt das Zeigen neu.
- [ ] Alle 13 Punkte der Checkliste. `VariantRules::config` prüft bei festen Werten Signalverweise, Längen und das Zusammenspiel von `mode`, `start_length` und `hidden`. `MissionFlow::outcome`: `answer` ist eine Liste von Signal-IDs.

## Abnahmekriterien

- [ ] Beide Spielarten spielen mit Finger und Tastatur bis zum Ende, auch ohne Ton.
- [ ] Ein Fehler bei `repeat` zeigt dieselbe Länge erneut, am Ende fehlt der Stern.
- [ ] Neuladen bei Länge vier von sechs geht bei Länge vier weiter.
- [ ] Ein unbekanntes Signal in der Folge und `hidden` bei `repeat` werden mit genauer Stelle abgelehnt. Eine Folge aus einem Datenpool spielt.
- [ ] `composer lint`, `npm run lint` und `npm run build` sind grün, `tools/m3/run.sh` besteht.

## Report-Back
