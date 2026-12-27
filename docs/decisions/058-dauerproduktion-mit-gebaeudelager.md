# ADR-058 · Dauerproduktion mit Gebäudelager

**Angenommen am 27.12.2026.** Ersetzt in [ADR-052](052-stadtregeln.md) die Regel „Aufträge stehen mit dem Start fest“.

## Entscheidung

Ein Gebäude mit `production` oder `recipes` stellt von selbst her, Durchgang um Durchgang, auch während niemand spielt. Die Ware bleibt im Gebäude, bis der Spieler sie abholt.

- **Gebäudelager statt Zentrallager.** Es fasst `storage_cycles` Durchgänge je Stufe, ohne Angabe 10. Ist es voll, ruht die Herstellung und holt nichts nach. Ins Zentrallager geht beim Abholen nur, was passt. Abholen setzt den angefangenen Durchgang nicht zurück.
- **Eine Art je Gebäude.** Bei einem Rezept läuft es ohne Wahl, bei mehreren wählt der Spieler einmal. Nach dem Umstellen muss erst die alte Ware raus.
- **Freude und Straße wirken laufend.** Der Bonus gilt für jeden Rezeptdurchgang, der abgerechnet wird. Ohne Straße entsteht nichts.
- **Alte Einzelaufträge** werden zu Ende geführt und wandern zur Fertigzeit ins Gebäudelager, notfalls über dessen Grenze. Der Zug `start_order` wählt jetzt die Art, alte Schritte `{order, recipe}` im Pflichtweg bleiben gültig.
- **Gerechnet wird im Browser**, wie bei allen Regeln ([ADR-004](004-event-engine.md), [ADR-036](036-basis-und-produktion.md)). Doppelte Gutschriften über zwei Geräte verhindern der Revisionsvergleich beim Speichern und das Nachspielen des Zugjournals. Der Server prüft Form und Menge des Spielstands, nicht den Sinn.
- **Preise gebauter Stufen dürfen sich mit einem Release ändern.** Bezahlt ist bezahlt, nichts wird nachgefordert. Abreißen erstattet den heutigen Preis.

## Alternativen

- **Automatisch ins Zentrallager:** Dann gäbe es nichts abzuholen, und das Lager wäre der einzige Deckel.
- **Serverseitige Abrechnung:** Neuer Endpunkt für eine Spielmechanik und Verbindungszwang bei jedem Abholen.
- **Bezahlte Preise im Spielstand merken:** Erstattet genau, verlangt aber ein neues Speicherformat für einen seltenen Fall.

## Konsequenzen

- Nach einer Preisänderung kann Abreißen einmal je Gebäude einen anderen Rohstoff zurückgeben, als bezahlt wurde.
- Browser (`production.rules.ts`) und Server (`ProgressionValidator.php`) rechnen dieselben Fälle, Prüfung wie in ADR-052.
