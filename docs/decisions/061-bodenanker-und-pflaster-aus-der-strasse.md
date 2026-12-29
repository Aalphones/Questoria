# ADR-061 · Bodenanker je Sprite, Pflaster aus der Nachbarstraße

**Angenommen am 29.12.2026.** Ersetzt in [ADR-060](060-stadtboden-und-wasser.md) die Regel „Pflaster unter Gebäuden“ und die verworfene Alternative, Grundstücke aus den Bildern zu nehmen.

## Entscheidung

- **Bodenanker.** Neben jedem Stadtbild darf `sprite_base` stehen (`ruin_sprite_base` neben der Ruine): `left` und `right` sind die x-Werte der linken und rechten Ecke der Grundfläche als Anteil der Bildbreite, `front` ist die y-Koordinate der vorderen Ecke als Anteil der Bildhöhe. Das Spiel legt diese Ecken auf die Ecken der Kacheln. Die x-Lage der vorderen Ecke folgt aus Spalten mal Zeilen. Ohne Feld gilt die alte Regel: so breit wie die Grundfläche, Unterkante an der vorderen Ecke.
- **Vorprüfung beim Import.** `city_sprite.py` schreibt `sprite_base` nur, wenn die drei Bodenpunkte zur 2:1-Projektion (± 3°) und zum Seitenverhältnis der Grundfläche passen, der Grund durchsichtig ist und das Motiv nicht am Bildrand abgeschnitten ist. Vorschlag aus der Unterkante und Vorgabe von Hand laufen durch dieselbe Prüfung.
- **Pflaster aus der Nachbarstraße.** Liegt ein Feld der Grundfläche Kante an Kante mit einer Straße oder einem Platz (einer breiten Straßenfläche), läuft deren Belag unter das Gebäude weiter, im selben Raster und ohne eigene Kante. Sonst bleibt der Boden. `paving_asset_id` bleibt im Schema, damit bestehende Releases gültig sind, wird aber nicht mehr gezeichnet.
- **Motive ohne Bodenplatte.** Neue Stadtbilder bringen kein gemaltes Grundstück mit.

## Alternativen

- **Anker aus der Alpha-Box oder Dachbreite schätzen:** Dachüberstand, Fahnen und Treppen verschieben jede Schätzung, und ein Ausbau würde springen.
- **Pflaster weiter aus eigener Textur:** Jede Abweichung in Farbe oder Raster zeigt sich als Raute unter dem Haus.

## Folgen

Bestehende Bilder mit gemaltem Grundstück sehen aus wie zuvor; unter ihnen ändert sich nur der Rand, der zwischen Grundstück und Kachel durchschaut. Schmale Motive ohne Platte, die nicht an einer Straße stehen, stehen direkt auf dem Boden. Weitere Bodenarten einer Welt dürfen diesen Straßenbelag unter Gebäuden nicht überdecken.
