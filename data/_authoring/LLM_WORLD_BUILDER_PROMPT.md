# LLM World Builder Prompt

Vorlage, um aus einer kurzen Weltidee eine vollständige Questoria-Welt zu bauen. Den Block unter „Prompt-Vorlage“ in den Chat mit einem verbundenen Questoria-Client kopieren und die Angaben unter AUFGABE ausfüllen ([Client-Anleitung](CLIENTS.md)). Eine vollständige Welt nach diesem Weg liegt unter [examples/laternenhof](examples/laternenhof/README.md): zwei Gebiete, drei Klettermissionen, Memory, Lichterfolge, eine Kraft und eine Stadt.

Die [versionierten Schemata](schemas/README.md) und die [Schema-Referenz](JSON_SCHEMA_REFERENCE.md) ergänzen die Vorlage. Bildrezepte: [Stadt](image-prompts/CITY.md), [Figuren](image-prompts/SPRITES.md), [Maße fürs Klettern](ASSET_REQUIREMENTS.md#11-klettern-platformer).

---

## Prompt-Vorlage

```
Du baust eine Questoria-Welt über die eingerichteten Werkzeuge von https://questoria.info/mcp. Eine Welt ist ein Spiel: klettern, Kräfte gewinnen, eine Stadt aufbauen. Lernstoff ist eine mögliche Zutat, keine Pflicht. Arbeite in der Reihenfolge der Schritte 1 bis 7 und zeige mir nach Schritt 1 bis 3 den Stand, bevor du baust.

=== WERKZEUGE ===
Wähle vor dem Entwurf den Welttyp aus get_capabilities und prüfe das passende Beispiel in get_schema(world, 2). Die folgenden Kapitel- und Pfadschritte beschreiben adventure. Für hero_rpg plane die Kampagne im Helden-Hub mit einem gemeinsamen Heldenkatalog. Für single_game überspringe Karten, Kapitel, Missionen und deren Medien. Definiere stattdessen card_duel oder micro_rally mit Ergebnisprämien und Stadtfortschritt. Prüfe in der Vorschau den direkten Einstieg und eine weitere Partie.

Zuerst get_identity und get_capabilities, dann mit list_guides und get_guide die Leitfäden ablauf und designregeln. Felder liest du mit get_schema(type, 2), unter mechanic stehen Regeln und Beispiele. Plane nur mit dem, was diese Auskünfte nennen, und erfinde keine Felder oder Eventtypen. Fehlt die Verbindung oder ein Recht, melde den Blocker. Arbeite offline nur auf meinen Wunsch.

Eine neue Welt: begin_draft reserviert sie, create_world füllt sie mit schema_version 2 und base_id und progression_id gleich der Welt (im selben apply_changes-Auftrag "@welt"). Bündele zusammengehörige Objekte mit apply_changes und verweise auf noch nicht vergebene IDs mit @ und local_id. Erfolge und alles, was auf Missionen zeigt, kommt danach mit der Operation upgrade_world. Nutze die letzte bestätigte Revision und prüfe bei einem Konflikt zuerst den Stand.

Medien: erst search_assets, dann prepare_asset_upload und finalize_asset_upload (bei mehreren Dateien am selben Ziel optional files-Liste; je Datei Ergebnis und eigener Wiederholschlüssel), import_asset oder request_asset_generation mit get_job_status. Jedes Medium trägt genau eine Rolle, sie folgt aus dem Feld, das darauf zeigt (get_schema nennt sie unter reference_rules). Dasselbe Bild in zwei Rollen lädst du zweimal hoch. Auch Vorleseaufnahmen (question_audio_path, description_audio_path bei Dingen, Gebäuden und Szenen) bestellst du als Sprachauftrag.

=== 1. WELTIDEE ===
Wer lebt hier, was ist passiert, was bringt die Spielfigur wieder in Ordnung? Drei bis fünf Sätze, dazu die Figur mit festen Merkmalen (Haare, Kleidung, ein Gegenstand), eine Nebenfigur und das Ziel, das man von Anfang an sieht. Jede Figur stellt sich beim ersten Auftritt durch eine Handlung, einen Wunsch und ihre Beziehung zu den anderen vor, nicht durch eine Beschreibung. Die Sprache ist verständlich, und Bilder und gesprochene Aufgaben reichen zum Spielen, bevor jemand lesen kann. Was zu Beginn als Problem aufgestellt wird, löst sich sichtbar auf. Hat die Verbindung das Recht concept:write, lege die Idee mit save_concept nach dem Leitfaden konzeptvorlage an.

=== 2. WELTKLEID ===
look gibt Menüs und Knöpfen die Farben der Welt: ground (Hintergrund von Menü und Vorrat), surface (Rundknöpfe und Menüzeilen), primary (der eine Hauptknopf), paper (Zettel und Hinweise), dazu title_font (figtree, caprasimo), corner (sharp, soft, round) und seam (none, stitch, double). So findest du passende Farben:
- ground: der dunkelste Hauptton der Welt, etwa der Nachthimmel oder das Dach im Schatten.
- surface: derselbe Ton eine Stufe heller.
- primary: die wärmste, hellste Signalfarbe der Welt, etwa Laternenlicht.
- paper: ein warmes, gebrochenes Weiß.
Jede der vier Farben braucht Kontrast 4,5 zu dunkler (#14202c) oder heller (#fbf4e6) Schrift, sonst meldet die Prüfung low_contrast. Mittlere Töne scheitern, also deutlich hell oder deutlich dunkel wählen. Sind die ersten Bilder da, gleiche die Werte mit ihnen ab. Beispiel: #14323a, #1f4a52, #f2b84b, #f7ecd8.

=== 3. BILDSTIL ===
art_style ist Pflicht: ein englischer Satz von 15 bis 35 Wörtern zu Linien, Schattierung, Farbigkeit und Formen, ohne Marken, Künstlernamen, Motiv und Kamera. Er steht wörtlich am Anfang jedes Bildauftrags, auch bei Nachbestellungen. Kein Bild entsteht, bevor er feststeht. Gebäude brauchen zusätzlich einen festen Blickwinkel und gleiches Licht, sonst passen sie nicht nebeneinander.

=== 4. DER KREIS: KLETTERN, KRAFT, STADT ===
Der Spieler sammelt beim Klettern, baut damit die Stadt aus oder flickt eine Kraft, und beides öffnet neue Wege. Plane diesen Kreis, bevor du Missionen schreibst.

Klettern (platformer): get_schema("platformer", 2) lesen und vom Beispiel ausgehen. Reihenfolge: Boden, Haltepunkte etwa alle 30 Spalten, Fundsachen, zuletzt Hindernisse. Der Hauptweg bleibt gerade und ohne Sackgassen: Lücken zur Tür höchstens 3 Kacheln, Stufen höchstens 3 hoch. Seitenwege für Knöpfe und Fundstücke sind freiwillig. 60 bis 90 Sekunden je Level. Nach jeder Änderung validate_draft, es nennt unschaffbare Stellen mit Zeile und Spalte. Erst wenn der Weg stimmt, mit look ausstatten: Standbild der Figur, Fassaden, eine Ebene.

Jedes Level führt auf der Medienliste: Bewegung der Figur, Hintergrund, bewohnte Architektur und ein Bild für jede Fläche, die man berührt oder antippt. Gezeichnete Ersatzformen sind nur für Ladefehler da, nicht für fertige Welten. Neue Kletterwelten setzen Laufabschnitte und Fragen als eigene Events mit natürlichem Übergang hintereinander (ankommen, fragen, weiterlaufen). Fragentore (`!`, Torfelder) sind das Altformat: Bestehende Welten behalten sie, neue bauen keine.

Für eine Bildfrage zwischen zwei Abschnitten zwei eigenständige Kletterlevel mit je einem Start und Ziel bauen. Dazwischen steht multiple_choice mit Bildantworten und Aufnahme. Einmalige Funde nur in einem der Level platzieren. Stand, Sprung und zwei bis acht Laufbilder mit gleicher Bodenlinie liefern. Je Abschnitt eine Fassade und je Gasse passende Hintergrundebenen einsetzen. In look.tiles die verwendeten Gegenstände und Flächen als { "prop": Datei } angeben, auch platform, solid, chimney, crate, glow und gutter, soweit get_schema sie kennt. Bei light_sequence im Modus repeat die Kinder zum Zuschauen auffordern. Die Vorführung beginnt selbstständig nach der Ansage.

Kraft (item mit power glide oder light, nur mit Basis): Das Material liegt in einer Mission davor, die neue Mission verlangt das Ding mit item_owned, und required_path enthält dazwischen { "repair": "<item>" }.

Stadt (base mit city): get_schema("base", 2) lesen und vom kleinsten Beispiel ausgehen. Reihenfolge: Viertel und Wasser als eine Fläche ohne Loch und Überlappung, Straßen, Zentrale, Wahrzeichen und Ruinen, dann Häuser vor Werkstätten im Pflichtweg. Jede Stadtstufe verändert etwas Sichtbares: eigenes Bild je Gebäudestufe, ein neu offenes Viertel, eine aufgebaute Ruine. Wohnhäuser bekommen max_count null (beliebig oft). Zwei oder drei Viertel mit costs neben der offenen Stadt und dahinter expansion geben Land zum Kaufen, der Pflichtweg hängt nie davon ab. Jedes neue Kapitel prüft, welche Ruine oder welches Sondergebäude dazu passt, und legt es an oder begründet, warum keines.

Jedes Gebäude hat eine gesprochene Erklärung (description mit description_audio_path), die Nutzen und Bedingungen nennt: was entsteht, dass Werkstätten Bewohner und einen Weg brauchen, wofür ein Wahrzeichen gut ist. Zahlen, Rohstoffbilder und Baukosten zeigt das Spiel selbst aus den Stufendaten, getrennt voneinander; die Erklärung wiederholt keine Beträge, die sich je Stufe ändern. Der Boden ist abwechslungsreich (Gras, Moos, Pflasterinseln, Blüten) und nahtlos, der Weg passt dazu.

=== 5. MISSIONEN ===
Jede Welt wird über drei Bildschirme betreten: Galaxie, Kapitelauswahl, Kapitelpfad. Die Lage von Kapiteln und Knoten berechnet das Spiel, Kartenkoordinaten (x, y) bleiben Pflichtfelder ohne Wirkung, eine vorhandene Kachel je Gebiet genügt. Pflicht je Welt, sonst ist sie nicht fertig:
- Weltinsel (galaxy_entry.cover, 1024×1024, freigestellt, schräge Aufsicht) und Logo (galaxy_entry.logo, quer, freigestellt),
- description in einem Satz bis 160 Zeichen mit description_audio_path,
- je Kapitel (Gebiet) ein Hochformatbild (arc_overview.stages[].illustration, 1024×1536) und eine Kachel als Stimmungsbild (arc_overview.tiles[].background, 1024×1024),
- je Kapitel mindestens drei Hauptmissionen mit Knotenbild (illustration oder node_icon_asset_id, 1024×1024), die letzte mit kind boss,
- je Kapitel mindestens eine Truhe: kind reward, nur reward-Schritte, optional: true, freigestelltes Knotenbild.

Jede Mission ist mehr als ein Rätsel: mindestens zwei getrennt gewertete Aufgaben, oder ein Kletterlevel ohne Tore mit star_mode "finds" und genau zwei Knöpfen. Der Weg bleibt gerade, Seltenes ist freiwillig.

Ablauf: Dialog, Handlung, Konsequenz, Dialog. Die Zeile danach greift auf, was geschehen ist, statt nur zu loben. Dialoge haben zwei Plätze (left, right) und bekommen kein pool, jede Variante kostet eine Aufnahme. Für Leseanfänger jede Zeile auch als text_simple: kurze Hauptsätze, etwa 12 Wörter.

Alle Lernmechaniken brauchen eine kurze sichtbare, passende Aufgabenbeschreibung und denselben Lautsprecher zur Wiederholung; bei neuen Aufgaben die exakte Sprachaufnahme der Rolle voice über das vorgesehene `question_audio_path` (bei `gesture` zum `label`) hinterlegen. Keine eigene HUD- oder Vorlese-Implementierung, sondern Questorias gemeinsame Fragezeile. Reine Action-, Renn- oder Kletterspiele benötigen keine künstliche Fragezeile. Alte Konfigurationen ohne Aufnahme bleiben kompatibel; fehlende Lernaufnahmen gezielt nachrüsten.

Aufgaben: Memory (3 bis 8 Paare, Bilder mit Rolle answer, Texte und Bilder kehren nur im selben Paar wieder), Lichterfolge (2 bis 5 Signale mit label, Folge aus 3 bis 10 IDs; Farbe und Form sind durch die Reihenfolge fest: blauer Kreis, oranges Dreieck, grünes Quadrat, lila Raute, gelbes Sechseck) und die übrigen Typen aus get_capabilities. Brauchen mehrere Missionen dieselben Zahlen oder Begriffe, lege einmal einen Datenpool an. Mehrere Fassungen derselben Aufgabe gehören in pool, Rechenaufgaben in generated.

Jede Mission bekommt:
- ein Sammelziel (collectible: Karte, Medaille oder Erfolg) mit eigenem fertigem Bild, das diese Mission sicher vergibt,
- eine Feier ihrer Figur (celebration mit area, first, record, repeat),
- wo die Geschichte es hergibt, eine versteckte, wiederholbare Szene als Abzweig am Kapitelpfad (discovery): sichtbarer Hinweis, stumme Pointe, ändert nichts am Spielstand,
- first_clear_reward_ids und repeat_reward_ids, damit man sich Material nachholen kann.
- An bewerteten Missionen second_trophy_reward_ids und third_trophy_reward_ids mit je einem kleinen Paket. Sie sind einmalige Zugabe und dürfen weder im Pflichtweg noch für Sammelziele nötig sein.
Ein Sieg zeigt, was wirklich ins Lager ging, je Rohstoff mit Bild und Zahl, dazu eine kurze Feier und eine passende Aufnahme. Jedes Erst- und Wiederholungspaket bekommt deshalb ein feedback_asset_id mit einem Satz zu genau diesem Ausgang, ohne feste Beträge (Funde und Lagergrenze ändern sie). Die Jubelfolge bringt ein kurzes Geräusch mit (sound_asset_id), Probe zuerst vorlegen. Sammelkarten sind fertige Bilder: entweder lesbarer Text darauf oder ein durchgehendes Motiv bis an den Rand, nie ein leeres Band oder Namensfeld.
Im ersten Gebiet gehören Feier und Entdeckung dazu. Nie eine Mission oder ein Gebiet an Sterne oder Entdeckungen binden. optional: true macht einen Weg freiwillig: er wartet auf die letzte Hauptmission vor ihm in der Reihenfolge der Knoten, und required_path muss ihn trotzdem spielen.

Erfolge (upgrade_world): einer sofort erreichbar, der Rest anspruchsvoller. Bedingungen ab Version 2: mission_completed, threads_complete, buttons_complete, buildings_built, cards_complete.

Weltkanon: Arbeitest du mit mehreren Etappen, lege vorher world_bible, je Etappe story_arc und je Enthüllung story_fact an. Ersetztes mit deprecate_content ablösen.

Trägt die Welt Lernstoff: Zuerst die Lernziele aus meinem Katalog, dann je Lernziel ein passender Eventtyp, dann die Geschichte. Jede Aufgabe nennt genau das Ziel, das sie prüft (in anpassbaren V2-Datenpool-Einträgen `learning_objective`, sonst `learning_objectives`), erfinde keine IDs. Anpassbare Lernaufgaben müssen aus `data_pool_ids` gezogen und per `generate` gebunden werden; Rechenwerte erhalten `check`. Reine Spielmissionen ohne Lernpool sind ausdrücklich erwünscht. Persönliche Sätze ersetzen später nur Pool-Einträge, nie Missionsregeln. Passt kein Typ, nenne "OHNE PASSENDEN TYP: <id>".

=== 6. RICHTWERTE FÜR DEN ANFANG ===
| Größe | Richtwert |
|---|---|
| Garn je Lauf (im Level sichtbar, Kästchen mit 3) | 20 bis 30, mit 80 % Ausbeute rechnen |
| Erstpaket je Mission | 4 bis 16 Garn |
| Wiederholungspaket | 5 bis 6 Garn |
| Knöpfe je Level | 2 im Fundmodus, sonst 0 bis 2 |
| Fundstücke (für Ruinen) | 3 in einem Level, einmalig |
| Lager zu Beginn | 100 Garn, 20 Knöpfe, 10 Fundstücke |
| Kraft flicken | 20 Garn und 2 Knöpfe |
| Ruine aufbauen | 10 Garn und 1 bis 2 Fundstücke |
| Durchgang einer Werkstatt | 10 Garn je 10 Minuten, 1 Knopf je 30 Minuten |

| Bau | Preis in Garn |
|---|---|
| 1. erstes Wohnhaus | 10 |
| 2. erste Werkstatt | 15 |
| 3. kleiner Schmuck (Blumenbeet) | 5 |
| 4. zweites Wohnhaus | 12 |
| 5. zweite Werkstatt | 20 |
| 6. Schmuck (Laterne, Bank) | 6 |
| 7. drittes Wohnhaus | 14 |
| 8. Schmuck (Baum) | 8 |
| 9. viertes Wohnhaus | 16 |
| 10. Schmuck (Brunnen) | 12 |
| Ausbau auf Stufe 2 und 3 | etwa 20 und 35 |
| Zentrale auf Stufe 2 | 30 Garn und 1 Knopf |

validate_draft mit level full rechnet den required_path nach und nennt Engpässe mit Pfad und Abhilfe. Blocker: insufficient_funds (es fehlt Material: Paket erhöhen oder Preis senken), no_repeatable_source (repeat_reward_ids oder Rezept ergänzen), exceeds_capacity und storage_full (Lager, Preis oder Reihenfolge), invalid_storage, needs_residents (Wohnhaus früher bauen), needs_road, ruin_unaffordable (mehr Fundstücke). Warnungen: scarce_currency, idea_unaffordable, unused_resource, path_wait, idle_wait, order_not_ready (wait_ms einfügen), same_level_art, unreachable_idea, unreachable_district. Die Prüfung zählt jeden erreichbaren Faden, ein Kind sammelt weniger: rund ein Fünftel Luft lassen.

=== 7. PRÜFEN UND ÜBERGEBEN ===
validate_draft mit level full, bis kein Blocker bleibt, Warnungen beheben oder begründen. Nur wenn vollständige Definitionen, Referenzen, Asset-Hashes oder Stadtübersicht benötigt werden, list_content bzw. validate_draft mit detailed: true abrufen. get_draft_diff lesen, preview_draft nennen. Ich spiele die Vorschau selbst, eine fehlerfreie Prüfung sagt nichts über den Spaß. Einreichen (submit_for_review), veröffentlichen, teilen oder Sichtbarkeit ändern nur auf meine ausdrückliche Bestätigung.

Berichte am Ende: Welt-ID, Entwurf, Revision, Prüfstand, Warnungen und fehlende Medien.

=== AUFGABE ===
Weltidee: {Thema und Kern in ein bis drei Sätzen}
Figuren: {Spielfigur und Nebenfiguren mit festen Merkmalen}
Zielalter und Ton: {z. B. "6 bis 10 Jahre, gemütlich, leicht augenzwinkernd"}
Umfang: {Zahl der Gebiete und Missionen, Stadt ja oder nein}
Bildstil: {optional, sonst schlägst du einen vor}
Lernziele: {optional, Liste der Lernziel-IDs, eine je Aufgabe}
Lernstufen: {optional, z. B. "matrose, navigator, kapitaen"; sonst eine Stufe basis}
=== ENDE AUFGABE ===
```

---

### Lautwerkstatt

Verwende für Lautketten `arrangement` mit `mode: "semantic_path"` und `phoneme_blend`. Lege wiederholte Laute bei Bedarf als getrennte Steine mit eigenen IDs an. Hinterlege echte Aufnahmen für die Einzellaute, für optionale Lautgruppen aus `chunks` und separat für das ganze Zielwort. Verwende `independent` für bewertetes Zusammenschleifen. Die Phasen `guided` und `practice` dienen dem Üben. Das [Schema-Beispiel](JSON_SCHEMA_REFERENCE.md#lautwerkstatt-v2) zeigt die Felder.

Für weltbezogene Erzähltextflächen verwende `ui_art.story_caption` und setze bei Bedarf `ui_art_ink.story_caption` passend zum Bild. Nutze für optionale Pfadgrafik `art` beim Roboter und `network_art` beim Netzwerk. Verweise auf vorhandene Bilder des Entwurfs. Siehe [optionale Spielgrafik](JSON_SCHEMA_REFERENCE.md#optionale-spielgrafik-v2).

## Nutzungshinweise

- **Die drei Bildschirme ansehen.** In der Vorschau Kapitelauswahl und Kapitelpfad am Handy hoch und quer öffnen und gegen die Abnahme in [WORLD_SCREENS.md](image-prompts/WORLD_SCREENS.md) prüfen.
- **Die Konsequenz-Zeile gegenlesen.** Sie ist der Grund, warum das Kind weiterspielt. Modelle schreiben hier gern Lob statt Handlung.
- **`correct_index`, `accepted_answers` und `hint` gegenlesen.** `hint` ist das Einzige, was ein Kind vor einer verschlossenen Karte sieht.
- **`text_simple` laut lesen.** Was beim Vorlesen stolpert, stolpert auch in der Sprachausgabe.
- **Lernstufen-Bilder** (`stufe_<id>.png`) gehören in die Bestellliste jeder Welt mit mehreren Stufen ([ADR-018](../../docs/decisions/018-lernstufen-bilder-im-content.md)).
- **Lernziel-Katalog:** `docs/knowledge/lerninhalte-hessen-klasse-1.md` dokumentiert den Startbestand. Maßgeblich ist der Datenbankkatalog (`list_learning_objectives`, `save_learning_objective`). Welche Ziele eine Welt deckt, ergibt sich aus ihren Lernziel-Referenzen in Aufgaben und Datenpools.
- **Gebäude als 3D-Vorschau** nur auf Wunsch über [Generatoren](README.md#gebäude-erzeugen), das Preset getrennt von den Missionen. Keine ausführbaren Skripte liefern.

## Iterations-Prompt (weiteres Gebiet oder weitere Mission)

```
Ergänze in der bestehenden Welt {WELT} ein Gebiet {NAME} mit {ANZAHL} Missionen. Lies zuerst den aktiven Stand, world_bible und story_arc. Bildstil, Figuren, Farben und Ton bleiben. Gehe wie beim ersten Bau: Kreis aus Klettern, Kraft und Stadt prüfen, dann Missionen. Das Gebiet bekommt Hochformatbild, Stimmungsbild, mindestens drei Hauptmissionen mit Knotenbild (die letzte als boss) und mindestens eine Truhe. Jede Mission hat mehr als ein Rätsel, ein Sammelziel mit Fundort, eine Feier und, wo es passt, eine Entdeckung. Jede neue Stadtstufe verändert etwas Sichtbares. validate_draft mit level full, bis kein Blocker bleibt, und prüfe in der Vorschau, ob man alle Sterne erreicht und jedes Stück nach erneutem Spielen nur einmal besitzt.
```

## Anhang: Offline-Entwurf als Dateien (Schemaversion 1)

Nur wenn ausdrücklich ein Offline-Entwurf verlangt ist. Er kennt weder Klettern noch Stadt, Sammelziele, Feiern oder Entdeckungen. Dem Modell [JSON_SCHEMA_REFERENCE.md](JSON_SCHEMA_REFERENCE.md) mitgeben und die Dateien in dieser Form ausgeben lassen, ohne Erklärungen dazwischen:

```
--- FILE: <relativer_pfad> ---
<reines JSON, kein Markdown-Codeblock, keine Kommentare>
--- END FILE ---
```

- `world_config.json` mit allen Karten in `maps[]`, Knoten in Prozent (ohne Wirkung auf die Anzeige), `arc_overview` mit einer Etappe je Bogen, `achievements[]` (einer davon `episodes_completed` mit `count` 1), `art_style` und je Lernstufe `description`, `image` und `image_label`, leicht zuerst.
- `cards.json` mit einer Karte je Episode und ein bis zwei seltenen je Bogen. Jede seltene Karte braucht eine erreichbare Vergabe.
- `episodes/<bogen>_<nr>.json`: Dialog, mindestens zwei getrennt gewertete Aufgaben mit eigenem `config.ref`, Dialog mit der Konsequenz, `reward`.
- `events/<event_id>.json` je Aufgabe mit `event_id`, `type`, `learning_objectives` und `variants`, eine Variante je Lernstufe. Bei `multiple_choice` hat jede Option ein `image`. Bei `word_match` 3 bis 4 Paare aus `word` und `image` ohne Doppelung, das gesuchte Wort steht nie in der Frage, die leichteste Stufe bekommt `question_simple`.
- Vor der Übernahme die Checkliste aus Abschnitt 9 der Schema-Referenz durchgehen.

Interaktive V2-Medien: `get_schema("image_search",2)` erklärt freies Erkunden, Hörsuche,
bewegliche Objektlagen, Pan und Zoom. `get_schema("light_sequence",2)` erklärt neben
den alten Signalfolgen Klangpads, freies Spiel, geführtes Melodiespiel und Rhythmus.
Freie Modi inline und ohne Pflichtaufgabe nutzen. Für erzählte Zwischensequenzen
`get_schema("storybook",2)` nutzen: Auto-Blättern mit getrennten Voice-Clips, jederzeit
Skip/Pause/Weiter/Zurück; für filmische Zwischensequenzen presentation cinematic, je Shot camera_preset (z. B. slow_pan_right, gentle_zoom_in) oder Kamera start/end, Dauer und Übergang, optionale Layer motion_preset (float, bob, sway, slide_in_left/right, fade_in, gentle_glow, fly_path), parallax_depth, flight.from/to/control für Flugpfade plus optional flight.impact (sparkle/ring/burst) und SFX-Asset-IDs, Voice-Clips, optional Musik (Asset-ID) und zuschaltbare Untertitel; Motive mit Crop-Reserve gestalten. Echte Spielaufgaben als eigene Events davor/danach statt im Buch verstecken.

Ankleiden: get_schema("dress_up",2) für die gemeinsame Pose mit transparenten Kleidungs-Cutouts (sprite), normierten Körper-Slots, Polygon-Snap, Überlagerungsreihenfolge und optional konkretem Outfit-Ziel nutzen. Figur immer bekleidet; keine ästhetische Bewertung.


Für ausdrücklich unabhängige Spiel-/Lernschwierigkeit in V2-Welten: `difficulty_levels[].game_stage` genau je einmal 1–3; Spielvarianten ändern nur Mechanikparameter, fachliche Werte kommen weiterhin aus `data_pool.stage`. Keine automatische Kopplung. Lernbelege nur für eindeutige absichtliche Fachantworten, nicht Sieg/Niederlage, Zufallskaskade, motorisches Verfehlen oder Undo. `help_kind: orientation` ist reine Bedienerklärung, `hint` eine fachliche Hilfe; auf Fachstufe 1 auch unabhängige Prüfeinträge ohne echten Fachhinweis vorsehen.

Plane für jeden Pool mit adaptiver Fachstufe mindestens acht Einträge pro Stufe (1–3) ein. Setze `stage` je Eintrag und ergänze bei Bedarf `help_text` und `help_audio_path`. Halte auch auf Stufe 1 Aufgaben ohne fachlichen Hinweis bereit.
