# ADR-060 · Stadtboden, Ufer und lebendiges Wasser

**Angenommen am 27.12.2026.** Ergänzt [ADR-053](053-gemalte-stadt-auf-2d-canvas.md) und ändert dort die Regel „In Ruhe wird nicht gezeichnet“.

## Entscheidung

Die gemeinsame, weltübergreifend einheitliche Texturfamilie ist seit 30.12.2026 in [ADR-065](065-eine-stadt-aus-weltstaenden.md) geregelt.

- **Pflaster unter Gebäuden.** Die Gebäudebilder bringen ihr gepflastertes Grundstück mit. Das Spiel malt unter jede Grundfläche dasselbe Material wie auf die Straßen (`paving_asset_id`), in der Farbe der Grundstücke. So wird aus einzelnen Rauten ein Straßenbild, ohne ein Gebäudebild neu zu erzeugen.
- **Ufer aus Materialien.** Deckplatten, Mauern, Ecken und Brücken setzt der Zeichner aus `water_asset_id` und `shore_asset_id` zusammen. Ohne Bilder nimmt er Farben, ältere Welten brauchen nichts Neues.
- **Wasser lebt.** `water_details` streut Dinge auf offene Wasserfelder, immer an dieselben Plätze. Solange Wasser im Bild ist und Bewegung erlaubt ist, zeichnet die Stadt alle 80 ms neu, der Boden bleibt Zwischenspeicher. Ohne sichtbares Wasser oder bei reduzierter Bewegung ruht sie wie bisher.

## Alternativen

- **Fertige Kachelbilder je Kante und Ecke:** Einzeln erzeugte Bilder schließen nicht nahtlos aneinander und jede Welt bräuchte über ein Dutzend davon.
- **Grundstücke aus den Gebäudebildern entfernen:** Jedes Bild jeder Welt müsste neu, und der Sockel trägt Schatten und Kleinteile.

## Folgen

Eine Stadt mit sichtbarem Wasser rechnet auch in Ruhe, auf Telefonen kostet das Akku.
