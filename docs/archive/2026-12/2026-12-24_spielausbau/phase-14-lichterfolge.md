# Phase 14 · Lichterfolge

## Kontext

[Kontrakt](README.md#light_sequence) und [Checkliste je Typ](README.md#checkliste-je-neuem-eventtyp) · Ergebnis von Phase 13 als Muster · `A/ui/task-card/`, `A/services/narration.service.ts` (`soundOn`, `stop`), `docs/conventions/{angular,typescript,css,php}.md`.

## Umsetzung

- [x] `A/services/game-sound.service.ts` (Phase 15 ergänzt Dateien aus der Welt): kurze erzeugte Töne über einen `AudioContext`, der erst bei der ersten Berührung entsteht. `tone(step)` für fünf Tonhöhen (262, 294, 330, 392, 440 Hertz, 250 Millisekunden, weicher Ein- und Ausklang) und `stop()`. Bei `soundOn() === false` stumm. Fehlt die Schnittstelle, läuft das Spiel ohne Ton weiter.
- [x] `light-sequence.types.ts`: `isLightSequenceConfig` und Ansichtstypen.
- [x] `light-sequence.ts` in der Aufgabenhülle aus Phase 4. Jedes Signal ist ein runder Knopf mit Symbol, Beschriftung, fester Farbe und eigenem Ton. Ohne `image` zeigt er eine von fünf Formen (Kreis, Dreieck, Quadrat, Raute, Sechseck). Farbe trägt nie allein die Bedeutung.
- [x] `repeat`: Knopf „Zeig mir die Lichter“, danach leuchtet die Folge (600 Millisekunden an, 250 aus), die Signale sind so lange gesperrt. Danach „Jetzt du“. „Noch einmal zeigen“ ist jederzeit erlaubt und kostet nichts.
- [x] `continue`: Reihe mit sichtbaren und leeren Plätzen, der nächste leere ist umrandet. Ein richtiger Tipp füllt ihn, ein falscher zeigt 900 Millisekunden „Schau noch einmal hin“.
- [x] Gesichert werden `reached` (erreichte Länge oder gefüllte Plätze), `answers` und `mistakes`. Angefangene Eingaben einer Länge beginnen nach Neuladen von vorn.
- [x] Reduzierte Bewegung: fester Rahmen und Nummer der Stelle statt Leuchtverlauf. Eine Live-Region nennt beim Zeigen das Signal.
- [x] Timer und Töne enden beim Verlassen und bei verdecktem Tab. Bei der Rückkehr beginnt das Zeigen neu.
- [x] Alle 13 Punkte der Checkliste. `VariantRules::config` prüft bei festen Werten Signalverweise, Längen und das Zusammenspiel von `mode`, `start_length` und `hidden`. `MissionFlow::outcome`: `answer` ist eine Liste von Signal-IDs.

## Abnahmekriterien

- [x] Beide Spielarten spielen mit Finger und Tastatur bis zum Ende, auch ohne Ton.
- [x] Ein Fehler bei `repeat` zeigt dieselbe Länge erneut, am Ende fehlt der Stern.
- [x] Neuladen bei Länge vier von sechs geht bei Länge vier weiter.
- [x] Ein unbekanntes Signal in der Folge und `hidden` bei `repeat` werden mit genauer Stelle abgelehnt. Eine Folge aus einem Datenpool spielt.
- [x] `composer lint`, `npm run lint` und `npm run build` sind grün, `tools/m3/run.sh` besteht.

## Report-Back

Abgeschlossen am 25.12.2026. `light_sequence` ist als Eventtyp spielbar, alle 13 Punkte der Checkliste sind erledigt. `DraftValidator` brauchte keine Änderung, Signalbilder bekommen dort schon die Rolle `answer`.

**Entschieden in der Umsetzung:**

- Farbe, Form und Ton hängen fest an der Reihenfolge in `signals`: blauer Kreis, oranges Dreieck, grünes Quadrat, lila Raute, gelbes Sechseck. Die Beispiele heißen deshalb nach den Formen, mit Farbnamen als Beschriftung erschiene „Rot“ blau. Referenz, Bauprompt und `mechanics.json` sagen das Autoren.
- `answer` nennt je Platz die zuerst getippte Signal-ID. `reached` ist bei `repeat` die längste geschaffte Länge, bei `continue` die Zahl gefüllter Plätze.
- Nach Erfolg und Fehler zeigt `repeat` die nächste oder dieselbe Folge nach 900 Millisekunden von selbst. Eine Platzreihe zeigt, wie viele Lichter die laufende Länge hat.

**Belegt:** `composer lint`, `npm run lint`, `npm run build` und `tools/m3/run.sh` grün. Vollprüfung gegen die Wegwerf-MySQL: beide Beispiele, eine Fassung mit `config.ref` und einzeln gebundene Folgeneinträge ohne Blocker und ohne `limited_coverage`. Abgelehnt mit Fundstelle: unbekanntes Signal, `hidden` bei `repeat`, unbekannter Wert aus einem Datenpool (mit der Ziehung, die ihn trifft), falsche Längen, doppelte ID. Edge gegen nachgebildete Antworten der Spieler-API: `repeat` mit fünf Signalen bei 360 × 640 durchgespielt samt Fehler, Neuladen bei Länge vier und verdecktem Tab, `continue` quer mit Tastatur, Datenpool auf Tablet ohne Ton und mit reduzierter Bewegung, Desktop.

**Offen für Phase 17:** Echtes Touch-Gerät, Töne hörbar (auch iOS) und Spielstand gegen die ausgelieferte Spieler-API.

🟡 Am 25.12.2026 gegen 14:16 lief `deploy.cmd` in diesem Arbeitsbaum, während die Phase noch nicht committet war. Ausgeliefert wurde vermutlich ein Zwischenstand mit allem Programmcode der Lichterfolge, aber ohne die spätere Korrektur der Signalgröße (5 Pixel Bildlauf quer bei zwei Signalen) und ohne die umbenannten Beispiele. Der nächste Deploy ersetzt ihn.
