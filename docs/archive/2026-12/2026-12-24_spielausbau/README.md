# Spielausbau: neue Oberfläche, Klettern mit Kräften, gemalte Stadt

**Abgeschlossen am 25.12.2026, auf questoria.info.** Die Abnahme auf echten Geräten steht aus. Stand 24.12.2026, freigegeben. Start nach der [Nutzerverwaltung](../2026-12-22_nutzerverwaltung/README.md), danach folgen die [Entwicklungssteuerung](../../../planning/2026-12-25_entwicklungssteuerung/README.md) und dann das [Nachtatelier, Kapitel 1](../../../planning/2026-12-22_nachtatelier-kapitel-1/README.md) als erste Welt, die alles benutzt. Ersetzt die [neuen Spielmodi](../2026-12-22_neue-spielmodi/README.md): Memory und Lichterfolge ziehen hierher um, das Jump and Run ist neu zugeschnitten.

Ziel: Klettern bringt Garn, das Atelier macht daraus Kräfte, Kräfte öffnen Wege, die Stadt wächst sichtbar und macht das Klettern leichter. Jede Welt kann das per MCP nutzen, ohne Änderung am Programm. Die ganze Oberfläche bekommt den neuen Rahmen.

| Nr. | Phase | Komplexität | Stand |
|---|---|---|---|
| 1 | [Rahmen und Weltkleid](phase-1-rahmen.md) | heikel | complete |
| 2 | [Galaxie und Seiten rund ums Konto](phase-2-galaxie.md) | standard | complete |
| 3 | [Karte, Dialog, Ergebnis, Sammlung](phase-3-weltbildschirme.md) | standard | complete |
| 4 | [Aufgaben in der Szene](phase-4-aufgaben.md) | standard | complete |
| 5 | [Klettern als Eventtyp mit 0 bis 5 Fragentoren](phase-5-klettern.md) | heikel | complete |
| 6 | [Klettern sieht aus wie die Welt](phase-6-ausstattung.md) | heikel | complete |
| 7 | [Kräfte und Atelier](phase-7-atelier.md) | heikel | complete |
| 8 | [Levelprüfung für Autoren](phase-8-levelpruefung.md) | heikel | complete |
| 9 | [Stadtregeln im Browser](phase-9-stadtregeln.md) | heikel | complete |
| 10 | [Stadtprüfung für Autoren](phase-10-stadtpruefung.md) | heikel | complete |
| 11 | [Gemalte Stadt zeichnen und bedienen](phase-11-stadtansicht.md) | heikel | complete |
| 12 | [Ideen, Ausbau und Wirkung im Spiel](phase-12-stadtleben.md) | standard | complete |
| 13 | [Memory](phase-13-memory.md) | standard | complete |
| 14 | [Lichterfolge](phase-14-lichterfolge.md) | standard | complete |
| 15 | [Musik und Geräusche](phase-15-klang.md) | standard | complete |
| 15a | [Sterne, Sammelziele und Figurenjubel](phase-15a-belohnungen.md) | heikel | complete |
| 16 | [Baukasten für Autoren](phase-16-toolkit.md) | standard | complete |
| 17 | [Auslieferung auf questoria.info](phase-17-betrieb.md) | standard | complete |

Jede Phase liest diese Datei, die eigene Phase, offene [Befunde](FINDINGS.md), [AGENTS.md](../../../../AGENTS.md) und die dort genannten Konventionen. A steht für `frontend/src/app/`, B für `backend/src/`, T für `data/_authoring/`. Die Phasen laufen nacheinander. Bis Phase 17 wird nichts ausgeliefert.

## Von Sascha entschieden (24.12.2026)

- Das Nachtatelier wird ein ganzes Spiel, einschließlich Umbau der gesamten Oberfläche.
- Fragen sind je Kletterlevel wählbar, null Tore sind erlaubt.
- Ruhiger, überall gleicher Rahmen; Farben, Schrift und Kanten kommen aus der Welt.
- Maßstab ist das Telefon quer, Hochformat, Tablet und Desktop funktionieren ebenfalls.
- Die Karte zeigt den nächsten Ort und einen großen Weiter-Knopf.
- Die bestehende Galaxiekarte bleibt, mit den Welten, die man dort erkunden kann.
- An allem Gesprochenen steht ein Symbol, das die Aufnahme noch einmal abspielt.
- Die Sammlung wird gewischt, quer nach links und rechts, hochkant nach oben und unten, ohne sichtbaren Rollbalken.
- Städtebau nach dem Vorbild Forge of Empires, in Bildqualität und in Bau- und Entwicklungsmöglichkeiten. Gemalte Bilder statt 3D-Modellen, Häuser werden nicht gedreht. Tiefe entsteht durch Weiterentwicklung und Vielfalt. Bauen und Ausbauen gelten sofort.
- Unerkundete Viertel sind leer, damit man sie nach dem Freischalten bebauen kann. Darin stehen höchstens Ruinen besonderer Gebäude, die mit gesammelten Materialien aufgebaut werden und danach nutzbar sind.

