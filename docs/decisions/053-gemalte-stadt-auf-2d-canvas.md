# ADR-053 · Gemalte Stadt auf 2D-Canvas

**Angenommen am 25.12.2026.** Ergänzt [ADR-036](036-basis-und-produktion.md) und [ADR-052](052-stadtregeln.md). Für die Basis ersetzt es die isometrische 3D-Ansicht aus [ADR-032](032-renderer-licht-und-25d.md), für 3D-Szenen gilt ADR-032 unverändert.

## Entscheidung

Die Basis ist eine zusammenhängende Fläche aus gemalten Bildern auf einem einzigen 2D-Canvas. Babylon.js wird dafür nicht geladen.

- **Isometrie zwei zu eins.** Ein Feld ist 64 × 32 Einheiten groß. Ein Gebäudebild ist so breit wie seine Grundfläche und steht mit der unteren Mitte auf der vorderen Ecke. Autoren brauchen je Stufe ein freigestelltes Bild, kein Modell.
- **Der Boden ist ein Zwischenspeicher.** Umland, Wasser, Bodentextur und Straßen werden einmal gezeichnet und erst nach einer Änderung an Straßen oder Vierteln erneuert. Gebäudebilder liegen je Zoomstufe in passender Größe bereit.
- **Tiefe nach der Mitte der Grundfläche.** Was mit der Mitte weiter vorn steht, wird später gezeichnet. Die vordere Ecke allein ordnet ein breites Haus neben einem kleinen falsch ein.
- **Antippen trifft das Bild, nicht das Feld.** Ausgewählt wird das vorderste Gebäude, dessen Bild an der Stelle nicht durchsichtig ist.
- **In Ruhe wird nicht gezeichnet.** Ein neues Bild gibt es nur bei Änderung, Bewegung oder laufender Animation. Blasen über Häusern stehen deshalb still.
- **Der Canvas kennt keine Regeln und behält keinen Spielzustand.** Er meldet Feld, Gebäude und Strich, `base.ts` hält Auswahl, Umriss und Werkzeug als Signale. Ob ein Platz taugt und warum nicht, beantworten allein `city.rules.ts` und `city-view.rules.ts`.
- **Jeder Handgriff geht auch ohne Zeiger.** Ein Feldzeiger folgt den Pfeiltasten, Enter wählt und setzt, Escape bricht ab. Die Liste „Gebäude“ im Menü öffnet denselben Zettel wie das Antippen.
- **Eine Basis ohne `city` ist ein Viertel ohne Straßen** in ihrer bisherigen Größe. Es gibt nur diese eine Ansicht.

## Alternativen

- **Babylon.js mit orthografischer Kamera:** Verlangt von jedem Autor 3D-Modelle samt Lightmaps und lädt auf dem Telefon mehrere MiB, bevor die Stadt erscheint. Drehen und echtes Licht braucht die Stadt nicht.
- **Ein DOM-Element je Gebäude:** Bringt Bedienbarkeit von selbst mit, wird mit 200 Gebäuden samt Straßen beim Schieben aber zu langsam und trifft beim Antippen das Rechteck statt des Bildes.
- **Sprites über WebGL:** Mehr Reserve, dafür ein zweiter Zeichenweg neben Karte, Galaxie und Klettern. Die Messung verlangt ihn nicht.

## Konsequenzen

- Gemessen mit 196 Gebäuden in drei Vierteln bei vierfach gedrosseltem Prozessor: Beim Schieben bleiben alle Bilder unter 33 ms, 95 Prozent unter 17 ms. Auf einem echten Telefon steht die Messung aus.
- Ein Canvas ist für Vorleseprogramme leer. Jede neue Funktion der Stadt braucht deshalb einen Weg über Menü, Zettel oder Tastatur und eine Ansage.
- Licht und Schatten sind Teil der Bilder. Gebäude einer Welt brauchen denselben Blickwinkel und dieselbe Lichtrichtung, sonst passen sie nicht zusammen.
- Für die Baustelle gibt es kein Bild im Content, sie ist ein gezeichnetes Gerüst.
- Farben des Canvas kommen aus den Tokens `--color-city-*`, gelesen von `city-palette.ts`.
