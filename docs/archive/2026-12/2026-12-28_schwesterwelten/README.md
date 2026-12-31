# Schwesterwelten Lexoria und Numeria, je erstes Gebiet

**Archiviert am 31.12.2026.**

Stand 28.12.2026. Konzepte: [Lexoria](../../../planning/2026-12-24_lexoria/Lexoria.md), [Numeria](../../../planning/2026-12-24_numeria/README.md). Nach M3d und [M3e](../2026-12-28_lernprofile/README.md). Entschieden von Sascha am 28.12.2026: je erstes Gebiet (Flüsterwald, Zählwiesen) mit je drei Missionen und allen sechs neuen Mechaniken.

| Nr. | Phase | Komplexität | Stand |
|---|---|---|---|
| 15 | [Alles ist hörbar](phase-15-hoerbar.md) | heikel (Wiedergabe, Autostart und Tippflächen greifen in jeden Eventtyp) | complete |
| 16 | [Lauschlichtung `sound_hunt`](phase-16-sound-hunt.md) | standard | gestrichen |
| 17 | [`word_loom` und `scene_instruction`](phase-17-word-scene.md) | standard | gestrichen |
| 18 | [`split_tray` und `ten_frame_dock`](phase-18-split-tenframe.md) | standard | gestrichen |
| 19 | [`mirror_tiles`](phase-19-mirror.md) | standard | gestrichen |
| 20 | [Stimmen und Figuren aussuchen (Sascha)](phase-20-proben.md) | standard | gestrichen |
| 21 | [Flüsterwald bauen](phase-21-lexoria.md) | standard | gestrichen |
| 22 | [Zählwiesen bauen](phase-22-numeria.md) | standard | gestrichen |
| 23 | [Veröffentlichen und abnehmen](phase-23-abnahme.md) | standard | gestrichen |

Phase 21 und 22 laufen parallel: Sie schreiben nur per MCP in getrennte Welten. Die Codephasen laufen nacheinander, weil sie dieselben Dateien ändern. Jede Phase liest diese Datei, die eigene Phase, offene [Befunde](FINDINGS.md) und [AGENTS.md](../../../../AGENTS.md). A = `frontend/src/app`, B = `backend/src`.

## Umplanung 30.12.2026

Von Sascha entschieden, geht allen folgenden Abschnitten samt Abnahmekriterien vor. Von diesem Plan bleibt nur Phase 15 („Alles ist hörbar“). Die sechs neuen Eventtypen (Phasen 16 bis 19) werden nicht gebaut; die allgemeinen Werkzeuge auf master reichen. Lexoria, Numeria, Stimm- und Figurenproben und die private Probewelt (Phasen 20 bis 23) entfallen hier, Sascha lässt die Welten anderweitig ergänzen. Phase 15 wird nur mit Lint und Build geprüft, ohne Probemission.

## Abgleich 30.12.2026

Auf Master `942ff53` gibt es Teilfunktionen für alle sechs geplanten Mechaniken. Die sechs vereinbarten Aufgaben und ihre Konfigurationen bleiben erhalten. Die Komponenten unter `frontend/src/app/features/events/` liefern die Grundlage für gemeinsam nutzbare Bedienung und Darstellung. Die Registrierung in `event-type-map.ts`, Wertung, Spielstandprüfung, Poolbindung, Lernprotokoll und Medienprüfung je Typ gegen den aktuellen Stand abgleichen.

| Phase | Bestand und verbleibende Arbeit |
|---|---|
| 15 | `multiple-choice` spielt schon `audio_path` und `sound_asset_id`. Sprache und Geräusch getrennt behandeln. In `spoken_everything` Wiedergabe ohne Auswahl, Wiederholung, Abbruch beim Wechsel und Ausfallmeldung prüfen. Bisherige Welten behalten ihr Verhalten. |
| 16 | Auswahl und Bestätigung aus `multiple-choice` nutzen. `correct_indices` verlangt mindestens zwei richtige Antworten. Bei der Lauschlichtung auch ein einzelnes Ziel, die automatischen Ansagen und die Wiederaufnahme einer Teilwahl prüfen. |
| 17 | `arrangement` und `interaction_scene` auf wiederverwendbare Teile prüfen. Austauschbare Silben, Wiedergabe der gelegten Folge und die Unterscheidung von Objekt und Ziel bleiben erforderlich. |
| 18 | Mengen und Raster aus `quantity_board` und `cell_grid` nutzen, wo sie passen. Verschiedene Zerlegungen, Spiegelpaare, Zu- und Abgänge und freie Verteilung gesondert prüfen. |
| 19 | Rasterbedienung aus `cell_grid` prüfen. Spiegelachse, Muster und Probefalten mit unverändertem Versuch ergänzen. |

Vor den parallelen Weltentwürfen muss die verwendete MCP-Umgebung alle sechs Typen samt Sprachfeldern akzeptieren. Dazu die Auslieferung der Phasen 17 bis 19 aus Phase 23 vorziehen. Die private Veröffentlichung beider Welten bleibt in Phase 23. Nur die jeweiligen Weltentwürfe parallel ändern. Gemeinsame Änderungen im Repository nacheinander übernehmen.

## Kontrakt: neue Eventtypen