## Entwurf

Verbindlich für Aufbau, Maße und Verhalten: [artifacts/](artifacts/README.md). Er ist ein Klickdummy mit allen Bildschirmen in vier Gerätegrößen und zwei Weltkleidern. Texte und Zahlen darin sind Beispiele.

| Bildschirm im Entwurf | Phase |
|---|---|
| Menü, alle Ecken, Hinweise | 1 |
| Anmeldung, Galaxie, Mein Profil | 2 |
| Erster Besuch, Karte, Dialog, Geschafft, Sammlung | 3 |
| Aufgabe in der Szene | 4 |
| Klettern mit Fragentor | 5, 6 |
| Atelier | 7 |
| Stadt, Bauen | 11 |
| Ideen, Ausbau im Zettel | 12 |

## Kontrakt

### Rahmen

- **Ecken-Regel:** oben links Menü oder Zurück, oben rechts Vorrat, unten rechts genau ein Hauptknopf mit dem nächsten Zug, unten links höchstens ein Nebenweg. Mehr liegt nie dauerhaft auf dem Bild.
- Das Menü ist überall gleich: Karte, Stadt, Sammlung, Andere Welt, dazu Schalter Ton, Musik, Vorlesen und „Mein Profil“. Alles Seltene (Lernstufe, Fortschritt zurücksetzen, Speicherstand, Verbundene Apps, Spielkonzepte, Designregeln, Nutzer, Abmelden) steht unter „Mein Profil“ oder im Menü der Welt, nie auf der Karte.
- Berührungsflächen mindestens 44 Pixel, Haupt- und Steuerknöpfe mindestens 64.
- Je Bildschirm genau eine Hauptsache. Fehlt etwas, sagt der Hinweis in einem Satz, wo es das gibt.
- `ui/hud/` ist seit Phase 12 entfallen, der Speicherstand liegt in `ui/save-status/`.

### Weltkleid: `world.look` (freiwillig, nur Schemaversion 2)

```json
{ "ground": "#10282f", "surface": "#17434d", "primary": "#f2b632", "paper": "#f6ead4", "title_font": "caprasimo", "corner": "round", "seam": "stitch" }
```

- `title_font`: `figtree` | `caprasimo`. `corner`: `sharp` (8 Pixel) | `soft` (14) | `round` (20). `seam`: `none` | `stitch` | `double`. Geschlossene Mengen, Schriften liegen im Frontend. Wer `look` angibt, füllt alle sieben Felder. Bestehende Welten setzen es mit `upgrade_world` ([ADR-049](../../../decisions/049-rahmen-und-weltkleid.md)).
- Die Engine leitet Textfarben, Linien und gedämpften Text ab und wählt je Fläche die hellere oder dunklere Schrift. Ohne `look` gilt der neutrale Rahmen des Entwurfs.
- Der Server lehnt Farben ab, bei denen keine der beiden Schriftfarben ein Kontrastverhältnis von 4,5 erreicht (`low_contrast`).

### Eventtyp `platformer`

Grundlage ist das Levelformat aus `A/features/events/platformer/level.ts` ([ADR-047](../../../decisions/047-platformer-auf-2d-canvas.md)): 10 bis 40 Zeilen, 20 bis 160 Spalten, Bewegung immer „flott“ (Lauftempo 6,5, Schwerkraft 44, Absprung 17). Dazu kommen vier Zeichen:

| Zeichen | Bedeutung |
|---|---|
| `!` | Beginn eines Fragentors, zugleich Haltepunkt |
| `1`, `2`, `3` | Antwortblöcke des Tors, je Ziffer ein waagerechtes Stück aus 2 bis 4 Kacheln |
| Pipe-Zeichen | Schranke des Tors, eine Spalte vom oberen Rand bis zum Boden |
| `$` | Fundstück, seltenes Material für Ruinen |

