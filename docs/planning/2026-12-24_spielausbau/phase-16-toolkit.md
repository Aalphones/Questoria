# Phase 16 · Baukasten für Autoren

## Kontext

Alle Kontrakte in [README.md](README.md) · Bildrezept des Entwurfs in [artifacts/](artifacts/README.md) (`stadtbilder.cjs`, `frei_stadt.py`) · T/`{README,LLM_WORLD_BUILDER_PROMPT,JSON_SCHEMA_REFERENCE,ASSET_REQUIREMENTS,ASSET_SOURCES}.md`, T/image-prompts/, T/image-tools/, `.claude/skills/{krea2-bilder,flux2-bilder,audio-erzeugen,vertonung}/`, Spielkonzepte und Leitfäden aus der [Nutzerverwaltung](../../archive/2026-12/2026-12-22_nutzerverwaltung/README.md), B/Mcp/. Die einzelnen Felder stehen seit ihrer Phase in der Referenz. Hier entsteht der Weg von der Idee zur fertigen Welt.

## Umsetzung

- [ ] [Phase 15a](phase-15a-belohnungen.md) in Bauprompt und Vorlagen übernehmen. Im Laternenhof die torlose Mission mit zwei verschiedenen Knöpfen im Fundmodus, die anderen mit je einer weiteren gewerteten Aufgabe ausstatten. Karten, Medaille, sichtbares Ziel, Jubel und ein wiederholbares Easter Egg mit fertigen Medien verknüpfen. Ein Beispiel für jede der fünf neuen Erfolgsbedingungen dokumentieren.

- [ ] `image-prompts/CITY.md`: Prompt-Baustein für Blickwinkel, Grundfläche und Licht, der `art_style` der Welt wörtlich davor. Regeln für Stufen: gleiche Farben und Merkmale, von Stufe zu Stufe höher und reicher. Dazu Ruinen (dasselbe Gebäude verfallen, aus dem fertigen Bild mit `flux2-bilder` abgeleitet, damit Umriss und Merkmale stimmen), Boden- und Straßentexturen.
- [ ] `image-tools/city_sprite.py` aus `frei_stadt.py`: weißen Grund entfernen, auch in Durchblicken, Erdsockel abschneiden, auf die Breite der Grundfläche bringen, als WebP bis 60 Kilobyte ablegen, Sichtblatt aller Bilder schreiben. Bedienung in `image-tools/README.md`.
- [ ] Probereihe: 24 Gebäudebilder einer Familie (vier Häuser und zwei Werkstätten mit je drei Stufen, sechs Schmuckstücke) und zwei Ruinenpaare, auf Sichtblatt und in der Stadt angesehen. Ausschussquote und bewährte Formulierungen stehen in `CITY.md`. Die Bilder dienen Phase 17 als Ausstattung.
- [ ] Figur für das Klettern in `image-prompts/SPRITES.md`: Rezept für Standbild und Sprungbild mit gleichbleibender Figur, Prüfblatt mit gemeinsamer Fußlinie. Laufbilder kommen aus Blender, einzeln erzeugte hat Sascha am 23.12.2026 verworfen. Ohne Laufbilder wippt das Standbild, das ist ein vollwertiger Weg.
- [ ] Bauprompt neu ordnen: Weltidee, Weltkleid, Bildstil, Kreis aus Klettern, Kraft, Stadt, dann Missionen. Regeln: Jede Mission ist mehr als ein Rätsel, der Weg bleibt gerade, Seltenes ist freiwillig, jede Stadtstufe verändert etwas Sichtbares.
- [ ] Richtwerte für den Anfang: Garn je Lauf, Preise der ersten zehn Bauten, Knöpfe je Level. Sie stehen als Tabelle im Bauprompt, mit dem Hinweis, wie `validate_draft` Engpässe meldet.
- [ ] Vorlagen als Spielkonzepte ablegen: „Klettern und Stadt“ und „Kleine Rätselwelt“, über den in der Nutzerverwaltung gebauten Weg.
- [ ] Vollständige Beispielwelt „Laternenhof“ in `data/_authoring/examples/`: zwei Gebiete, drei Klettermissionen mit null, einem und zwei Toren, Memory, Lichterfolge, eine Kraft, Stadt mit drei Vierteln und zwei Ruinen. Sie ersetzt keine vorhandene Beispielwelt.
- [ ] Skills `krea2-bilder` und `flux2-bilder` um je eine Zeile mit Verweis auf die neuen Rezepte ergänzen, `AGENTS.md`, `code-map.md` und `glossary.md` nachziehen.

## Abnahmekriterien

- [ ] Alle Bilder haben auf dem Sichtblatt gleichen Blickwinkel, gleiches Licht und saubere Kanten. Jedes wurde angesehen.
- [ ] Die Beispielwelt besteht die Vollprüfung ohne Fehler und Warnung und ist lokal bis zum Ende gespielt.
- [ ] Der Weg im Bauprompt wurde einmal Schritt für Schritt nur mit den Werkzeugen des MCP-Servers gegangen. Jede Stelle, an der Wissen fehlte, ist nachgetragen.
- [ ] Kein Verweis im Toolkit führt ins Leere, `tools/m3/run.sh` besteht.

## Report-Back
