# Laternenhof – Licht für den Heimweg

Freigegeben am 26.12.2026. Die drei Phasen liegen vor dem Nachtatelier. Die bestehende private Welt Laternenhof und die gleichnamige Vorlage werden zusammen überarbeitet. Der Auftrag umfasst Spieloberfläche, spielbare Inhalte, Bilder, deutsche Aufnahmen und Regeln für neue Welten.

| Phase | Ergebnis | Einstufung | Status |
|---|---|---|---|
| [1](phase-1-karten.md) | Planet, weite Weltkarte und Rückweg | heikel | pending |
| [2](phase-2-abenteuer.md) | Geschichte, Laufanimation, ausgestattete Level und Lichterfolge | heikel | pending |
| [3](phase-3-feier-stadt.md) | Feier, Stadt, Kartenbilder und Autorenregeln | standard | pending |

## Gemeinsamer Stand und Vertrag

- Vor Änderungen mit Questoria die aktive Version der eigenen privaten Welt „Laternenhof“, zugehörige Entwürfe und Änderungen prüfen. Auf dem aktuellen Inhalt aufsetzen. Einen gemeinsamen Entwurf mit dem Zweck „Laternenhof – Licht für den Heimweg“ und Versionsprüfung fortführen. Kennungen und Revisionen nur in der privaten Übergabe festhalten. Den alten Release und fremde Änderungen erhalten.
- Vorlage unter `data/_authoring/examples/laternenhof/` mit relativen Mediennamen pflegen. Die entsprechenden Objekte im Entwurf per MCP aktualisieren. Vorhandene Objekt-, Missions-, Karten- und Fundkennungen erhalten. Die Vorlage enthält Erstellungsbefehle und darf deshalb nicht unverändert auf die bestehende Welt angewendet werden. Bildstil aus `world.art_style` wörtlich übernehmen, Herkunft und Rechte in `medien.json` und am Medium pflegen. Alle Adressen aus Welt, Release bzw. Vorschau und Asset-ID bilden.
- Phase 1 nutzt `galaxy_entry.cover` (cover), `world.arc_overview.tiles[].background` (map), `stages[].illustration` und `maps[].nodes[].illustration`. Die Kamera rechnet Prozentwerte in Kachelkoordinaten um. Die Gebietsansicht verlinkt auf `/theme/:themeId/timeline`.
- Phase 2 ergänzt in Schema v2 und `PlatformerLook.tiles` optionale Schlüssel `platform`, `solid`, `chimney`, `crate`, `glow` und `gutter` in der bestehenden Form `{prop: Datei}`. Die alte Form bleibt für ältere Releases lesbar. Keine neue Spielregel im Backend. Vor dem Hochladen die vom Server akzeptierte Schemaversion prüfen. Bei abweichendem Stand den vollständigen Entwurf lokal prüfen und die betroffenen MCP-Schritte nach Freigabe der Auslieferung nachholen. Keine unbekannten Felder veröffentlichen.
- Phase 3 führt im Frontend neben den Textzeilen den tatsächlichen Zugang je Rohstoff als `{ id: string, amount: number }` aus der Buchung bis zur Ergebnisansicht. Die Aufnahme kommt aus `reward.package.feedback_asset_id`, Stadttexte aus `building.description_audio_path`, Boden und Weg aus `base.ground_asset_id` und `road_asset_id`. Keine Änderung des Spielstandsformats.

## Gesetzte Entscheidungen

- Die Sammelkarten zeigen randfüllende Motive. So braucht die Vorlage keine Sprachfassung je Bild. Eine beschriftete Variante bleibt für andere Welten zulässig, wenn die Schrift fertig im Bild steht.
- Mika läuft in M2 und M3 durch eine Tür, löst eine kurze Bildfrage und läuft im nächsten Abschnitt weiter. Danach folgt die Lichterfolge bzw. das Memory. Damit bleiben je zwei gewertete Aufgaben möglich. Beim ersatzlosen Entfall der Tore bliebe je eine Aufgabe. M1 behält seine beiden Knopffunde.
- Gemeinsame Gesten für Karten und weiterhin eine eigene Darstellung für Kacheln, Farbrückkehr und Fortschritt. Ein Austausch der ganzen Kartenansicht gegen die Galaxie würde diese Funktionen erneut erfordern.
- Der Auftrag endet bei einem geprüften Entwurf und dem Repository. Aktivierung, Deployment und Änderung des produktiven Leitfadens bedürfen einer eigenen Freigabe. Keine Änderung der Sichtbarkeit.

## Abnahmekriterien für das Gesamtergebnis

- [ ] Vom beschrifteten Planeten bis in beide Gebiete und zurück bleibt der Weg auf Touchscreen und Desktop klar. Das Panorama vermittelt Entfernung und zeigt erkennbar anklickbare Ziele.
- [ ] Ein Kind kann Mika und Glim kennenlernen, ohne Lesen laufen, die Aufgaben lösen, die Belohnung erkennen und den Nutzen eines Gebäudes verstehen. Die letzte Szene beantwortet die Frage vom Anfang.
- [ ] Alle drei Missionen verwenden vollständige Lauf- und Spielbilder. Kein Schilderrätsel, kein leerer Kartenbanner und keine vorgelesene Regieanweisung beim Sieg.
- [ ] Vorlage, Autorenanleitung, validierter Entwurf und Medien stimmen überein. Das Spiel bleibt für bestehende Welten und Spielstände nutzbar.

## Offene Prüfungen

- Kartenränder und Gesten an schmalem und breitem Viewport im Browser prüfen. Bewegte Kamera und Marker müssen beim Zoomen denselben Ort treffen.
- Die Umstellung auf zwei Laufabschnitte kann Fundstellen und Wiederaufnahme verschieben. Mit Vollvalidierung, begonnenem Spielstand und Wiederholung prüfen, ob Wege erreichbar sind und bereits gesammeltes Glas einmalig bleibt.
- Stimmen, Geräusche und Bilder hängen von lokalen Medienwerkzeugen und den akzeptierten Serverfeldern ab. Medien einzeln ansehen bzw. anhören, Entwurf mit `validate_draft` auf Stufe `full` prüfen und in der Vorschau durchspielen. Offene Abnahmen mit Ursache dokumentieren.
