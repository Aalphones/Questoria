# Grafik zuerst: Vollbild-Audit aller 35 Eventtypen (30.12.2026)

Die eigentliche Spielhandlung bleibt im Mittelpunkt. Kein dauerhafter
Begleitprosatext, keine doppelten HUDs, kein Seiten-Scrollen für Kernaktionen.
Hoch-/Querformat und Desktop teilen die vorhandene Eingabe- und
Haptikschicht. Zugehörige Wörter, Zahlen, Dialoge und barrierefreie
Beschriftungen bleiben erhalten. Die jeweilige Welt liefert die Grafikassets.

| Eventtypen | Konkreter Schwerpunkt |
|---|---|
| platformer, runner, pokemon_catch, image_search, gesture | Größere tatsächliche Bühne; kurze HUDs; Zielgeometrie, Touch und Animation erhalten. |
| multiple_choice, text_input, memory, light_sequence, sorting, word_match, number_line, logic_path, attention, quantity_board, cell_grid, measuring_tool | Flexible Spielflächen, Querformat-Nebenspalten, kurze Rückmeldungen, unveränderte Lernaufgabe/Bewertung. |
| interaction_scene, puzzle, assembly_composer, arrangement, creative, trace_path | Größere Werkzeuge/aktive Bildbereiche, keine überflüssigen Hinweise, direkter Zugriff auf die Objekte. |
| dress_up | Eigenständige Anziehmechanik auf derselben Puzzle-Snap-Funktion. Überlappende Kleidungsplätze werden ersetzt, unabhängige Schichten kombiniert; persistente IDs und optionale explizite Ziele. |
| dialog, storybook, reward, reveal, generate, compose | Bildfüllende Szenen, interaktive Enthüllung, kurze Steuerung; rein interne Datenoperationen nicht zu Textseiten machen. |
| squad_battle, card_duel, lane_tower | Arena/HUD/Specials bzw. Kartenzustände graphisch; sichtbare Treffer, Einheiten und Effekte. Tower mit automatisch einsammelbarem Vorrat, tatsächlichen simulierten Projektilen und konfigurierbaren Projektilgrafiken. |
| micro_rally, strategy_simulation | Bereits im vorherigen Paket eigenständige große Spielbühne, analoge/assistierte Steuerung bzw. gemeinsamer isometrischer Stadt-/Strategiekern; keine unverlangte Regeländerung. |

Tower-Referenz: [Plants vs. Zombies (EA, offizielles Handbuch)](https://akamai.cdn.ea.com/eadownloads/u/f/manuals/GAME-PVZ/en_US_readme.html)
und [Zugänglichkeit](https://www.ea.com/pt-br/games/plants-vs-zombies/plants-vs-zombies-replanted/accessibility).
Visualisiert werden Bahnen, Ressourceneingang, Schüsse und Treffer; die hier
gewünschte automatische Sammlung ist konfigurierbar und keine Kopie fremder
Grafiken. Kartenprofile sind eigenständig geregelt (siehe Karten-Audit).

Dress-up nutzt vorhandenes `nearestSlot` der Montage/Puzzle-Mechaniken:
gleiche Geometrie, beabsichtigt erlaubte Ersetzung belegter Slots, mehrere
Bekleidungsebenen. Keine Bewertung von Körper/Mode. Für ein kurzes Laborlevel
sechs grafische Kleidungsstücke, neutrale Figur und transparente, passgenaue
Overlays; die Creator wählen eigene Figuren und Kleidung.

Technische Abnahme: integrierter Angular-Produktionsbuild und Lint;
PHP-Formatter, echte Inhalts-/Graphprüfung der 61 geplanten Labor-Missionen.
Tower-Regelprobe: 157 Takte, 2/2 Lebenspunkte, 332 beobachtete Projektil-
Bewegungssamples, 17 Schadensereignisse. Dress-up-Slots, Ersetzung und
gespeichertes Outfit am tatsächlichen Labor-Config geprüft. Kein manueller
Spieltest, keine Gerätefreigabe. Letztere erfolgt durch den Betreiber auf Prod.
