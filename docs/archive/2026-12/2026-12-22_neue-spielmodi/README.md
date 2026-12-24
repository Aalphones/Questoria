# Neue Spielmodi: Memory, Lichterfolge, Jump and Run

**Abgelöst am 24.12.2026 durch den [Spielausbau](../../../planning/2026-12-24_spielausbau/README.md), nicht umgesetzt.** Memory und Lichterfolge stehen dort als Phasen 13 und 14, das Jump and Run ist neu zugeschnitten.

Stand 22.12.2026. **Das [Probestück](../2026-12-22_probestueck/README.md) ist gelaufen, was daraus gilt, steht im [Urteil](../../../planning/2026-12-22_oberflaeche-neu/FEEDBACK.md#urteil-über-das-probestück-ausbauen-24122026).** Es hat die Bewegung aus Phase 3 schon gebaut, vor Beginn werden die Phasen 3 bis 6 neu zugeschnitten. Start nach Abschluss der [Nutzerverwaltung](../../../planning/2026-12-22_nutzerverwaltung/README.md) und vor dem [Nachtatelier](../../../planning/2026-12-22_nachtatelier-kapitel-1/README.md) und den [persönlichen Aufgaben](../../../planning/2026-12-22_persoenliche-aufgaben/README.md), damit deren Phasen 3 und 5 die neuen Typen gleich mitnehmen. Voraussetzung ist Schemaversion 2 auf questoria.info (M3 Phase 17).

Ziel: Drei neue 2D-Spiele, die jede Welt per MCP verwenden kann. Alle drei sind Lernspiele mit Sternen. Der Plan legt keine Welt und keine Geschichte fest.

| Nr. | Phase | Komplexität | Stand |
|---|---|---|---|
| 1 | [Memory](phase-1-memory.md) | standard | pending |
| 2 | [Lichterfolge](phase-2-lichterfolge.md) | standard | pending |
| 3 | [Jump and Run: Regeln und Bewegung](phase-3-bewegung.md) | heikel | pending |
| 4 | [Jump and Run: spielbares Level mit Fragentoren](phase-4-spiel.md) | heikel | pending |
| 5 | [Jump and Run: Bilder, Ton und Hilfe](phase-5-ausstattung.md) | standard | pending |
| 6 | [Jump and Run: Levelprüfung für Autoren](phase-6-levelpruefung.md) | heikel | pending |
| 7 | [Auslieferung und Gerätelauf](phase-7-betrieb.md) | standard | pending |

Jede Phase liest diese Datei, die eigene Phase, offene [Befunde](FINDINGS.md), [AGENTS.md](../../../../AGENTS.md) und die dort genannten Konventionen. B steht für `backend/src/`, A für `frontend/src/app/`, T für `data/_authoring/`.

## Kontrakt

### Gemeinsam für alle drei Typen

| `type` | Komponente | Ordner |
|---|---|---|
| `memory` | `Memory` | `A/features/events/memory/` |
| `light_sequence` | `LightSequence` | `A/features/events/light-sequence/` |
| `platformer` | `Platformer` | `A/features/events/platformer/` |

- Konfiguration ausgelagert mit Varianten je Lernstufe oder inline, nur Schemaversion 2. Version 1 bleibt unverändert.
- `question`, `question_simple` und `question_audio_path` gelten wie bei den übrigen Aufgaben. Beim Jump and Run stehen sie je Tor.
- Ergebnis immer `kind: 'scored'` mit `correctFirstTry`, `retries` und `answer`. Je Event zählt ein Stern, auch bei mehreren Fragen im Level.
- Kein neuer REST-Endpunkt, keine Verzweigung nach Typ im Ablauf-Gerüst.

**Checkliste je neuem Typ.** Jede Stelle zählt Typen einzeln auf, eine vergessene fällt erst beim Prüfen oder Spielen auf:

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
12. T/voice-tools/`voice_lines.py`: `QUESTION_EVENT_TYPES`, beim Jump and Run die Fragen je Tor.
13. T/`JSON_SCHEMA_REFERENCE.md` (Tabelle 5.0, eigener Abschnitt, Abschnitt 9), `LLM_WORLD_BUILDER_PROMPT.md`, `ASSET_REQUIREMENTS.md`, dazu `docs/code-map.md`, `docs/glossary.md` und der Stand in `docs/knowledge/spielmechaniken-katalog.md`. Gehört in denselben Commit wie die Komponente.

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
- Karten verschiedener Paare müssen sich unterscheiden (Text getrimmt und klein geschrieben, Bild per ID), sonst gäbe es zwei richtige Partner.
- `speak_cards` liest beim Umdrehen den Text vor. Vorgabe `false`, weil Vorlesen eine Leseaufgabe löst.
- **Fehler** ist nur ein Fehlgriff, bei dem die passende Karte schon einmal offen lag. Reines Pech zählt nicht. `correctFirstTry` gilt bis einschließlich `floor(Paare / 2)` Fehlern.
- `answer` ist die Liste der Paarnummern in Fundreihenfolge.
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
- `mode: "repeat"` (merken): Die Folge leuchtet auf, der Spieler tippt sie nach. Beginn mit `start_length` (Vorgabe 2), je Erfolg ein Licht mehr bis zur ganzen Folge.
- `mode: "continue"` (Muster fortsetzen): Die Folge steht sichtbar da, die letzten `hidden` Plätze (1 bis 3) sind leer und werden der Reihe nach gefüllt. Davor stehen mindestens drei sichtbare.
- `start_length` nur bei `repeat`, `hidden` nur und immer bei `continue`.
- Jeder Fehler kostet den Stern. Bei `repeat` leuchtet dieselbe Länge noch einmal, bei `continue` bleibt der Platz leer.
- `answer` ist die Liste der zuerst getippten IDs, höchstens 10.
- Bindbar: Frage, `/sequence`, `/sequence/*` als `text`.

### `platformer`

Ein Level von der Seite, gebaut aus zehn Textzeilen, oben beginnend, alle gleich lang, 40 bis 160 Spalten. Eine Kachel ist die Längeneinheit, x nach rechts, y nach oben, Ursprung unten links.

| Zeichen | Bedeutung |
|---|---|
| `.` | Luft |
| `#` | fester Block |
| `=` | Plattform, von unten durchspringbar |
| `^` | Stachel, zurück zum letzten Haltepunkt |
| `o` | Sammelstück |
| `w` | Hindernis, läuft auf seiner Fläche hin und her und wird übersprungen |
| `C` | Haltepunkt |
| `S`, `Z` | Start und Ziel, je genau einmal |
| `?` | Beginn eines Fragentors, zugleich Haltepunkt |
| `a`, `b`, `c` | Antwortblöcke des Tors, je Buchstabe ein zusammenhängendes waagerechtes Stück aus 2 bis 4 Kacheln |
| Pipe-Zeichen | Schranke des Tors, eine Spalte von oben bis zum Boden |

```json
{
  "pace": "langsam",
  "level": [
    "............................|...........",
    "............................|...........",
    "............................|...........",
    "............................|...........",
    "........ooo.................|....o......",
    "........===......aaa..bbb...|...===.....",
    "............................|...........",
    "S..............?............|...w.....Z.",
    "######..######################..########",
    "######..######################..########"
  ],
  "gates": [
    {
      "question": "Welche Zahl ist größer?",
      "answers": [{ "label": "7" }, { "label": "4" }],
      "correct_index": 0
    }
  ],
  "look": { "hero": { "idle": { "sprite": "lotse_steht.png" } } }
}
```

- `gates`: 1 bis 5, in der Reihenfolge der `?` von links nach rechts, je 2 oder 3 Antworten, `a` ist die erste. Die Engine mischt nicht.
- Geantwortet wird, indem die Figur 0,6 Sekunden auf einem Antwortblock steht. Richtig öffnet die Schranke, falsch lässt den Block wackeln und zählt einen Fehler.
- **Kein Verlieren:** keine Leben, kein Zeitlimit. Absturz, Stachel und Hindernis führen zum letzten Haltepunkt, Gesammeltes bleibt. Nur falsche Antworten kosten den Stern.
- **Hilfe:** „Hilf mir rüber“ trägt die Figur zum nächsten Haltepunkt, höchstens bis zum nächsten geschlossenen Tor. Der Knopf steht im Pausenmenü und wird nach drei Rückläufen an derselben Stelle groß angeboten.
- `pace`: `langsam` (4,5 Kacheln je Sekunde) oder `normal` (6). Keine freien Zahlen.
- `look` und jedes Bild darin sind optional, ohne Bild zeichnet die Engine einfache Formen in den Farben des Designs. `hero`: `idle`, `run` (2 bis 6 Bilder), `jump`, je `{ "sprite": … }`. `tiles`: `ground`, `platform`, `hazard`, `item`, `walker`, `checkpoint`, `goal`, je `{ "prop": … }`. `layers`: 1 bis 3 Hintergründe, hinten beginnend, je `{ "background": … }`.
- `answer` ist die Liste der zuerst gewählten Antwortnummer je Tor.
- Bindbar je Tor: `/question`, `/question_simple`, `/answers`, `/answers/*/label`, `/answers/*/image`, `/correct_index`. `level`, `pace` und `look` sind fest.

**Sprungwerte.** Feste Schritte von 1/60 Sekunde, Schwerkraft 40, Absprung 16, Laufbeschleunigung 60 (Kacheln und Sekunden). Der Scheitel liegt bei 3,07 Kacheln. Als erreichbar gilt höchstens dieser Abstand von Kachelmitte zu Kachelmitte, gerechnet am 22.12.2026 aus dem Stand:

| Höhenunterschied | langsam gerechnet | langsam erlaubt | normal gerechnet | normal erlaubt |
|---|---|---|---|---|
| gleich hoch oder tiefer | 3,47 | 3 | 4,55 | 4 |
| 1 höher | 3,09 | 3 | 4,05 | 4 |
| 2 höher | 2,72 | 2 | 3,55 | 3 |
| 3 höher | 1,97 | 1 | 2,55 | 2 |

Ändert eine Phase einen Wert, wird die Tabelle neu gerechnet und hier, in `LevelRules` und in der Schema-Referenz gemeinsam geändert.

## Finale Abnahmekriterien

- [ ] Ein Agent legt per MCP je eine Mission mit Memory, Lichterfolge und Jump and Run an, ohne Änderung am Programm, und sie spielen auf questoria.info.
- [ ] Alle drei spielen mit Finger, Maus und Tastatur, im Hoch- und Querformat, mit Ton aus und mit reduzierter Bewegung.
- [ ] Neuladen mitten im Spiel setzt fort: gefundene Paare, erreichte Länge, Haltepunkt, offene Tore und Fehler bleiben.
- [ ] Ein Level, das nicht zu schaffen ist, wird vor der Veröffentlichung mit Zeile und Spalte abgelehnt.
- [ ] Wer nicht springen kann oder will, kommt mit „Hilf mir rüber“ und den Fragen bis ins Ziel.
- [ ] Die Beispielwelten aus `tools/m3/run.sh` bestehen unverändert.

## Unsicherste Stellen

- 🟡 **Sprunggefühl auf dem Tablet.** Rechnen lässt es sich nicht. Phase 4 endet mit einem Probelauf auf einem echten Gerät, bevor Bilder und Levelprüfung entstehen. Trägt es nicht, werden zuerst die Werte aus Phase 3 geändert.
- 🟡 **Gleichmäßige Laufbilder.** Ob `flux2-bilder` vier zusammenpassende Schritte einer Figur liefert, ist ungeprüft. Phase 5 probiert es mit einer Figur. Sonst reicht ein Standbild, das die Engine beim Laufen wippen lässt.
- 🟡 **Zu strenge Levelprüfung.** Sie lehnt im Zweifel ab und kann einen schaffbaren Sprung verbieten. Phase 6 prüft sie an drei guten und vier kaputten Leveln.

## Von mir gesetzt

- Figuren, Level, Bilder und Töne der Beispiele sind eigene. Übernommen wird nur die Spielgattung.
- Canvas 2D mit eigener Schleife statt zusätzlicher Bibliothek, wie bei der Galaxiekarte. Babylon bleibt den 3D-Szenen vorbehalten.
- Level als Textzeilen, weil ein Agent sie lesen, ändern und prüfen kann.
- Hindernisse lassen sich nicht besiegen, nur überspringen. Das hält die Regeln für Klasse 1 klein.
- Memory verzeiht Fehler, weil Zufall dazugehört. Bei der Lichterfolge zählt jeder.
- Der Runner mit drei Spuren bleibt bei M5 im Masterplan, dort entsteht er in 3D.

## Nicht enthalten

Bewegte Plattformen, Gegner mit Angriffen, Musik, Bestenlisten, ein Leveleditor im Browser, Gesammeltes als Material für die Basis.

## Summary

## Files touched

## Commits

## Deviations from plan

## Follow-ups
