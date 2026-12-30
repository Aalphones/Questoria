# Lernwerkstatt – Touch-Nachbesserung

Die Smartphone-Rückmeldung betrifft reale Fingerzüge. Dieser Durchgang behandelt
den Eingabepfad und nicht nur die Darstellung. Die bestehenden Antwort-/Audio-
Inhalte, Erfolgs-/Fehlerauswertung und Spielstandsstruktur bleiben gleich.

- Sortieren, Wortkarten, Mengen und Geld-/Gewichtsstücke: Die bewegte Vorschau
  wurde aus den scrollbaren und größenbegrenzten Elterncontainern herausgenommen.
  Der Originalknopf hält den Pointer Capture; die separate, inaktive Kopie folgt
  dem Finger im Viewport und nimmt niemals den Ziel-Hit-Test weg. Abbruch,
  Pointer-Verlust und Komponentenabbau entfernen die Vorschau. Die Quellkarte
  bleibt im Layout, Ziele bleiben sichtbar und werden beim Auswählen/Hovern
  markiert. Normales Antippen bleibt möglich.
- Mengenwerkstatt: Der vorhandene Vorrat war nur ein Wert, keine physische Quelle.
  Er ist nun ein greifbarer Vorratsstein, von dem Stücke in die Schalen gelegt
  und zu dem sie zurückgegeben werden können. Auch der Tipp-Weg nimmt den Vorrat
  als Quelle/Ziel. Kapazität und gewichtete Inventargrenzen werden unverändert
  berechnet; zulässige Ziele leuchten auf, ohne die Aufgabenlösung vorzugeben.
- Raster/Tabellen: Palette/Steine und Radierer lassen sich direkt greifen und
  auf einer Zelle ablegen. Die Zielzelle erhält eine sichtbare Markierung, Inhalt
  wird erst beim Loslassen übernommen. Streichen auf dem Raster bleibt separat
  erhalten. Ein einfacher Tipp funktioniert auch nach einem Pan-Modus-Wechsel;
  Pointer-Abbruch in der Palette hinterlässt keine Ablage.
- Zahlenstrahl: Der alte Achsentest ignorierte diagonale Fingerbewegung und
  `touch-action:pan-y` gab dem Browser bei vertikaler Bewegung die Geste.
  Bewegung startet unabhängig vom Winkel; Rail reagiert unmittelbar ab
  Pointerdown, und Schritt-/Tipp-/Tastaturwege bleiben unverändert.
- Messgeräte: Native Messregler geben keine Achsengeste mehr an die Seite ab.
  Uhr, Flüssigkeits-/Temperaturskala und Lineal hatten bereits Capture und
  `touch-action:none`; Kalender bleibt ein direktes Tastenraster. Gewicht
  und Geld erhalten die gleiche unbeschnittene Stück-Vorschau.
- Multiple Choice, Texteingabe, Memory: eigentliche Aktion ist Tippen bzw.
  Texteingabe, kein künstlicher Drag nötig. Bestehende native Tasten,
  Antwort-/Vorlesefunktionen, Eingabe- und Fokuswege bleiben.
- Licht-/Tonfolge: explizite Pointer-Pads mit `touch-action:none` für unmittelbar
  ausgelöste Klangereignisse; Tastatur-/Tippwege unverändert.
- Logik/Weg: echte Befehlstasten/Drehung bleiben direkte Taps, Pan/Scroll für
  große Routen und Tastatur bleiben; kein unnötiger Ziehzwang.
- Aufmerksamkeit: Ziel-Tap mit Pointer-Abbruch/Verlust und Tastaturalternative;
  Bewegungsfilter bleiben bewusst im Reaktionstest, nicht in Drag-Steuerungen.

Die bestehenden Vollflächenlayouts aus dem vorherigen Durchgang werden nicht
durch neue Prosa-Panels oder Dialoge verkleinert. Keine visuelle Gerätefreigabe,
keine Prod-Veröffentlichung und kein manueller Spieletest.
