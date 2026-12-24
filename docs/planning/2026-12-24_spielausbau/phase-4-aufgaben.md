# Phase 4 · Aufgaben in der Szene

## Kontext

Bausteine aus Phase 1 · Entwurf: „Aufgabe in der Szene“ · A/ui/{task-card,pick-place,image-slot}/, A/features/episode/{episode.html,episode.scss,episode.ts,resume-prompt/}, A/features/events/{multiple-choice,text-input,image-search,word-match,sorting,number-line,pokemon-catch,data-step,reward}/, A/services/narration.service.ts, `docs/conventions/{angular,css}.md`. Befund: „Das Quiz ist eine Formularkarte vor einer schönen Szene“.

## Umsetzung

- [x] `task-card` wird zur Fragezeile: schmaler Streifen oben mittig auf Papierfläche mit Frage und Abspiel-Symbol. Darunter gehört die ganze Fläche der Aufgabe, der Hintergrund bleibt sichtbar. Eingaben und Ausgaben der Komponente bleiben, damit kein Eventtyp seine Logik ändert.
- [x] `multiple_choice`: Antworten mit Bild stehen als große Dinge am Boden der Szene, reine Textantworten als Schilder. Zwei bis vier Antworten in einer Reihe, hochkant untereinander ohne Loch.
- [x] `image_search`, `word_match`, `sorting`, `number_line`, `text_input`: Karten auf Papierfläche, Farben aus dem Weltkleid, ohne äußeren Kasten. `text_input` mit Zahlen zeigt am Telefon einen eigenen Ziffernblock statt der Gerätetastatur.
- [x] `pokemon_catch`, `reward`, `reveal`, `generate`, `compose`: nur Farben, Knöpfe und Hinweise umziehen.
- [x] Rückmeldung einheitlich: Falsch wackelt und sagt „Hm. Probier ein anderes.“, richtig hebt sich hervor, die übrigen treten zurück, Hauptknopf „Weiter“. Nie liegt eine Fläche über noch wählbaren Antworten.
- [x] Episode: Pause oben links öffnet das Menü mit „Weiterspielen“ und „Zur Karte“. Fortschrittspunkte nur bei mehr als einer Aufgabe, klein unter der Fragezeile. `resume-prompt` als Zettel mit zwei Knöpfen.
- [x] Nicht mehr genutzte Tokens und Stile entfernen.

## Abnahmekriterien

- [ ] Jeder vorhandene Eventtyp einmal gespielt, jede bewertete Aufgabe einmal richtig und einmal falsch, quer und hochkant, mit Finger und Tastatur. Beispiele aus `mechanics.json`.
- [x] Bei 844 × 390 sind Frage und alle Antworten ohne Rollen zu sehen, auch bei vier Antworten mit Bild.
- [x] Jede Frage lässt sich noch einmal anhören, auch nach einer falschen Antwort.
- [x] Sterne und gespeicherte Ergebnisse stimmen für dieselben Eingaben mit dem Stand vor der Phase überein.
- [x] `npm run lint` und `npm run build` sind grün.

## Report-Back

Stand 24.12.2026. Die Prüfkette (PHP-Syntax, PHP-Stil, Angular-Lint, Build) ist grün.

Offen bleibt das erste Kriterium, weil kein echtes Touch-Gerät im Spiel war.

**Geprüft** im lokalen Edge gegen nachgebildete API-Antworten mit den Bildern der Welt Signalhafen: alle Aufgabenarten mit Oberfläche bei 844 × 390 und 390 × 844, einzelne zusätzlich bei 1180 und 1600 Pixeln, dazu Pausenmenü und Fortsetzen nach dem Neuladen. Die Aufgaben sind eigene Beispiele, nicht die aus `mechanics.json`. „Finger“ heißt Klick in der Telefon-Nachbildung, ein echtes Touch-Gerät steht in Phase 17 aus. `generate` und `compose` haben keine eigene Oberfläche und wurden nicht gespielt. Die Ergebnisse sind nicht gegen den alten Stand nachgespielt: Die Meldungen an den Ablauf (`finishStep`) sind im Diff unverändert.

**Abweichungen**

- Der Hinweis nach einer falschen Antwort steht als zweite Zeile unter der Frage, die Frage bleibt stehen. Er wird nicht vorgelesen, nur an Vorleseprogramme gemeldet.
- Die Pause zeigt nur „Weiterspielen“ und „Zur Karte“, nicht Stadt, Sammlung und Andere Welt.
- Die Tastenkürzel-Marken an den Quiz-Antworten sind entfallen.
- Der Zahlenstrahl bricht in Reihen um, wenn nicht alle Felder fingerbreit nebeneinander passen.
- Liegen die Körbe untereinander oder ist der Schirm niedrig, zeigen sie Einsortiertes nur als Bild.

**Nebenbei behoben** (bestand schon vorher): Treffermarken und Tippflächen der Bildsuche lagen oben links statt auf den Zielen, Enter auf dem Suchbild zählte als Fehlgriff, der Zahlenstrahl schnitt hochkant beide Enden ab, und zwei Abstände in Sammlung und Dialog aus Phase 3 verwiesen auf einen Wert, den es nicht gibt.