```json
{
  "level": ["…"],
  "gates": [
    { "question": "Welche Zahl kommt nach 6?", "question_audio_path": "…mp3", "answers": [{ "label": "5" }, { "label": "7" }], "correct_index": 1 }
  ],
  "loot": { "thread": "garn", "button": "knopf", "treasure": "zahnrad" },
  "lines": [ { "at": 12, "speaker_name": "Zwirn", "text": "Da! Der Faden hat noch Farbe!", "audio_path": "…mp3" } ],
  "look": {
    "hero": { "idle": { "sprite": "…" }, "run": [{ "sprite": "…" }], "jump": { "sprite": "…" } },
    "companion": { "sprite": "…" },
    "segments": [ { "from": 0, "to": 27, "name": "Bäckerei", "facade": { "prop": "…" } } ],
    "layers": [ { "background": "…" } ],
    "tiles": { "thread": { "prop": "…" }, "button": { "prop": "…" }, "treasure": { "prop": "…" }, "critter": { "prop": "…" }, "box": { "prop": "…" }, "door": { "prop": "…" }, "checkpoint": { "prop": "…" } }
  }
}
```

- `gates`: 0 bis 5, in der Reihenfolge der `!` von links nach rechts, je 2 oder 3 Antworten. Geantwortet wird, indem die Figur 0,6 Sekunden auf einem Block steht. Falsch lässt den Block wackeln und zählt einen Fehler, mehr nicht.
- Genau eine Tür `T`, sie ist das Ziel. Verzweigungen entstehen durch eigene Missionen, nicht durch Türen im Level.
- `loot` ordnet Fäden, Knöpfe und Fundstücke Rohstoffen der Welt zu. Fäden zählen bei jedem Lauf. Jeder Knopf und jedes Fundstück zählt je Mission nur einmal, gemerkt im Spielstand.
- `segments` decken alle Spalten lückenlos ab. Sind alle Fäden eines Abschnitts gesammelt, wird er ganz bunt.
- `lines` sind gesprochene Zeilen ab einer Spalte, höchstens zehn, sie halten das Spiel nie an.
- Jedes Bild ist freiwillig. Fehlt es, zeichnet die Engine einfache Formen in den Farben des Weltkleids.
- Kein Verlieren, keine Leben, keine Zeit. Nach drei Stürzen an derselben Stelle spannt sich eine Brücke. „Hilf mir rüber“ im Pausenmenü trägt bis zum nächsten Haltepunkt, höchstens bis zum nächsten geschlossenen Tor.
- **Ergebnis:** `kind: 'scored'` bei mindestens einem Tor, sonst `kind: 'story'`. Mit `collected: { "<rohstoff>": n }` und `answer` (erste Wahl je Tor). Ein Level ohne Tore zählt in `SCORED_EVENT_TYPES` und `RoundRules::SCORED` nicht als Aufgabe; die Zählung fragt deshalb die Konfiguration, nicht nur den Typ.

### Kräfte: `item`

Zusätzliche freiwillige Felder: `power` (`glide` | `light`), `description`, `description_audio_path`, `costs` (Liste `material`). `power` verlangt `costs` und eine Basis in der Welt. Ein geflicktes Ding liegt als Menge 1 in `items`. Neue Bedingung `{ "item_owned": "<item>" }`, neuer Schritt `{ "repair": "<item>" }` in `required_path`, neue Aktion `repair_item`. `skills` im Klettern folgen aus den besessenen Kräften. Das Atelier hängt an der Basis: `base.atelier_asset_id` ist sein Hintergrundbild, `building.opens: "atelier"` macht ein Gebäude zu seinem Eingang.

Nach dem Flicken führt der Hauptknopf direkt zur ersten offenen, noch nicht gespielten Mission, deren Bedingung dieses Ding nennt. Gibt es keine, zur Karte.

### Stadt

`base.city` (freiwillig). Ohne `city` bleibt eine Basis, was sie heute ist, nur in der neuen Ansicht.

