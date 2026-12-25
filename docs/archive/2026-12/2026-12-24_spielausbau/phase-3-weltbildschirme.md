# Phase 3 · Karte, Dialog, Ergebnis, Sammlung

## Kontext

Bausteine aus Phase 1 · Entwurf: „Erster Besuch“, „Karte“, „Dialog“, „Geschafft“, „Sammlung“ · A/features/{timeline,map,result}/, A/features/main-hub/{level-select,difficulty-picker}/, A/features/events/dialog/, A/ui/{map-canvas,map-panel}/, A/services/{base-view.rules,progress.rules,progression.rules,achievement.service}.ts (`NextStep`), A/features/base/collection-list/, A/routing/world-config.resolver.ts, A/app.routes.ts. Befunde zu überladenen Karten: [Feedback](../../../planning/2026-12-22_oberflaeche-neu/FEEDBACK.md#etappenkarte).

## Umsetzung

- [x] **Eine Kartenansicht** für Etappen- und Ortskarte: Das Kartenbild füllt den Bildschirm in Grau, darüber liegt dieselbe Karte in Farbe mit weicher Maske um abgeschlossene Orte. Prozentkoordinaten, Ziehen und Zoomen aus `map-canvas` bleiben. Minikarte, Zoomknöpfe, Kompass, Infokarte und Namensschilder unter jedem Ort entfallen.
- [x] Orte als runde Marken mit Haken, Schloss oder pulsierendem Pfeil am nächsten Ort. Antippen eines gesperrten Orts nennt Namen und Grund aus `progression.rules.ts`.
- [x] Hauptknopf „Weiter“ mit dem Namen des nächsten Zugs aus `NextStep`: Mission, Bauen oder „Andere Welt“, wenn alles geschafft ist. Eine Welt mit nur einem Gebiet öffnet direkt dessen Ortskarte. „Flicken“ wird mit dem Atelier in Phase 7 angeschlossen.
- [x] „Fortschritt zurücksetzen“ und die Lernstufe ziehen ins Menü der Welt unter „Mehr“, mit derselben Rückfrage wie heute.
- [x] Erster Besuch: Stufenwahl als große Flächen über dem Weltbild. Eine Welt mit nur einer Stufe überspringt sie.
- [x] Dialog: Figuren groß links und rechts (zwei Plätze, Critical Rule 3), Sprechblase neben dem Kopf des Sprechers mit Namen und Abspiel-Symbol. Tipp irgendwo geht weiter, Leertaste und Pfeil rechts ebenso. Keine Zählung „1 / 3“.
- [x] Ergebnis: ein Satz, was sich verändert hat, die Beute aus `gains`, ein Satz, was jetzt möglich ist, Hauptknopf dorthin. Sterne nur, wenn es bewertete Aufgaben gab. Neue Karten und Erfolge erscheinen einzeln vor dem Ergebnis. Was wegen vollem Lager verfallen ist, wird weiter genannt.
- [x] Route `theme/:themeId/collection`: Sammelkarten, Medaillen und Erfolge als eine wischbare Reihe, quer waagerecht, hochkant senkrecht, mit `scroll-snap`, ohne sichtbaren Rollbalken, mit Maus ziehbar und mit Pfeiltasten. Antippen vergrößert. Fehlendes erscheint als leere Karte mit dem Ort, an dem es zu holen ist.
- [x] Die umgezogenen Bildschirme verlieren den `hud`.

## Abnahmekriterien

- [x] Auf der Karte liegen nur Menü, Vorrat, Stadt, Weiter und die Marken. Keine Marke verdeckt eine andere bei 844 × 390 und 390 × 844.
- [x] Der Weiter-Knopf führt in den Lagen „neue Welt“, „mitten in der Welt“, „Material fehlt“ und „alles geschafft“ zu einem möglichen Zug, geprüft an Signalhafen und einer Welt ohne Basis.
- [x] Das Abspiel-Symbol startet die Aufnahme der sichtbaren Zeile erneut und blättert nicht weiter. Ein laufender Dialog setzt nach Neuladen fort.
- [x] Sammlung mit 1, 7 und 40 Karten in beiden Richtungen wischbar.
- [x] `npm run lint` und `npm run build` sind grün.

## Report-Back

Umgesetzt. Etappen- und Ortskarte behalten ihre Routen. Auf beiden Karten sind Orte sichtbar. Abgeschlossene Orte färben ihr Umfeld ein. Karten mit viel Rand zeigen hinter der ziehbaren Fläche dasselbe Kartenmotiv weichgezeichnet, damit Vordergrund und Marken auch bei schmalen Formaten erreichbar bleiben. Dicht beieinanderliegende Marken werden auf dem Bildschirm auseinandergeschoben. Die Maske folgt weiterhin den Prozentkoordinaten der Welt.

Der Hauptknopf führt bei Materialmangel zu einer erreichbaren Mission mit passender Beute oder zur Stadt. Hat ein Sammelstück keine aus den Weltdaten ermittelbare Quelle, zeigt die Sammlung „Fundort unbekannt“. Medaillen und Erfolge öffnen die Sammlung auch in Welten ohne Karten. Der Bibliotheksvorschlag zur Kartenreihe steht in der Design-Übersicht zur Freigabe.

Typecheck und die Stationsprüfungen für Angular-Lint, Produktionsbuild, PHP-Syntax und PHP-Stil sind grün. 14 Browserproben gegen nachgebildete API-Antworten liefen mit den Signalhafen-Inhalten und einer Welt ohne Basis. Geprüft wurden die Weiter-Ziele, die direkte Ortskarte, die Kartenmarken in beiden Formaten, erneutes Abspielen, Wiedereinstieg nach Neuladen, die Vergabesequenz ohne Sterne und die Sammlung mit 1, 7 und 40 Einträgen. Der Aufbau wurde anhand der gerenderten Ansichten mit dem freigegebenen Entwurf abgeglichen.

🟡 Ein Touch-Gerät und das echte Backend folgen in Phase 17. „Flicken“ folgt mit dem Atelier in Phase 7. Kein Deploy.
