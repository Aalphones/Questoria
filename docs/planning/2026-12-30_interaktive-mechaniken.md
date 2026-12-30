# Interaktive Mechaniken – gemeinsamer Umsetzungsplan

Ziel: wiederverwendbare, datengetriebene Eventbausteine für beliebige Welten. Die vorhandenen Releases und Eventversionen bleiben spielbar. Die Autorenebene stellt gültige Schemata, Beispiele und Medienreferenzen bereit; das Frontend ist für Zustände und Spielregeln zuständig. Keine neue Spieler-API, keine fest verdrahteten Lerninhalte, keine zusätzlichen Testwelten oder Spieltest-Aufträge.

## Arbeitspakete

| Paket | Umfang der vorgesehenen Umsetzung | Abnahme (technisch) |
|---|---|---|
| Montage, Puzzle, Anordnung | Freies/gebundenes Platzieren, Slots, Teile, Reihenfolgen, Segmentierung, Konfigurationsregeln; Hilfen, Rücknahme, Medien | Event registriert, Schema und Beispiel valide, Platzierungsregeln, Lösung und Speicherzustand nachvollziehbar |
| Mengen, Raster, Messinstrumente | Zähl- und Rechenobjekte, verteilen/bündeln; editierbare Zellen; interaktive Messskalen und Uhr | Konfigurierbare Ziele, freie und bewertete Modi, valide Eingabe und korrekte Ergebnislogik |
| Kreativ und Zeichenpfade | Mal-/Zeichenfläche, Farben, Gestalten; Pfadführung und Nachzeichnen; Integration bestehender Zaubermechanik | Freie Kreativität ohne Wertung, objektive Kriterien nur wenn definiert, Eingabe- und Speicherlogik |
| Medien und Erzählung | Wimmelbild mit interaktiven Hotspots, Pan/Zoom, Audio, dynamischen Reaktionen; Bilderbuchseiten; Klangflächen und Sequenzen | Bestehende Wimmelbilder/Lichtfolgen kompatibel; eigene Seiten-/Audiozustände, Abspielen, Pause/Weiter und erlaubte Medienreferenzen |
| Interaktionen und Werkzeuge | Gegenstände, Werkzeuge, Zustände, regelgesteuerte Aktionen, Kombinationen und Experimentierprozesse | Data-driven Zustandsübergänge und Abschlusskriterien, kein generischer Quiz-Ersatz, zugelassene Medien |
| Logik und Aufmerksamkeit | Befehls-/Wegplan, Verbindungen und Systeme; Filter, Signale, Regelwechsel | Deterministische Ausführung, tolerante Eingabe, keine erzwungene Eile, eindeutige objektive Ziele |

## Integration

- Gemeinsame Eventregistrierung, Content-Schemas v2, MCP-Capabilities und Beispiele sowie Verweis- und Abschlussprüfung.
- Speicherzustände der Events auf erlaubte Daten begrenzen; bestehende Spielstände ohne Downgrade lesen.
- Hilfen, Rücknahme, große Touch-Ziele, Tastaturbedienung und Vorlese-/Medienpfade berücksichtigen. Keine erzwungene Audioaufnahme oder Zeitwertung, keine wertende Beurteilung kreativer Gestaltung.
- Statische Prüfungen, Angular-Build und PHP-Lint; lokale fachliche Proben ohne Spieltest-Auftrag. Deployment erfolgt durch den Betreiber. Kein Fertigstatus allein durch einen geschriebenen Plan.

Diese Datei ist der Plan; der Lieferbericht im gemeinsamen Paket dokumentiert die tatsächlich integrierten Funktionen, Prüfungen und noch offenen Abnahmepunkte. Ein verfügbarer Eventtyp ist nicht gleichbedeutend mit vollständig umgesetzten Varianten.
