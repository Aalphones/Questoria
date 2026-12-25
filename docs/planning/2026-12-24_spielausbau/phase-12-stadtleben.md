# Phase 12 · Ideen, Ausbau und Wirkung im Spiel

## Kontext

[Kontrakt Stadt](README.md#stadt), Wirkung und Ideen · Entwurf: „Ideen“ und „Ausbau im Zettel“ · Ergebnis der Phasen 7, 9 und 11 · A/features/events/platformer/{powers,skills}.ts und die Farbmaske aus Phase 6, A/services/{mission-result,reward.rules,progression.rules}.ts, A/ui/hud/.

## Umsetzung

- [x] Ansicht „Ideen“ in der Stadt: Karten in wischbaren Reihen nach Kategorie, jede mit Bild, Namen, Preis und Voraussetzung. Gekauftes trägt einen Haken und führt mit „Bauen“ direkt ins Regal. Gesperrtes nennt den Grund und den Ort, an dem es weitergeht.
- [x] Zettel mit Ausbau: Bild der jetzigen und der nächsten Stufe nebeneinander, darunter der Zuwachs an Bewohnern, Ertrag, Freude und Wirkung, Hauptknopf „Ausbauen“ mit Preis. Ist die Stufe eine Idee, führt der Hauptknopf dorthin.
- [x] Aufträge im Zettel: bis zu drei Karten mit Bild, Menge und Dauer in Worten („in 10 Minuten“, „bis heute Abend“). Ein Tipp startet. Läuft einer, zeigt der Zettel, wann er fertig ist. Es gibt kein Beschleunigen.
- [x] Eine aufgebaute Ruine zeigt danach ihre Wirkung im Zettel und lässt sich wie andere Gebäude ausbauen. Ihr erster Aufbau erscheint als Moment mit eigenem Hinweis. Das Geräusch `upgrade` folgt in Phase 15 ([Befund](FINDINGS.md)).
- [x] Kopfzeile der Stadt: Bewohner frei, Freude als Gesicht in drei Stufen, Antippen erklärt beides in einem Satz.
- [x] Wirkung: `perks` aller stehenden, angeschlossenen Gebäude zusammenrechnen, je Art höchstens der größte Wert. `power_seconds` verlängert die Kraft, `color_radius` vergrößert den Farbfleck je Faden, `mission_bonus` legt nach der Mission etwas dazu und erscheint im Ergebnis mit dem Namen des Gebäudes.
- [x] Zu Beginn eines Laufs nennt ein Hinweis die aktive Wirkung, etwa „Der Knopfmacher hilft: Schirm hält länger“.
- [x] `NextStep` berücksichtigt Ideen, Straßen, Bewohner und Aufträge des Pflichtwegs. „Weiter“ auf der Karte öffnet die Stadt am richtigen Gebäude oder Regal.
- [x] Nach dem Umzug der letzten Ansicht `ui/hud/` und verwaiste Tokens löschen, in eigenem Commit.

## Abnahmekriterien

- [x] Der Kreis geht auf: Knopf im Level finden, Idee kaufen, Haus bauen, ausbauen, Wirkung im nächsten Lauf sehen. Belegt durch Bilder jeder Station.
- [x] Ohne Stadt, ohne Wirkung und ohne Ideen verhält sich eine Welt wie vorher.
- [x] Der Levelbeweis aus Phase 8 rechnet nie mit einer Wirkung der Stadt.
- [x] Ein über Nacht fertiger Auftrag wartet nach dem Neuladen unverändert.
- [x] Eine Suche findet keinen Verweis auf `ui/hud`. `npm run lint` und `npm run build` sind grün.

## Report-Back

**Abgeschlossen am 25.12.2026**, Commits `14ac1b5` (alte Kopfleiste entfernt) und `ba6c8c3` (Ideen, Ausbau, Aufträge, Wirkung). Kein Deploy, Backend unverändert.

**Entschieden in der Umsetzung:**

- Je Art wirkt der größte Wert, `mission_bonus` je Rohstoff. Nur stehende, angeschlossene Gebäude zählen.
- `power_seconds` verlängert Nadelmagnet, Flitzeschuhe und Riesenknopf. Schirm und Laterne halten ohnehin dauerhaft.
- Der Hinweis zu Beginn nennt nur Wirkungen, die in diesem Level etwas ändern.
- Ein fertiger Auftrag wird ins Lager gebucht, sobald Platz ist, sonst wartet er.

**Belegt:** Typprüfung, Lint und Build nach der letzten Änderung am Code grün. `tools/city/probe.cjs`, `tools/city/cases.cjs` und `tools/platformer/probe.cjs` liefen grün. Der Kreis, die Welt ohne Stadt und Ideen, der Auftrag nach dem Neuladen und das Aufbauen einer Ruine wurden im lokalen Edge gegen nachgebildete API-Antworten durchgespielt, hochkant und quer.

**Offen:** Geräusch `upgrade` (Phase 15). Die Wirkungen `power_seconds` und `color_radius` sind im Browser nicht sichtbar belegt, belegt sind `mission_bonus` und der Hinweis. Touch-Gerät und echtes Backend ungeprüft (Phase 17).
