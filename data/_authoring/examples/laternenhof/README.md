# Beispielwelt Laternenhof

Eine vollständige Welt nach dem [Bauprompt](../../LLM_WORLD_BUILDER_PROMPT.md): klettern, Dinge reparieren, die Stadt wieder zum Leuchten bringen. Sie ist die Vorlage zum Abschauen für die Spielkonzepte [Klettern und Stadt](../../concepts/klettern-und-stadt.md) und [Kleine Rätselwelt](../../concepts/kleine-raetselwelt.md). Kein Programmcode kennt diese Welt.

| Datei | Zweck |
|---|---|
| [laternenhof.json](laternenhof.json) | `operations` für `apply_changes` und unter `media` die Rolle jeder benötigten Datei |
| [medien.json](medien.json) | Herkunft, Lizenz, Bildmotive, Stimmen und gesprochener Text |

Die 155 Bilder, 97 Sprachaufnahmen und der Jubelton liegen außerhalb von Git unter `data/themes/laternenhof/medien/`. Vorlagen zum Nachbauen stehen in `medien.json`, die Bildrezepte in [CITY.md](../../image-prompts/CITY.md) und [SPRITES.md](../../image-prompts/SPRITES.md). Für die Weltkarte ein einziges Panorama mit 2048 × 1024 Pixeln erzeugen und mittig in zwei quadratische Kacheln teilen. Der Hof liegt links, der Turm rechts. Nach einer Neugenerierung beide Zielpositionen am Bild prüfen.

Die Galaxie zeigt eine freigestellte Weltinsel (`cover`), ein Logo und eine gesprochene Beschreibung. Kapitelbilder sind hochkant (1024 × 1536), Knotenbilder quadratisch und auch bei 80 px erkennbar. Weltinsel und Logo entstehen mit FLUX.2 klein 9B nach einer Layoutvorlage, die übrigen mit Krea 2 Turbo.

## Bauen

1. `get_identity` und `get_capabilities` lesen. Nötig sind `content:read`, `draft:write`, `assets:write`, `release:submit` und `release:publish`.
2. `begin_draft` mit einem Zweck.
3. Jedes Medium aus `media` mit `prepare_asset_upload` und `finalize_asset_upload` hochladen, `metadata` mit `origin` und `license` aus `medien.json`. Erst mit `get_schema("platformer", 2)` prüfen, welche Kacheln unterstützt werden.
4. In `operations` jeden Dateinamen aus `media` durch die Asset-ID ersetzen und alles mit `apply_changes` senden. `create_world` und `upgrade_world` dürfen im selben Auftrag stehen.
5. `validate_draft` mit `level: "full"`. Erwartet sind null Blocker und null Warnungen.
6. `submit_for_review`, dann `publish_release`.

## Aufbau

| Gebiet | Karte | Missionen |
|---|---|---|
| Der Hof | Hof | M1 „Über die Hofdächer“, M2 „Die Treppe der Lichter“, Truhe, Boss „Der Wäschesturm“ |
| Turm und Dächer | Dächer | „Die Dachgärten“, Spezial „Die Uhrwerkstube“, Truhe, M3 „Der dunkle Turm“ |

| Mission | Klettern | Weitere Aufgabe | Sterne | Erstmals | Wiederholung | Trophäe 2 | Trophäe 3 |
|---|---|---|---|---|---|---|---|
| M1 | ohne Tor, zwei Knöpfe an verschiedenen Orten | keine | Fundmodus (`star_mode: "finds"`): Knöpfe zählen | 16 Garn, Karte Laternenspatz | 5 Garn | 4 Garn | 1 Knopf |
| M2 | zwei Abschnitte mit Mantelfrage an der Tür | Lichterfolge nach der Ansage | Aufgaben im ersten Versuch | 4 Garn, 2 Knöpfe, Medaille Lichtfest | 5 Garn | 4 Garn | 1 Knopf |
| Boss | zwei lange Abschnitte mit Klammerfrage dazwischen | Memory mit vier Wäschepaaren | Aufgaben im ersten Versuch | 10 Garn, 2 Knöpfe, Medaille Goldene Klammer | 6 Garn | 5 Garn | 1 Knopf |
| Dachgärten | zwei Abschnitte mit Federmarkisen und Bretterstegen | Gießkannenfrage an der Tür | Aufgaben im ersten Versuch | 8 Garn, 1 Knopf, Medaille Goldene Blüte | 5 Garn | 4 Garn | 1 Knopf |
| Uhrwerkstube (Spezial) | ohne | Memory mit vier Paaren und Lichterfolge | Aufgaben im ersten Versuch | 8 Garn, 1 Glas, Medaille Goldenes Uhrwerk | 5 Garn | 4 Garn | 1 Knopf |
| M3 | zwei Abschnitte mit Glasfrage an der Tür, braucht die Laterne | Memory mit vier Paaren | Aufgaben im ersten Versuch | 8 Garn, Karte Turmlaterne | 6 Garn | 5 Garn | 2 Knöpfe |

