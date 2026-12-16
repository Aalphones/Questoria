# Findings

- [ ] → Phase 4: Der Schemakatalog beschreibt Querverweise und Beziehungen zwischen Feldern mit JSON-Pointer-Mustern. Die Entwurfsprüfung muss Welt- und Medienbezüge, Grenzen aus anderen Feldern und alle auflösbaren Fassungen aus Pools und Zahlenvorlagen prüfen. Fehlende Lernstufen verwenden im Loader die erste vorhandene Variante mit Warnung.
- [ ] → Phase 5: `get_schema` und `get_capabilities` lesen die versionierten Katalogdateien aus `data/_authoring/schemas/`. Der bisherige Content-Deploy schließt den ganzen Autorenordner aus. Beim späteren Paketieren den Katalog gezielt als Backend-Ressource einbinden.
