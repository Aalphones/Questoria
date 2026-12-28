# Phase 3 · Welt, Kapitel und Bilder

## Kontext

[Kontrakt](README.md#kontrakt), [Figuren](figuren.md) · [Feiern und Easter Eggs](feiern.md) · T/`README.md` (Abschnitte „Eine Welt auf questoria.info bauen“ und „Weltkanon“), T/`ASSET_REQUIREMENTS.md`, T/image-prompts/`WORLD_SCREENS.md`, [Gestaltung der drei Bildschirme](../../design/ebenen.md), Skills `flux2-bilder` (Insel, Logo) und `krea2-bilder` · Bilder des Probestücks in der privaten Welt „Probestück Altstadt“, Verzeichnis dazu im [Probestück](../../archive/2026-12/2026-12-22_probestueck/phase-4-ausstattung.md), Report-Back. MCP-Server `questoria`, zuerst `get_identity` und `get_capabilities`.

## Umsetzung

- [x] Welt „Nachtatelier“ in Schemaversion 2 anlegen, `art_style` wörtlich aus der Figurendatei, Lernstufen `lehrling` und `meister` mit Bildern, Weltkleid aus dem Entwurf: Grund `#10282f`, Fläche `#17434d`, Hauptfarbe `#f2b632`, Papier `#f6ead4`, `caprasimo`, `round`, `stitch`.
- [x] Weltkanon mit `upsert_content`: `world_bible` (Regeln der Herzstücke, Flicklinge, Spiegel), je ein `story_arc` für die fünf Kapitel, `story_fact` für alles, was der Spieler noch nicht weiß (Opas Doppelrolle, Linus, Briefschreiberin). Beiträge anderer bleiben ausgeschaltet.
- [x] Bilder der drei Bildschirme: Weltinsel und Logo, Beschreibung der Welt in einem Satz mit Aufnahme, Stimmungsbild (`arc_overview.tiles[].background`), ein Hochformatbild für das Kapitel, acht Knotenbilder (fünf Hauptmissionen, drei Gassen) und ein freigestelltes Truhenbild. Das Gebiet bekommt eine einfache Kachel, keine Karte mit Orten.
- [x] Bilder der Missionen: acht Hintergründe (Werkstatt abends, Waschsalon, Theater, Dächer, Fadengasse grau, Fadengasse bunt, Elians Zimmer, Werkstatt nachts mit Nadel). Alle zeigen eine Stadt von heute: LED-Schilder, moderne Straßenlampen, Fahrräder und E-Roller. Beide Fassungen der Fadengasse aus derselben Vorlage, ebenso beide der Werkstatt.
- [x] Klettern: Fassaden, Ebenen und Kacheln des Probestücks übernehmen und nur ergänzen, was fehlt: Regalwand der Werkstatt, Waschsalon von außen, Bühnenrückseite, drei Fassaden der Fadengasse.
- [x] Atelierraum, Schirm und Laterne je kaputt und geflickt aus dem Probestück prüfen und übernehmen.
- [ ] [Belohnungstabelle](README.md#belohnungen-und-versteckte-szenen) vollständig bebildern. Fünf Karten im Format 630 × 880 und vier Medaillen mit eigenen Symbolen in 128 × 128 erstellen. Für jeden Gewinn einen eindeutigen Fundort hinterlegen.
- [ ] Fünf Erfolge mit je eigenem Symbol anlegen. Mission 5 abschließen, in einem Lauf alle Fäden der Dächer holen, alle Knopfpositionen der acht Level über mehrere Läufe finden, zehn verschiedene Gebäudetypen errichten und alle fünf Karten sammeln. Abschließende Verweise auf die gebauten Missionen in Phase 5 prüfen.
- [ ] Die Figurenfolgen von Phase 2 mit den übrigen Figuren und Requisiten zu acht Feiern ergänzen. Die vier versteckten Szenen mit Hinweis, Bildfolge und ruhigem Schlussbild erstellen. Die Auslöser erscheinen als Abzweige am Kapitelpfad. Fertige Medien im Entwurf verknüpfen, fehlende Funktionen aus dem Spielausbau vor der Vorschau klären.
- [x] Bilder hochladen, Asset-IDs einsetzen, Entwurf ohne Missionen mit `validate_draft` in der schnellen Stufe prüfen.

## Abnahmekriterien

- [ ] Galaxie, Kapitelauswahl und Kapitelpfad zeigen in der Vorschau Insel, Logo, Kapitelbild und Knotenbilder, bei 844 × 390, 390 × 844 und am Desktop bedienbar.
- [x] Figuren aus Phase 1 wirken auf jedem Hintergrund zugehörig und bleiben gut lesbar.
- [x] Geheimnisse stehen nur im Weltkanon, nicht in Texten, die Spieler vorab sehen.

## Report-Back

Stand 28.12.2026. Welt `6a4e620d7d1de4057182d730e56e1a69`, Entwurf `42211308a1eccda2f144f2443c2c612a`, Revision 6, nicht veröffentlicht. Die Medien liegen hochgeladen im Entwurf, die Zuordnung Name → Asset-ID steht in `data/themes/nachtatelier/medien.json` (Drive). Revision 4 bestand die schnelle Prüfung ohne Blocker; Revision 6 hat denselben Gebietsinhalt und wurde nicht erneut geprüft.

**Im Entwurf:** Welt mit Weltkleid und zwei Lernstufen, Gebiet `erster_stich` mit neun Knoten (`fingerhut`, `waschgang`, `takt`, `rueckenwind`, `vier`, `gasse_baecker`, `kanalufer`, `uhrturm`, `truhe`), Galaxie-Eintrag, fünf Karten (`karte_romy`, `karte_tilda`, `karte_elian`, `karte_jaro`, `karte_team`), vier Medaillen, zwei Erfolge (`baumeisterin`, `kartenalbum`), 14 Animationen, Weltkanon.

| Medaille | ID |
|---|---|
| Goldener Fingerhut | `ba04b17e62ba2ffe895bb7378d90ebfc` |
| Goldene Brezel | `192fd3afc55c6858d4d93983edc0706a` |
| Schirmkapitänin | `6383afa2f352e82740c7debebc932d73` |
| Pünktlich genug | `e7a4c4d2ea4730917dfff491376d076b` |

| Animation | ID |
|---|---|
| Feier Fingerhut | `f0d3c376d0b0d27916720552e824ad9f` |
| Feier Waschgang | `ad906ada1f5cc6ff90b5eb52521947a3` |
| Feier Takt | `48854bc5d4529306048fbf99a7281103` |
| Feier Rückenwind | `f8b74350a871228add242bf303e0d6bd` |
| Feier Vier gegen Grau | `2076b72e0781fd78361bbd62254a03a9` |
| Feier Bäcker | `1c138bc94fc9bd06d87870e7c79c2bf9` |
| Feier Kanalufer | `358ec5348172e06e60d99bf4085dd1db` |
| Feier Uhrturm | `c73f6c686b56717e1cb9c63efa076e6c` |
| Jubel Bestleistung | `098284d95e57391758f454204a23b75c` |
| Jubel Wiederholung | `160b9c1f1cd92cc751ebe4dca2fccab6` |
| Szene Garnschlaufe (nach Mission 1) | `b35eb658a33b71287cb69b8919c38619` |
| Szene Socke (nach Mission 2) | `964d228a285ad7b0845f92ab95c6436d` |
| Szene Taktstock (nach Mission 3) | `613eb1f27731fb8ce96c43090576e10e` |
| Szene Leitkegel (nach Mission 4) | `156b7786f76c8ef8872fc816b8a2ac96` |

**Offen, geht erst mit den Missionen** (Phase 5, [Befunde](FINDINGS.md)): drei Erfolge, Fundorte der Medaillen, Feiern und versteckte Szenen an die Missionen hängen, Truhenmission, Sichtprobe der drei Bildschirme in der Vorschau. Die Vorschau verlangt die vollständige Prüfung, und die scheitert ohne Missionen: Die Truhe braucht eine eigene, und der Boss gilt erst als letzte Hauptmission, wenn die Gassen freiwillig sind.

**Nicht geprüft:** Figuren auf den Hintergründen nur als Montage, nicht im Spiel. Die Aufnahme der Weltbeschreibung ist ungehört (Spracherkennung 0,94). Dem Nachtbild der Werkstatt fehlte die Nadel; sie ist nachträglich eingesetzt.
