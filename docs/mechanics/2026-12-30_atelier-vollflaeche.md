# Atelier: Spielfläche statt Text- und Kartenrahmen (30.12.2026)

Betroffen: interaction_scene (insbesondere Mechanik-Labor: Bot-Waschplatz), creative,
trace_path, assembly (puzzle, arrangement, assembly_composer).

- **Mitmachszene:** Die alte Breitenbegrenzung 105dvh, die Höhenabzüge im kleinen
  Querformat und der Kartenrahmen begrenzten die Bühne. Die Szene verwendet jetzt
  den gemessenen Platz zwischen einer kompakten Aufgabenleiste und dem Werkzeugdock.
  16:9 der vorhandenen Illustrationen bleibt erhalten. Bei geführten Szenen darf
  ein Hochformatschnitt um die gemeinsame Menge aller Zielzonen und der
  relevanten Sprites vergrößern. Freie Szenen zeigen stattdessen alle Ziele;
  ungenutzte Fläche ist eine abgedunkelte Erweiterung des vorhandenen Motivs.
  Treffpunkte und Waschmaske bleiben in den ursprünglichen Szenenkoordinaten.
  Bei 1920×970 verfügbaren Bühnenpixeln ergibt sich z. B. 1724×970 statt der
  vorherigen Breitenobergrenze von rund 1134 Pixeln bei 1080px Displayhöhe.
  Die vorhandenen Bot-/Schwamm-/Sprühflaschen-Sprites bleiben. Sprites als
  Werkzeugbilder, Zielmarkierung, Fortschrittspunkte, optional lesbarer
  vollständiger Auftrag und Sprechtaste ersetzen die dauerhaft gedruckte Erklärung.
- **Kreativ und Nachspuren:** Quadrat wird passend zur real verbleibenden Fläche
  maximiert, ohne absolute Pixelgrenze, dadurch unveränderte SVG-Pointerkoordinaten.
  Palette als Farbfelder mit zugänglichen Namen; häufige Funktionen als
  Symbolschaltflächen, alternative Eingabe/weitere Funktionen bleiben erreichbar.
- **Montage/Puzzle/Anordnung:** Brett behält seine authored ratio. Flexibler
  Platz statt max. 43–57 cqh; Ablage bleibt separat, auf Hochformat horizontal,
  auf Querformat seitlich. Abzählung und Fortschritt statt zusätzlicher
  Handlungsbeschreibung; Sonderwerkzeuge und Prüf-/Abschlussknöpfe erhalten.
- **Feedback:** Vorhandene Streich-/Wasch-/Farb- und Snap-Effekte bleiben, kurze
  optionale Haptik erst bei tatsächlicher Aktion/Erfolg, keine Vibrationsschleife.
  Fehlerhinweise und fachlich notwendige Anweisung bleiben zugänglich, überflüssige
  Erfolgstexte sind durch die Spielrückmeldung ersetzt.

Keine neue Grafik, Änderung an Spielständen oder Veröffentlichung.
Geometrische technische Prüfung: 237 Assertions für Desktop, Hoch/Querformat,
Bot-Grundfläche, allseitig erreichbare Zielzonen und unveränderte proportionale
Koordinaten. Dies ist keine visuelle Prüfung auf einem realen Endgerät.
