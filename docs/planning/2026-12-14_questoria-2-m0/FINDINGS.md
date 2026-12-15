# Befunde

Format `- [ ] → Phase N: Beobachtung, Beleg, Auswirkung und nächster Schritt`.

- [x] → Phase 2: Die API speichert die Lernstufe im Profil, der Kartenwächter liest beim Neueinstieg nur die flüchtige Auswahl. Architekturentscheidung zum Fortsetzen soll Welt, Lernstufe und Spielstand gemeinsam berücksichtigen. Reproduktion und Quellstellen stehen im [Bestandsbericht](phase-1-bestand.md). **Aufgelöst in [ADR-031](../../decisions/031-spielstandrevisionen.md):** Welt, Stufe und letzter Ort kommen aus dem Spielstand und werden vor jedem Wächter wiederhergestellt; Bau mit dem neuen Speicherformat ab M1.
- [x] ~~Zehn fehlende Pokémon-Hintergründe blockieren die Content-Freigabe.~~ Entfällt: Bestandswelten haben seit 15.12.2026 keinen Bestandsschutz, eine neue Testwelt entsteht ab M1 über MCP.
- [x] ~~Lernstufe beim Neueinstieg wiederherstellen.~~ Entfällt als Einzelfix; das Fortsetzen regelt ADR-031 (Phase 2) für das neue Speicherformat.
- [ ] → Phase 6: ADR-029 lässt offen, wie teuer die Zugriffsprüfung (Sitzung plus Welt/Release gegen MySQL) je Bild und Ton auf Strato ist. Bei der Probe „geschützter Abruf“ die Dauer je Anfrage mit und ohne Datenbankblick messen; ist sie zu teuer, Lebensdauer eines kurzlebigen Zugriffs-Tickets vorschlagen und in ADR-029 nachtragen.
- [ ] → Phase 7: Echtes Mobilgerät fehlt bisher. Mobil-Emulation bewies Touch-Eingaben und gespeicherten Fortschritt; reale Touchbedienung und Tablet-Leistung misst Phase 7 an den 3D-Prototypen. Der alte Sicht- und Hörcheck der Pokémon-Welt entfällt (kein Bestandsschutz).
