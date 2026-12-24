# Phase 12 · Ideen, Ausbau und Wirkung im Spiel

## Kontext

[Kontrakt Stadt](README.md#stadt), Wirkung und Ideen · Entwurf: „Ideen“ und „Ausbau im Zettel“ · Ergebnis der Phasen 7, 9 und 11 · A/features/events/platformer/{powers,skills}.ts und die Farbmaske aus Phase 6, A/services/{mission-result,reward.rules,progression.rules}.ts, A/ui/hud/.

## Umsetzung

- [ ] Ansicht „Ideen“ in der Stadt: Karten in wischbaren Reihen nach Kategorie, jede mit Bild, Namen, Preis und Voraussetzung. Gekauftes trägt einen Haken und führt mit „Bauen“ direkt ins Regal. Gesperrtes nennt den Grund und den Ort, an dem es weitergeht.
- [ ] Zettel mit Ausbau: Bild der jetzigen und der nächsten Stufe nebeneinander, darunter der Zuwachs an Bewohnern, Ertrag, Freude und Wirkung, Hauptknopf „Ausbauen“ mit Preis. Ist die Stufe eine Idee, führt der Hauptknopf dorthin.
- [ ] Aufträge im Zettel: bis zu drei Karten mit Bild, Menge und Dauer in Worten („in 10 Minuten“, „bis heute Abend“). Ein Tipp startet. Läuft einer, zeigt der Zettel, wann er fertig ist. Es gibt kein Beschleunigen.
- [ ] Eine aufgebaute Ruine zeigt danach ihre Wirkung im Zettel und lässt sich wie andere Gebäude ausbauen. Ihr erster Aufbau erscheint als Moment mit eigenem Hinweis und Geräusch `upgrade`.
- [ ] Kopfzeile der Stadt: Bewohner frei, Freude als Gesicht in drei Stufen, Antippen erklärt beides in einem Satz.
- [ ] Wirkung: `perks` aller stehenden, angeschlossenen Gebäude zusammenrechnen, je Art höchstens der größte Wert. `power_seconds` verlängert die Kraft, `color_radius` vergrößert den Farbfleck je Faden, `mission_bonus` legt nach der Mission etwas dazu und erscheint im Ergebnis mit dem Namen des Gebäudes.
- [ ] Zu Beginn eines Laufs nennt ein Hinweis die aktive Wirkung, etwa „Der Knopfmacher hilft: Schirm hält länger“.
- [ ] `NextStep` berücksichtigt Ideen, Straßen, Bewohner und Aufträge des Pflichtwegs. „Weiter“ auf der Karte öffnet die Stadt am richtigen Gebäude oder Regal.
- [ ] Nach dem Umzug der letzten Ansicht `ui/hud/` und verwaiste Tokens löschen, in eigenem Commit.

## Abnahmekriterien

- [ ] Der Kreis geht auf: Knopf im Level finden, Idee kaufen, Haus bauen, ausbauen, Wirkung im nächsten Lauf sehen. Belegt durch Bilder jeder Station.
- [ ] Ohne Stadt, ohne Wirkung und ohne Ideen verhält sich eine Welt wie vorher.
- [ ] Der Levelbeweis aus Phase 8 rechnet nie mit einer Wirkung der Stadt.
- [ ] Ein über Nacht fertiger Auftrag wartet nach dem Neuladen unverändert.
- [ ] Eine Suche findet keinen Verweis auf `ui/hud`. `npm run lint` und `npm run build` sind grün.

## Report-Back