```json
{
  "ground_asset_id": "…", "road_asset_id": "…", "music_asset_id": "…",
  "districts": [ { "id": "altstadt", "name": "Altstadt", "x": 0, "y": 0, "columns": 12, "rows": 12, "requires": true } ],
  "water": [ { "x": 12, "y": 0, "columns": 3, "rows": 24 } ],
  "roads": [ { "x": 0, "y": 5, "columns": 12, "rows": 1 } ],
  "landmarks": [ { "building_id": "theater", "x": 16, "y": 4, "ruin_sprite_asset_id": "…", "ruin_text": "Hier hat ganz Belmira gelacht.", "costs": [ { "resource_id": "zahnrad", "amount": 5 } ] } ]
}
```

| Neu | Feld | Regel |
|---|---|---|
| Art | `building.category` | `home` \| `workshop` \| `culture` \| `decor` \| `landmark` |
| Text | `building.description`, `description_audio_path` | ein Satz für den Zettel |
| Straßenanschluss | `building.needs_road` | Vorgabe `false`; bei `true` muss eine Kante eine Straße berühren |
| Bewohner | `level.residents`, `level.workers` | Summe der Bewohner minus Summe der Arbeitenden wird nie negativ |
| Freude | `level.joy` | Bonus in Prozent: `min(50, floor(100 × Freude / max(1, Bewohner)))` |
| Aufträge | `level.recipes[]` | `{ id, name, resource_id, units, duration_ms }`, 1 bis 3 je Stufe, höchstens 8 Stunden |
| Wirkung im Spiel | `level.perks[]` | `{ type, amount, resource_id? }`: `power_seconds` 1–4 \| `color_radius` 1–3 \| `mission_bonus` 1–5, nur dieser mit `resource_id` |
| Idee | `blueprint.level`, `costs`, `requires`, `description` | `level` Vorgabe 1; ohne `costs` nur als Belohnung zu haben. Der Plan der Stufe 1 gilt für jeden Ausbau mit, je Gebäude und Stufe höchstens ein Plan |

- **Viertel** hängen zusammen und bilden mit dem Wasser eine geschlossene Fläche. Geschlossene Viertel sind sichtbar, grau und bis auf Straßen und Ruinen leer. Nach dem Öffnen sind sie Bauland.
- **Bauen und Ausbauen gelten sofort**, zwei Sekunden Baustelle sind nur Bild. Wartezwänge schließt [PROJECT.md](../../../PROJECT.md) aus.
- **Aufträge** laufen in Echtzeit weiter, Fertiges wartet ohne Verfall. Der Freude-Bonus wird beim Start eingerechnet. Je Gebäude läuft ein Auftrag. Häuser produzieren wie bisher passiv (`production`).
- **Straßen** kosten nichts. Eine Straße, die als einzige ein Gebäude anschließt, lässt sich nicht entfernen.
- **Abreißen** gibt alles zurück, was das Gebäude gekostet hat, und ist gesperrt, wenn Bewohner fehlen oder das Lager es nicht fasst oder ein Auftrag läuft. Pflichtgebäude des Wegs bleiben stehen: Der Browser bekommt dafür `progression.required_buildings` (`{ "<building>": Anzahl }`), der Server leitet es aus `required_path` ab.
- **Ruinen** stehen von Anfang an an ihrem Platz und sind nicht versetzbar. Ist ihr Viertel offen, baut die Aktion `restore_landmark` sie mit `costs` auf. Danach sind sie ein gewöhnliches Gebäude auf Stufe 1 mit Freude, Aufträgen, Wirkung und Ausbau und zählen in `base` wie jedes andere. Ohne `ruin_sprite_asset_id` und `costs` steht das Wahrzeichen fertig da und wird mit seinem Viertel bunt. Schritt `{ "restore": "<building>" }` in `required_path` ist erlaubt, ebenso `{ "order": "<instanz>", "recipe": "<rezept>" }` und `{ "idea": "<blueprint>" }`.

### Spielstand

`state.version` 4, `worldProgress.version` 3. Neu: `roads` (Liste `"x,y"`), `orders` (`{ instanz: { recipeId, resourceId, units, readyAtMs } }`), `foundButtons` (Knöpfe und Fundstücke, `{ mission: ["spalte,zeile"] }`). Ältere Stände werden mit leeren Werten gelesen. Neue Aktionen: `lay_roads`, `remove_roads`, `remove_building`, `restore_landmark`, `start_order`, `buy_idea`, `repair_item`. Kein neuer REST-Endpunkt.

### Klang