Jeder Typ folgt der [Checkliste je neuem Eventtyp](../2026-12-24_spielausbau/README.md#checkliste-je-neuem-eventtyp), ist inline und ausgelagert erlaubt, bewertet, mit bindbaren Feldern für Datenpools, mit `question`, `question_audio_path` und je sichtbarem Element einer Aufnahme (`audio_path`). Regeln rechnet der Browser. Ziehen und Antippen sind gleichwertig. Vor dem Bestätigen ist alles umbaubar. Die Typ-Tabelle in `JSON_SCHEMA_REFERENCE.md` 5.0 erhält den Typ erst mit seiner Komponente.

| Typ | Konfiguration | Richtig, wenn |
|---|---|---|
| `sound_hunt` | `items[{id,label,image,audio_path,correct}]` (2–6) | genau die `correct`-Karten gewählt |
| `word_loom` | `image`, `word_audio_path`, `tiles[{id,text,audio_path}]`, `solution[id]`, `show_text` | Folge gleich `solution`, gleiche Texte austauschbar |
| `scene_instruction` | `background`, `objects[{id,label,image,audio_path}]`, `zones[{id,label,x,y,radius}]`, `solution{object_id,zone_id}` | Objekt und Zone stimmen |
| `split_tray` | `total` (2–10), `min_per_side` (0 oder 1), `solutions_needed`, `mirrored_count_once` | verlangte Zahl verschiedener Aufteilungen gefunden |
| `ten_frame_dock` | `start` (0–20), `arrivals`, `departures`, `ask_total` | alle Gäste verlustfrei gesetzt und Antwort stimmt |
| `mirror_tiles` | `columns` (4 oder 6), `rows`, `left[{row,col,pattern}]` | rechts exakt das Spiegelbild |

## Weltaufbau

Lexoria, Numeria und die private Probewelt sind `adventure`. Jedes neue Release braucht gemäß `ProgressionValidator::release` einen Verweis `base_id`, eine Basis mit `city` und genau ein legendäres Gebäude mit geschenktem Grundbau, `max_count: 1` und Ausbaustufen passend zu den Kapiteln. Dies vor der Einreichung prüfen und bei der Veröffentlichung belegen.

Pflicht je Welt (Critical Rule 11): Insel, Logo, Beschreibung mit Aufnahme, Kapitelbild hochkant, drei Hauptmissionen mit Knotenbild, die dritte `boss`, mindestens eine Truhe, `art_style` vor dem ersten Bild. Dazu je Mission eine Karte, eine Gebietsmedaille am Boss, Jubel, ein Easter Egg nach Konzept, Lernpools mit Stufen 1–3.

| Welt | Mission 1 | Mission 2 | Mission 3 (`boss`) |
|---|---|---|---|
| Lexoria, Flüsterwald | Echos im Nebel: `dialog`, `reveal`, zweimal `multiple_choice`, `reward` | Wer ruft mit M?: `sound_hunt`, `word_match` | Das verlorene Wort: `word_loom` (Lama), `scene_instruction` (Feder unter die Bank), `sound_hunt` |
| Numeria, Zählwiesen | Die verstreute Herde: `image_search`, zweimal `multiple_choice`, `number_line` | Die Stallgasse: `number_line`, `ten_frame_dock` bis 10 | Das Gatter im Sturm: `split_tray`, `ten_frame_dock`, `mirror_tiles` |

## Finale Abnahmekriterien

- [ ] Mit verdeckter Schrift sind beide Gebiete von der Galaxie bis zur Belohnung bedienbar. Anhören wählt nie eine Antwort, keine Doppelstimme.
- [ ] Jede Mission ist mit Touch, Maus und Tastatur lösbar, auch nach Neuladen.
- [ ] Gehörte und gelesene Ergebnisse stehen getrennt im Lernstand, die Stufen passen sich an.
- [ ] Beide Welten sind privat auf questoria.info veröffentlicht. Bestehende Welten verhalten sich wie vorher.

## Von mir gesetzt

- Die dritte Mission je Gebiet (die Projektregel verlangt drei) mischt die Mechaniken als Abschluss.
- `get_skill_evidence` und `propose_learning_plan` aus den Konzepten werden nicht gebaut: M3d und M3e leisten das.
- Beide Welten tragen zur gemeinsamen Stadt bei. Eigene Stadtansichten und Kletterlevel sind nicht vorgesehen.
- Stimmen mit Orpheus, Musik und Geräusche lokal; Stilsatz, Figuren und Stimmen legt Phase 20 fest.

## Unsicherste Stellen

- 🟡 Ob Orpheus einzelne Laute wie /m/ sauber spricht, ist ungeprüft. Phase 20 prüft es zuerst; sonst nimmt Sascha die Laute selbst auf.
- 🟡 Ob die neuen Mechaniken Spaß machen, zeigt erst das Spielen. Phase 16 liefert die erste früh aus und zeigt sie Sascha.
- 🟡 Ob automatisches Abspielen nach dem ersten Start am iPad hält, zeigt erst das Gerät (Phase 23).

## Summary

Phase 15 liefert die Option zur durchgängigen Vertonung einer Welt.

## Files touched

Weltkonfiguration, Inhaltsprüfung, Spieloberfläche und Autorentoolkit.

## Commits

6575518f, ausgeliefert mit 5358bdb1.

## Deviations from plan

Die Phasen 16–23 einschließlich beider Welten und der sechs geplanten Eventtypen entfielen.

## Follow-ups

Autoplay, Wiederholung und Computerstimme am Gerät sind ungeprüft. Die Abnahmekriterien für die gestrichenen Welten entfallen.
