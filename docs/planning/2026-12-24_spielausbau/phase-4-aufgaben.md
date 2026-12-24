# Phase 4 · Aufgaben in der Szene

## Kontext

Bausteine aus Phase 1 · Entwurf: „Aufgabe in der Szene“ · A/ui/{task-card,pick-place,image-slot}/, A/features/episode/{episode.html,episode.scss,episode.ts,resume-prompt/}, A/features/events/{multiple-choice,text-input,image-search,word-match,sorting,number-line,pokemon-catch,data-step,reward}/, A/services/narration.service.ts, `docs/conventions/{angular,css}.md`. Befund: „Das Quiz ist eine Formularkarte vor einer schönen Szene“.

## Umsetzung

- [ ] `task-card` wird zur Fragezeile: schmaler Streifen oben mittig auf Papierfläche mit Frage und Abspiel-Symbol. Darunter gehört die ganze Fläche der Aufgabe, der Hintergrund bleibt sichtbar. Eingaben und Ausgaben der Komponente bleiben, damit kein Eventtyp seine Logik ändert.
- [ ] `multiple_choice`: Antworten mit Bild stehen als große Dinge am Boden der Szene, reine Textantworten als Schilder. Zwei bis vier Antworten in einer Reihe, hochkant untereinander ohne Loch.
- [ ] `image_search`, `word_match`, `sorting`, `number_line`, `text_input`: Karten auf Papierfläche, Farben aus dem Weltkleid, ohne äußeren Kasten. `text_input` mit Zahlen zeigt am Telefon einen eigenen Ziffernblock statt der Gerätetastatur.
- [ ] `pokemon_catch`, `reward`, `reveal`, `generate`, `compose`: nur Farben, Knöpfe und Hinweise umziehen.
- [ ] Rückmeldung einheitlich: Falsch wackelt und sagt „Hm. Probier ein anderes.“, richtig hebt sich hervor, die übrigen treten zurück, Hauptknopf „Weiter“. Nie liegt eine Fläche über noch wählbaren Antworten.
- [ ] Episode: Pause oben links öffnet das Menü mit „Weiterspielen“ und „Zur Karte“. Fortschrittspunkte nur bei mehr als einer Aufgabe, klein unter der Fragezeile. `resume-prompt` als Zettel mit zwei Knöpfen.
- [ ] Nicht mehr genutzte Tokens und Stile entfernen.

## Abnahmekriterien

- [ ] Jeder vorhandene Eventtyp einmal gespielt, jede bewertete Aufgabe einmal richtig und einmal falsch, quer und hochkant, mit Finger und Tastatur. Beispiele aus `mechanics.json`.
- [ ] Bei 844 × 390 sind Frage und alle Antworten ohne Rollen zu sehen, auch bei vier Antworten mit Bild.
- [ ] Jede Frage lässt sich noch einmal anhören, auch nach einer falschen Antwort.
- [ ] Sterne und gespeicherte Ergebnisse stimmen für dieselben Eingaben mit dem Stand vor der Phase überein.
- [ ] `npm run lint` und `npm run build` sind grün.

## Report-Back
