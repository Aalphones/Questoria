# Befunde zur Umsetzung

Offene Punkte nach Zielphase eintragen. Zu jedem Eintrag gehören Fundstelle, Auswirkung und Erledigungsstand.

- [x] → Phase 1: Der CSS-Übergang in `ui/map-canvas/map-canvas.scss` glättete die Kamerafahrt, während die gegenläufige Skalierung der Marker sofort griff. Beide folgen nun demselben Bild der Kamera. Die einzelnen Kacheln überdecken Rundungslücken mit einem halben Bildschirmpixel je Kante.
- [ ] → Phase 2: Gemeinsamen Entwurf aus der privaten Übergabe fortführen. Für die aktuelle Weltkarte das separate Objekt `arc_overview` lesen. `DraftValidator::inspect` übernimmt es vor der Prüfung in die Welt. Die eingebettete Übersicht im unveränderten Quellobjekt zeigt noch die frühere Karte.
- [ ] → Phase 3: Beim Medienabgleich mit `AssetValidator::check` stimmten 87 von 96 Prüfsummen einschließlich aller neuen Bilder. Abweichungen betreffen die vorhandenen WebP-Dateien mit den Namen `lh_knoten-dach`, `lh_icon_knopf`, `lh_katze3`, `lh_glim`, `lh_t-knopf`, `lh_t-glas`, `lh_t-kiste`, `lh_erf-faeden` und `lh_erf-knoepfe`. Motive in der angemeldeten Vorschau abgleichen. Eine abweichende Kodierung allein belegt keinen Motivwechsel.