`music_asset_id` an `world`, `area`, `mission` und `base.city`, die engste Angabe gilt. `world.sounds` ordnet Ereignisse Geräuschen zu, geschlossene Menge: `tap`, `collect`, `jump`, `land`, `gate_right`, `gate_wrong`, `repair`, `build`, `upgrade`, `order_ready`, `mission_done`. Medienrollen `music` und `sfx` gibt es schon.

### Checkliste je neuem Eventtyp

Jede Stelle zählt Typen einzeln auf, eine vergessene fällt erst beim Prüfen oder Spielen auf:

1. `A/models/content.types.ts`: `EVENT_TYPES` und Konfigurationstyp.
2. `A/features/episode/event-type-map.ts`: `EVENT_COMPONENTS`, `SCORED_EVENT_TYPES`, `EVENT_CONFIG_GUARDS`.
3. `A/features/episode/resolve-data.ts`: `fields` und Bildumwandlung in `playableValue`.
4. T/schemas/v2/`content.schema.json`: `<typ>_config`, `<typ>_variant`, `<typ>`, `<typ>_reference` nach dem Muster `word_match`, dazu `event.type` und die `allOf`-Verzweigung.
5. T/schemas/v2/`catalog.json` (Referenzregeln) und `mechanics.json` (zwei Beispiele, die die Vollprüfung ohne Blocker bestehen).
6. `B/Authoring/DataFlow.php`: `PRODUCERS` und `FIELDS`.
7. `B/Authoring/DraftGraph.php`: Liste der Inline-Typen in `dynamics`.
8. `B/Authoring/RoundRules.php`: `SCORED`.
9. `B/Authoring/MissionFlow.php`: Bildumwandlung in `playable` und `match` in `outcome`. Fehlt der Zweig, bricht die Prüfung mit `UnhandledMatchError` ab.
10. `B/Authoring/VariantRules.php`: Inhaltsregeln in `config`.
11. `B/Authoring/DraftValidator.php`: Medienrollen neuer Bildfelder in `media`.
12. T/voice-tools/`voice_lines.py`: `QUESTION_EVENT_TYPES`, beim Klettern die Fragen je Tor und `lines`.
13. T/`JSON_SCHEMA_REFERENCE.md` (Tabelle 5.0, eigener Abschnitt, Abschnitt 9), `LLM_WORLD_BUILDER_PROMPT.md`, `ASSET_REQUIREMENTS.md`, dazu `docs/code-map.md`, `docs/glossary.md` und `docs/knowledge/spielmechaniken-katalog.md`. Gehört in denselben Commit wie die Komponente.

### `memory`

```json
{
  "question": "Finde, was zusammengehört.",
  "pairs": [
    { "first_image": "anker.png", "second": "Anker" },
    { "first": "3", "second_image": "drei_punkte.png" },
    { "first_image": "boje.png" }
  ],
  "speak_cards": false
}
```

- 3 bis 8 Paare. `first` oder `first_image` ist Pflicht. Fehlen `second` und `second_image`, liegt dieselbe Karte zweimal.
- Karten verschiedener Paare müssen sich unterscheiden (Text getrimmt und klein geschrieben, Bild per ID).
- `speak_cards` liest beim Umdrehen den Text vor. Vorgabe `false`, weil Vorlesen eine Leseaufgabe löst.
- **Fehler** ist nur ein Fehlgriff, bei dem die passende Karte schon einmal offen lag. `correctFirstTry` gilt bis einschließlich `floor(Paare / 2)` Fehlern.
- `answer` enthält die Paarnummern in Fundreihenfolge. Die Nummern entsprechen der Reihenfolge im aufgelösten Feld `pairs` ab 1 und stehen auf den gefundenen Karten.
- Bindbar: Frage, `/pairs`, `/pairs/*/first` und `/second` als `text|number`, `/pairs/*/first_image` und `/second_image` als `answer`.

### `light_sequence`

```json
{
  "question": "Welche Lichter kommen als Nächstes?",
  "mode": "continue",
  "signals": [
    { "id": "stern", "label": "Stern" },
    { "id": "mond", "label": "Mond", "image": "mond.png" }
  ],
  "sequence": ["stern", "mond", "stern", "mond", "stern", "mond"],
  "hidden": 2
}
```

