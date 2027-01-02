# 4 · Verfolger, alternative Wege und Flut

## Kontext

[Verträge](README.md), [Bedienung](bedienung.md), [R04, R07, R11–13, R16, R21–22, M13](kapitel.md) und Profil 2 aus Phase 3. `PlatformerDynamicLayer.canExit` setzt heute alle fest eingerasteten Ausgangssensoren voraus. Die vorhandenen Lernschranken sind für Fragen vorgesehen. Physische Türen benötigen eigene Kontakte und Freigaben.

## Umsetzung

- [x] [Gemeinsame Kerne und MCP-Vertrag](kerne-und-mcp.md) anwenden. Wasserabfrage, Verfolgungszustände und Gefahrenwarnungen für Land und Boot gemeinsam umsetzen. Navigation bleibt im Bewegungsprofil.

- [ ] `platformer/dynamic-profile.ts`, `dynamic-layer.ts`, `PlatformerPhysicsRules.php` und `LevelGraph.php` um begrenzte Schalterregeln ergänzen (Kern in Profil, Schicht, Serverprüfung und Physikdienst umgesetzt und beprobt; Anbindung an `LevelGraph.php` offen). Eine Platte gilt während Kontakt oder rastet ein. Bedingungen je Ausgang als Alternativen aus jeweils gemeinsam erforderlichen Schaltern und erreichten Zielbereichen. Oberer Weg bekommt einen eigenen Zielsensor. Eine bewegte Tür hält an, wenn sie jemanden einklemmen würde. Wippe mit Drehgelenk, Gegengewicht am Schieber, bewegliche Plattform mit lokalem Griff. Bruch als einmalige Freigabe eines vorab definierten Gelenks an einem Tick in `services/physics/{physics-types,physics-validation,rapier-backend}.ts`. Beim Restore vorhandene Gelenke samt Kennungen konsistent rekonstruieren.
- [ ] Neue `platformer/pursuit.ts` mit begehbaren Segmenten und Kanten für Lauf, Sprung, Klettern, Warten und Landung. Beim Laden aus Geometrie und Fähigkeitsprofil aufbauen. Nur betroffene Kanten bei bewegten Blockaden ändern, pro Tick einen wartenden Suchauftrag in stabiler Reihenfolge bearbeiten. Ist ein Weg noch ungeklärt, vor der Kante warten. Sichtkontakt führt zur Verfolgung, Sichtverlust zum letzten gesehenen Ort, dann Suche, erneuter Kontakt oder Rückzug. Gruppen halten Abstand. Unterschiedliche Sprung- und Kletterfähigkeiten ohne Seil, keine Aufholteleports.
- [ ] `platformer-game.ts`, `physics.ts`, `camera.ts`, `platformer-renderer.ts` mit frei umkehrbarer Bewegung, sicherer Denkzone und Gefahrenanzeige. Wachen warten vor der Denkzone und geben beim Verlassen einen sichtbaren Vorsprung. Berührung führt zum letzten sicheren Punkt. R07 bleibt ohne Gegner. R22 nutzt das frei gelenkte Reitprofil mit anderer Silhouette, Kontaktbox, Sprungbogen und anschließendem Wechsel zum Klettern. R16 und R12–13 nutzen Folgen, Warten und einmalige Hilfe an markierten Übergängen. Bei versperrtem Weg bleibt der Begleiter am sicheren Ort und schließt erst beim nächsten Szenenwechsel auf. Sein Standort sperrt kein Ziel.
- [ ] Neue `platformer/fluid-zone.ts` mit Pegelkurve pro Tick, Strömung und Auftrieb nach eingetauchtem Anteil. Die neue `services/physics/water-surface.ts` stellt die Abfrage `sampleWater(x, tick)` mit Höhe, Vertikalgeschwindigkeit, Strömung und Oberflächennormale bereit. Phase 5 ergänzt die Wellenfunktion. Figur wechselt am Oberflächenband zum Schwimmen, Gegenstände erhalten gedämpfte Kräfte. `darkness.ts` um lokale Lichtquelle mit lesbarem Rand erweitern. Gefahren vor Einsturz, steigender Flut und zeitweise verdeckten Hindernissen durch Silhouette, Signal und passende Geräusche ankündigen. In ruhigen Bereichen stoppt die Bedrohungsuhr. Entspannt verlängert den Vorlauf, anspruchsvoll verkürzt ihn bei gleicher Physik.
- [ ] `dynamic-replay.ts` rekonstruiert Verfolger, Pegel, Begleiter, Bruch und Torstatus aus derselben Tickfolge. Lokaler Reset stellt auch das Wasser und sichere Abstände wieder her. R12 endet erfolgreich am Höhleneintritt. Die anschließende Überflutung ist ein Erzählereignis. R13 startet ohne Gegner mit Licht und schwimmendem Körper. Beispieldaten und Profilgrenzen dokumentieren.