Je Gebiet liegt eine freiwillige Truhe (`kind: "reward"`, eine Mission nur aus einem `reward`-Schritt): im Hof nach M2 mit 8 Garn und 1 Knopf, auf den Dächern nach dem Boss mit 10 Garn und 1 Glas. Die Dächer öffnen sich erst nach dem Boss.

Die Laterne ist die eine Kraft (Licht). Sie wird im Atelier aus Garn und Knöpfen repariert und öffnet den Weg in M3. Jede Mission hat Jubel für Erstabschluss und Rekord. Nach M3 schläft auf der Dächerkarte eine Katze: das freiwillige, beliebig oft wiederholbare Easter Egg (`discovery`).

## Sieg

Jedes Erst- und Wiederholungspaket hat eine eigene gesprochene Rückmeldung (`feedback_asset_id`) ohne feste Beträge; das Ergebnis zeigt die wirklich eingelagerten Rohstoffe mit Bild und Zahl. Die Jubelfolgen der Missionen sind die Feier dazu. Die beiden Sammelkarten sind randlose Bilder ohne Namensfeld.

## Stadt

Jedes Gebäude hat eine gesprochene Erklärung (`description` mit `description_audio_path`); Beträge und Baukosten zeigt das Spiel aus den Stufendaten. Der Boden ist eine gemischte Wiese mit Pflasterinseln, Moos und Blüten.

Drei Viertel: Innenhof von Anfang an, Badegasse nach M2, Turmviertel nach M3, dazu Wasser am unteren Rand und zwei Straßen. Zwei Ruinen werden zu Wahrzeichen: Das Badehaus weitet den Farbkreis, der Laternenturm gibt je Mission drei Garn mehr.

| Gebäude | Stufen | Wirkung |
|---|---|---|
| Hofhaus (Zentrale) | 2 | Stufe 2 hebt die Lagergrenzen |
| Fachwerk-, Backstein-, Kanal-, Gartenhaus | je 3 | Einwohner 3, 5, 8 |
| Spinnerei | 3 | Aufträge für Garn |
| Näh-Atelier | 3 | Aufträge für Knöpfe |
| Laternenpfahl, Hofbaum, Blumenbeet, Gartenbank | 1 | Freude, Schmuck |
| Brunnen, Marktstand | 1 | Freude, Kultur |

Der Pflichtpfad steht in `progression.required_path` und beweist, dass niemand festhängt: M1, Fachwerkhaus, Spinnerei, M2, Hoftruhe, Wäschesturm, Backsteinhaus, Näh-Atelier, M1 erneut, Laterne reparieren, Dachgärten, Uhrwerkstube, Dachtruhe, M3, beide Wahrzeichen, Zentrale Stufe 2.

## Erfolge

Beispiele für die fünf Bedingungen ab Version 2 ([Bedingungstypen](../../JSON_SCHEMA_REFERENCE.md#bedingungstypen-achievementscondition)). Sie stehen in der Operation `upgrade_world` am Ende, weil sie auf Missionen zeigen.

| Erfolg | Bedingung |
|---|---|
| Sturmbezwinger | `{ "type": "mission_completed", "episode_id": "@sturm" }` |
| Licht im Turm | `{ "type": "mission_completed", "episode_id": "@m3" }` |
| Wollknäuel | `{ "type": "threads_complete", "episode_id": "@m1" }` |
| Knopfaugen | `{ "type": "buttons_complete", "episode_ids": ["@m1"] }` |
| Baumeister | `{ "type": "buildings_built", "count": 8 }` |
| Kartensammler | `{ "type": "cards_complete", "card_ids": ["laternenspatz", "turmlaterne"] }` |
