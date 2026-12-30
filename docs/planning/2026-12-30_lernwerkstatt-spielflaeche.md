# Lernwerkstatt: Spielfläche statt Begleittext

Technischer UI-Audit, Stand 30.12.2026. Die eigentliche Aufgabe (Frage, Wörter,
Sätze, Zahlen, Bilder, Hörinhalt) bleibt unverändert. Kein Eingriff in
Level-Schema, Bewertung oder Spielstand. Die Komponenten nutzen die tatsächlich
verfügbare Fläche des TaskCard-Bodys, nicht die Bildschirmhöhe als Ersatz für
die verfügbare Fläche. Besonders große, vom Creator frei konfigurierbare Inhalte
können innerhalb ihres Inhaltsbereichs scrollen; nicht die ganze Spielseite.

| Mechanik | Befund und Korrektur |
|---|---|
| Multiple Choice | Bild und Antworten konkurrierten mit starren Größen. Bild erhält eigenen flexiblen Bereich, im kurzen Querformat seitlich. Antwortbilder wachsen, echte Antworttexte bleiben. Kreise/Schaltflächen und Audio bleiben nutzbar. |
| Texteingabe | Eingabefeld und Tasten untereinander ließen wenig Spielraum. Im kurzen Querformat nebeneinander; Tasten füllen die verbleibende Fläche, native Tastatur und Korrekturtasten bleiben. |
| Memory | Kleine Karten und doppelte Fortschrittstexte. Kartenraster wächst mit gemessener Restfläche; Bild und Text teilen Karte, Sterne zeigen Fortschritt. |
| Licht-/Tonfolge | Phasentext, Beat-Anzeige und Paddeck konkurrierten. Kompakte Symbol-/Zählerzeile, Tasten belegen den Hauptbereich, instrumentenspezifisches Seitenverhältnis. Lange Folgen intern scrollbar, Ton-/Phaseninformation bleibt zugänglich. |
| Sortieren | Vorrat und Körbe wurden vertikal gequetscht. Flexible Bildkarten, Körbe großflächig, bei kurzen breiten Bildschirmen nebeneinander. Auswahl/Antippen und Ziehen bleiben möglich. |
| Wort-Bild-Zuordnung | Kleine Bildkacheln und lange Stapel. Bild- und Wortbereich werden abhängig vom Platz aufgeteilt, echte Lernwörter bleiben lesbar, Audio per Symbol. Antippen statt Ziehen weiterhin möglich. |
| Zahlenstrahl | Randfläche und wiederholte Hilfetexte verkleinerten den Strahl. Größerer Strahl und Marker innerhalb der verfügbaren Höhe, redundanter Tipp nur noch für assistive Technik; Antippen und Schritte bleiben. |
| Logik/Weg | Feste Spielfläche und Befehlshistorie. Raster nutzt das echte Seitenverhältnis; im kurzen Querformat belegt die Historie die Nebenspalte. Befehle und gültige Bedienwege unverändert. |
| Aufmerksamkeit | Einstellungen, Pause, Hilfe, Fortschritt beanspruchten mehrere Zeilen. Eine kompakte HUD-Leiste, progressive Optionen im Menü; Ziel-/Reizfläche wächst. Aufgabenstellung, verlangsamte und ruhige Variante bleiben. |
| Mengen/Rechnen | Vorrat, Gruppen und Knöpfe verdrängten Spielmaterial. Kurzer Zähler, große Gruppenbereiche, deren Aktionen am jeweiligen Bereich bleiben. |
| Raster/Tabellen | Werkzeugleiste und Raster hatten konkurrierende Flächen. Raster wird in seiner Restfläche skaliert, Palette im kurzen Querformat daneben; Zoom, Antippen, Pan-Modus und Tabelleninformation bleiben verfügbar. |
| Mess-/Alltagsinstrumente | Instrument und Regler stapelten sich; doppelte Anzeigen. Uhr, Messgefäß, Thermometer, Lineal, Skala und Waage bekommen eigene skalierbare Fläche; Sekundärbedienung daneben bzw. darunter. Kalender behält direktes Antippen der Tage, Geldwerte und Mengen bleiben sichtbar. |

Haptische Rückmeldung bei tatsächlich ausgelösten Aktionen (Auswahl, Paar,
Zuordnung, Bestätigung, Taste) über die vorhandene Haptik und deren
Einstellungen; keine Vibration in automatischen Vorschauen oder
Simulationsschleifen. Reduzierte Bewegung und bestehende Audio-/Tastaturpfade
bleiben bestehen. Keine automatische Lösung für die Touch-Alternativen.

Technische Validierung ist keine visuelle Freigabe auf einem echten Gerät.
