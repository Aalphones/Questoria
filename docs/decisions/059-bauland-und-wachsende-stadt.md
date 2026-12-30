# ADR-059 · Bauland und wachsende Stadt

**Angenommen am 27.12.2026.** Ergänzt [ADR-052](052-stadtregeln.md).

## Entscheidung

Die Stadt hat keine feste Endgröße und wächst mit der Geschichte, allein aus Daten.

- **Beliebig viele Häuser.** `max_count: null` statt einer erfundenen Zahl wie 999.
- **Kaufviertel.** Ein Viertel mit `costs` öffnet sich durch den Zug `buy_parcel`, wenn es an offenes Land grenzt.
- **Randstücke.** `city.expansion` erzeugt rechts und unter dem Raster Stücke in einem festen Gitter. Ein Stück beschreibt sich in seiner ID selbst (`land:x:y:columns:rows:vorlage`), gespeichert wird nur Gekauftes. Nichts wird ausgewürfelt, es gibt keine Funde neu zu verdienen.
- **Ruinen weichen aus.** Stellt ein Release eine Ruine auf Gebautes, bekommt sie in diesem Spielstand einen freien Platz (`sites`). Gebäude, Straßen und gekauftes Land bleiben, Bezahltes wird nicht neu verlangt.
- **Geschichte hängt nie an freiwilligen Käufen.** Der Pflichtweg der Prüfung kauft nie Land.
- **Gerechnet wird im Browser** ([ADR-004](004-event-engine.md)), ohne neuen Endpunkt. Gegen doppelte Buchung wirken Zug, Revisionsvergleich und Zugjournal. Der Server prüft Form und Menge von `parcels` und `sites`, nicht Nachbarschaft und Preis.
- **Übersicht für Creator** ist das Feld `city` von `validate_draft`, die Anleitung der Leitfaden `stadtausbau`.

## Alternativen

- **Serverseitiger Kauf:** Neuer Endpunkt für eine Spielmechanik und Verbindungszwang, für Spielwährung eines privaten Kreises.
- **Zufällig erzeugtes Gelände:** Verlangt gespeicherte Karten oder stabile Zufallsfolgen über Releases hinweg.
- **Wachsen in alle Richtungen:** Negative Koordinaten hätten Raster, Spielstand und Ansicht umgestellt.

## Konsequenzen

- Die gewöhnlichen Randstücke wachsen nach rechts und unten. In der gemeinsamen Stadt werden angebrochene Rasterstücke zugeschnitten; schmale Verbindungen zu bestehenden anderen Weltvierteln sind auch links oder oberhalb des eigenen Ursprungs möglich (ADR-065).
- Höchstens 256 gekaufte Stücke je Spielstand.
- Eine sehr große Stadt wird ganz gezeichnet, ohne Ausschnittsprüfung; der Boden verliert dabei an Auflösung.
- Eine noch zwischengespeicherte alte App kennt `parcels` und `sites` nicht und muss erst neu laden.
