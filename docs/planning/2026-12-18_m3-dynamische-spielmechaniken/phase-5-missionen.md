# Phase 5 · Drei Referenzmissionen und Pflichtabnahme

## Kontext

[Kontrakt und Prüfweg](README.md) · [Konventionen](../../conventions/) · `data/_authoring/README.md`, `JSON_SCHEMA_REFERENCE.md`, `ASSET_REQUIREMENTS.md` im selben Ordner, [lokale Vorschau](../../../backend/README.md) und die von Phase 4 gelieferten MCP-Schemas. Alle drei Missionen in einem privaten lokalen Beispielentwurf mit eigenem oder nachweislich nutzbarem Material erstellen. Keine eigenen Komponenten oder Eventtypen für Beispiele.

## Umsetzung

- [ ] Fantasienamen lesen (1. Klasse). Pool MA, ME, MI, MO, MU, LA, LE, LI, LO, LU, FA, FE, FI, FO, FU. Nach Start zwei oder drei Elemente zufällig ziehen, Werte verketten, nebeneinander mit wechselnden Farben zeigen. Lautlesen bestätigen, Figur und Namen automatisch nach Bestätigung oder auf gesonderten Tastendruck aufdecken. Pool, Anzahl, Schrift, Farben und Rundenzahl im Content variieren. Keine fachliche Wertung.
- [ ] Rechenschatz. Zwei Zahlen ziehen, Aufgabe per Vorlage und Lösung per sum getrennt erzeugen. Nur die Frage zeigen. Über text_input mit accepted_answers prüfen, erst bei richtiger Eingabe Schatz enthüllen. Nach genau fünf Runden abschließen.
- [ ] Farbenlabor. Zwei unterschiedliche Farben ziehen. Ungeordnetes lookup im Content definiert Rot und Gelb als Orange, Blau und Gelb als Grün, Rot und Blau als Violett. multiple_choice mit beschrifteten Optionen und passendem correct_index prüft die Wahl. Danach Ergebnis enthüllen und eine konfigurierte statische Belohnung über reward vergeben.
- [ ] MCP-Erstellung ohne Quellcodekenntnis lokal wiederholen. Vollständige Definitionen, erforderliche Medienreferenzen und pro Mission Datenquellen, Mechaniken, Darstellung, Interaktion, Validierung und Vergabe einschließlich bewusst fehlender Vergaben im Toolkit dokumentieren.
- [ ] Pflichtabnahme manuell mit festen Seeds und dokumentierten Erwartungen durchführen. Auswahl → Kombination → Enthüllung, Auswahl → Texteingabe → Enthüllung und Auswahl → Auswahlfrage → Vergabe vollständig spielen. Fehlerkorrektur, Mehrfachrunden, Reload mitten im Lauf und nach Enthüllung, Doppelklick, reduzierte Bewegung, Tastatur, Maus, Touch und responsive Ansichten abdecken. Ungültige Entwürfe sowie bestehende Missionen und Spielstände gegenprüfen.

## Abnahmekriterien

- [ ] Alle drei Beispiele sind über den generischen Ablauf vollständig spielbar. Ein Wechsel der Regeln oder Darstellung erfordert ausschließlich Content. Für alle drei Farbpaarungen funktionieren beide Reihenfolgen.
- [ ] Ergebnisse der Phasen 1–5 mit lokalem Build, Lint, Typprüfung und manuellen Befunden belegen. Offene Pflichtfehler vor Phase 6 beheben.

## Report-Back
