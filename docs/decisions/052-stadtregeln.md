# ADR-052 · Stadtregeln

**Angenommen am 25.12.2026.** Ergänzt [ADR-036](036-basis-und-produktion.md), [ADR-037](037-katalog-und-spielerprojektion.md) und [ADR-051](051-kraefte-als-gegenstaende.md).

## Entscheidung

Eine Basis wird mit dem Feld `base.city` zur Stadt mit Vierteln, Wasser, Straßen und Wahrzeichen. Alle Regeln laufen im Browser. Eine Basis ohne `city` rechnet unverändert weiter und nennt auch dieselben Absagegründe wie bisher.

- **Der Bestand bleibt gültig.** Verschiebt ein neues Release Straßen, Wasser oder Viertel, bleibt jedes Gebäude stehen. Die Stadtregeln prüfen nur das Gebäude, das der Spieler gerade baut oder versetzt. Fehlt einem Gebäude der Anschluss, stellt es nichts her und sagt warum.
- **Straßen kosten nichts.** Der Spieler legt und entfernt bis zu 64 Felder auf einmal, ganz oder gar nicht. Straßen der Welt bleiben liegen, ebenso jede, die als einzige ein Gebäude anschließt.
- **Bewohner und Freude zählen alle stehenden Gebäude**, auch solche ohne Straße. Eine verschobene Straße nimmt der Stadt also keine Bewohner weg. Abgelehnt wird nur, was die Bilanz aus Bewohnern und Arbeitenden ins Minus bringt. Wer nach einem neuen Release schon im Minus ist, darf alles tun, was es nicht verschlimmert.
- **Aufträge stehen mit dem Start fest.** Menge samt Freude-Bonus und Fertigzeit liegen im Spielstand. Ein Auftrag läuft weiter, wenn das Gebäude ausgebaut wird oder seine Straße verliert, und lässt sich dann auch abholen. Geht die Geräteuhr zurück, bleibt er offen. Was nicht ins Lager passt, wartet im Auftrag. Die laufende Produktion bekommt keinen Bonus.
- **Abreißen gibt alles zurück**, was Bau und Ausbau gekostet haben. Gesperrt ist es, solange ein Auftrag läuft, wenn Bewohner fehlen würden oder das Lager die Rückgabe nicht fasst. Ein fertiger Auftrag wird mit gutgeschrieben. Zentrale, Wahrzeichen und die Pflichtgebäude des Wegs bleiben stehen. Der Server nennt dafür in `progression.required_buildings` nur Anzahlen, `required_path` selbst bleibt privat.
- **Wahrzeichen entstehen an ihrem festen Platz.** Eine Ruine belegt ihre Felder und wirkt nicht, bis `restore_landmark` sie mit Rohstoffen aufbaut. Ein Wahrzeichen ohne Kosten steht da, sobald sein Viertel offen ist. Seine Kennung ist auf jedem Gerät dieselbe, `landmark:<building_id>`, damit zwei Geräte nicht zwei daraus machen. Steht dort schon etwas aus einem alten Spielstand, wartet das Wahrzeichen. Aufgebaut lässt es sich versetzen, aber nicht abreißen.
- **Ideen sind Baupläne mit Preis.** Der Plan der ersten Stufe gilt für jeden Ausbau mit, ein weiterer Plan nur für seine Stufe. Je Gebäude und Stufe gibt es höchstens einen.
- **Zwei Tabs, ein Ergebnis.** Derselbe Zug ein zweites Mal ändert nichts und meldet keinen Konflikt. Bauen zwei Tabs auf dasselbe Feld, steht danach ein Gebäude, bezahlt ist es einmal, und der Spieler erfährt vom verworfenen Zug.
- **Absagen kommen aus einer geschlossenen Liste** (`CityReason` in `economy.types.ts`). Jede hat einen Text für den Spieler.

## Alternativen

- **Stadtregeln auf dem Server:** Verstößt gegen den Schnitt aus [ADR-004](004-event-engine.md) und braucht für jeden Zug eine Verbindung.
- **Gebäude ohne Anschluss abreißen oder versetzen:** Hält den Plan sauber, nimmt dem Spieler aber etwas weg, wofür er bezahlt hat.
- **Aufträge pausieren, solange die Straße fehlt:** Genauer, verlangt aber eine zweite Uhr je Auftrag und lässt Fertiges verschwinden.
- **Freude-Bonus beim Abholen:** Dann lohnt es sich, vor jedem Abholen kurz umzubauen.
- **`required_path` ausliefern:** Einfacher zu prüfen, verrät aber den ganzen Weg der Welt.

## Konsequenzen

- `roads` und `orders` sind auf 4096 Felder und 512 Aufträge begrenzt, gleich im Browser und in `SavegameValidator.php`. Beide Stellen nur gemeinsam ändern. Eine Stadt mit 200 Gebäuden, 200 Aufträgen und allen 4096 Straßenfeldern braucht rund 100 KB von erlaubten 256 KB.
- Der Server prüft an Straßen und Aufträgen nur Form und Menge, nicht den Sinn. Das entspricht dem übrigen Spielstand.
- `perks` haben die Form `{type, amount, resource_id?}`. Es zählen stehende, angeschlossene Gebäude, je Art der größte Wert (`services/perks.rules.ts`).
- Die Vollprüfung rechnet dieselben Regeln in PHP nach (`CityRules.php`, `ProgressionValidator.php`). Als Straßen zählen dort nur die der Welt. Browser und Server urteilen über dieselben Fälle in `tools/city/cases/`, eine Regel wird deshalb immer auf beiden Seiten geändert.
- `node tools/city/probe.cjs` spielt die Regeln durch. Nach jeder Änderung an `city.rules.ts`, `city-moves.rules.ts`, `production.rules.ts` oder `world-actions.ts` laufen lassen, dazu `php tools/city/check-cases.php` für den Server.
