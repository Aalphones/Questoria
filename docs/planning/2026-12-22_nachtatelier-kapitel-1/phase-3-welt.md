# Phase 3 · Welt, Karte und Orte

## Kontext

[Kontrakt](README.md#kontrakt), [Figuren](figuren.md) · T/`README.md` (Abschnitte „Eine Welt auf questoria.info bauen“ und „Weltkanon“), T/`ASSET_REQUIREMENTS.md`, T/image-prompts/`MAPS.md`, Skill `krea2-bilder` · Bilder des Probestücks in der privaten Welt „Probestück Altstadt“, Verzeichnis dazu im [Probestück](../../archive/2026-12/2026-12-22_probestueck/phase-4-ausstattung.md), Report-Back. MCP-Server `questoria`, zuerst `get_identity` und `get_capabilities`.

## Umsetzung

- [ ] Welt „Nachtatelier“ in Schemaversion 2 anlegen, `art_style` wörtlich aus der Figurendatei, Lernstufen `lehrling` und `meister` mit Bildern, Weltkleid aus dem Entwurf: Grund `#10282f`, Fläche `#17434d`, Hauptfarbe `#f2b632`, Papier `#f6ead4`, `caprasimo`, `round`, `stitch`.
- [ ] Weltkanon mit `upsert_content`: `world_bible` (Regeln der Herzstücke, Flicklinge, Spiegel), je ein `story_arc` für die fünf Kapitel, `story_fact` für alles, was der Spieler noch nicht weiß (Opas Doppelrolle, Linus, Briefschreiberin). Beiträge anderer bleiben ausgeschaltet.
- [ ] Bilder: Weltkugel für die Galaxie, eine Ortskarte der Altstadt mit acht Orten, acht Hintergründe (Werkstatt abends, Waschsalon, Theater, Dächer, Fadengasse grau, Fadengasse bunt, Elians Zimmer, Werkstatt nachts mit Nadel). Alle zeigen eine Stadt von heute: LED-Schilder, moderne Straßenlampen, Fahrräder und E-Roller. Beide Fassungen der Fadengasse aus derselben Vorlage, ebenso beide der Werkstatt.
- [ ] Klettern: Fassaden, Ebenen und Kacheln des Probestücks übernehmen und nur ergänzen, was fehlt: Regalwand der Werkstatt, Waschsalon von außen, Bühnenrückseite, drei Fassaden der Fadengasse.
- [ ] Atelierraum, Schirm und Laterne je kaputt und geflickt aus dem Probestück prüfen und übernehmen.
- [ ] [Belohnungstabelle](README.md#belohnungen-und-versteckte-szenen) vollständig bebildern. Fünf Karten im Format 630 × 880 und vier Medaillen mit eigenen Symbolen in 128 × 128 erstellen. Für jeden Gewinn einen eindeutigen Fundort hinterlegen.
- [ ] Fünf Erfolge mit je eigenem Symbol anlegen. Mission 5 abschließen, in einem Lauf alle Fäden der Dächer holen, alle Knopfpositionen der acht Level über mehrere Läufe finden, zehn verschiedene Gebäudetypen errichten und alle fünf Karten sammeln. Abschließende Verweise auf die gebauten Missionen in Phase 5 prüfen.
- [ ] Die Figurenfolgen von Phase 2 mit den übrigen Figuren und Requisiten zu acht Feiern ergänzen. Die vier versteckten Szenen mit Hinweis, Bildfolge und ruhigem Schlussbild erstellen. Auf der Ortskarte Platz für unabhängig bedienbare Auslöser lassen. Fertige Medien im Entwurf verknüpfen, fehlende Funktionen aus dem Spielausbau vor der Vorschau klären.
- [ ] Bilder hochladen, Asset-IDs einsetzen, Entwurf ohne Missionen mit `validate_draft` in der schnellen Stufe prüfen.

## Abnahmekriterien

- [ ] Karte und Orte erscheinen in der Vorschau, kein Ort verdeckt den anderen, bei 844 × 390 und 390 × 844 bedienbar.
- [ ] Figuren aus Phase 1 wirken auf jedem Hintergrund zugehörig und bleiben gut lesbar.
- [ ] Geheimnisse stehen nur im Weltkanon, nicht in Texten, die Spieler vorab sehen.

## Report-Back
