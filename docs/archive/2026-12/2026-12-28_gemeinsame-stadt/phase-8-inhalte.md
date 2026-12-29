# Phase 8: Inhalte, Bilder und Abnahme

## Kontext

Lesen: README, Konzept Abschnitt „Die Lichterkrone“, Skills `krea2-bilder` und `flux2-bilder`, `data/_authoring/image-prompts/CITY.md`, `ASSET_REQUIREMENTS.md`. Welt Laternenhof `59f101935a93e57fb08ed0cc94a0c629`; vor dem Entwurf den aktiven Release und offene Entwürfe lesen.

## Abnahmekriterien

- Die Lichterkrone steht im Laternenhof-Release: 3×3, Grundbau und je eine Stufe für „Der Hof“ und „Turm und Dächer“ mit eigenem Bild. Kosten Stufe 2: 50 Garn, 6 Knöpfe, 2 Glas; Stufe 3: 80, 10, 4. Produktion +5/+25/+50 %, Missionsrohstoffe +5/+20/+35 %, Kräfte +2/+4 s. Der vorhandene Laternenturm bleibt unverändert.
- Die Markthalle erhöht Werkstätten im Umkreis von vier Feldern um 10 %.
- Kleine Deko-Bilder je Bodenart ersetzen die gezeichneten Formen.
- Auf `questoria.info` alle finalen Abnahmekriterien prüfen, auch mit einem vorhandenen Spielstand aus der Sicherung.

## Checkliste

- [x] Bilder nativ höchstens 2.000.000 Pixel samt Rand, Stapelgröße 1, nie zwei GPU-Aufträge gleichzeitig; Sascha sieht die Lichterkrone vor dem Einbau.
- [x] Laternenhof-Entwurf per MCP, Vorschau, `validate_draft`; Veröffentlichen erst auf Saschas ausdrückliches Wort.
- [x] Deko-Bilder ins Frontend.
- Für die Abnahme sind Laternenhof und Nachtatelier vorgesehen. Die ursprünglich geplante private Probewelt entfällt auf Saschas Weisung.
- [ ] Gesammelte Probe: Stadt bauen, Welt wechseln, Viertel kaufen, Umbau, Einlagern, Lichterkrone ausbauen.
- [x] Vorschlag im Konzept nur auf Saschas Wunsch als umgesetzt melden.

## Report-Back

Die Stadt-App und die Releases für Laternenhof und Nachtatelier wurden am 29.12.2026 veröffentlicht. Die gesammelte Abnahme in der angemeldeten App und die Hörprobe der neuen Sprachaufnahmen stehen aus.

- Laternenhof erhielt die Lichterkrone und den Bereichsbonus der Markthalle. Die Entwurfsprüfung für Release `8a27b04cb6bb23180cee02dd61cad1f0` meldete keine Blocker oder Warnungen. Eine Spielvorschau vor der Veröffentlichung blieb aus. Die Kräfte brauchen ein Level mit Hilfskästchen. In der Mission „knopfkiste“ ersetzt ein Flitzeschuhe-Kästchen das Fragezeichen-Kästchen mit 3 Garn. In einem weiteren Release kamen Laubengang und Tuchhalle hinzu.
- Nachtatelier erhielt den legendären Flickenturm, Reihenhäuser und Stoffhalle.
- Deko je Bodenart als 21 Bilder unter `frontend/public/deco/`, in der angemeldeten App ungesehen.
- Beim Hochladen der Sprites gefundener Fehler behoben: `sprite_base` ließ sich per MCP nicht setzen (502), weil die Werkzeugprüfung keine Kommazahlen kannte.
- Die Zeichenreihenfolge langer Gebäude wurde korrigiert und mit Lint, Build und einem durchgerechneten Beispiel geprüft. Die Kontrolle neben kleinen Gebäuden in der angemeldeten App steht aus.
- Konzept als umgesetzt gemeldet (Vorschlag angenommen, Planauftrag `6d9e966e3ed0ee2b40de3fc346e4ea1b` abgeschlossen).

| Finales Abnahmekriterium | Stand |
|---|---|
| Jede Welt führt auf dieselbe Karte | lokal mit nachgebildeten Ständen geprüft, auf questoria.info ungeprüft |
| Vorhandener Laternenhof-Stand unverändert | 4 Spielstände aus der Sicherung vom 27.12. mit dem ausgelieferten Stand gelesen: nur die Versionsfelder ändern sich; Anzeige am Gerät ungeprüft |
| Zweite Welt als eigenes Land, Viertel nur mit ihren Rohstoffen | lokal geprüft, auf questoria.info ungeprüft |
| Gebäude überall platzieren, versetzen, einlagern | Stadtproben in `tools/city` grün, am Gerät ungeprüft |
| Baukatalog mit 120 Einträgen, drei Bildschirmlagen | lokal geprüft, am Gerät ungeprüft |
| Freude in drei Stufen | Stadtproben grün, am Gerät ungeprüft |
| Jede Welt mit Stadt hat ein legendäres Gebäude | Laternenhof mit Lichterkrone und Nachtatelier mit Flickenturm veröffentlicht. Ausbau im Spiel ungeprüft. |
| Abbrechen ändert nichts; Straßen entfernen und neu ziehen | am Gerät ungeprüft |
| Oberfläche wie im Entwurf | seit Phase 4 am Bildschirm ungeprüft |