- 2 bis 5 Signale mit eindeutiger `id` und `label`. Folge 3 bis 10 Einträge, jeder ein vorhandenes Signal.
- `mode: "repeat"` (merken): Die Folge leuchtet auf, der Spieler tippt sie nach. Beginn mit `start_length` (Vorgabe 2), je Erfolg ein Licht mehr.
- `mode: "continue"` (Muster fortsetzen): Die letzten `hidden` Plätze (1 bis 3) sind leer und werden der Reihe nach gefüllt. Davor stehen mindestens drei sichtbare.
- `start_length` nur bei `repeat`, `hidden` nur und immer bei `continue`.
- Jeder Fehler kostet den Stern. Bei `repeat` leuchtet dieselbe Länge noch einmal, bei `continue` bleibt der Platz leer.
- `answer` ist die Liste der zuerst getippten IDs, höchstens 10.
- Bindbar: Frage, `/sequence`, `/sequence/*` als `text`.

## Finale Abnahmekriterien

- [ ] Eine private Probewelt auf questoria.info zeigt den ganzen Kreis: klettern, Garn mitbringen, Ding flicken, über den Hauptknopf direkt an den neuen Ort, Haus bauen und ausbauen, Idee kaufen, ein Viertel öffnen und darin bauen, eine Ruine aufbauen, Auftrag starten, und eine Wirkung davon im nächsten Lauf sehen.
- [ ] Ein Agent legt diese Welt allein per MCP an, ohne Änderung am Programm.
- [ ] Auf jedem Bildschirm ist in höchstens einem Tipp der nächste Zug möglich. Nirgends endet der Weg an fehlendem Material ohne Angabe, wo es das gibt.
- [ ] Kletterlevel mit null und mit fünf Toren spielen. Im Standardmodus bleibt reines Klettern ohne Tore ungewertet. Im [Fundmodus](phase-15a-belohnungen.md) geben das Ziel und zwei unterschiedliche Knöpfe je einen Stern, auch ohne Fragen.
- [ ] Fortschritt, Bestwert und Sammelziel bleiben sichtbar. Figurenjubel und freiwillige Easter Eggs funktionieren auf Telefon, Tablet und Desktop, auch stumm und mit reduzierter Bewegung. Wiederholen vergibt nichts doppelt.
- [ ] Jeder gesprochene Text lässt sich an Ort und Stelle noch einmal anhören.
- [ ] Alle Bildschirme stimmen im Telefon quer mit dem Entwurf überein und sind hochkant ab 360 Pixel, am Tablet und am Desktop bedienbar, mit Finger, Maus und Tastatur.
- [ ] Eine Stadt mit 200 Gebäuden bleibt auf Saschas Telefon beim Schieben in 95 Prozent der Bilder unter 33 Millisekunden.
- [ ] Bestehende Welten, Spielstände und die Probewelt Signalhafen spielen unverändert weiter.
- [ ] Ein unschaffbares Level und eine Stadt, deren Pflichtweg an Bewohnern, Straße oder Garn scheitert, werden vor der Veröffentlichung mit Stelle abgelehnt.
- [ ] `/probe` und `features/probe/` gibt es nicht mehr.

## Unsicherste Stellen

- 🟡 **Einheitliche Gebäudebilder über viele Häuser.** Die Beispiele des Entwurfs passen in Blickwinkel und Licht zusammen. Ob das über 40 Bilder hält, zeigt erst Phase 16 mit Probereihe und Sichtblatt.
- 🟡 **Klettern verallgemeinern, ohne das Gefühl zu verlieren.** Rund 9000 Zeilen des Probestücks zeichnen genau eine Stadt. Phase 6 vergleicht vor dem Löschen beide Fassungen am selben Level nebeneinander.
- 🟡 **Preise und Tempo der Stadt.** Rechnen lässt sich nur, dass nichts blockiert (Phase 10), nicht, ob es Spaß macht. Das Nachtatelier stellt die Zahlen beim Spielen ein.

## Alternative

Die Stadt in 3D mit Babylon wie in M4 vorgesehen: frei drehbar und mit Tageslicht, dafür für jedes Haus und jede Stufe ein Modell, ein weiteres Paket von mehreren Megabyte und ein offenes Leistungsrisiko auf dem Telefon. Verworfen nach Saschas Vorgabe vom 24.12.2026. Die Stadtregeln kennen keine Grafik, ein späterer Wechsel bliebe möglich.

## Von mir gesetzt