## Abnahmekriterien

- Die beiden Varianten aus [Phase 4 der MCP-Abnahme](kerne-und-mcp.md#abnahme-je-station) verwenden dieselbe Kernfunktion. Die zweite Variante lässt sich ausschließlich über die dokumentierten Daten verändern und in der Vorschau prüfen.

- R11 ist aus demselben Start entweder über Kugel und Platte oder über den oberen Schwungweg lösbar. Eine blockierte Route erzwingt einen Umweg oder Warten. Umkehren, Anhalten und Nachdenken bleiben möglich.
- Bei R12–13 sind Flucht und Wiederholung mit beiden Figuren möglich. Keine tödliche Rückkehr in steigendes Wasser. Das Neuladen nach Bruch dupliziert weder Körper noch Gelenk. Ein Spiel ohne Ton und mit reduzierter Bewegung behält sämtliche Warnungen.

## Report-Back

### Umsetzungsstand 02.01.2027 (Station 4+5, Paket 4 teilweise)

Gemeinsame Kerne: `services/physics/water-surface.ts` (`sampleWater`, `sampleWaterYDown` für die ausdrückliche Achsenumrechnung), `features/events/hazards/warning-window.ts` (Ankündigung → Aktivität → Kontakt → Ende) und `features/events/hazards/pursuit-state.ts` (Verfolgung → letzter Ort → Suche → Rückkehr). Nutzer: `platformer/fluid-zone.ts`, `platformer/pursuit.ts`, `dynamic-layer.ts` und `hill-sailing.ts`.

Geänderte Datenfelder: `platformer.physics_profile.version: 2` optional `plates` (`id`, `sensor`, `hold` momentary/latch), `exits[].alternatives` (`switches`, `targets`), `breaks` (`id`, `joint`, `at_tick`), `fluid` (`water` mit Pegel, Wellen und Strömung; `swimmer`; `floaters`). Gemeinsame Wasserdefinition `$defs.water_definition`; `services/physics` um die Aktion `jointBreak` ergänzt. Schema, `catalog.json`, `mechanics.json`, `JSON_SCHEMA_REFERENCE.md`, `PlatformerPhysicsRules.php` und `ContentSchemaCatalog` sind nachgezogen.

Belegt durch `tools/platformer/flood-probe.mjs` und `flood-probe.php`: zwei MCP-Varianten `v3/flood-switch.json` (Platte rastet ein, Wellen, Flut, Schwimmer, Holz, Bruch) und `v3/flood-momentary.json` (Platte nur bei Kontakt, anderer Pegel und dekorative Welle); elf abgewiesene Gegenbeispiele. R11 ist aus demselben Start über Platte oder oberen Zielsensor lösbar; eine gesperrte Kante erzwingt Umweg oder Warten. Bewegte Tür hält vor eingeklemmter Figur, Bruch gibt das Gelenk einmalig frei, Restore und Neuladen duplizieren weder Körper noch Gelenk. Wasserhöhe ändert sich bei gleicher X-Position über die Zeit, dekorative Wellen ändern weder Kraft noch Replay, Schwimmer wechselt am Oberflächenband und steigt am Ufer aus, Holz erhält gedämpften Auftrieb, Verfolger warten vor unbekanntem oder gesperrtem Weg und teleportieren nie, Gruppen halten Abstand, Begleiter hilft einmalig und wartet sonst am sicheren Ort.

Offen: Live-MCP (`apply_changes`, `validate_draft`, `preview_draft`) und Vorschau der bestätigten Revision; Anbindung der Schalterregeln an `LevelGraph.php`; Einbindung von Wachen-/Verfolger- und Begleiterdarstellung sowie Gefahren-Silhouetten und -tönen in `platformer-game.ts`/`platformer-renderer.ts`; R22-Reitwechsel und Bild-/Geräteabnahme; Probe „Spiel ohne Ton und mit reduzierter Bewegung“ nur auf Kernfunktionen (Warnfenster, Vorsprung), nicht am Gerät.

## Report-Back
