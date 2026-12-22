# Phase 2 · Welt, Karten und Orte

## Kontext

[Kontrakt](README.md#kontrakt), [Figuren](figuren.md) · T/`README.md` (Abschnitte „Eine Welt auf questoria.info bauen“ und „Weltkanon“), T/`ASSET_REQUIREMENTS.md` Abschnitte 1, 4, 5, 6 und 9, T/image-prompts/`MAPS.md`, Skill `krea2-bilder`. MCP-Server `questoria`, zuerst `get_identity` und `get_capabilities`.

## Umsetzung

- [ ] Welt „Nachtatelier“ in Schemaversion 2 anlegen, `art_style` wörtlich aus der Figurendatei, Lernstufen `lehrling` und `meister` mit Bildern.
- [ ] Weltkanon mit `upsert_content`: `world_bible` (Regeln der Herzstücke, Flicklinge, Spiegel), je ein `story_arc` für die fünf Kapitel, `story_fact` für alles, was der Spieler noch nicht weiß (Opas Doppelrolle, Linus, Briefschreiberin). Beiträge anderer bleiben ausgeschaltet.
- [ ] Bilder: Weltkugel für die Galaxie, eine Etappenkarte, eine Ortskarte der Altstadt mit fünf Orten, sieben Hintergründe (Werkstatt abends, Waschsalon, Theater, Dächer, Fadengasse grau, Fadengasse bunt, Werkstatt nachts mit Nadel). Alle zeigen eine Stadt von heute: LED-Schilder, moderne Straßenlampen, Fahrräder und E-Roller, nichts Historisches. Beide Fassungen der Fadengasse aus derselben Vorlage, ebenso beide der Werkstatt.
- [ ] Für das Jump and Run: zwei seitlich nahtlose Ebenen Dächer und Himmel, sieben Kacheln (Ziegeldach, Wäscheleine, Schornsteinspitzen, Fadenspule, Schnittling, Laterne, Fahnenmast).
- [ ] Fünf Sammelkarten und vier Erfolge (alle Missionen, alle Fäden im Jump and Run, drei Sterne in Mission 5, alle Karten).
- [ ] Bilder hochladen, Asset-IDs einsetzen, Entwurf ohne Missionen mit `validate_draft` in der schnellen Stufe prüfen.

## Abnahmekriterien

- [ ] Karte und Orte erscheinen in der Vorschau, kein Ort verdeckt den anderen, bei 360 Pixel Breite bedienbar.
- [ ] Figuren aus Phase 1 wirken auf jedem Hintergrund zugehörig und bleiben gut lesbar.
- [ ] Geheimnisse stehen nur im Weltkanon, nicht in Texten, die Spieler vorab sehen.

## Report-Back