- Stadt nur mit den Spielteilen, die ohne andere Spieler tragen: Häuser, Werkstätten, Kultur, Schmuck, Straßen, Bewohner, Freude, Aufträge, Ideen, Viertel, Ruinen. Handel, Gilden, Angriffe, Marktplatz, Diamanten und verfallende Ernte aus dem Vorbild entfallen.
- Drei Materialien genügen für den Anfang: ein häufiges (Garn) für Bauen und Flicken, ein seltenes (Knöpfe) für Ideen, ein Fundstück für Ruinen. Welten dürfen mehr anlegen.
- Kunst in Gebäuden erzeugen wir selbst in ComfyUI, aus Forge of Empires wird nichts übernommen.
- Fäden zählen bei jedem Lauf, damit nie jemand festsitzt. Knöpfe und Fundstücke zählen einmal, sonst wären alle Ideen durch Wiederholen zu haben.
- Vorhandene Welten ohne `look` erhalten den neutralen Rahmen statt der alten Pergamentfarben.
- Lernstufe und Vorlesemodus bleiben, wandern aber aus der Kopfleiste in Menü und Profil.
- Malen, Tor-Läufer, Heldensammler, Runner, Tower Defense und Kartenduell sind nicht Teil dieses Plans. Rahmen, Kräfte, Klang und Stadt sind so geschnitten, dass sie darauf aufsetzen.

## Entscheidungen, die festgehalten werden

| ADR | Inhalt | Phase |
|---|---|---|
| 049 | Rahmen und Weltkleid, löst die Farb- und Aufbauvorgaben aus `docs/design/` ab, ergänzt ADR-017 | 1 |
| 050 | Klettern als Eventtyp für jede Welt, ergänzt ADR-047 | 5 |
| 051 | Kräfte als Gegenstände und Wirkung der Stadt im Spiel | 7 |
| 052 | Stadtregeln, ergänzt ADR-036 | 9 |
| 053 | Stadt aus gemalten Bildern auf 2D-Canvas, ändert ADR-032 für die Basis | 11 |

Vor dem Anlegen in `docs/decisions/` und `docs/planning/` prüfen, ob die Nummern noch frei sind.

## Summary

Die ganze Oberfläche hat den neuen Rahmen und ein Weltkleid. Klettern ist ein Eventtyp mit 0 bis 5 Fragentoren, dazu kommen Kräfte und Atelier, die gemalte Stadt mit Vierteln, Ruinen, Aufträgen und Ideen, Memory, Lichterfolge, Klang, Sterne und Feiern. Jede Welt nutzt das per MCP. Seit dem 25.12.2026 läuft der Stand auf questoria.info, belegt mit dem Laternenhof; Einzelheiten im [Report-Back der Phase 17](phase-17-betrieb.md#report-back).

## Files touched

Überwiegend `frontend/src/app/` (Bildschirme, Eventtypen, Stadt, Belohnungen), `backend/src/Authoring/` (Prüfungen), `data/_authoring/` (Schema, Referenz, Bauprompt, Beispiele) und die ADRs 049 bis 053.

## Commits

Auf `master` von `36411fb` (Phase 1) bis `ea2398f` (Phase 16), in Phase 17 `93b613a` (Galaxie ohne Zierplaneten) und `cb218f3` (Welten zurückgezogen).

## Deviations from plan

- Phase 15a kam am 25.12.2026 dazu.
- Entgegen „Bis Phase 17 wird nichts ausgeliefert“ lag vermutlich seit dem Nachmittag des 25.12.2026 ein Zwischenstand auf dem Server ([Phase 14](phase-14-lichterfolge.md#report-back)); der Gesamtdeploy hat ihn ersetzt.
- Phase 17: Auf Saschas Weisung kein weiteres Durchspielen, vom alten Spielstand nur das Laden geprüft. Galaxie aufgeräumt, was nicht geplant war.

## Follow-ups

- Abnahme auf echten Geräten: die offenen Einträge „→ Phase 17“ in [FINDINGS](FINDINGS.md) und die offenen Zeilen der Tabelle im [Report-Back](phase-17-betrieb.md#report-back).
- Klangdateien für eine Welt erzeugen, Sascha hört sie vorher.
- Gestaltungsfrage: Wo steht die Hilfe-Meldung der Stadt beim Levelstart im Hochformat (`platformer.scss`, `--size-frame-toast-block-end`)?
- Probekonto löschen (Sascha).
