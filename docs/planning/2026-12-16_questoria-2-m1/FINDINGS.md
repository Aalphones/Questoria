# Findings

- [x] → Phase 4: Der Schemakatalog beschreibt Querverweise und Beziehungen zwischen Feldern mit JSON-Pointer-Mustern. Die Entwurfsprüfung muss Welt- und Medienbezüge, Grenzen aus anderen Feldern und alle auflösbaren Fassungen aus Pools und Zahlenvorlagen prüfen. Fehlende Lernstufen verwenden im Loader die erste vorhandene Variante mit Warnung.
- [ ] → Phase 5: Assets::get erhält die aus dem geprüften Kontext ermittelte Welt und liefert Base64 nur bei expliziter Vorschau mit preview:read. Medienfelder tragen Asset-IDs mit Endung. Beispielwerte ersetzen. Laufzeit großer generierter Wortpaare vor Freischaltung berücksichtigen.
- [ ] → Phase 6: Beim Export wie DraftGraph separate area-Objekte nach ID über world.maps legen und arc_overview bevorzugen. DraftValidator erneut mit full aufrufen, Blocker ablehnen und Hash samt Revision vor Übernahme vergleichen. Kopierte Bytes gegen SHA-256 prüfen.
- [ ] → Phase 5: `get_schema` und `get_capabilities` lesen die versionierten Katalogdateien aus `data/_authoring/schemas/`. Der bisherige Content-Deploy schließt den ganzen Autorenordner aus. Beim späteren Paketieren den Katalog gezielt als Backend-Ressource einbinden.
