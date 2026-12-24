# Phase 3 · Karte, Dialog, Ergebnis, Sammlung

## Kontext

Bausteine aus Phase 1 · Entwurf: „Erster Besuch“, „Karte“, „Dialog“, „Geschafft“, „Sammlung“ · A/features/{timeline,map,result}/, A/features/main-hub/{level-select,difficulty-picker}/, A/features/events/dialog/, A/ui/{map-canvas,map-panel}/, A/services/{base-view.rules,progress.rules,progression.rules,achievement.service}.ts (`NextStep`), A/features/base/collection-list/, A/routing/world-config.resolver.ts, A/app.routes.ts. Befunde zu überladenen Karten: [Feedback](../2026-12-22_oberflaeche-neu/FEEDBACK.md#etappenkarte).

## Umsetzung

- [ ] **Eine Kartenansicht** für Etappen- und Ortskarte: Das Kartenbild füllt den Bildschirm in Grau, darüber liegt dieselbe Karte in Farbe mit weicher Maske um abgeschlossene Orte. Prozentkoordinaten, Ziehen und Zoomen aus `map-canvas` bleiben. Minikarte, Zoomknöpfe, Kompass, Infokarte und Namensschilder unter jedem Ort entfallen.
- [ ] Orte als runde Marken mit Haken, Schloss oder pulsierendem Pfeil am nächsten Ort. Antippen eines gesperrten Orts nennt Namen und Grund aus `progression.rules.ts`.
- [ ] Hauptknopf „Weiter“ mit dem Namen des nächsten Zugs aus `NextStep`: Mission, Flicken, Bauen oder „Andere Welt“, wenn alles geschafft ist. Eine Welt mit nur einem Gebiet öffnet direkt dessen Ortskarte.
- [ ] „Fortschritt zurücksetzen“ und die Lernstufe ziehen ins Menü der Welt unter „Mehr“, mit derselben Rückfrage wie heute.
- [ ] Erster Besuch: Stufenwahl als große Flächen über dem Weltbild. Eine Welt mit nur einer Stufe überspringt sie.
- [ ] Dialog: Figuren groß links und rechts (zwei Plätze, Critical Rule 3), Sprechblase neben dem Kopf des Sprechers mit Namen und Abspiel-Symbol. Tipp irgendwo geht weiter, Leertaste und Pfeil rechts ebenso. Keine Zählung „1 / 3“.
- [ ] Ergebnis: ein Satz, was sich verändert hat, die Beute aus `gains`, ein Satz, was jetzt möglich ist, Hauptknopf dorthin. Sterne nur, wenn es bewertete Aufgaben gab. Neue Karten und Erfolge erscheinen einzeln vor dem Ergebnis. Was wegen vollem Lager verfallen ist, wird weiter genannt.
- [ ] Route `theme/:themeId/collection`: Sammelkarten, Medaillen und Erfolge als eine wischbare Reihe, quer waagerecht, hochkant senkrecht, mit `scroll-snap`, ohne sichtbaren Rollbalken, mit Maus ziehbar und mit Pfeiltasten. Antippen vergrößert. Fehlendes erscheint als leere Karte mit dem Ort, an dem es zu holen ist.
- [ ] Die umgezogenen Bildschirme verlieren den `hud`.

## Abnahmekriterien

- [ ] Auf der Karte liegen nur Menü, Vorrat, Stadt, Weiter und die Marken. Keine Marke verdeckt eine andere bei 844 × 390 und 390 × 844.
- [ ] Der Weiter-Knopf führt in den Lagen „neue Welt“, „mitten in der Welt“, „Material fehlt“ und „alles geschafft“ zu einem möglichen Zug, geprüft an Signalhafen und einer Welt ohne Basis.
- [ ] Das Abspiel-Symbol startet die Aufnahme der sichtbaren Zeile erneut und blättert nicht weiter. Ein laufender Dialog setzt nach Neuladen fort.
- [ ] Sammlung mit 1, 7 und 40 Karten in beiden Richtungen wischbar.
- [ ] `npm run lint` und `npm run build` sind grün.

## Report-Back
