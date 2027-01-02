# JSON Schema Reference — Questoria Engine Content

## Basiswelt v2

Ohne Versionsfeld gilt v1. In v2 trägt die Welt `schema_version: 2`. Für eine Basis zusätzlich `base_id` und `progression_id` gemeinsam auf die Welt-ID setzen. Eine reine Storywelt lässt beide weg. Eine Definition hat eine stabile ID, `name` als Standardtext und optional `names` mit Übersetzungen je Sprachcode. Für Ressourcen, Gegenstände, Medaillen, Baupläne und Gebäude ist `icon_asset_id` Pflicht. [Beispiele und Referenzregeln](schemas/v2/catalog.json) und [vollständiges Schema](schemas/v2/content.schema.json).

- `resource.capacity` ist die Grundkapazität ab 0. Materiallisten enthalten je Ressource einen Eintrag mit `resource_id` und positivem `amount`. Gegenstände verwenden `item_id`. Medaillen verwenden dieselben drei Seltenheiten wie Karten. Ein Bauplan verweist mit `building_id` auf das Gebäude und mit `level` auf die Stufe, die er freischaltet (Vorgabe 1). Der Plan der ersten Stufe gilt für jeden Ausbau mit, ein weiterer nur für seine Stufe. Je Gebäude und Stufe gibt es höchstens einen Plan (`duplicate`). Mit `costs` und wahlweise `requires` und `description` wird er zur **Idee**, die der Spieler kauft. `requires` braucht `costs`.
- `building` bestimmt Breite, Höhe und Höchstzahl. `max_count: null` heißt beliebig oft: jedes Exemplar kostet neu und hat eigene Stufe und Bewohner, gedacht für Wohnhäuser. Zentrale und Wahrzeichen haben 1. In `levels` ab Stufe 1 lückenlos Kosten und Sprite angeben. Optional gelten eine Bedingung, ein Lagerbonus und ein Rezept mit `resource_id`, `units` und `period_ms`. `base` gibt Spalten, Zeilen, HQ und Position ab 0 sowie Material und Baupläne beim ersten Aufbau vor.
- **Dinge flicken und Kräfte:** Ein `item` mit `costs` hängt kaputt im Atelier und lässt sich dort einmal flicken. `power` macht daraus eine Kraft fürs Klettern: `glide` ist der Schirm, `light` die Laterne. `description` ist ein Satz für den Zettel, `description_audio_path` seine Aufnahme (Rolle `voice`). `base.atelier_asset_id` ist das Hintergrundbild des Ateliers (Rolle `background`), ohne Bild liegt dort die Papierfläche der Welt. `building.opens: "atelier"` macht ein Gebäude zum Eingang. Blocker: `power_without_costs` und `power_without_base`. [Entscheidung](../../docs/decisions/051-kraefte-als-gegenstaende.md).
- **Stadt:** `base.city` macht aus dem Raster eine Stadt mit Vierteln, Wasser, Straßen und Wahrzeichen. Ohne `city` bleibt alles wie bisher. Alle Flächen sind Rechtecke `{x, y, columns, rows}` in Rasterfeldern ab 0.
  - `districts[]` hat dazu `id`, `name` und `requires` (`true` oder eine Bedingung). Gebaut wird nur in offenen Vierteln, was in keinem Viertel liegt, ist Umland. Auf `water[]` entsteht nichts. `roads[]` sind die Straßen, mit denen die Welt beginnt. Der Spieler legt kostenlos weitere und darf jede entfernen, auch diese.
  - `landmarks[]` sind Bauwerke mit festem Platz: `building_id`, `x`, `y`. Mit `costs` und `ruin_sprite_asset_id` steht dort zuerst eine Ruine, `ruin_text` ist ihr Satz, `ruin_sprite_base` der Bodenanker ihres Bildes. Aufgebaut wirkt sie wie ein Gebäude der Stufe 1. Ohne `costs` steht das Bauwerk da, sobald sein Viertel offen ist. Wahrzeichen stehen nicht im Baumenü. Mit `requires` ist die Ruine erst zu sehen, wenn die Bedingung erfüllt ist, etwa nach einem Kapitel. Liegt in einem Spielstand schon ein Gebäude oder eine Straße auf dem Platz, weicht die Ruine auf den nächsten freien Platz aus und bleibt dort; Gebautes wird nie verschoben.
  - **Kaufviertel:** Ein Viertel mit `costs` ist Bauland zum Kaufen. Es liegt grau da, bis der Spieler es antippt und bezahlt, offen ist es erst dann. `requires` sagt, ab wann es käuflich ist. Kaufen geht nur Kante an Kante an offenem Land, jedes Kaufviertel braucht deshalb eine solche Kette bis zu einem Viertel ohne `costs` (`unreachable_parcel`). Einmalige Fundstücke müssen für alle Kaufviertel und Ruinen zusammen reichen (`parcel_unaffordable`). Ein Viertel behält seine `id`, sonst geht der Kauf verloren.
  - **Randstücke:** `expansion {columns, rows, costs, cost_step?, max_steps?, lands}` hängt ohne Ende Bauland rechts und unter dem Raster an. `columns` und `rows` teilen die Maße der Basis (`invalid_expansion`). `lands[]` sind 1 bis 16 Vorlagen `{name, water?}`, die sich abwechseln; `water` liegt im Stück und lässt rundum ein Feld Ufer (`outside`). Der Preis ist `costs` plus `cost_step` je schon gekauftem Randstück, höchstens `max_steps`-mal. Beide nehmen nur Rohstoffe, die es immer wieder gibt (`land_not_repeatable`). Angeboten wird nur, was an offenes Land grenzt, also braucht ein Viertel den rechten oder unteren Rand (`unreachable_expansion`, Warnung). Höchstens 256 gekaufte Stücke je Spielstand. Gekauftes behält Platz und Größe, `lands` nur hinten ergänzen.
  - `ground_asset_id`, `road_asset_id` und `music_asset_id` sind Boden, Straßenbelag und Musik. In der gemeinsamen Stadt wählt das Spiel stadtweit eine bevorzugte Familie aus Wiesen-, Straßen-, Wasser- und Ufertexturen; verschiedene Viertel wechseln die Textur nicht. Unvollständige Familien sind Ersatzquellen, vollständige und mehrfach identische Familien haben Vorrang. [ADR-065](../../docs/decisions/065-eine-stadt-aus-weltstaenden.md).
  - **Pflaster und Wasser:** Unter jedem Gebäude und Wahrzeichen, das Kante an Kante an einer Straße steht, läuft deren Belag weiter, sonst bleibt der Boden. Ein Platz ist eine breite Straßenfläche. `paving_asset_id` wird nicht mehr gezeichnet. `water_asset_id` (`texture`) ist die Wasserfläche, `shore_asset_id` (`texture`) die Ufermauer samt Deckplatten. Ufer, Ecken und Brücken setzt das Spiel selbst zusammen. `water_details[]` streut bis zu 8 kleine Dinge aufs offene Wasser: `detail_asset_id` (`sprite`, freigestellt), `cells` Breite in Feldern (0,1 bis 2), `every` ein Stück je so viele Wasserfelder (2 bis 100), `motion` `float` (schaukelt), `swim` (schwimmt hin und her, der Kopf zeigt im Bild nach unten links) oder `still` (Vorgabe). Alles ist freiwillig, ohne Bilder malt das Spiel Ufer und Wasser in seinen Farben. Bei reduzierter Bewegung steht das Wasser still.
  - **Lage:** Viertel, Wasser, Felsen und Straßen bleiben im Raster (`outside`). Viertel überlappen einander nicht (`overlap`). Wasser darf in und neben Vierteln liegen. Straßen auf Wasser brauchen Land unter der gesamten Brücke. Viertel und Wasser ergeben zusammen eine zusammenhängende Fläche ohne Loch (`city_gap`). Mindestens ein Viertel ist von Anfang an offen (`no_open_district`). Dort steht die Zentrale auf trockenem, freiem Land (`closed_district`, `water`, `rock`, `outside`).
  - **Gelände:** `districts[].ground` färbt das Viertel mit `grass`, `paved`, `forest`, `sand`, `snow` oder `rock`. Ohne Feld und bei `grass` erscheint dieselbe gemeinsame Wiesentextur. `paved` verwendet das Straßenpflaster, andere Geländearten sind getönte Fassungen der gemeinsamen Wiesentextur. Der Geländewechsel behält das Bildraster; geschlossene Flächen sind grau getönt. `city.rocks[]` markiert unbebaubare Rechtecke mit `x`, `y`, `columns` und `rows`. Auf Felsen passen weder Gebäude noch Straßen. Der Boden `rock` ist weiterhin bebaubar.
  - **Straßen:** Verlangt ein Gebäude `needs_road`, braucht jedes von Anfang an offene Viertel eine Straße, die hindurchführt oder am Rand anliegt (`district_without_road`). Höchstens 4096 Felder zusammen (`limit`).
  - **Wahrzeichen** liegen ganz in einem Viertel (`outside`) und frei von Wasser, Straßen, Zentrale und anderen Wahrzeichen (`overlap`). `costs` und `ruin_sprite_asset_id` nur zusammen angeben (`ruin_incomplete`). Fundstücke, die es nur einmal gibt, müssen für alle Ruinen zusammen reichen (`ruin_unaffordable`).
- **Gebäude in der Stadt:** `needs_road: true` verlangt eine Straße an einer Kante, eine Ecke genügt nicht. Fehlt sie nach einem neuen Release, bleibt das Gebäude stehen, stellt aber nichts her. `category` (`home`, `workshop`, `culture`, `decor`, `landmark`) sortiert nur das Baumenü, den Eingang zum Atelier bestimmt weiter `opens`. `description` erklärt Nutzen und Bedingungen in ein bis drei Sätzen, `description_audio_path` ist seine Aufnahme (Rolle `voice`). Jedes Gebäude braucht beides: Im Zuhörmodus wird die Erklärung beim Öffnen vorgelesen. Beträge, Rohstoffbilder und Zeiträume je Stufe zeigt das Spiel selbst aus den Stufendaten, die Baukosten getrennt davon. Je Stufe:
  - **Katalog und Platz:** `style` ist ein Stilname mit bis zu 80 Zeichen. `tall: true` macht ein hohes Gebäude durchscheinend, wenn es dahinterliegende Bauwerke oder eine Auswahl verdeckt. `needs_water: true` verlangt, dass die Grundfläche Wasser an einer Kante berührt. Eine Ecke genügt nicht. Diese drei Felder stehen am Gebäude, oberhalb der Stufen.
  - **Legendäres Gebäude:** `legendary: true` am Gebäude, höchstens eines je Welt (`duplicate`). Jeder Spielstand bekommt den Grundbau einmal ins Inventar. Es lässt sich versetzen und einlagern, nicht abreißen und nicht bauen, im `required_path` kommt es nicht vor. `max_count` ist 1, Stufe 1 hat leere `costs`, jede weitere `requires` (je Kapitel `mission_completed`) und `costs` aus Rohstoffen der Welt, keine Bauteile. Alle Stufen teilen die Grundfläche des Gebäudes. Herstellen kann es nichts (`legendary_production`). Zentrale und Wahrzeichen scheiden aus. **Pflicht für jedes neue Release:** `base.city` und genau ein legendäres Gebäude (`missing_city`, `missing_legendary`), je Kapitel mit Hauptmission genau eine weitere Stufe, deren `requires` die letzte Hauptmission des Kapitels nennt (`legendary_chapter`). Ohne Kapitel genügt der Grundbau. Schon veröffentlichte Releases bleiben spielbar, `validate_draft` warnt nur.
  - `world_bonus {production_percent, storage_percent, mission_percent}` (je 1 bis 100, mindestens eines, nur am legendären Gebäude) gilt für die eigene Welt, die höhere Stufe ersetzt die niedrigere: mehr Ertrag aller Werkstätten (`floor(units × Stufe × (100 + Weltbonus + Bereich) / 10000)`), größeres Zentrallager (darf je Stufe nicht sinken) und Aufschlag, abgerundet, auf wiederholbare Missionsrohstoffe, nie auf Erstbelohnungen. Es zählt nur, solange das Gebäude steht, Ertrag und Aufschlag zusätzlich nur mit verlangtem Weg. Perks `power_seconds` und `color_radius` wirken auch von seinen Stufen.
  - `sprite_base {left, right, front}` neben `sprite_asset_id` sagt, wo die Grundfläche im Bild liegt: `left` und `right` sind ihre linke und rechte Ecke als Anteil der Bildbreite, `front` ist die Höhe der vorderen Ecke als Anteil der Bildhöhe (je -2 bis 3, `right` größer als `left`). Das Spiel legt diese Ecken auf die Kacheln. Die Werte stehen am erzeugten Medium (`metadata.sprite_base`, Auftrag mit `footprint`) oder in `<name>.json` von `city_sprite.py`. Ohne füllt das Bild die Breite der Grundfläche, die untere Mitte liegt auf der vorderen Ecke.
  - `residents` wohnen hier, `workers` arbeiten hier. Ein Neubau oder Ausbau darf nicht mehr Arbeitende verlangen, als Bewohner da sind.
  - `joy` ist Freude. Bewohner, Arbeitende und Freude zählen über alle Welten zusammen. Die Freude wirkt in drei Stufen auf jedes Rezept: weniger Freude als Bewohner 85 %, ab gleich viel 100 %, ab dem 1,25-Fachen 120 %, ohne Bewohner 100 %. Die feste `production` ändert sie nicht. Fehlen Bewohner (nur durch Releasewechsel oder eine fehlende Welt), pausieren Werkstätten.
  - `area {radius, production_percent}` (1 bis 12 Felder, 1 bis 50 Prozent) ist ein Einflussbereich: Jede Werkstatt in Reichweite stellt mehr her, auch in einer anderen Welt. Es gilt der höchste Bereich, nichts addiert sich. Er wirkt nur, solange sein Gebäude die verlangten Arbeitskräfte und den Weg hat. Menge je Durchgang: `floor(units × Stufe × (100 + Weltbonus + Bereich) / 10000)`, mindestens 1. `validate_draft` rechnet immer mit 85 % und ohne Weltbonus und Bereich.
  - `recipes` sind 1 bis 3 Herstellungsarten `{id, name, resource_id, units, duration_ms}`, höchstens 8 Stunden (28800000). Ein Gebäude mit `recipes` oder `production` stellt von selbst her, Durchgang um Durchgang, auch während niemand spielt. Bei einem Rezept beginnt das nach dem Bau, bei mehreren wählt der Spieler einmal, welches läuft.
  - **Gebäudelager:** Die Ware bleibt im Gebäude, bis der Spieler sie abholt. Es fasst `storage_cycles` Durchgänge (Vorgabe 10, je Stufe einstellbar), danach ruht die Herstellung bis zum Abholen. Ins Zentrallager geht nur, was passt, der Rest bleibt im Gebäude. Ohne Straße ruht die Herstellung.
  - `perks` helfen im Kletterlevel: `{type: "power_seconds", amount}` verlängert Helfer um 1 bis 4 Sekunden und verlangt ein Kästchen `M`, `F` oder `G` in einem Kletterlevel der Welt (`missing_helper`), `{type: "color_radius", amount}` vergrößert den Farbfleck um 1 bis 3, `{type: "mission_bonus", resource_id, amount}` bringt 1 bis 5 Rohstoffe je Abschluss. Kein Level darf sie voraussetzen. Es zählen nur stehende Gebäude, `needs_road` muss erfüllt sein, und je Art gilt der größte Wert, bei `mission_bonus` je Rohstoff. `power_seconds` verlängert nur Nadelmagnet, Flitzeschuhe und Riesenknopf, Schirm und Laterne halten ohnehin dauerhaft. Zu Beginn eines Laufs nennt ein Hinweis das Gebäude und seine Wirkung, das Ergebnis führt den Bonus mit Gebäudenamen auf.
- Abreißen erstattet alle Bau- und Ausbaukosten. Ausgenommen sind Zentrale, Wahrzeichen und so viele Gebäude je Art, wie `required_path` baut. Spiel und `validate_draft` rechnen nach denselben Regeln. `validate_draft` liefert unter `city` bei `detailed: true` die Übersicht aller Viertel mit Kaufpreis, der Randstücke, der Wahrzeichen mit Bedingung, Kosten, Wirkung und Bildern sowie der beliebig oft baubaren Gebäude. Zwei geprüfte Beispiele, die kleinste und eine vollständige Stadt, liefert `get_schema("base", 2)` unter `mechanic`. [Entscheidung](../../docs/decisions/052-stadtregeln.md).
- `progression.areas` und `.missions` nennen jedes Gebiet und jede Mission der Welt genau einmal mit `requires`. Start ist `true`. Sonst genau ein Schlüssel aus `mission_completed`, `base_level_at_least`, `building_level_at_least`, `blueprint_owned`, `item_owned`, `all` oder `any`. Die Bedingung einer Mission muss ihren Vorgänger in der Kartenreihenfolge enthalten, sonst sperrt die Karte zusätzlich (`map_order_blocks`).
- `required_path` ist der private Nachweis in Spielreihenfolge mit den Schritten `{mission, count}`, `{build, instance, x, y}`, `{upgrade}` (Instanz, die Zentrale heißt `hq`), `{wait_ms}`, `{collect}`, `{repair}` (ID des Dings), `{order, recipe}` (Instanz und Rezept), `{idea}` (Bauplan) und `{restore}` (Gebäude der Ruine). Die Vollprüfung spielt ihn mit den Regeln des Browsers durch: nur garantierte Beträge aus Erst- und Wiederholungspaketen und festen `reward_id`-Schritten, dazu die Fundsachen der Kletterlevel (kleinste Menge aller Fassungen, Fäden bei jedem Lauf, Knöpfe und Fundstücke nur beim ersten), Lager mit Kappung, Produktion mit Restzeit und Gebäudelager, Raster, Belegung und Höchstzahl. In der Stadt kommen offene Viertel, Wasser, Bewohner, Freude und Straßen dazu. Er muss alle Gebiete und Missionen erreichen, die Zentrale voll ausbauen und jedes Ding mit `costs` flicken. Vor jeder Ausgabe braucht der Rohstoff eine zugängliche wiederholbare Quelle (`repeat_reward_ids`, Fäden im Kletterlevel, `production` oder `recipes` eines stehenden Gebäudes). Nur `{idea}` und `{restore}` dürfen einmalige Fundstücke kosten. Blocker nennen Pfad und Abhilfe, zum Beispiel `unreachable_mission`, `prerequisite_cycle`, `missing_condition`, `exceeds_capacity`, `insufficient_funds`, `no_repeatable_source`, `invalid_storage`, `occupied`, `limit`, `locked_step` und `incomplete_path`. Wartezeiten melden die Warnungen `path_wait` und `idle_wait`. [Regeln und Grenzen](../../docs/decisions/041-erreichbarkeit-und-community-vertrag.md).
- **Pflichtweg durch eine Stadt:** Wahrzeichen heißen im Weg wie ihr Gebäude, mit `{build}` lassen sie sich nicht setzen. Land kauft der Weg nie: Nichts, was er braucht, darf in einem Viertel mit `costs` oder auf einem Randstück liegen (`closed_district`). Als Straßen zählen nur `city.roads`, denn was der Spieler legt, ist nicht sicher. Vor einer Werkstatt also genug Häuser bauen und sie an eine Straße der Welt setzen. Gebäude stellen von selbst her: mit `wait_ms` eine Dauer abwarten, dann `{collect}`. `{order, recipe}` wählt nur bei mehreren Rezepten, welches läuft. Eine Ruine muss nicht im Weg stehen, außer etwas anderes hängt an ihr.
  - Blocker: `needs_residents`, `needs_road`, `needs_water`, `closed_district`, `water`, `rock`, `outside`, `missing_recipe`, `storage_full` und `invalid_step`. Der Hinweis nennt Gebäude, Ort und fehlende Menge.
  - Warnungen am Weg: `order_not_ready` (im Gebäude liegt noch nichts) und `scarce_currency` (der Schritt kostet Fundstücke, die nicht für alle Ideen und Ruinen reichen, wer vorher anderes kauft, bleibt stecken).
  - Warnungen an der Welt: `unused_resource`, `idea_unaffordable`, `same_level_art` (zwei Stufen mit demselben Bild), `road_without_city` (`needs_road` ohne `city` wirkt nicht), `unreachable_idea` und `unreachable_district`.
- `progression.transitions` gibt Missionen, die es schon vor der Basis gab, je einen einmaligen Übergang `{episode_id, reward_ids}`. Er ersetzt für bestehende Profile den Erstbonus und muss mindestens dessen Baupläne vergeben. Der Browser bucht ihn beim ersten Besuch mit Basis für jedes Profil, das die Mission vorher abgeschlossen hat, einmal mit der Quittung `[welt, mission, "transition"]`. Spieler erhalten `areas`, `missions` und `transitions`, `required_path` bleibt privat. Eine Altwelt wird mit der Operation `upgrade_world` gehoben, die nur `schema_version`, `base_id`, `progression_id`, `look`, `art_style`, `music_asset_id`, `sounds`, `achievements` und `spoken_everything` setzt ([Beispiel](schemas/v2/migration.json)).

**Alles ist hörbar:** `spoken_everything: true` (optional, nur Schema v2) stellt die ganze Welt auf gesprochene Bedienung um: Jeder sichtbare Text braucht eine Aufnahme der Rolle `voice`, an jeder Aufgabe und jeder Antwortoption sitzt ein Lautsprecher von mindestens 48 × 48 CSS-Pixeln auf einer eigenen Tippfläche, und neue Dialogzeilen und Aufgabenanweisungen spielen nach dem ersten bewussten Start (großer Lautsprecherknopf mit Handzeichen beim Betreten der Welt) einmal automatisch. Ein Szenenwechsel stoppt die alte Stimme. Bestehende Welten lassen das Feld weg und behalten ihr Verhalten.
- Community-Releases brauchen Basis, Fortschritt und bestandenen Nachweis (`missing_base_contract`). Private Welten ohne Basis bleiben erlaubt. Releases, die schon für die Community aktiv waren, bleiben spielbar und per Rückruf aktivierbar.
- Eine Mission kann `objectives` für Abschluss, richtige Antwort, Sammelmenge oder Zeit enthalten. Schritt und Runde beginnen bei 0. `first_clear_reward_ids` und `repeat_reward_ids` verweisen auf eigenständige Objekte der Art `reward` mit `package`. Der Name steht im Paket. Material, Gegenstände, Baupläne, Medaillen, Karten, Bild und gesprochener Ton sind optional. Das Ergebnis zeigt die wirklich eingelagerten Beträge mit Bild und Zahl sowie getrennt, was wegen vollen Lagers verfiel. Die Aufnahme (`feedback_asset_id`) wird bei jedem Sieg abgespielt, auch wenn nichts gebucht wurde; sie passt zum Ausgang (erster Abschluss oder Wiederholung) und nennt deshalb keine Beträge. Zum Ersetzen die Objekt-ID als `object_id` neben `package` angeben. Das bisherige Inline-Ereignis mit `type: "reward"` und `config` bleibt unverändert. Eine Mischform wird abgelehnt.
- `second_trophy_reward_ids` und `third_trophy_reward_ids` nennen Pakete derselben Art. Jedes gibt es einmal, sobald der Bestwert der Mission erstmals zwei bzw. drei Trophäen erreicht oder überspringt; ein Lauf kann beide bringen. Früher Erreichtes wird nicht nachvergütet, die Lagergrenze gilt wie überall. Die Pakete sind Zugabe: `required_path` muss ohne sie aufgehen und `collectible` darf nicht auf ihnen beruhen. Kartenerfolge zählen sie als Quelle. An unbewerteten Missionen lehnt die Prüfung beide Felder ab (`trophy_without_rating`).

## Galaxie und Kapitelauswahl

`galaxy_entry` trägt `id` (die Welt-ID), `title` und `cover`. `cover` ist die freigestellte Weltinsel (Rolle `cover`). Freiwillig: `logo`, ein freigestellter Schriftzug im Querformat (Rolle `cover`), der im Fußfeld der Galaxie und in der Kapitelauswahl den Namen ersetzt, sowie `description`, ein Satz bis 160 Zeichen für das Fußfeld, mit `description_audio_path` als Aufnahme (Rolle `voice`). Die Kapitelauswahl zeigt je Gebiet der Welt eine Hochformatkarte.

Jede Welt wird über Galaxie, Kapitelauswahl und Kapitelpfad betreten ([ADR-057](../../docs/decisions/057-drei-ebenen-galaxie-kapitel-pfad.md)). Fertig ist sie erst mit `cover`, `logo`, `description` samt `description_audio_path`, je Gebiet einem Hochformatbild (`arc_overview.stages[].illustration`) und mindestens drei Hauptmissionen mit Knotenbild, die letzte als `boss`, sowie mindestens einer Truhe (`reward`). Die Prüfung erzwingt diese Vollständigkeit nicht. Bildmaße: [ASSET_REQUIREMENTS.md](ASSET_REQUIREMENTS.md#4-galaxie-kapitelauswahl-und-kapitelpfad).

## Musik und Geräusche

Nur in Schemaversion 2, alles freiwillig. Formate und Erzeugung: [ASSET_REQUIREMENTS.md, Abschnitt 12](ASSET_REQUIREMENTS.md#12-musik-und-geräusche).

**Musik:** `music_asset_id` (Rolle `music`) an Welt, Gebiet, Mission und `base.city`. Die engste Angabe gilt: in einer Mission Mission, sonst ihr Gebiet, sonst die Welt. In Stadt und Atelier `base.city`, sonst die Welt. Auf einer Karte ihr Gebiet, sonst die Welt. Dieselbe Datei läuft über den Bildschirmwechsel hinweg weiter, ein Wechsel blendet 1,5 Sekunden über. Beim Vorlesen wird die Musik leiser.

**Geräusche:** `world.sounds` ordnet Ereignissen Dateien der Rolle `sfx` zu. Die Menge der Ereignisse ist geschlossen:

| Ereignis | Wann | Ohne Datei |
|---|---|---|
| `tap` | Haupt- und Rundknöpfe | still |
| `collect` | Faden, Knopf oder Fundstück im Klettern, Abholen in der Stadt | kurzer Ton |
| `jump`, `land` | Sprung und Landung im Klettern | still |
| `gate_right`, `gate_wrong` | Antwort an einem Tor im Klettern | kurzer Ton |
| `repair` | ein Ding ist im Atelier geflickt | still |
| `build` | Gebäude gebaut, Straßen gelegt | still |
| `upgrade` | Gebäude ausgebaut, Ruine aufgebaut | still |
| `order_ready` | in einem leeren Gebäudelager liegt die erste Ware, während die Stadt offen ist | still |
| `mission_done` | Mission geschafft | kurzer Ton |

```json
"music_asset_id": "0123456789abcdef0123456789abcdef.mp3",
"sounds": { "collect": "1123456789abcdef0123456789abcdef.mp3", "repair": "2123456789abcdef0123456789abcdef.mp3" }
```

Eine bestehende Welt bekommt beides mit `{"op": "upgrade_world", "definition": {"music_asset_id": …, "sounds": {…}}}`. `sounds` wird dabei als Ganzes ersetzt, also alle gewünschten Ereignisse nennen. Gebiete und Missionen ändern sich wie gewohnt über ihr eigenes Feld.

## Sterne, Sammelziel, Feier und Entdeckung

Nur in Schemaversion 2, alles an der Mission und freiwillig. Ein vollständiges Beispiel mit beiden Sternmodi liefert `get_schema("mission", 2)` unter `mechanic.examples.rewards`.

| Feld der Mission | Bedeutung | Vorgabe |
|---|---|---|
| `star_mode` | `tasks`: Sterne aus den Aufgaben im ersten Versuch. `finds`: ein Stern für die Tür und je einer für zwei Knöpfe | `tasks` |
| `optional` | Freiwillige Mission. Die Karte zählt ihre Sterne getrennt vom Hauptweg, und keine spätere Mission wartet auf sie | `false` |
| `collectible` | Das Sammelstück dieser Mission, genau eines von `card_id`, `medal_id` und `achievement_key`. Leiste und Sammlung nennen es, solange es fehlt | keins |
| `celebration` | Folgen für `area`, `first`, `record`, `repeat` und `base` | keine Feier |
| `discovery` | Ein Motiv als Abzweig am Kapitelpfad, das nach dem Abschluss eine kleine Szene öffnet | keine |

**Sternmodus.** Mit `tasks` zählen alle Tore eines Kletterlevels zusammen als eine Aufgabe. Eine Mission ohne gewertete Aufgabe zeigt keine Sterne. `finds` verlangt genau einen gewerteten Kletterabschnitt mit genau zwei Knöpfen, in jeder Fassung an denselben Stellen. Weitere Kletterabschnitte ohne Knöpfe oder einmalige Fundstücke sind erlaubt (`invalid_star_mode`, bei unerreichbaren Knöpfen `unreachable_find`). Bei Physikprofil Version 2 bleibt die statische Prüfung sicherer Start- und Haltepunkte sowie gewerteter Knöpfe verbindlich. Eine geometrisch mögliche Verbindung über tatsächlich deklarierte Kollisionskörper/Träger wird als `physical_route_manual` gemeldet; sie ist keine Simulation. Rätsel, Torzustände und sichere Rückkehr müssen praktisch im Spiel abgenommen werden. Knöpfe zählen über mehrere geschaffte Läufe zusammen, auch wenn das Lager voll ist. Tore ändern dort nur die Statistik. Der Bestwert sinkt nie.

**Sammelziel.** Karte oder Medaille muss diese Mission sicher vergeben, über ein Paket oder einen festen `reward`-Schritt. Auswahl und Bindung zählen nicht (`unreachable_collectible`). Ein Erfolg muss sich in dieser Mission entscheiden können.

**Folgen** sind eigene Objekte der Art `animation`, mehrere Missionen dürfen dieselbe nennen:

```json
{
  "name": "Lotse jubelt",
  "frames": [
    { "sprite_asset_id": "punkt.png", "duration_ms": 180 },
    { "sprite_asset_id": "haus.png", "duration_ms": 300 }
  ],
  "still_asset_id": "haus.png",
  "sound_asset_id": "tusch.mp3",
  "description": "Der Lotse wirft seine Mütze in die Luft und fängt sie wieder auf."
}
```

1 bis 24 Bilder zu je 80 bis 3000 ms, zusammen höchstens 10 Sekunden (`animation_too_long`). Bilder und Schlussbild haben die Rolle `sprite`, das Geräusch die Rolle `sfx`. `description` erzählt die Szene in einem Satz, `description_audio_path` ist die Aufnahme dazu (Rolle `voice`). Die Folge läuft einmal und bleibt auf dem Schlussbild stehen. Bei reduzierter Bewegung steht es sofort. Fehlende Bilder fallen aus, ohne ein einziges Bild entfällt die Fläche.

**Feier.** Je Abschluss läuft genau eine Folge neben der ersten Auszeichnung oder dem Ergebnis. Gewählt wird in dieser Reihenfolge: Gebiet abgeschlossen (`area`), erster Abschluss (`first`), neuer Bestwert (`record`), Wiederholung (`repeat`). Fehlt `area`, gilt `first`, fehlt auch die, gilt `base`. Fehlen `record` oder `repeat`, gilt ebenfalls `base`. „Weiter“ geht sofort, die Folge bucht nichts. Bringt sie ein Geräusch mit, entfällt `mission_done`. Dazu fällt einmal je Ergebnis kurz Konfetti, bei reduzierter Bewegung nicht; die gesprochene Rückmeldung setzt nach dem Jubel ein, das Geräusch bleibt deshalb unter zwei Sekunden. Die `description` der Feier wird nicht eigens vorgelesen.

**Entdeckung.** `tile_id`, `x` und `y` stehen in Prozent der Gebietskarte der Mission und wirken nicht auf die Anzeige, dazu `name` (wird vorgelesen), `illustration` als Motiv und `animation_id`. Die Vollprüfung warnt mit `discovery_overlap`, wenn das Motiv näher als 8 Prozent an einer Ortsmarke oder einem anderen Motiv liegt. Es erscheint erst nach dem Abschluss, ist beliebig oft ansehbar und ändert den Spielstand nicht.

**Reihenfolge und Pflichtweg.** Eine freiwillige Mission wartet auf die letzte Hauptmission vor ihr in der Kartenreihenfolge. `required_path` muss auch die freiwilligen Missionen spielen, sonst meldet die Vollprüfung `incomplete_path`.

## Datenpools und dynamische Felder

Nur in Version 2. Ein `data_pool` sammelt Elemente einer Welt, aus denen Missionen wählen. Mehrere Missionen nennen denselben Pool, eine Kopie ist unnötig. Er ist unabhängig von [`pool` und `generated`](#pool-und-generated--variation-innerhalb-einer-lernstufe), die weiterhin fertige Fassungen einer einzelnen Aufgabe variieren.

```json
{
  "id": "signale",
  "name": "Signale der Station",
  "entries": [
    { "id": "nord", "value": "Nord", "label": "Norden", "tags": ["richtung"], "weight": 2, "learning_objective": "he_gs1_su_orientierung", "metadata": { "grad": 0 } },
    { "id": "stern", "value": { "farbe": "gold", "bild": { "$asset": { "role": "answer", "id": "punkt.png" } } } }
  ]
}
```

| Feld | Regel |
|---|---|
| `name` | Arbeitsname für Autoren, wird Spielern nicht ausgeliefert |
| `entries[].id` | Pflicht, eindeutig im Pool und über Versionen stabil |
| `entries[].value` | Pflicht, beliebiger JSON-Wert einschließlich `null` |
| `entries[].label` | Anzeigetext, falls er vom Wert abweicht |
| `entries[].tags` | Merkmale für die Auswahl, je Element einmal |
| `entries[].weight` | Größer als 0, höchstens 1000000, Standard 1 |
| `entries[].image_asset_id`, `audio_asset_id` | Asset-IDs der Rollen `answer` und `voice` |
| `entries[].metadata` | Objekt mit weiteren Angaben, mindestens ein Feld |
| `entries[].stage` | Optional für Lernziele, 1 leicht, 2 mittel (Vorgabe), 3 schwer. Fehlende Plätze werden mit nahegelegenen Stufen besetzt. |
| `entries[].help_text`, `entries[].help_audio_path` | Optionaler Hinweis und Aufnahme (Medienrolle `voice`). Die Frageleiste zeigt die Hilfe auf Zielstufe 1 sofort, sonst nach dem ersten Fehlversuch. |
| `entries[].help_kind` | Optional `orientation` für reine Bedienerklärung (kein fachlicher Hinweis), `hint` für fachliche Hilfestellung. Nur mit `help_text`. Echte Hilfen werden separat protokolliert und zählen nicht als unabhängige Antwort. Stelle auch auf Stufe 1 Aufgaben ohne fachlichen Hinweis bereit, damit ein Aufstieg möglich bleibt. |
| `entries[].learning_objective` | Optional. Eine [Lernziel-ID](#501-learning_objectives--was-die-aufgabe-unterrichtet) aus dem Katalog. Der Server schreibt sie ins Lernprotokoll jeder Aufgabe, die aus diesem Element gezogen wird |
| `entries[].check` | Rechenprüfung mit `expression` und entweder `answer_field` oder dem Paar `options_field` und `index_field`. Bei persönlichen Aufgaben mit Rechenlernziel ist die Prüfung Pflicht. |

**Verweise in `value` und `metadata`** haben genau eine Form: `{"$content": {"kind": "card", "id": "kompass"}}` oder `{"$asset": {"role": "sprite", "id": "…"}}`. Alles andere ist ein gewöhnlicher Wert, auch unter einem Schlüssel wie `card_id` oder `image`. Erlaubte Arten sind `area`, `mission`, `card`, `resource`, `item`, `medal`, `blueprint`, `building` und `reward`, erlaubte Rollen `answer`, `sprite`, `illustration`, `background`, `prop`, `achievement` und `voice`. Bei Neuanlage darf `id` in `$content` ein Alias sein.

**Grenzen:** 1 bis 500 Elemente und 128 KiB je Pool, acht Ebenen je Wert, Zahlen im Bereich ±9007199254740991. Leere Listen und Objekte weglassen. Schlüssel bestehen aus Buchstaben, Ziffern und Unterstrich und beginnen nicht mit einer Ziffer. `__proto__`, `constructor` und `prototype` sind gesperrt, ebenso wie überall im Entwurf `path`, `file_path` und `owner_id`.

**Rechenprüfung.** Die Pfade beginnen am Eintrag. `{"expression":"7 + 5","answer_field":"value.loesung"}` prüft eine Zahl, Text mit genau einer Zahl oder eine Liste solcher gleichwertigen Antworten. Bei Einzelwahl prüft `{"expression":"7 + 5","options_field":"value.antworten","index_field":"value.index"}` die Beschriftung der richtigen Option, gezählt ab null. Die Felder müssen zu den Bindungen der Mission passen. Für eine gebundene Mehrfachauswahl mit `correct_indices` gibt es keinen einzelnen Lösungswert. Dafür ein passendes Lernziel ohne Rechenpflicht wählen und die richtigen Optionen gemeinsam prüfen. Ausdrücke haben höchstens 100 Zeichen. Ganze Zahlen, Klammern und `+ - * /` sind erlaubt, ebenso `− · × ÷ :`. Divisionen müssen ohne Rest aufgehen. Falsche Ergebnisse sperren auch die Vollprüfung der Standardaufgaben.

**Persönliche Aufgaben.** Mit `get_guide` den Leitfaden `lernaufgaben` lesen. `get_task_sets` zeigt zu Profil und Welt die anpassbaren Pools. Mit `pool_id` liefert es Standardaufgaben, Ziehungen mit Filtern und Datentyp, die aktive Fassung und frühere Versionen. `save_task_set` erhält die vollständigen `entries`, eine Notiz, eine bis 50 Profilnummern und einen eindeutigen `idempotency_key`. Zuerst mit `dry_run: true` prüfen. Bei `unverified` die Lösung selbst prüfen, bei `numbers_missing` den Fragetext mit dem Ausdruck abgleichen. Verweise auf `$content` sind ausgeschlossen. Medien brauchen die passende Rolle und müssen im Release oder als freigegebenes Weltmedium vorliegen. Nur beim Speichern persönlicher Sätze darf an einer Medien-ID auch `job:<job_id>` eines eigenen Weltauftrags stehen. Ein wartender Satz lässt die bisherige Auswahl bestehen. Nach Abschluss aller Aufträge wird die neueste passende Version aktiv. `activate_task_set` mit `set_id: null` stellt die Standardaufgaben wieder her. Bei `incompatible` gelten für dieses Release die Standardaufgaben.

**In der Mission** nennt `data_pool_ids` ein bis zehn Pools, jeden einmal.

**Ausgaben eines Schritts** stehen neben `type` und `config`: `"outputs": [{"scope": "round", "name": "teile", "type": {"type": "list", "min_items": 2, "items": {"type": "number"}}}]`. `round` gilt bis zum Ende der Runde, `mission` bis zum Ende des Laufs. Typen sind `text`, `number`, `boolean`, `content` mit `kind`, `asset` mit `role`, `list` mit `items` und optional `min_items` sowie `object` mit `fields`. `nullable: true` erlaubt `null`. Pro Schritt genau eine Ausgabe für `generate` und `compose`, höchstens eine für die sechs unten genannten Interaktionen. Der Lauf hält maximal 32 KiB Kontext.

**Dynamischer Text** steht ausdrücklich in `{"$bind": "Dein Ergebnis ist ${round.summe}."}`. Ein normaler String bleibt immer wörtlich, auch mit `${…}` oder `{zahl}`. Zulässig ist `$bind` in `text` und `text_simple` einer Dialogzeile innerhalb einer Mission. Bei dynamischem Lang- oder Kurztext keine feste `audio_path` bzw. `question_audio_path` angeben. Die Computerstimme liest den aufgelösten Text, sofern keine [gebundene Aufnahme](#aufgaben-aus-dem-pool--frage-aufnahme-bild) eingesetzt ist.

### Aufgaben aus dem Pool — Frage, Aufnahme, Bild

Alle bewerteten Typen nehmen Aufgaben aus einem Pool. Bindbar ist überall `question`, `question_simple`, `question_audio_path`, `feedback_correct_audio_path` und `feedback_wrong_audio_path` (im Kletterlevel je Tor `gates[].question_audio_path`), außerdem bei `multiple_choice` die `options[].audio_path`, bei `word_match` die `pairs[].audio_path` und bei `sorting` die `categories[].audio_path` und `items[].audio_path`. Die Aufnahme liegt im Pool als `{"$asset": {"role": "voice", "id": "…"}}`; jedes ziehbare Element braucht dann eine, sonst lehnt die Prüfung den Entwurf ab. Eine feste Aufnahme neben einer gebundenen Frage oder einem gebundenen Text wird abgelehnt (`dynamic_audio`). Dialogzeilen behalten feste Aufnahmen.

| `type` | zusätzlich bindbar |
|---|---|
| `number_line` | `min`, `max`, `target`, `step`, `label_every` (Zahlen) |
| `image_search` | `image` (Rolle `background`), `targets` (ganze Liste mit `label`, `x`, `y`, `radius`), `find_all` (Wahrheitswert), `find_count` (Zahl) |

`number_line` und `image_search` stehen dafür in Version 2 auch inline in der Mission. Nach dem Einsetzen gelten die Regeln aus 5.5 und 5.8 für jedes ziehbare Element.

```json
[
  {"type": "generate", "config": {"mode": "shuffle", "count": 1, "sources": [{"pool": "strahl"}]},
   "outputs": [{"scope": "round", "name": "a", "type": {"type": "list", "min_items": 1, "items": {"type": "object", "fields": {"frage": {"type": "text"}, "ton": {"type": "asset", "role": "voice"}, "ziel": {"type": "number"}}}}}]},
  {"type": "number_line", "config": {"question": {"$bind": "${round.a.0.frage}"}, "question_audio_path": {"$bind": "${round.a.0.ton}"}, "min": 0, "max": 10, "target": {"$bind": "${round.a.0.ziel}"}}}
]
```

**Auswahl und Kombination in Version 2.** Das zweite Missionsbeispiel in [content.schema.json](schemas/v2/content.schema.json) zeigt alle sieben Operationen und alle sechs Interaktionen mit dem Pool `signale`. Beide Rechenschritte laufen unsichtbar und zählen nie als Aufgabe.

- `generate` liefert immer eine Liste. Beispiel für `config` mit zwei Winkeln aus zwei unterschiedlichen Einträgen desselben Pools
  ```json
  {"mode":"weighted_random","count":2,"field":"metadata.grad","sources":[{"pool":"signale","tags":["richtung"],"all":[{"key":"grad","op":"ge","value":0}]},{"pool":"signale","ids":["nord"]}]}
  ```
- Eine Quelle für alle Plätze oder eine pro Platz. `count` von 1 bis 500. `pool` muss in `data_pool_ids` stehen. `field` ist ein Punktpfad am Eintrag, Standard `value`. Alle verlangten `tags` und eine der `ids` müssen passen, sofern angegeben. Treffer in `exclude_tags` oder `exclude_ids` schließen immer aus. `all` verlangt alle, `any` mindestens eine Metadatenregel. Beide Gruppen gemeinsam erfüllen, leere weglassen. `eq/ne` vergleichen typgleich, `lt/le/gt/ge` nur Zahlen. Fehlende Felder passen nie.
- `random` zieht gleichverteilt, `weighted_random` nach endlichen positiven Gewichten (Standard 1), `sequential` in Poolreihenfolge und `shuffle` aus einer gespeicherten Mischung bis zur Erschöpfung. `replacement` erlaubt wiederholte IDs je Pool innerhalb einer Ziehung, `avoid_previous` sperrt den direkten Vorgänger derselben Quelle auch über Ziehungen hinweg. Beide standardmäßig aus. Je Generator teilen sich Quellen mit identischer Treffermenge im selben Pool den Zustand. Kein zulässiger Rest führt zum Fehler. In diesem Fall Filter lockern, Menge vergrößern oder Anzahl verringern.
- `compose.inputs` ist eine nicht leere Liste von Einzelwerten oder eine Bindung auf eine Liste. Optional wählt `field` einen Pfad je Wert. `concatenate` verbindet ohne, `join` mit `separator`. `sum` und `product` rechnen nur mit endlichen Zahlen. `template` verwendet eine einzelne Textvorlage mit Bindung, `group` liefert die Werte als Liste. `lookup` vergleicht Schlüssel typgenau in Reihenfolge (`ordered`) oder einschließlich aller Häufigkeiten (`multiset`). Doppelte Schlüssel und fehlende Treffer ohne `default` sind Fehler.
  ```json
  {"operation":"lookup","order":"multiset","inputs":{"$bind":"${round.orte}"},"cases":[{"keys":["Nord","Ost"],"value":"Nordost"}],"default":"andere Richtung"}
  ```
- `multiple_choice`, `text_input`, `sorting`, `word_match` und `memory` unterstützen inline oder nach Variantenwahl die Felder `question`, `question_simple` und ihre jeweiligen Listen `options`, `accepted_answers`, `categories`, `items`, `pairs` als Ganzes oder Bindungen an den Einzelfeldern. `correct_index` zählt ab 0 in der Reihenfolge von `options`, das Spiel mischt die Anzeige je Lauf. Zahlen in Antworten werden als Text mit Dezimalkomma formatiert. Dynamische Bilder brauchen einen Medienverweis der Rolle `answer`, `reward.card_id` einen Inhaltsverweis der Art `card`.
- Nur benötigte Ergebnisfelder als `object` deklarieren. `dialog` und `reward` bestätigen ausschließlich `completed`. Die vier Aufgaben liefern zusätzlich `correct` (erster Versuch), `score` (1 oder 0), `attempts` (Fehlerzahl plus eins) und `answer` (erster Index, erste Texteingabe, Liste platzierter IDs oder Liste zugeordneter Paarindizes). Ohne Deklaration bleibt keine Antwort im Kontext.

- Ein Pfad beginnt mit `round` oder `mission`, danach folgen Name, Felder und Listenplätze ab 0, etwa `${round.teile.0}`. Rechnen oder Bedingungen sind nicht möglich.
- Allein stehend behält der Wert seinen Typ und muss zum Feld passen. Eingebettet sind Text, Zahl und Wahrheitswert erlaubt. Zahlen erscheinen mit Dezimalkomma, Wahrheitswerte als „ja“ und „nein“.
- Ein Listenplatz ist nur lesbar, wenn `min_items` ihn garantiert. Ein Wert mit `nullable` ist im Text nicht erlaubt.
- Eingesetzter Text wird nicht noch einmal ausgewertet.

| Code der Vollprüfung | Abhilfe |
|---|---|
| `invalid_reference` | Schreibweise `${round.name}` oder `${mission.name}` verwenden |
| `undefined_value` | Ausgabe in einem früheren Schritt deklarieren oder Pfad korrigieren |
| `premature_read` | Schreibenden Schritt vor den lesenden stellen |
| `type_mismatch` | Typ der Ausgabe oder das Zielfeld ändern |
| `index_out_of_bounds` | `min_items` erhöhen oder kleineren Listenplatz lesen |
| `duplicate_output` | Je Bereich jeden Namen nur einmal schreiben |
| `unsupported_output`, `unsupported_binding` | Eventtyp oder Feld kann noch nicht dynamisch sein |
| `missing_data_pool`, `missing_reference` | Pool oder Element-ID aus dieser Welt einsetzen |
| `impossible_draw` | Anzahl senken, Filter lockern, Elemente ergänzen oder `replacement` erlauben |
| `no_match` | Fehlenden Schlüssel in `cases` ergänzen oder `default` setzen |
| `duplicate` | Schlüssel in `cases` nur einmal nennen, bei `multiset` zählt die Reihenfolge nicht |
| `ambiguous_answer` | Die richtige Antwort steht mehrfach zur Wahl. Ziehungen trennen oder Werte im Pool unterscheiden |
| `invalid_number` | Ergebnis liegt außerhalb des genau darstellbaren Bereichs. Kleinere Werte verwenden |
| `context_limit` | Weniger oder kleinere Werte in den Lauf schreiben |
| `missing_card` | Karte in `cards` anlegen oder im Pool ersetzen |
| `missing_step`, `unreachable_goal` | Ziel an einen vorhandenen, bewerteten Schritt und eine gespielte Runde binden |
| `limited_coverage` (Hinweis) | Zu viele Kombinationen für eine vollständige Rechnung, geprüft wurde eine Stichprobe. Pools verkleinern oder Filter enger setzen |

**Durchrechnung.** Die Vollprüfung spielt jede Mission mit deklarierten Ausgaben durch: alle möglichen Ziehungen, je Aufgabe einen richtigen und einen falschen Verlauf, alle Lernstufen samt Fassungen und alle Rundenwechsel. Eingesetzte Werte müssen dieselben Regeln erfüllen wie feste. Ein Fehler nennt das Feld in der Definition und im Hinweis die Runde und die Ziehung, bei der er auftritt. Jedes Element, das eine Quelle zulässt, braucht das verlangte `field` im deklarierten Typ, auch wenn die Reihenfolge es selten erreicht.

Entscheidung und Vertrauensgrenze stehen in [ADR-038](../../docs/decisions/038-datenpools-und-dynamische-felder.md), Durchrechnung und Vergabe in [ADR-039](../../docs/decisions/039-durchrechnung-und-vergabestellen.md).

## Allgemeine Medienregeln

Medienfelder verweisen auf eine weltgebundene Asset-ID. Die Dateimuster in Version 1 umfassen auch SVG und GLB. Welche Rollen das jeweilige Format nutzen dürfen, prüft die Medienregistrierung. [Upload, Pflichtfelder und Grenzen](ASSET_REQUIREMENTS.md#medien-für-einen-offenen-entwurf).

Das aktuelle maschinenlesbare Format steht unter [Versionierte Content-Schemata](schemas/README.md). Über MCP liefert `get_schema(type, version)` das passende Schema mit auflösbaren Beispielen und Referenzregeln. Die Abschnitte hier erklären die Felder und die Umsetzung im Spiel. Serverseitig sind Medienreferenzen geprüfte Asset-IDs. [Autorenablauf](README.md#eine-welt-auf-questoriainfo-bauen)

Verbindliche Struktur für alle Content-Dateien. Jede Abweichung ist ein Bug,
keine Variante. Ein LLM, das Content generiert, MUSS diese Schemas exakt
einhalten — keine zusätzlichen Felder, keine fehlenden Pflichtfelder, keine
umbenannten Keys.

🟡 = offener Hinweis/Design-Notiz, kein Verifikationsstatus. Das Schema selbst
ist seit Meilenstein 3 gegen die laufende Engine verifiziert (Testwelt spielte
alle fünf Eventtypen durch, die Testwelt ist seit 19.08.2026 entfernt) — die
Verifikation hält seither auch an echtem Content (`pokemon`, bis 23.08.2026 `pokemon_lesen`).

**Das Grundprinzip:** Eine Episode ist eine **Eventliste**, sonst nichts. Dialog,
Rätsel, Erkundung, Kampf und Belohnung sind gleichrangige Events derselben
Erzählung — es gibt genau einen Ablaufmechanismus
([ADR-004](../../docs/decisions/004-event-engine.md)).

Das visuelle Zielbild zu diesen Daten steht in [docs/design/](../../docs/design/) —
der Prototyp dort nutzt eine flachere Beispielstruktur, verbindlich ist diese Datei.

---

## Gebäudevorschau mit `generator_preset`

Ein Preset ist ein eigenständiges Entwurfsobjekt. `id` vergibt der Server beim Anlegen. `generator_id` ist `building_modular_v1`, `generator_version` die Zahl 1. Das [Parameterschema mit Beispiel](schemas/v1/generators/building_modular_v1.json) definiert alle Pflichtfelder von `params`. Die Beispiel-IDs durch echte eigene Textur-IDs ersetzen.

| Feld | Zulässige Werte |
|---|---|
| `floors`, `bays_x`, `bays_z` | 1–6 Geschosse, 1–4 Felder in X, 1–3 in Z, jeweils ganzzahlig |
| `bay_width_m`, `floor_height_m` | 2–5 m pro Feld, 2,5–4 m pro Geschoss |
| `roof`, `window_style` | `flat` oder `gable`, dazu `none`, `square` oder `arched` |
| `materials` | `wall`, `roof`, `trim` als Asset-IDs für Wand, Dach und Rahmen, jeweils `ready` mit Rolle `texture` |

Das Budget schätzt konservativ 64 Dreiecke plus je Fassadenfeld und Etage 0, 64 oder 640 für keine, eckige oder gewölbte Fenster. Über 50.000 lehnt der Server den Auftrag vor dem Einreihen ab. Geometrie, Kollisionsbox und Anker verwenden Meter mit Y nach oben. Der Ursprung liegt mittig am Boden. Das Modell dient der isolierten Vorschau und ist kein Missionsevent.

## Dateien pro Welt — Überblick

| Datei | Inhalt |
|---|---|
| `assets/main_hub.json` | Alle installierten Welten + Planetenkarte |
| `/data/themes/<theme_id>/world_config.json` | Lernstufen, Etappenkarte, Ortskarten mit Nodes |
| `/data/themes/<theme_id>/cards.json` | Kartenformat + alle Sammelkarten der Welt |
| `/data/themes/<theme_id>/episodes/<episode_id>.json` | Eine Episode als Eventliste |
| `/data/themes/<theme_id>/events/<event_id>.json` | Ausgelagerte Event-Konfiguration mit einer Variante pro Lernstufe |

---

## 1. `main_hub.json`

Liegt unter `data/main_hub.json` (nicht in `data/themes/` — die Welten-Ordner
sind die Google-Drive-Junction, diese Datei bleibt regulär im Git-Repo). Genau
eine Datei, listet alle installierten Welten und beschreibt die Planetenkarte,
auf der sie angeordnet sind.

```json
{
  "hub_map": {
    "tiles": [
      {
        "id": "string — eindeutig innerhalb der Karte",
        "row": "integer ≥ 0 — Kachel-Zeile im offenen Koordinatensystem",
        "col": "integer ≥ 0 — Kachel-Spalte",
        "background": "string — Dateiname, ausgeliefert unter /content/hub/<datei>, quadratisch, exakt 1024×1024"
      }
    ],
    "routes": [["string — theme id", "string — theme id"]]
  },
  "installed_themes": [
    {
      "id": "string — eindeutig, snake_case, identisch zu theme_id in world_config.json",
      "title": "string — Anzeigename",
      "cover": "string — Dateiname, liegt direkt im Welt-Ordner (nicht unter cover/)",
      "tile_id": "string — welche hub_map.tiles[].id diesen Weltknoten trägt",
      "x": "number 0–100 — horizontale Position innerhalb der Kachel, in % der Kachelbreite",
      "y": "number 0–100 — vertikale Position, in % der Kachelhöhe",
      "size": "number 0–100 — Durchmesser des Weltknotens, in % der Kartenbreite"
    }
  ]
}
```

**Adressierung (Kontrakt ab Meilenstein 2):** Die Content-Schnittstelle liest
diese Datei über die Welt-ID, nicht über einen Dateipfad — deshalb kein
`config_path` mehr. Bilder werden getrennt vom Webserver ausgeliefert:
`cover` über `GET /content/themes/<id>/<cover>`, jede `hub_map.tiles[].background`
über `GET /content/hub/<datei>`. Das Frontend baut diese Adressen ausschließlich
über `ContentService` (`themeAssetUrl`, `hubAssetUrl`) zusammen.

`routes` zeichnet gestrichelte Verbindungslinien zwischen zwei Welten. Beide
Enden müssen `installed_themes[].id` sein. Leeres Array = keine Linien.

**Kacheln statt einem Kartenbild (ab Plan „Vollbild-Karten mit Pan/Zoom",
20.08.2026):** Eine Karte besteht aus einzelnen 1024×1024-Kacheln in einem
offenen Koordinatensystem (`row`/`col`, keine Obergrenze) statt aus einem
einzigen Hintergrundbild — neue Kacheln kommen einfach mit neuen `row`/`col`-
Werten dazu, ohne bestehende Kacheln neu zuzuschneiden. Punkte referenzieren
über `tile_id`, welche Kachel sie trägt; `x`/`y` sind Prozent **dieser Kachel**,
nicht mehr der ganzen Karte.

**Warum Prozent und keine Pixel:** Kacheln werden je nach Gerät unterschiedlich
groß dargestellt. Prozentwerte beziehen sich auf die Kachel selbst — ein Knoten
sitzt damit auf jedem Bildschirm auf demselben Punkt der Illustration. Das gilt
auch für `size`: eine Pixelgröße würde auf dem Handy im Verhältnis zur Karte
riesig wirken und Knoten überlappen lassen.

---

## 2. `world_config.json`

Liegt unter `/data/themes/<theme_id>/world_config.json`. Eine Datei pro Welt.
Enthält die Lernstufen und zwei Ebenen: die Übersicht `arc_overview` (Kapitelauswahl, eine Etappe je Story-Arc) und je Arc eine Karte in `maps[]` mit den Nodes (Kapitelpfad). Die Lage auf dem Bildschirm berechnet das Spiel: `x`, `y`, `size`, `aspect`, `shape` und `routes` sind ohne Wirkung, die Pflichtfelder darunter bleiben Pflicht.

```json
{
  "theme_id": "string — identisch zur id in main_hub.json",
  "title": "string — Anzeigename der Welt",
  "subject": "string — Lernfach, z. B. Sachkunde",
  "art_style": "string — PFLICHT, englischer Satz. Der verbindliche Bildstil der Welt, wird in JEDEN Bild-Prompt wörtlich übernommen",
  "spoken_everything": "boolean — OPTIONAL, nur schema_version 2. Alles ist hörbar: jeder sichtbare Text braucht eine Aufnahme (missing_voice), Lautsprecher an jedem Text, automatische Wiedergabe nach dem ersten bewussten Start. Bestehende Welten lassen das Feld weg",

  "difficulty_levels": [
    {
      "id": "string — snake_case, z. B. matrose",
      "label": "string — Anzeigename, z. B. Matrose (Leicht)",
      "description": "string — OPTIONAL, ein Satz für die Stufenkarte, z. B. Leicht — kurze Aufgaben, viele Hinweise.",
      "image": "string — OPTIONAL, Dateiname unter levels/, z. B. stufe_matrose.png",
      "image_label": "string — PFLICHT, sobald image steht: Beschreibung des Bildes für die Sprachausgabe und als Ersatztext, wenn die Datei fehlt"
    }
  ],

  "arc_overview": {
    "title": "string — Überschrift der Etappenkarte, z. B. Die Reise der Windmühlen-Crew",
    "tiles": [
      { "id": "string — eindeutig", "row": "integer ≥ 0", "col": "integer ≥ 0", "background": "string — Dateiname unter maps/, 1024×1024" }
    ],
    "stages": [
      {
        "map_id": "string — muss eine maps[].id sein",
        "name": "string — Anzeigename der Etappe",
        "tile_id": "string — welche arc_overview.tiles[].id diese Etappe trägt",
        "x": "number 0–100 — % der Kachelbreite",
        "y": "number 0–100 — % der Kachelhöhe",
        "size": "number 0–100 — Breite der Etappeninsel in % der Kachelbreite, 7 ist ein guter Wert. Die Oberfläche deckelt sie bei 72 Pixeln, solange man nicht hineinzoomt, damit die Karte sichtbar bleibt",
        "aspect": "number — Höhe/Breite der Insel, z. B. 0.72",
        "shape": "string — CSS border-radius-Wert für die Inselform, z. B. 46% 56% 40% 60%",
        "illustration": "string — Dateiname unter maps/, z. B. ep_02.webp"
      }
    ],
    "routes": [["string — map_id", "string — map_id"]]
  },

  "maps": [
    {
      "id": "string — snake_case",
      "name": "string — Anzeigename",
      "tiles": [
        { "id": "string — eindeutig innerhalb der Map", "row": "integer ≥ 0", "col": "integer ≥ 0", "background": "string — Dateiname unter maps/, 1024×1024" }
      ],
      "nodes": [
        {
          "id": "string — eindeutig innerhalb der Map",
          "name": "string — Anzeigename am Kartenpunkt",
          "tile_id": "string — welche maps[].tiles[].id dieser Knoten trägt",
          "x": "number 0–100 — % der Kachelbreite",
          "y": "number 0–100 — % der Kachelhöhe",
          "illustration": "string — Dateiname unter maps/, echtes PNG-Sprite statt eines reinen Punkts, 512×512 mit Alpha",
          "illustration_label": "string — PFLICHT: Vorlesetext und Ersatztext, wenn die Datei fehlt",
          "node_icon_asset_id": "string — OPTIONAL, nur schema_version 2: eigenes Knotenbild im Kapitelpfad (Rolle illustration) für level, boss und reward; ohne Angabe zeigt der Knoten illustration. Ein reward-Knoten mit genau einem reward-Event öffnet sich als Truhe direkt auf der Karte, sein Knotenbild steht dort auch im Truhen-Fenster (freigestellt wählen)",
          "kind": "string — OPTIONAL, nur schema_version 2: level (Vorgabe) | special | boss | reward, Regeln unten",
          "episode_ref": "string — OPTIONAL, episode_id, die dieser Punkt startet",
          "hint_text": "string — PFLICHT, sobald episode_ref fehlt: Text für einen reinen Hinweis-Knoten ohne Lerninhalt"
        }
      ],
      "routes": [["string — node id", "string — node id"]]
    }
  ],

  "achievements": [
    {
      "key": "string — snake_case, eindeutig innerhalb der Welt",
      "title": "string — Anzeigename",
      "description": "string — ein Satz, was geschafft wurde",
      "icon": "string — Dateiname unter achievements/, 128×128 px PNG mit Transparenz",
      "condition": "AchievementCondition — siehe Tabelle unten"
    }
  ]
}
```

### `difficulty_levels[]` — die Lernstufen und ihre Bilder

Die Stufenauswahl zeigt je Stufe eine farbige Karte mit Namen, Punkten
(ein, zwei, drei — nach der **Reihenfolge im Array**) und, wenn vorhanden,
`description` und Bild.

- **`description` und `image` sind optional.** Eine Welt ohne beides zeigt
  weiterhin vollständige Karten, nur schmucklos — das ist ein gültiger Zustand,
  kein Notbehelf ([ADR-018](../../docs/decisions/018-lernstufen-bilder-im-content.md)).
- **`image_label` ist Pflicht, sobald `image` steht.** Es wird vorgelesen und
  steht in der Bildfläche, wenn die Datei fehlt.
- **Die Reihenfolge im Array ist die Schwierigkeit.** Die Engine leitet Punkte
  und Farbstufe aus der Position ab, nie aus der `id` — leicht steht vorn.
- Bilder liegen unter `levels/` der Welt, 512 × 768 PNG mit Alpha
  (`ASSET_REQUIREMENTS.md`, Abschnitt 9).

### `art_style` — der Bildstil der Welt

Eine bestehende Welt ändert ihn im Entwurf mit `{"op": "upgrade_world", "definition": {"art_style": "…"}}`. Bildaufträge, die danach angelegt werden, übernehmen den neuen Satz. Schon angelegte Aufträge behalten den alten, fertige Bilder und veröffentlichte Releases bleiben unverändert.

**Pflichtfeld, und zwar bevor das erste Bild erzeugt wird.** Eine Welt braucht zwischen 30 und 60 Bilddateien. Ohne einen festgeschriebenen Stilsatz entstehen ebenso viele verschiedene Handschriften — und das fällt erst auf, wenn schon vierzig Dateien da sind und das Neuerzeugen richtig weh tut.

Der Satz wird **wörtlich in jeden Bild-Prompt kopiert**, an die Stelle, an der die Vorlagen in `image-prompts/` den Platzhalter `{ART_STYLE}` führen. Nicht umformulieren, nicht kürzen, nicht „sinngemäß" — dieselbe Zeichenfolge bei allen Bildern.

Regeln für den Satz selbst:

- **Englisch**, weil die Bildmodelle darauf trainiert sind.
- **Beschreibend, keine Marken- oder Künstlernamen.** „im Stil von Studio X" funktioniert bei diesen Modellen schlecht und ist rechtlich unnötig heikel; die sichtbaren Merkmale benennen (Linienführung, Schattierung, Farbigkeit, Formensprache).
- **Nur Stil, kein Inhalt.** Kein Motiv, kein Licht einer bestimmten Szene, keine Kameraeinstellung — das kommt aus der jeweiligen Vorlage.
- **Ein Satz, 15–35 Wörter.** Kürzer trägt nicht, länger drängt das eigentliche Motiv aus dem Prompt.

Beispiel aus `pokemon`:

```json
"art_style": "Bright anime illustration in the style of a children's television series: clean confident linework with a slightly heavier outline around each subject, soft cel-shading in two tones, warm saturated colours, gentle rounded shapes, even friendly lighting without harsh shadows, and no photographic texture."
```

### `look` — das Weltkleid

Freiwillig, nur in Schemaversion 2. Färbt Menü, Knöpfe, Vorrat und Zettel des Spielrahmens. Ohne `look` gilt der neutrale Rahmen ([ADR-049](../../docs/decisions/049-rahmen-und-weltkleid.md)). Wer es angibt, füllt alle sieben Felder:

```json
"look": { "ground": "#10282f", "surface": "#17434d", "primary": "#f2b632", "paper": "#f6ead4", "title_font": "caprasimo", "corner": "round", "seam": "stitch" }
```

| Feld | Werte | Wirkung |
|---|---|---|
| `ground` | Farbe | Hintergrund von Menü und Vorrat |
| `surface` | Farbe | Rundknöpfe, Nebenwege, Menüzeilen |
| `primary` | Farbe | der eine Hauptknopf und aktive Schalter |
| `paper` | Farbe | Zettel und Hinweise |
| `title_font` | `figtree`, `caprasimo` | Schrift der Titel |
| `corner` | `sharp`, `soft`, `round` | Rundung 8, 14 oder 20 Pixel |
| `seam` | `none`, `stitch`, `double` | Naht im Hauptknopf: keine, gestrichelt oder doppelt |

Farben immer als `#` mit sechs Hexziffern. Die Schriftfarbe wählt die Engine je Fläche selbst, dunkel (`#14202c`) oder hell (`#fbf4e6`). Erreicht keine davon den Kontrast 4,5, meldet `validate_draft` den Blocker `low_contrast` mit Pfad und erreichtem Wert. Das trifft mittlere Töne wie `#808080`: Farbe deutlich heller oder dunkler wählen. Eine bestehende Welt bekommt ihr Kleid mit `apply_changes` und `{"op": "upgrade_world", "definition": {"look": {…}}}`.

**Erfolge sind optional** — eine Welt ohne `achievements[]` ist gültig, aber
kein Designziel (ADR-010).

### Bedingungstypen (`achievements[].condition`)

Geschlossene Wertemenge, dieselbe Disziplin wie bei den Eventtypen (Critical
Rule 2): ein Typ steht hier erst, wenn `frontend/src/app/services/achievement.rules.ts`
ihn auswertet.

| `type` | Felder | Erfüllt, wenn |
|---|---|---|
| `episodes_completed` | `count` | so viele Episoden der Welt geschafft sind |
| `stars_total` | `count` | die Sterne der Welt zusammen den Wert erreichen |
| `episode_perfect` | `episode_id` | diese Episode mit 3 Sternen geschafft ist |
| `stage_completed` | `stage_id` | alle Episoden dieser Etappe geschafft sind |
| `mission_completed` | `episode_id` | diese Mission geschafft ist (ab V2) |
| `threads_complete` | `episode_id` | alle Fäden des Kletterlevels dieser Mission in einem geschafften Lauf berührt sind (ab V2) |
| `buttons_complete` | `episode_ids` | alle Knöpfe dieser Missionen gefunden sind, über mehrere geschaffte Läufe (ab V2) |
| `buildings_built` | `count` | so viele verschiedene Gebäude errichtet sind. Zentrale und geschenkte Wahrzeichen zählen nicht (ab V2) |
| `cards_complete` | `card_ids` | alle genannten Karten in der Sammlung liegen (ab V2) |

```json
{ "key": "erster_landgang", "title": "Erster Landgang", "description": "…", "icon": "erster_landgang.png", "condition": { "type": "episodes_completed", "count": 1 } }
```

Die Auswertung macht ausschließlich das Frontend — das Backend speichert nur,
WER WELCHEN Schlüssel WANN bekam ([ADR-010](../../docs/decisions/010-erfolge-im-content.md)).

**Mehrere Karten sind der Normalfall, keine Ausnahme.** Eine Themenwelt
bildet typischerweise mehrere Story-Arcs ab, jeder Arc = eine eigene Map.
Beispiel One Piece:

```json
{
  "theme_id": "one_piece_sachkunde",
  "title": "Piratenwelt",
  "subject": "Sachkunde",
  "difficulty_levels": [
    { "id": "matrose", "label": "Matrose (Leicht)" },
    { "id": "navigator", "label": "Navigator (Mittel)" },
    { "id": "kapitaen", "label": "Kapitän (Schwer)" }
  ],
  "arc_overview": {
    "title": "Die Reise der Windmühlen-Crew",
    "background": "map_ostmeer_uebersicht.webp",
    "stages": [
      { "map_id": "east_blue", "name": "Die Karte von East Blue", "x": 30, "y": 46, "size": 12, "aspect": 0.72, "shape": "46% 56% 40% 60%", "illustration": "ep_02.webp" },
      { "map_id": "alabasta", "name": "Königreich Alabasta", "x": 62, "y": 28, "size": 10, "aspect": 0.69, "shape": "44% 58% 42% 60%", "illustration": "ep_04.webp" }
    ],
    "routes": [["east_blue", "alabasta"]]
  },
  "maps": [
    {
      "id": "east_blue",
      "name": "East Blue",
      "tiles": [
        { "id": "east_blue_0_0", "row": 0, "col": 0, "background": "map_east_blue.webp" }
      ],
      "nodes": [
        { "id": "dorf", "name": "Windmühlen-Dorf", "tile_id": "east_blue_0_0", "x": 23, "y": 64, "illustration": "sprite_dorf.png", "illustration_label": "Ein kleines Dorf mit Windmühle", "episode_ref": "arc_01_foosha" },
        { "id": "hafen", "name": "Alter Hafen", "tile_id": "east_blue_0_0", "x": 50, "y": 30, "illustration": "sprite_hafen.png", "illustration_label": "Ein alter Holzsteg mit angelegten Booten", "episode_ref": "arc_01_hafen" }
      ],
      "routes": [["dorf", "hafen"]]
    }
  ]
}
```

Episoden referenzieren ihre Map über `active_map_id` und ihren Punkt über
`node_id` (siehe Abschnitt 4). Eine Welt mit nur einer Map ist erlaubt, aber
kein Designziel — neuer Arc heißt: neuer `maps[]`-Eintrag, neuer
`arc_overview.stages[]`-Eintrag, neue Episoden, fertig.

**Regeln:**
- `difficulty_levels` braucht mindestens einen Eintrag.
- Jede `id` in `difficulty_levels` muss in jeder ausgelagerten
  Event-Konfiguration der Welt als Variante existieren (siehe Abschnitt 5).
- Jede `stages[].map_id` muss eine `maps[].id` sein.
- Jede `nodes[].tile_id`/`stages[].tile_id` muss eine `id` aus den `tiles[]`
  derselben Ebene sein.
- Ist `nodes[].episode_ref` gesetzt, muss es eine existierende Episodendatei
  treffen. Fehlt es, ist der Knoten ein reiner Hinweis-Knoten ohne Lerninhalt
  (z. B. eine verschlossene Arena) — er trägt dann `hint_text` und zählt nie
  zum Fortschritt einer Karte (`progress.rules.ts`), blockiert also nie die
  nächste Kachel oder den nächsten Erfolg.
- Der Spieler sieht ein Gebiet als Pfad: die Hauptmissionen (`episode_ref`, nicht
  `optional`) von links nach rechts in der Reihenfolge der `nodes`, freiwillige
  Missionen, Hinweise und Entdeckungen als Abzweig vom Hauptknoten davor. `x`,
  `y` und `tile_id` bleiben Pflicht im Format, der Pfad nutzt sie nicht.
- `kind` bestimmt die Form des Knotens: `level` ein Medaillon mit dem Bild des
  Knotens, `special` ein Schild mit dem Symbol der Aufgabenart, `boss` ein
  Schild mit Krone, `reward` eine Truhe ohne Trophäen. `reward` setzt eine
  Mission voraus, die nur aus `reward`-Schritten besteht und `optional: true`
  trägt. `boss` steht höchstens einmal je Gebiet und nur an der letzten
  Hauptmission.
- `routes` verbindet nur Punkte derselben Ebene — Etappen mit Etappen, Nodes
  mit Nodes derselben Map.

---

## 3. `cards.json` — Sammelkarten

Liegt unter `/data/themes/<theme_id>/cards.json`. Eine Datei pro Welt.

Sammelkarten sind **fertige Bilddateien**, die außerhalb des Spiels erzeugt und
mit dem Content ausgeliefert werden. Die Engine erzeugt keine Karten — sie
schaltet frei, zeigt an, lässt auswählen und druckt. Kinder gewinnen Karten über
`reward`-Events am Ende einer Episode und können sie auf DIN A4 ausdrucken.

```json
{
  "card_format": {
    "width_mm": 63,
    "height_mm": 88,
    "canvas": [630, 880],
    "dpi": 300,
    "sheet": "A4",
    "grid": [3, 3]
  },
  "cards": [
    {
      "id": "string — eindeutig innerhalb der Welt, snake_case",
      "name": "string — Kartenname",
      "set": "string — Gruppierungsschlüssel, z. B. Etappe 2 · East Blue",
      "rarity": "enum: haeufig | selten | legendaer",
      "asset": "string — Dateiname unter cards/, z. B. karte_kompassrose.png",
      "flavor": "string — kurzer Spruch auf der Kartenrückseite/im Detail",
      "hint": "string — steht auf der verschlossenen Karte: wie komme ich da ran?"
    }
  ]
}
```

**Regeln:**
- `card_format` ist pro Welt identisch zu lassen, solange kein zweites
  Kartenformat existiert. 63 × 88 mm bei 300 dpi = 630 × 880 px — das ist die
  Standard-Sammelkartengröße, für die es Hüllen und Sortierkästen gibt.
- `rarity` ist eine **geschlossene Wertemenge**. Neue Stufen zuerst hier
  eintragen, dann im Code — sonst rendert die Engine einen Farbcode, den sie
  nicht kennt.
- Die Halle gruppiert Karten nach `set`, in der Reihenfolge des ersten
  Auftretens im Array. `set` ist freier Text, aber **innerhalb einer Welt
  konsistent schreiben** — jede Abweichung erzeugt eine neue Gruppe.
- `hint` ist Pflicht für jede Karte, die nicht sofort verfügbar ist. Fehlt er,
  zeigt die verschlossene Karte nur einen Standardsatz und das Kind weiß nicht,
  wo es suchen soll.
- Jede Karte, die ein `reward`-Event als `card_id` oder in `choice.card_ids` nennt, muss hier existieren.

**Nicht in dieser Datei:** ob ein Kind eine Karte besitzt und wann es sie
bekommen hat. Das ist Fortschritt, kein Content — siehe Abschnitt 7.

---

## 4. Episoden-Datei — die Eventliste

Liegt unter `/data/themes/<theme_id>/episodes/<episode_id>.json`.

Eine Episode ist **ein Abenteuer an einem Ort**: Hintergrund plus eine Liste von
Events, die die Engine strikt der Reihe nach abspielt. Es gibt keine
Sonderbehandlung für einzelne Eventarten, keinen separaten Dialogordner und
keine feste Abfolge „erst reden, dann rätseln".

```json
{
  "episode_id": "string — eindeutig innerhalb der Welt, snake_case",
  "active_map_id": "string — muss eine maps[].id aus world_config.json sein",
  "node_id": "string — muss eine nodes[].id dieser Map sein",
  "background": "string — Dateiname unter backgrounds/, z. B. hafendamm.webp",

  "events": [
    {
      "type": "string — einer der Eventtypen aus Abschnitt 5",
      "config": { "...": "typabhängig — siehe Abschnitt 5" }
    }
  ]
}
```

`events` braucht mindestens einen Eintrag. Die Reihenfolge im Array ist die
Reihenfolge im Spiel.

### Inline oder ausgelagert — die eine Regel

| Event braucht … | Wo die Konfiguration steht |
|---|---|
| **keine** Lernstufen-Varianten (`dialog`, `reward`, `pokemon_catch`) | vollständig **inline** in `config` |
| **eine Variante pro Lernstufe** (`multiple_choice`, `text_input`, `image_search`, `word_match`, `sorting`, `number_line`, `platformer`, `memory`, `light_sequence`) | in einer eigenen Datei unter `events/`, referenziert über `config.ref` |

So bleibt die Episode als Drehbuch lesbar, und die Aufgaben-Varianten bleiben
wiederverwendbar — dieselbe Aufgabe kann in mehreren Episoden auftauchen.

Ein ausgelagertes Event trägt in `config` nur `ref` — mehr liest die Engine
dort nicht:

```json
{
  "type": "multiple_choice",
  "config": {
    "ref": "kompass_001"
  }
}
```

Alles, was die **Aufgabe selbst** ausmacht (Frage, Antworten, Ziele), gehört in die ausgelagerte Datei — nie in die Episode. Der Hintergrund kommt aus dem Episode-Feld `background` oben. Nur ein `dialog` darf ihn für seine Dauer mit einem eigenen `background` ersetzen (V2, Abschnitt 5.1), etwa für einen Nachspann an einem anderen Ort. Danach steht wieder das Bild der Mission. Ein `music`-Feld je Event gibt es nicht.

**Regeln:**
- Events werden strikt der Reihe nach abgespielt.
- Jede referenzierte Datei (`sprite`, `audio_path`, `background`) muss
  existieren.
- `node_id` muss auf der Map liegen, die `active_map_id` nennt — sonst zeigt
  die Karte einen Punkt, der ins Leere führt.
- Jedes `config.ref` muss eine Datei `events/<ref>.json` treffen, deren `type`
  mit dem `type` in der Episode übereinstimmt.
- Ein `reward`-Event vergibt idempotent: eine bereits besessene Karte wird
  nicht doppelt vergeben. Dieselbe `card_id` darf mehrfach im Content stehen.

---

## 5. Eventtypen

Die Engine kennt Eventtypen — das Content-JSON liefert nur deren Konfiguration.
Zu jedem Typ gehört genau eine Angular-Komponente, geladen über
`ngComponentOutlet`. **Neue Gameplay-Arten entstehen durch einen neuen Eventtyp
plus Komponente, nie durch Backend-Code.**

**Wie die Engine bewertet:** Eine falsche Antwort ist kein Sackgassen-Ende —
das Kind darf weiterraten, bis die Antwort stimmt. Für die Sterne zählt
ausschließlich der **erste** Versuch. Autoren müssen dafür nichts konfigurieren
— das gilt für jeden Aufgaben-Typ gleich. Bei einem ausgelagerten Event löst
die Engine `config.ref` und die Variante der aktiven Lernstufe auf, bevor die
Komponente etwas sieht; die Komponente selbst kennt weder `ref` noch
Lernstufen.

**Jede Frage kann eine Aufnahme tragen** — `question_audio_path`, optional, neben
`question`/`question_simple`. Die Regel gilt für alle sechs Aufgabentypen
(5.3–5.8) gleich und steht deshalb hier statt sechsmal einzeln:

- Der Wert ist der **volle Unterpfad ab dem Welt-Ordner**, also
  `audio/voices/erzaehler_frage_reim_1_003.mp3` — genau wie `audio_path` bei
  Dialogzeilen. Nur der Dateiname allein funktioniert nicht.
- Bei einer `pool`-Variante trägt **jeder Pool-Eintrag** sein eigenes Feld: jeder
  hat einen eigenen Fragetext, also braucht jeder eine eigene Aufnahme.
- Das Feld wird **nicht von Hand gepflegt.** `generate_orpheus.py` erzeugt die
  Aufnahmen und schreibt den Pfad selbst zurück (Anleitung: Skill `vertonung`).
- Fehlt das Feld, liest das Gerät die Frage mit seiner eigenen Stimme vor. Das
  ist der Rückfall, nicht das Ziel — eine fertige Welt hat überall eine Aufnahme.

**`generated`-Varianten können keine Aufnahme tragen** und sind deshalb für
Fragetexte nicht mehr zulässig: Der Text entsteht erst beim Spielen, eine feste
Aufnahme kann ihn nicht abdecken. Wer Variation will, nimmt `pool` mit mehreren
festen Fragen (siehe „`pool` und `generated`" weiter unten).

### Runden und Aufdecken (V2)

Optional einmal pro Mission `"rounds": {"start": 0, "end": 3, "count": 2}`. Schritte zählen ab 0, beide Grenzen gehören dazu. Start darf gleich Ende sein. Der Bereich muss mindestens einen sichtbaren Schritt enthalten. Vor und nach dem Abschnitt läuft jeder Schritt einmal. `count` ist eine positive ganze Zahl oder `"free"`. „Start“ öffnet die erste Runde, „Nächste Runde“ setzt nur den Rundenkontext zurück. Bei Freispiel führt „Freispiel beenden“ nach einer vollständigen Runde zum Folgeevent. Bei fester Anzahl geschieht das nach der letzten Runde automatisch. Nur bewertete Aufgaben zählen für Sterne und Statistik.

Vor dem Abschnitt gemeinsame Werte in `mission` schreiben. Innerhalb nur `round` schreiben. Die letzte Runde bleibt für den Nachspann lesbar. Ein Fehler und erneutes Antworten ändern weder Ziehung noch Vergabeschlüssel. „Weiterspielen“ stellt den gesicherten Schritt samt Eingaben wieder her. „Von vorn anfangen“ ersetzt den Lauf mit neuem Seed. Die Entwurfsvorschau hat einen eigenen flüchtigen Stand. Das Freispiel unterliegt wie jeder Lauf dem Spielstandlimit von 256 KiB.

Ein `reveal` liest aus dem Kontext und hat keine Ausgabe. Seine `config` kann ebenso als `presentation` in der Konfiguration von `generate` stehen. Dort ist zusätzlich die eigene Liste verfügbar. Ohne Präsentation geht die Ziehung sofort zum nächsten Schritt. Vollständiges Missionsbeispiel unter `mission.examples` mit `episode_id: probe`.

```json
{
  "type": "reveal",
  "config": {
    "trigger": "confirmation",
    "animation": "flip",
    "covered": {"items": [{"text": "Bereit?"}], "button": "Aufdecken"},
    "visible": {"layout": "cards", "items": [{"text": {"$bind": "Ziel: ${round.orte.0}"}}]}
  }
}
```

| trigger | Zeitpunkt |
|---|---|
| `automatic` | Sobald der sichtbare Zustand gesichert ist |
| `confirmation` | Nach „Aufdecken“, ohne Wertung |
| `successful_interaction` | Nur bei abgeschlossenem, richtigem Erstversuch des früheren bewerteten Schrittes `step` derselben Runde. Sonst bleibt das Ergebnis verdeckt und „Weiter“ führt fort |
| `delay` | Nach `delay_ms` (1 bis 2147483647 Millisekunden). Ein Reload behält die Fälligkeit |

`visible` ist Pflicht, `covered` optional. Pro Seite bestimmt die Liste `items` Anzahl und Reihenfolge. Jedes Feld enthält `text` (bei Bildern die Beschreibung), optional `simple` für den Vorlesemodus und `image` für ein Antwortbild. `hidden: true` ersetzt das Feld durch ein Fragezeichen. Texte, `button` und Medien dürfen `$bind` verwenden. Medien sind typisierte Referenzen wie `{"$asset":{"role":"answer","id":"kompass"}}`. Für `background` gilt die Rolle background, für `sound` voice. Bei verdeckten Einzelfeldern keine Aufnahme verwenden. Für die verdeckte Seite ausschließlich neutrale Texte, Bilder und Töne wählen. Die sichtbare Seite gelangt erst nach der Freigabe auf die Bühne und in die Sprachausgabe.

`layout: "layered_image"` ersetzt `items` durch `layers`, einen Bildstapel aus 1 bis 12 transparenten Bildern auf einer gemeinsamen Bezugsfläche. `items` sind dann nicht erlaubt, `layers` und `aspect_ratio` (0,5 bis 3, Standard 16:9) nur mit diesem Layout. Jede Ebene hat `image` (`{"$asset": {"role": "answer", "id": "…"}}` mit Rolle sprite, illustration, prop, answer oder background aus derselben Welt), optional `x` und `y` (Mitte des Bildes in Prozent der Fläche, Standard 50), `scale` (Breite als Anteil der Fläche, 0,05 bis 4, Standard 1), `opacity` (0 bis 1, Standard 1), `z_index` (ganze Zahl −100 bis 100, Standard 0) und `label` für die Vorlesung. Bei gleichem `z_index` liegt der spätere Eintrag oben. Die fertige Anordnung ist für dieselben Eingaben auf jeder Bildschirmgröße gleich, nur die Fläche skaliert.

`layout` ist single (genau ein Feld), row, grid, cards oder layered_image. `font` ist body oder heading, `size` normal oder large. `palette` ist paper, moss oder alternate (abwechselnd nach Position), `gap` compact oder wide und `frame` ein Wahrheitswert. `animation` steht neben `trigger` und erlaubt none, fade, flip, spin oder pop. Bei reduzierter Bewegung entfällt die Animation. Alle Schaltflächen lassen sich antippen, anklicken oder mit Tab und Eingabe bedienen.

### Gestenmagie (V2)

Ein einziger datengetriebener Nachspur-Baustein für Finger, Maus und Stift.
`gesture` wirkt in der Szene unmittelbar, ohne Quiz oder Weiter-Knopf. Beispiel:

```json
{
  "type": "gesture",
  "config": {
    "id": "sonnenbogen",
    "label": "Ein Licht herbeizaubern",
    "question_audio_path": "licht-anweisung.mp3",
    "path": [[0.15, 0.75], [0.3, 0.25], [0.5, 0.15], [0.7, 0.25], [0.85, 0.75]],
    "effect": {"kind": "light", "x": 0.5, "y": 0.35},
    "sound": "gate_right"
  }
}
```

Der Pfad besteht aus 2–64 Punkten im Einheitsquadrat. Die Erkennung normalisiert
Lage und Größe, prüft beide Pfadabdeckungen und Weglänge. `guide` ist
`trace` (Vorgabe), `faint` (schwache Spur) oder `memory` (Vorlage bei Bedarf einblendbar).
`additional_paths` ergänzt bis zu fünf weitere Striche in Reihenfolge.
`max_size`, `coverage` und `anchored` begrenzen Größe, Abdeckung und Lage optional.
`tolerance` 0,06–0,22 (Vorgabe 0,13); `min_size` 0,1–0,8 (Vorgabe 0,18).
`ordered` ist standardmäßig wahr; `direction: true` verlangt zusätzlich
die vorgegebene Richtung. `alternative` ist standardmäßig wahr und ermöglicht
die Tastatur-/Hilfseingabe. Es gibt keine Zeitwertung. `sound` ist freiwillig
und bezeichnet den vorhandenen Weltklang collect, gate_right oder mission_done.
`question_audio_path` ist die passende Sprachaufnahme (voice) des sichtbaren `label`.
Die gemeinsame Fragezeile bietet Wiederholung und automatisches Vorlesen gemäß
Einstellungen; bestehende Gesten ohne Aufnahme behalten die Computerstimme.
Szenen-Effekt `light` zeigt Licht an x/y (0–1, Mitte als Vorgabe);
`reveal` zeigt zusätzlich ein eigenes Sprite per `sprite` an dieser Stelle.
Ein optionaler Story-Output liefert `completed: true`, `spell_id` und `attempts` (ohne Lernwertung).

In `platformer.config.spells` können bis zu acht solcher Zauber stehen,
mit `at` als 0-basierter Levelspalte. Innerhalb von drei Kacheln kann
der Spieler den Zaubermodus betreten (Laufen/Springen pausiert bis zum Ende).
Die IDs gelten pro Level genau einmal, auch beim Wiederaufnehmen eines Spielstandes.
`effect: {"kind":"light"}` gibt der Figur für den Lauf die Laternenkraft.
`effect: {"kind":"bridge","cells":[{"column":8,"row":5},{"column":9,"row":5}]}`
macht die angegebenen bereits vorhandenen Leuchtkacheln l dauerhaft tragend
und sichtbar. Der Hauptweg muss auch ohne den optionalen Zauber erreichbar
bleiben; die normale Pfadprüfung gilt unverändert. Kein frei ausführbarer Code,
keine zusätzlichen Schnittstellen, keine neuen Grafiken nötig.

### Zeichenpfade (V2)

`trace_path` verwendet dieselbe Pfaderkennung wie Gestenmagie. Eine Aufgabe hat
`id`, `question`, `mode` und `strokes` (0–12 normalisierte Pfade à 2–64
Punkte). `mode: trace`, `connect` (nummerierte Punkte), `contour`
(geschlossene Form) und `route` (Weg) geben ein gewertetes Ergebnis zurück,
`free` bleibt ohne Wertung. `stroke_order: false` lässt Striche in beliebiger
Reihenfolge zu. `direction: true` verlangt die Richtung im Einzelstrich.
`anchored: true` (Vorgabe) prüft in der Fläche statt skalen-/lageunabhängig;
`coverage` 0,75–1 (Vorgabe 0,92), `tolerance` 0,025–0,25 (0,09),
`min_size` 0,02–0,8 und `max_size` 0,1–1 setzen Grenzen. `guide` trace,
faint oder memory. `width` 1–8, `time_limit_ms` 5000–180000 (optionale
Übungsanzeige ohne Abbruch). Bei Unterbrechung kann der Strich fortgesetzt
werden; Vorführung, erneuter Versuch und alternative Punkteingabe sind
ohne Abschlussblockade möglich. Tastatur: Pfeile bewegen, Umschalt+Pfeile zeichnen. Standard-Gamepad: Richtungen und A wählen, auf der Zeichenfläche A halten und bewegen; B verlässt die Zeichenfläche. `illustration` (illustration) wird beim
vollständigen Abschluss sichtbar, `question_audio_path` (voice) optional.
Gewertete Ausgabe: completed, correct, score, attempts, answer (Liste
der Strichindizes). Alternativ verwenden unbewertete Schreibgeschichten und
Zahlenschreibblätter `story` mit vollständigen Blattvarianten. Einzelglyphen
nehmen Buchstaben oder Ziffern 0–9 auf; bei mehrstelligen Zahlen folgen die
Ziffern in normaler Schreibreihenfolge, der Ton spricht die ganze Zahl.
Motorische Schreibversuche werden nicht als Zahlenwissen gewertet. Beispiel:

```json
{"type":"trace_path","config":{"id":"a","question":"Zeichne das A",
"mode":"trace","strokes":[[[0.1,0.9],[0.5,0.1],[0.9,0.9]],[[0.3,0.6],[0.7,0.6]]],
"stroke_order":true,"direction":true,"guide":"faint"}}
```

### Kreativatelier (V2)

`creative` hat `id`, `question`, `mode`, `palette` (1–20 Einträge mit
id, label und hex im Format #RRGGBB). Frei malen, radieren, Füllmasken
(`regions`: id, label, points im Einheitsquadrat) einfärben, Farbregeln
(`mix_rules`: ingredients aus zwei Farb-IDs, result-ID) anwenden und Sticker
(id, label, image der Rolle answer oder symbol) setzen, skalieren und drehen.
`mode`: free, collage, gallery ohne Wertung; paint und pattern bewerten
nur die Ziel-Farb-ID jeder Region (`target`); mix ein erreichbares
`mix_target`. Freie Farbmischung ist bewusst RGB-Gestaltung, Mischaufgaben
verwenden explizite didaktische Mischrezepte. Bis vier Ebenen und in freien
Modi bis sechs Bilder mit Abspiel-/Pauseknopf. Zeichnungen speichern sich
lokal im Browser nach Spieler, Welt, Release und `work_id` (alternativ id).
Gallery lädt dasselbe Werk mit kompatiblen Farben, Regionen, Stickern und
Bildzahl; keine Erstellung echter Content-Assets und keine Übertragung
zwischen Geräten. Tastatur und Standard-Gamepad bedienen Werkzeuge, Palette, Sticker und den Zeichen-Cursor; A halten und bewegen zeichnet, B verlässt die Fläche. Maximal 120 Striche und 8192 Punkte je Bild, 128 Punkte je Strich, 32 Sticker, 20 Undo-Schritte; bei voller Fläche bleibt das vorhandene Werk erhalten. Optional background (background), question_audio_path
(voice). Aufgaben-Ausgabe: completed, correct, score, attempts, answer
(Liste der Farb-IDs); freie Modi nur completed. Beispiel:

```json
{"type":"creative","config":{"id":"mischen","mode":"mix","question":"Mische Orange",
"palette":[{"id":"rot","label":"Rot","hex":"#e34d45"},{"id":"gelb","label":"Gelb","hex":"#facb40"},{"id":"orange","label":"Orange","hex":"#e98c35"}],
"mix_rules":[{"ingredients":["rot","gelb"],"result":"orange"}],"mix_target":"orange"}}
```

### 5.0 Verbindliche Typ-Tabelle

Diese Tabelle ist der einzige Ort, an dem Eventtyp ↔ Komponente zugeordnet wird.
**Ein Typ wird hier erst eingetragen, wenn die Komponente existiert** — sonst
referenzieren generierte Welten Events, die es nicht gibt.

| `type` | Komponente | Konfiguration | Varianten pro Lernstufe |
|---|---|---|---|
| `dialog` | `Dialog` | inline, Abschnitt 5.1 | nein |
| `reward` | `Reward` | inline, Abschnitt 5.2 | nein |
| `multiple_choice` | `MultipleChoice` | ausgelagert oder ab V2 auch inline, Abschnitt 5.3 | ja |
| `text_input` | `TextInput` | ausgelagert oder ab V2 auch inline, Abschnitt 5.4 | ja |
| `image_search` | `ImageSearch` | ausgelagert oder ab V2 auch inline, Abschnitt 5.5 | ja |
| `word_match` | `WordMatch` | ausgelagert oder ab V2 auch inline, Abschnitt 5.6 | ja |
| `sorting` | `Sorting` | ausgelagert oder ab V2 auch inline, Abschnitt 5.7 | ja |
| `number_line` | `NumberLine` | ausgelagert oder ab V2 auch inline, Abschnitt 5.8 | ja |
| `pokemon_catch` | `PokemonCatch` | inline, Abschnitt 5.9 | nein |
| `platformer` | `Platformer` | ausgelagert oder auch inline, V2, Abschnitt 5.10 | ja |
| `logic_path` | `LogicPath` | inline, V2, Roboterpfad und Leitungen. | ja |
| `attention` | `Attention` | inline, V2, Reizfilter, Go/No-Go, Reihenfolge. | außer free |
| `micro_rally` | `MicroRally` | inline, V2, RC-Rennen/Zeitfahren | nein |
| `runner` | `Runner` | inline, V2, Boden-/Flug-/Tor-Läufer | nein |
| `interaction_scene` | `InteractionScene` | inline, V2, [Mitmach- und Prozessszenen](#mitmach--und-prozessszenen-v2) | nur mit `scored:true` |
| `puzzle` | `Assembly` | inline, V2, [Puzzle/Werkbank](../../docs/mechanics/assembly.md) | nein |
| `assembly_composer` | `Assembly` | inline oder Lernstufenvarianten, V2, [Puzzle/Werkbank](../../docs/mechanics/assembly.md) | nein |
| `arrangement` | `Arrangement` (Assembly / Semantic Path) | inline, V2, [Puzzle/Werkbank](../../docs/mechanics/assembly.md), [Lautwerkstatt](#lautwerkstatt-v2) | nein |
| `trace_path` | `TracePath` | inline, V2, Zeichenpfade | nein |
| `creative` | `Creative` | inline, V2, Kreativatelier | nein |
| `lane_tower` | `LaneTower` | inline, V2, [Bahnen-Verteidigung](#bahnen-verteidigung-v2) | nein |
| `card_duel` | `CardDuel` | inline, V2, [vier getrennte Kartenprofile](../../docs/knowledge/kartenduell-vier-regelprofile.md) | nein |
| `strategy_simulation` | `Strategy` | inline, V2, [isolierte Echtzeitstrategie](#erste-echtzeit-strategie-v2) | nein |
| `squad_battle` | `SquadBattle` | inline, V2, Helden-Team und Auto-Kampf | nein |
| `storybook` | `Storybook` | inline, V2, Abschnitt 5.13 | nein |
| `dress_up` | `DressUp` | inline, V2, Abschnitt 5.13 | nein |
| `gesture` | `Gesture` | inline, V2, [Gestenmagie](#gestenmagie-v2) | nein |
| `quantity_board` | `MathWorkbench` | inline oder Lernstufenvarianten, V2 | ja |
| `cell_grid` | `MathWorkbench` | inline oder Lernstufenvarianten, V2 | ja |
| `measuring_tool` | `MathWorkbench` | inline oder Lernstufenvarianten, V2 | ja |
| `memory` | `Memory` | ausgelagert oder inline, V2, Abschnitt 5.11 | ja |
| `light_sequence` | `LightSequence` | ausgelagert oder inline, V2, Abschnitt 5.12 | ja |
| `generate` | `DataStep` | inline, V2, [Auswahl](#datenpools-und-dynamische-felder) | nein |
| `compose` | `DataStep` | inline, V2, [Kombination](#datenpools-und-dynamische-felder) | nein |
| `reveal` | `DataStep` | inline, V2, [Aufdecken](#runden-und-aufdecken-v2) | nein |

**Vorgemerkt, noch nicht gebaut** — nicht im Content verwenden, bis sie oben
stehen: `cutscene`, `choice`, `exploration`, `investigation`, `search`,
`stealth`, `chase`, `cooking`, `crafting`, `card_battle`, `ship_battle`,
`memory`, `boss`. Die Liste ist ein Ausblick, kein Versprechen — sie zeigt, dass
das Repertoire offen ist.

### 5.0.1 `learning_objectives` — was die Aufgabe unterrichtet

Jede **ausgelagerte** Aufgabendatei trägt neben `event_id` und `type` das Feld
`learning_objectives`: eine Liste von Lernziel-IDs aus dem Lernziel-Katalog
unter [`docs/knowledge/`](../../docs/knowledge/INDEX.md).

```json
{
  "event_id": "silben_klatschen",
  "type": "multiple_choice",
  "learning_objectives": ["he_gs1_deu_silben_erkennen"],
  "variants": { "…": "…" }
}
```

Vier Regeln:

- **In der Regel genau ein Eintrag.** Eine Aufgabe prüft eine Fähigkeit. Wer
  zwei IDs braucht, hat meistens zwei Aufgaben. Die Liste ist trotzdem eine
  Liste, weil es echte Mischformen gibt.
- **Am Event, nicht an der Variante.** Die Lernstufen skalieren dieselbe
  Fähigkeit — ein Lernziel gilt für alle drei Varianten.
- **Nur ausgelagerte Aufgaben.** `dialog` und `reward` unterrichten nichts und tragen das Feld nicht. Zieht eine Aufgabe aus einem Datenpool, steht das Ziel stattdessen als `learning_objective` am Pool-Element ([Datenpools](#datenpools-und-dynamische-felder)).
- **IDs sind stabil.** Eine einmal vergebene ID wird nicht umbenannt. Fehlt ein
  passendes Lernziel im Katalog, wird es dort nachgetragen (Abschnitt 14 der
  Katalogdatei) — nicht frei erfunden.

Das Feld ist **optional**: Bestandswelten ohne Lernziel-Bezug bleiben gültig,
und die Engine liest es nicht. Es ist eine Autoren- und Planungsangabe, die
beantwortet, was eine Welt fachlich abdeckt und was noch fehlt.

### 5.1 `dialog` (inline)

Zwei Figuren reden. Die Bühne kennt genau zwei Plätze: `left` und `right`. Jede
Sprechblase hängt fest an ihrem Platz — es gibt **keine** x/y-Koordinaten,
**keine** `bubble_position`-Wahl und **keine** separate Charakterliste.

```json
{
  "type": "dialog",
  "config": {
    "background": "string (optional, nur schema_version 2) — Hintergrundbild statt dem der Mission, solange dieser Dialog läuft",
    "presentation": "classic | cinematic (V2, Standard cinematic)",
    "auto_advance": "boolean (V2, Altdaten-Kompatibilität; wird nicht zur Steuerung verwendet)",
    "subtitles": "full | brief | hidden (V2, Altdaten-Kompatibilität; UI zeigt immer vollständigen Text)",
    "lines": [
      {
        "position": "enum: left | right",
        "sprite": "string — Dateiname unter sprites/<character>/",
        "name": "string — Anzeigename über der Sprechblase",
        "text": "string — Dialogzeile für Kinder, die selbst lesen",
        "text_simple": "string (optional) — kurze Fassung für den Vorlesemodus, siehe Abschnitt 6",
        "audio_path": "string (optional) — relativer Pfad unter audio/voices/",
        "sprite_scale": "number (optional, nur schema_version 2) — Größe der Figur, 0.1 bis 1.5, Standard 1",
        "flip_x": "boolean (optional) — spiegelt nur das Figurenbild, Standard false",
        "offset_x": "number (optional) — zur Bühnenmitte in % der Bühnenbreite, -30 bis 30, Standard 0",
        "offset_y": "number (optional) — schwebt über dem Boden, in % der normalen Figurenhöhe, 0 bis 80. Alle vier Werte gelten für spätere Zeilen derselben Figur (Seite und name) weiter",
        "subtitle": "string (V2, optional) — kurzer statischer Untertitel, maximal 280 Zeichen",
        "motion": "still | nod | bright | thoughtful (V2, optional)",
        "transition": "cut | fade | slide (V2, optional)",
        "linger_ms": "integer 0–5000 (V2, optional) — Pause nach tatsächlichem Sprachende, Standard 450"
      }
    ]
  }
}
```

Pro Zeile wird nur konfiguriert: **Sprite, Name, Text** (plus optional
Kurzfassung und Audio). Will dieselbe Figur zweimal hintereinander sprechen,
wiederholt man Sprite und Name — das ist gewollte Redundanz, kein Bug, weil sie
das Schema simpel hält.

Zwei Figuren auf der Bühne: eine auf `left`, eine auf `right`. Eine dritte Figur
„betritt" die Szene, indem eine folgende Zeile denselben Platz mit anderem
Sprite/Name belegt — die vorherige Figur „verlässt" die Bühne damit implizit.

**Cinematic (V2):** Sprechende Figur im Vordergrund, andere bereits eingeführt
bzw. in der filmischen Zweierregie zunächst mit ihrer ersten Pose auf der Bühne.
Die vorhandene freigestellte Pose wird über `sprite` je Zeile gewählt; `motion`
ergänzt nur eine kleine Bühnenreaktion, keine künstliche Gesichtsanimation.
`transition` wählt einen unmittelbaren Schnitt, einen Helligkeitsfokus oder
leichtes Einrücken. Reduzierte Bewegung am Gerät hat Vorrang.

Auto ist in der gemeinsamen Dialogkomponente immer initial aktiv und nur vom Spieler umschaltbar; ältere Autorenfelder `auto_advance` und `subtitles` bleiben zum Laden alter Inhalte gültig, bestimmen diese Oberfläche aber nicht. Bei einer tatsächlich beendeten
Sprachaufnahme wechselt die Zeile selbstständig. Bei ausgeschaltetem Ton,
Lesemodus oder Audiofehler bleibt der ganze Dialogtext für eine großzügige,
wortzahlabhängige Lesezeit sichtbar. Auto kann jederzeit ausgeschaltet werden;
Pause und die beiden Blätterknöpfe bleiben jederzeit verfügbar.

🟡 Mehr als zwei gleichzeitige Sprecher (z. B. Gruppenszenen) sind im MVP nicht
vorgesehen. Falls nötig: hier nachtragen, sobald ein echter Bedarf auftaucht —
nicht vorab spekulativ bauen.

### 5.2 `reward` (inline)

Zeigt die optionale `card_id` als vorgemerkte Sammelkarte an. Erst der erfolgreiche Episodenabschluss schaltet sie frei. Dieselbe Karte kann in einer Welt je Profil nur einmal in die Sammlung gelangen. Eine reine Bestätigung bringt keine Sterne. Das Event steht typischerweise am Ende der Episode.

```json
{
  "type": "reward",
  "config": {
    "card_id": "string — cards[].id aus cards.json"
  }
}
```

In Version 2 darf `card_id` eine gezogene Karte nennen: `{"$bind": "${round.preis.0}"}`, die Liste `preis` hat dafür Elemente vom Typ `{"type": "content", "kind": "card"}`. Vorgemerkt wird genau die Karte, die der Content an diesem Schritt nennt. Jede andere verwirft das Spiel beim Speichern des Schritts, und ein Schritt, der sich nicht auflösen lässt, vergibt nichts. Beträge stehen nicht im Schritt.

Statt `card_id` nimmt der Schritt in Version 2 genau eine von drei Vergabearten:

| Feld | Vergabe |
|---|---|
| `card_id` | Eine Sammelkarte, fest oder per `$bind` aus einer Ziehung |
| `reward_id` | Ein Belohnungspaket (reward-Objekt mit `package`), fest oder per `$bind` auf ein `{"type": "content", "kind": "reward"}` |
| `choice` | Eine freigegebene Auswahl aus `card_ids` und `reward_ids` (zusammen 1 bis 50 verschiedene IDs) |

`choice` kennt zwei Verfahren: `pick: "random"` (Standard) wählt aus Lauf, Schritt und Runde, `pick: "listed"` nimmt den ersten passenden Eintrag, Karten vor Paketen. Mit `exclude_owned: true` scheiden vorhandene Karten und bereits vorgemerkte Vergaben dieser Mission aus, ein Paket nur, wenn es keine Ressourcen und Gegenstände enthält und alles darin schon besessen wird. Ist die Auswahl erschöpft, schließt der Schritt ohne Vergabe ab. Die Wahl wird gesichert, bevor sie angezeigt wird, und bleibt nach Neuladen, Wiederholung und Gerätewechsel dieselbe.

Steht der Schritt im `rounds`-Abschnitt, vergibt er je Runde. Danach vergibt er einmal beim Abschluss. Vorgemerkt wird sichtbar, gebucht erst beim erfolgreichen Abschluss, alle Rundengewinne gemeinsam. Lange Freispiele lassen die Vormerkungen bis zum Spielstandlimit von 256 KiB wachsen. Pakete aus `first_clear_reward_ids` und `repeat_reward_ids` der Mission bleiben davon getrennt.

```json
{
  "type": "reward",
  "config": {
    "choice": {
      "card_ids": ["kompass"],
      "reward_ids": ["nachschub"],
      "pick": "random",
      "exclude_owned": true
    }
  }
}
```

### 5.3 `multiple_choice` (ausgelagert)

Episode:

```json
{ "type": "multiple_choice", "config": { "ref": "kompass_001" } }
```

Datei `events/kompass_001.json`:

```json
{
  "event_id": "string — identisch zum Dateinamen ohne .json",
  "type": "multiple_choice",
  "variants": {
    "<difficulty_level_id>": {
      "question": "string",
      "question_simple": "string (optional) — kurze Fassung für den Vorlesemodus",
      "question_image": "string (optional, ab V2) — gemeinsames Bild zur Frage, Medium der Rolle illustration",
      "options": [
        {
          "label": "string — Antworttext",
          "image": "string (optional) — Dateiname unter answers/, z. B. antwort_norden.png"
        }
      ],
      "correct_index": "integer — 0-basiert, Index in options"
    }
  }
}
```

Genau vier Optionen (2×2-Raster im Design). Im Vorlesemodus wird über jeder Antwort das Bild aus `image` angezeigt und die Antworten sind mit Ziffern 1–4 markiert; im Lesemodus entfällt das Bild und es sind Buchstaben A–D. Bringt keine Option ein Bild mit, entfallen die Bildplätze. Gib entweder allen Optionen ein Bild oder keiner, sonst bleiben einzelne Plätze leer.

**`image` ist ein echter Dateiname, kein abgeleiteter.** Wer den Bildnamen aus dem Antworttext berechnet, verliert das Bild bei jeder Textkorrektur.

**`question_image` zeigt eine gemeinsame Vorlage.** Gehört ein Bild zur Frage statt zu einer Antwort (eine Scheibe mit Loch, ein Muster, ein Grundriss), steht es hier: Es erscheint einmal zwischen Frage und Antworten, in beiden Lesemodi. Die Antwortbilder zeigen dann nur ihr eigenes Motiv. Ohne das Feld bleibt das Layout wie bisher. Als Bindung braucht es eine Ausgabe vom Typ `asset` mit Rolle `illustration`.

**V2 Mehrfachauswahl**: Für Höraufgaben mit mehreren passenden Antworten
`correct_indices: [0,2]` statt `correct_index` setzen (exklusiv). 2 bis 12
verschiedene gültige Indizes, bis zu zwölf Antworten. Die Auswahl kann ohne
Wertung beliebig an- und abgewählt werden, erst „Prüfen“ zählt einen Versuch.
Korrekt ist genau die vollständige Menge ohne falsche Zusatzantwort. Die
erste bestätigte Auswahl (aufsteigende Antwortindizes) wird als Zahlenliste
in `answer` ausgegeben (list<number>, min_items höchstens 1); `attempts`, `correct` und `score` behalten ihre
bisherige Bedeutung. Vorhandene Einzelantworten geben weiterhin eine Zahl.
Mischt ein Pool/Variantenobjekt beide Modi, darf `answer` nicht ausgegeben
werden (die übrigen Ergebnisfelder bleiben möglich). `correct_indices`
ist eine statische Liste, kein Datenpool- oder Generator-Platzhalter.
Die einzelnen Ton-/Sprachoptionen lassen sich unabhängig anhören;
die Beschriftung bzw. ein Bild bietet eine zugängliche Alternative.

### 5.4 `text_input` (ausgelagert)

```json
{
  "event_id": "string",
  "type": "text_input",
  "variants": {
    "<difficulty_level_id>": {
      "question": "string",
      "question_simple": "string (optional)",
      "input_type": "enum: text | number",
      "accepted_answers": ["string", "string"],
      "case_sensitive": "boolean — default false"
    }
  }
}
```

🟡 Freitexteingabe passt schlecht zu Kindern, die noch nicht schreiben. Für den
Vorlesemodus einen der anderen beiden Typen wählen, oder `input_type: number`
verwenden.

### 5.5 `image_search` (ausgelagert)

```json
{
  "event_id": "string",
  "type": "image_search",
  "variants": {
    "<difficulty_level_id>": {
      "image": "string — Dateiname unter backgrounds/ oder eigenem images/-Ordner",
      "question": "string",
      "question_simple": "string (optional)",
      "targets": [
        { "label": "string", "x": "number 0–100 (%)", "y": "number 0–100 (%)", "radius": "number 0–100 (% Toleranzradius)" }
      ],
      "find_all": "boolean — true = alle targets müssen gefunden werden, false = einer reicht",
      "find_count": "number (optional) — wie viele der targets zum Lösen reichen; jedes davon zählt gleichwertig"
    }
  }
}
```

**`find_count` deckt Aufgaben ab, bei denen mehr gültige Objekte im Bild
stehen, als die Aufgabe verlangt** — z. B. drei Dinge mit demselben Anfangslaut
im Bild, aber nur zwei sollen gefunden werden. Ohne `find_count` zählte nur
eine fest verdrahtete Teilmenge der `targets` als richtig; ein Kind, das
zurecht auf das dritte, ebenfalls passende Objekt tippt, bekäme „Da ist
nichts" zu sehen. Mit `find_count` listet `targets` **alle** gültigen Objekte,
und die ersten `find_count` gefundenen lösen die Aufgabe — unabhängig davon,
welche der Kind zuerst trifft. Fehlt das Feld, gilt wie bisher `find_all`
(alle oder genau eins).

### 5.6 `word_match` (ausgelagert)

Drei oder vier Bilder, ebenso viele Wortkarten — das Kind legt zusammen, was
zusammengehört. Erst ein Bild antippen, dann die Wortkarte (oder umgekehrt).
Die Aufgabe, bei der wirklich gelesen wird: **Die Wörter werden nie
vorgelesen**, auch im Vorlesemodus nicht. Gesprochen wird nur die Frage.

```json
{
  "event_id": "string",
  "type": "word_match",
  "variants": {
    "<difficulty_level_id>": {
      "question": "string",
      "question_simple": "string (optional) — kurze Fassung für den Vorlesemodus",
      "pairs": [
        {
          "word": "string — das geschriebene Wort auf der Karte",
          "image": "string — Dateiname unter answers/, z. B. antwort_ball.png"
        }
      ]
    }
  }
}
```

**Drei oder vier Paare, nicht mehr** — alles darüber sprengt die Fläche auf dem
Tablet. Jedes `word` kommt innerhalb einer Variante genau einmal vor, jedes
`image` ebenso; doppelte Wörter oder doppelte Bilder machen die Aufgabe
unlösbar und laufen in den Fehlerpfad der Engine.

**Das Bild darf das Wort nicht zeigen.** Ein Motiv mit aufgedrucktem Schriftzug
löst die Aufgabe von selbst (`ASSET_REQUIREMENTS.md`, Abschnitt 8). Aus demselben
Grund darf das gesuchte Wort nicht in der Frage stehen.

Bewertet wird die ganze Aufgabe: Der Stern fällt, sobald **ein** Paar falsch
gelegt wurde — nicht anteilig pro Paar. Ein Fehlgriff ist trotzdem kein Ende,
beide Karten gehen wieder auf und es geht weiter. Warum das ein eigener Typ ist
und kein Bildfeld im Quiz: [ADR-014](../../docs/decisions/014-zuordnen-als-eigener-eventtyp.md).

### 5.7 `sorting` (ausgelagert)

Zwei bis vier Körbe, ein Vorrat an Gegenständen — das Kind legt jeden dorthin,
wo er hingehört. Der Typ, der die meisten Lernziele quer über Deutsch, Mathe und
Sachkunde bedient: Anlaute, Mengen, Lebensräume, alles was sich in Gruppen
teilen lässt.

**Bedient wird auf zwei Wegen**, und beide sind immer da: Gegenstand antippen,
dann den Korb antippen — oder den Gegenstand mit dem Finger hinüberziehen. Der
Tipp-Weg ist der tragende, weil er mit der Tastatur genauso läuft. Autoren
müssen dafür nichts konfigurieren.

```json
{
  "event_id": "string",
  "type": "sorting",
  "variants": {
    "<difficulty_level_id>": {
      "question": "string",
      "question_simple": "string (optional) — kurze Fassung für den Vorlesemodus",
      "show_count": 4,
      "categories": [
        {
          "id": "string — eindeutig in dieser Variante",
          "label": "string — die Aufschrift des Korbs",
          "image": "string (optional) — Dateiname unter answers/"
        }
      ],
      "items": [
        {
          "id": "string — eindeutig in dieser Variante",
          "label": "string — das Wort auf dem Gegenstand",
          "image": "string (optional) — Dateiname unter answers/",
          "category": "string — die id des einzigen richtigen Korbs"
        }
      ]
    }
  }
}
```

**Zwei bis vier Körbe, höchstens acht gespielte Gegenstände** — darüber wird auf
dem Tablet jeder Knopf kleiner als ein Kinderfinger.

**`show_count` macht aus `items` einen Vorrat.** Ohne das Feld werden alle
Gegenstände gespielt. Mit `show_count: 4` und zehn hinterlegten Gegenständen
zieht die Engine bei jedem Durchgang vier davon — **jeder Korb bekommt dabei
zuerst einen**, damit keine Ziehung alles aus einer einzigen Gruppe liefert. Das
ist die billigste Art, eine Aufgabe variieren zu lassen: ein Vorrat statt eines
Pools aus ganzen Fassungen. `pool` und `generated` gehen trotzdem zusätzlich.

Bei mehr als acht Gegenständen ist `show_count` Pflicht, sonst meldet die Vollprüfung `out_of_bounds`.

**Jeder Korb braucht mindestens einen passenden Gegenstand**, und jede
`category` eines Gegenstands muss auf einen vorhandenen Korb zeigen. Beides
läuft sonst in den Fehlerpfad — ein Gegenstand ohne gültigen Korb sähe für das
Kind lösbar aus und wäre es nicht.

**Bilder sind optional, aber im Vorlesemodus der Unterschied.** Ohne `image`
trägt allein das geschriebene Wort den Gegenstand — für ein noch nicht lesendes
Kind ist die Aufgabe dann nicht lösbar. Bei Anlaut- und Leseaufgaben gilt
dieselbe Regel wie beim Zuordnen: Das Motiv darf sein Wort nicht im Bild
zeigen.

Bewertet wird die ganze Aufgabe: Der Stern fällt, sobald **ein** Gegenstand im
falschen Korb landete. Ein Fehlgriff ist trotzdem kein Ende — der Gegenstand
kommt zurück in den Vorrat.

### 5.8 `number_line` (ausgelagert)

Ein Zahlenstrahl mit sichtbaren Feldern, das Kind tippt das gesuchte an. Der
einzige Typ, den der Zahlenraum-Teil des Lernziel-Katalogs zwingend braucht.

```json
{
  "event_id": "string",
  "type": "number_line",
  "variants": {
    "<difficulty_level_id>": {
      "question": "string",
      "question_simple": "string (optional) — kurze Fassung für den Vorlesemodus",
      "min": 0,
      "max": 20,
      "step": 1,
      "label_every": 5,
      "target": 14
    }
  }
}
```

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `min` / `max` | ja | Enden des Strahls, beide sichtbar und eingeschlossen |
| `target` | ja | die gesuchte Zahl — **muss auf einem Feld liegen** |
| `step` | nein (1) | Abstand zwischen zwei Feldern |
| `label_every` | nein (1) | jedes wievielte Feld seine Zahl trägt; dazwischen stehen Striche |

**Felder, kein freies Ziehen.** Für Klasse 1 wäre millimetergenaues Ziehen auf
einer Linie eine Feinmotorik-Prüfung statt einer Rechenaufgabe. Jedes Feld ist
ein eigener Knopf und damit auch mit der Tastatur erreichbar.

**Höchstens 21 Felder** — `(max - min) / step + 1`. Ein Strahl von 0 bis 20 in
Einerschritten ist das Maximum; für größere Bereiche `step` erhöhen.

**`target` muss auf dem Raster liegen.** Bei `step: 2` ist die 7 zwischen zwei
Feldern und nicht antippbar — die Datei läuft in den Fehlerpfad. Das ist
Absicht: Eine Aufgabe, die kein richtiges Feld hat, sähe vollständig aus und
wäre nicht lösbar.

**`label_every` steuert die Schwierigkeit**, nicht die Optik. Mit `1` liest das
Kind die Zahl ab, mit `5` muss es von der nächsten Marke aus weiterzählen. Das
erste und das letzte Feld tragen immer ihre Zahl — sonst hätte der Strahl keine
Enden.

`target` eignet sich besonders für `generated` (Abschnitt unten): Steht dort
`"target": "{ziel}"`, setzt die Engine die gezogene **Zahl** ein, nicht ihre
Zeichenkette. Damit erzeugt eine einzige Vorlage beliebig viele Fassungen
derselben Aufgabe.

### 5.9 `pokemon_catch` (inline)

Der Pokéball-Wurf — ein reiner Belohnungsmoment, kein Lerninhalt. Meldet
`kind: 'story'`, steht nicht in `SCORED_EVENT_TYPES` und beeinflusst die
Sterne nicht ([ADR-015](../../docs/decisions/015-eigener-eventtyp-statt-franchise-game.md)).

Gespielt wird mit dem Finger wie im Vorbild: Der Ball wird angefasst und
weggewischt — die **Richtung** des Wischers bestimmt, wohin er fliegt, sein
**Schwung** wie weit. Über die Tastatur wirft der Knopf unter der Bühne mit
Zielhilfe. Der `intro`-Text sollte das Wischen benennen, nicht das Antippen.

Das Ziel läuft nicht durch, es steht auf einem von **drei Plätzen** (links,
Mitte, rechts) und springt alle paar Sekunden auf einen anderen. `speed` steuert,
wie lange es jeweils stehen bleibt — nicht, wie schnell es läuft.

```json
{
  "type": "pokemon_catch",
  "config": {
    "targets": [
      { "sprite": "pikachu/pikachu_neutral.png", "name": "Pikachu" },
      { "sprite": "rattfratz/rattfratz_neutral.png", "name": "Rattfratz" }
    ],
    "ball": "pokeball.png",
    "ball_blink": "pokeball_blink.png",
    "speed": "normal",
    "intro": "Wisch den Ball mit dem Finger zu Pikachu!"
  }
}
```

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `targets` | ja, mind. 1 | mögliche Ziele — eines wird beim Öffnen gezogen; `sprite` wie bei Dialog-Sprites relativ zu `sprites/` |
| `ball` | ja | Dateiname unter `props/`, Taste dunkel |
| `ball_blink` | nein | Dateiname unter `props/`, Taste rot leuchtend — fehlt sie, blinkt es nicht, alles andere läuft weiter |
| `speed` | ja | `langsam` \| `normal` \| `schnell` — Standzeit auf einem Platz, kein freier Zahlenwert im Content |
| `intro` | ja | Ansagetext über der Bühne; er blendet nach ein paar Sekunden aus |
| `intro_audio_path` | nein | Aufnahme zur Ansage, relativ zum Welt-Ordner (`audio/voices/…`) — **setzt das Vertonungswerkzeug selbst**, siehe unten. Fehlt sie, spricht die Gerätestimme |

**Die Ansage wird mitvertont.** Das Werkzeug unter `voice-tools/` sammelt neben
den Dialogzeilen auch diesen `intro`-Text ein — gesprochen vom Besetzungseintrag
`erzaehler`, geschrieben nach `intro_audio_path`. Von Hand einzutragen ist da
nichts.

**Kein `ball_blink`-Ableiten aus `ball`.** Ein stillschweigendes `_blink` am
Dateinamen ist die Sorte Regel, die niemand findet, wenn das Bild mal anders
heißt.

**Keine Lernstufen-Varianten.** Ein Belohnungsmoment skaliert nicht mit der
Lesefähigkeit — die Konfiguration ist inline wie bei `dialog` und `reward`.

### 5.10 `platformer` (ab V2)

**Wiederverwendbare Physikbauteile:** `search_physics_components` liefert die
Code-Rezepte, `get_physics_component(id, version)` Parameter, Medienplätze,
Körpernamen und Beispiel. Statt Körper und Gelenke je Level neu zu erfinden,
setzt der Autor beim `apply_changes` (Mission direkt oder Varianten/Pool eines
Platformer-Inhalts) `physics_profile.mechanisms`, z. B.:

```json
{"id":"wippe1","recipe":"seesaw","version":1,"position":{"x":6,"y":3},"parameters":{"half_length":1.8},"media":{"beam":"wippe.webp","pivot":"lager.webp"},"sounds":{"joint":"lager.wav","impact":"holz.wav"}}
```

Das Physikprofil Version 2 enthält weiter seine gewöhnlichen Listen und einen
wirklichen Ausgang. Die Konstruktoren ergänzen sie vor der normalen
Schemavalidierung; gespeicherte Releases enthalten ausschließlich die
expandierte Konfiguration, keine Sonder-Engine. Instanznamen präfixieren
Körper und Gelenke. Medien müssen als normale Weltmedien berechtigt sein und
zur Kollisionsform passen; alle gewöhnlichen Physik-/Budgetgrenzen gelten.
Beim Ändern eines schon expandierten Profils zunächst die bisherigen Teile
mit diesem Instanzpräfix ersetzen, nicht ein zweites Mal hinzufügen. Keine
Mechanismus-Parameter in dynamisch erzeugten Zahlentemplates.

Creator können über `register_physics_component(recipe, shared)` eigene
Kombinationen der vorhandenen Körper-, Gelenk-, Pfad-, Platten-, Bruch-, Brems-
und Auftriebsprimitive registrieren. Die Version ist unveränderlich; geänderte
Inhalte erzeugen eine neue ID. Standardmäßig `shared: false`; `shared: true`
benötigt `community:publish` und veröffentlicht das medienfreie Rezept in der
Creator-Bibliothek, nicht die Welt. Die Suche und der Abruf prüfen Eigentum
beziehungsweise diese Freigabe. Das Feld `fragment` enthält lokale Koordinaten
und benannte Bild-/Tonplätze, nie Dateien, Medien-IDs oder Skripte. `get_schema`
nennt Format und Grenzen, `get_physics_component` die konkreten Plätze und ein
Aufrufbeispiel. Beim Einsetzen werden alle internen IDs präfixiert, Positionen
übersetzt und reale Weltmedien gebunden. Die normalen Validierungen bleiben
verbindlich; neue physikalische Verhaltensweisen brauchen weiterhin Engine-Code.


Ein Kletterlevel mit Laufen und Springen und Fundsachen fürs Lager. Neue Welten bauen ohne Fragentore und setzen Fragen als eigene Events zwischen zwei Level; die 0 bis 5 Tore sind das Altformat für bestehende Welten ([ADR-050](../../docs/decisions/050-klettern-als-eventtyp.md)). Inline in der Mission oder ausgelagert mit Lernstufen und Pool. Mit mindestens einem Tor meldet es `kind: 'scored'` und zählt für die Sterne, ohne Tor `kind: 'story'`. Sterne ohne Tore gibt der [Fundmodus](#sterne-sammelziel-feier-und-entdeckung) der Mission. Alle Fassungen haben Tore oder keine.

```json
{
  "type": "platformer",
  "config": {
    "level": [
      "....................|...........",
      "....................|...........",
      "....................|...........",
      "....................|...........",
      "....................|.....?....*",
      "............11..22..|........===",
      ".S..ooo..!..........|..o.o....T.",
      "################################",
      "################################",
      "################################"
    ],
    "gates": [
      {
        "question": "Welches Tier kann fliegen?",
        "answers": [{ "label": "Hase" }, { "label": "Möwe" }],
        "correct_index": 1
      }
    ],
    "loot": { "thread": "garn", "button": "knopf" }
  }
}
```

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `level` | ja | 10 bis 40 gleich lange Zeilen mit 20 bis 160 Zeichen, ein Zeichen je Kachel |
| `gates` | je Tor im Level | Von links nach rechts: `question`, 2 oder 3 `answers` mit `label` (höchstens 24 Zeichen), `correct_index` ab 0, optional `question_audio_path` |
| `loot` | nein | Rohstoff-IDs für `thread` (Fäden), `button` (Knöpfe) und `treasure` (Fundstücke). Jede Art im Level braucht einen Eintrag und umgekehrt |
| `lines` | nein | Höchstens zehn Zeilen unterwegs: `at` (Spalte ab 0), `speaker_name`, `text`, optional `audio_path`. Erscheinen als Sprechblase am Begleiter, sobald die Figur die Spalte erreicht, einmal je Lauf |
| `look` | nein | Bilder für Figur, Begleiter, Abschnitte, Ebenen und Kacheln, siehe unten. Was fehlt, steht als einfache Form in den Farben der Welt |

| Zeichen | Bedeutung |
|---|---|
| `.` | Luft |
| `#` | fester Boden |
| `=` | Brett, trägt nur von oben |
| `~` | federnde Markise |
| `^` | Absturz, zurück zum Haltepunkt |
| `S` `T` | Start und Tür am Ziel, je genau einmal |
| `C` | Haltepunkt |
| `o` `*` `$` | Faden, Knopf, Fundstück |
| `?` | Kästchen mit drei Fäden |
| `!` | Beginn eines Fragentors, zugleich Haltepunkt (Altformat) |
| `1` `2` `3` | Antwortblöcke |
| `\|` | Schranke des Tors |
| `x` | Kiste |
| `M` `F` `G` | Kästchen mit Nadelmagnet, Flitzeschuhen, Riesenknopf |
| `w` `W` | Schnittling, Schnittling mit Licht |
| `u` `a` `b` | Aufwind, trägt nur mit Schirm (`glide`). `u` weht immer, `a` und `b` wechseln sich alle zwei Sekunden ab |
| `l` `L` | Leuchtfläche. `l` trägt im Schein der Laterne (`light`), `L` nur im Licht eines Schnittlings `W` und auch nur mit Laterne: höchstens 4 Kacheln neben dem Boden, auf dem er hin und her läuft. Seinen Laufweg kurz halten, sonst wartet man lange. Ringsum ist es dunkel |

**Schirm und Laterne:** Der Server prüft das Level mit den Kräften, die `progression` für diese Mission oder ihr Gebiet mit `item_owned` verlangt, und zusätzlich mit jeder Kraft, die ein Spieler der Welt schon haben kann. Verlangt sie keine, muss der Weg zur Tür ohne Schirm und Laterne gehen. Abzweige mit Fundsachen dürfen eine Kraft brauchen, die niemand verlangt. Mit Schirm fällt die Figur langsam und kommt viel weiter, einen eigenen Knopf gibt es nicht.

**Ein Tor lesen oder pflegen** (Altformat, in neuen Welten nicht mehr bauen): Zuerst `!`, dann je Antwort ein waagerechtes Stück aus 2 bis 4 gleichen Ziffern, dann eine Spalte `|` vom oberen Rand bis auf `#`. Unter der Schranke bleibt die Spalte bis zum unteren Rand fest. Die Antwortblöcke zwei Kacheln über den Boden setzen. Wer 0,6 Sekunden auf einem Block steht, antwortet. Falsch zählt einen Fehler, danach geht es weiter.

**Sprünge:** So viele freie Kacheln darf eine Lücke haben, je nachdem, wie viel höher das Ziel liegt. Die Figur braucht zum Stehen zwei freie Zeilen, für einen vollen Sprung fünf Zeilen über dem Boden, bis hinüber.

| Absprung | gleich hoch | 1 höher | 2 höher | 3 höher | tiefer |
|---|---|---|---|---|---|
| Auf dem Weg zu Tür, Haltepunkt und Antwort | 3 | 3 | 3 | 2 | 3 |
| Zu Fundsachen und zurück auf den Weg | 4 | 4 | 3 | 2 | 5 |
| Mit Schirm | 8 | 6 | 4 | 2 | 2 mehr je Zeile |

Höher als drei Kacheln geht es nur von einer Markise (`~`), bis zu sechs Kacheln hoch und drei weit. Eine Markise auf gleicher Höhe mit dem Boden daneben einbauen, nicht versenkt. Unter einer Decke wird der Sprung kürzer: bei vier freien Zeilen 3, 2 und 2 Kacheln für 0, 1 und 2 höher, bei drei freien Zeilen 2 und 1, bei zwei freien Zeilen 1. Ein `^` auf Laufhöhe, also eine Zeile über dem Boden, kostet beim Überspringen zwei Kacheln, weiter unten nichts.

**Vorgehen:**

1. Boden: Wege aus `#` mit Höhenwechseln von höchstens drei Kacheln, in jede Lücke unten `^` oder nichts.
2. Tore: Zwischen `!` und `|` 12 bis 18 Spalten ebener Boden, die Antwortblöcke mit mindestens zwei Kacheln Abstand.
3. Haltepunkte `C` etwa alle 30 Spalten, höchstens 40. Start und Tore zählen mit.
4. Fäden `o` entlang des Wegs und über Sprüngen, höchstens vier Zeilen über dem Boden. Knöpfe und Fundstücke auf kleinen Umwegen.
5. Hindernisse zuletzt: Kisten, Schnittlinge, Markisen, Bretter. Danach `validate_draft` aufrufen und die gemeldete Stelle ändern.

Richtwert sind 60 bis 90 Sekunden Spielzeit, das sind etwa 100 bis 150 Spalten mit zwei oder drei Toren. Verlieren und Zeitdruck gibt es nicht, nach drei Stürzen hilft eine Brücke.

**Ausstattung mit `look`:** Jedes Feld ist freiwillig, Maße und Prompts stehen in [ASSET_REQUIREMENTS.md, Abschnitt 11](ASSET_REQUIREMENTS.md#11-klettern-platformer).

| Feld | Bedeutung |
|---|---|
| `hero` | `idle` (Standbild), `run` (2 bis 8 Laufbilder), `jump`, je `{ "sprite": … }`. Ein Standbild allein reicht. `stride` (Zahl von 1 bis 4, ohne Angabe 1.7) sagt, wie viele Kacheln die Figur je Durchgang aller Laufbilder zurücklegt |
| `companion` | `{ "sprite": … }`. Schwebt neben der Figur und spricht die `lines`. Ohne ihn hängt die Sprechblase an der Figur |
| `segments` | Abschnitte des Wegs mit `from`, `to` (Spalten ab 0, beide zählen mit), `name` und optional `facade` (`{ "prop": … }`). Sie decken alle Spalten lückenlos ab |
| `layers` | 1 bis 3 Hintergründe `{ "background": … }`, der hinterste zuerst |
| `tiles` | `thread`, `button`, `treasure`, `critter`, `box`, `door`, `checkpoint`, `platform`, `solid`, `chimney`, `crate`, `glow`, `gutter`, je `{ "prop": … }` |

Die begehbare Oberkante liegt am oberen sichtbaren Bildrand. `platform` (Brett), `solid` (Dachkante und freie Blöcke), `chimney` (schmaler Aufbau auf festem Boden) und `gutter` (Rinne) liegen in den vorgezeichneten Streifen. `crate` ist die zerbrechliche Kiste `x`, `box` das Kästchen mit Inhalt. `glow` leuchtet auf tragenden Stufen und bleibt sonst blass. Fehlende Bilder ersetzt der Browser durch gezeichnete Formen.

**Farbe zurückbringen:** Mit `segments` beginnt das Level grau. Jeder Faden färbt seine Umgebung, nach dem letzten Faden eines Abschnitts blüht er ganz auf und sein Name erscheint. Ein Abschnitt ohne Fäden ist von Anfang an bunt. Ohne `segments` bleibt alles durchgehend farbig. Abschnitte dort trennen, wo die Dachhöhe wechselt, denn eine Fassade hat nur eine Dachkante.

**Zeilen unterwegs:** Mindestens 25 Spalten Abstand lassen, eine neue Zeile verdrängt die laufende. Ein Tor beendet sie ebenfalls, deshalb nicht kurz vor `!` setzen.

**Dunkle Stellen:** Um Leuchtflächen (`l`, `L`) ist es dunkel, drei Spalten zu jeder Seite und drei Zeilen darüber.

**Lager:** Fäden kommen bei jedem Lauf ins Lager, Knöpfe und Fundstücke je Mission einmal. Deshalb steht in einer Mission höchstens ein Level mit Knöpfen oder Fundstücken. Ein Missionsziel `collected_at_least` zählt, was im Lauf gefunden wurde. Mehr als den Höchstertrag eines Laufs lehnt die Prüfung ab. Er zählt nur Erreichbares, bei mehreren Fassungen die ärmste. Der Fortschrittsnachweis rechnet mit derselben Menge.

**Prüfung:** `validate_draft` läuft jedes Level einer Mission ab, jede Fassung einzeln. Der Pfad nennt die Zeile ab 0 (`/level/7`), der Hinweis Zeile und Spalte ab 1 und was zu tun ist. Gemeldet wird die erste verletzte Regel, deshalb nach jeder Änderung neu prüfen. Die Prüfung ist etwas strenger als das Spiel.

| Code | Bedeutung und Abhilfe |
|---|---|
| `invalid_tiles` | Form: Zeilenlänge, unbekanntes Zeichen, Bau eines Tors |
| `unreachable_answer` | Bei geschlossener Schranke kommt die Figur nicht auf einen Antwortblock. Block tiefer setzen oder eine Stufe davor bauen |
| `unreachable_goal_tile` | Haltepunkt, Tor oder Tür sind vom Start aus nicht zu erreichen. Lücke verkleinern oder Plattform einsetzen |
| `level_dead_end` | Von hier führt kein Weg mehr weiter. Stufe hinaus bauen oder die Grube unten öffnen, ein Sturz führt zum Haltepunkt zurück |
| `gate_bypass` | Unter der Schranke führt ein Gang hindurch. Spalte bis zum unteren Rand mit `#` füllen |
| `loot_mismatch` | Fundsachen im Level ohne Eintrag in `loot` oder umgekehrt |
| `unreachable_goal` | `collected_at_least` verlangt mehr, als ein Lauf hergibt |
| `unreachable_item` (Hinweis) | An diese Fundsache kommt niemand heran, auch nicht mit allen Kräften der Welt |
| `long_section` (Hinweis) | Mehr als 40 Spalten ohne Haltepunkt |
| `unused_line` (Hinweis) | Eine Zeile aus `lines` steht hinter der Tür |

### Varianten-Regel (gilt für jede ausgelagerte Datei)

`variants` enthält mindestens eine Variante. Verwende ausschließlich IDs aus `world_config.json → difficulty_levels` und belege beim Erstellen einer Welt jede angebotene Stufe. Die Engine wählt die aktive Stufe. Fehlt diese, warnt sie und spielt die erste vorhandene Variante in JavaScript-Eigenschaftsreihenfolge.

Innerhalb einer Lernstufen-Variante darf zusätzlich `pool` oder `generated`
stehen — Abschnitt „`pool` und `generated`" unten. `variants` bleibt dabei die
Lernstufe; die beiden neuen Schlüssel deuten sie nicht um.

**Beispiel — vollständige ausgelagerte Event-Datei:**

```json
{
  "event_id": "kompass_001",
  "type": "multiple_choice",
  "learning_objectives": ["he_gs1_su_orientierung"],
  "variants": {
    "matrose": {
      "question": "In welche Richtung zeigt die Nadel vom Kompass immer?",
      "question_simple": "Wohin zeigt der Kompass?",
      "options": [
        { "label": "Norden", "image": "antwort_norden.png" },
        { "label": "Süden", "image": "antwort_sueden.png" },
        { "label": "Osten", "image": "antwort_osten.png" },
        { "label": "Westen", "image": "antwort_westen.png" }
      ],
      "correct_index": 0
    },
    "navigator": {
      "question": "Welcher Kompass funktioniert auf der Grand Line nicht zuverlässig?",
      "options": [
        { "label": "Log Pose" },
        { "label": "Standardkompass" },
        { "label": "Eternal Pose" },
        { "label": "Sternennavigation" }
      ],
      "correct_index": 1
    },
    "kapitaen": {
      "question": "Was bestimmt die Route eines Log Pose primär?",
      "options": [
        { "label": "Magnetfeld der nächsten Insel" },
        { "label": "Windrichtung" },
        { "label": "Sonnenstand" },
        { "label": "Strömung" }
      ],
      "correct_index": 0
    }
  }
}
```

### `pool` und `generated` — Variation innerhalb einer Lernstufe

Damit die zweite Runde derselben Episode nicht Zeichen für Zeichen die erste
ist, kann eine Lernstufen-Variante statt einer einzelnen Aufgabe einen der
beiden folgenden Schlüssel tragen. **Beide sind optional** — eine Variante
ohne `pool` und ohne `generated` ist weiterhin genau eine Aufgabe, wie oben.
Details und Begründung: [ADR-016](../../docs/decisions/016-variationssystem-im-ablauf-geruest.md).

**`pool`** — mehrere handgeschriebene Fassungen. Frage und Antworten sind
immer ein Paket, nie einzeln gemischt. Jedes Element trägt zusätzlich zu den
sonst üblichen Feldern eine `id`, eindeutig innerhalb des Pools:

```json
{
  "event_id": "reim_001",
  "type": "multiple_choice",
  "learning_objectives": ["he_gs1_deu_reime_erkennen"],
  "variants": {
    "jungtrainer": {
      "pool": [
        {
          "id": "haus_maus",
          "question": "Was reimt sich auf „Haus"?",
          "options": [
            { "label": "Maus" },
            { "label": "Baum" },
            { "label": "Tisch" },
            { "label": "Ball" }
          ],
          "correct_index": 0
        },
        {
          "id": "baum_traum",
          "question": "Was reimt sich auf „Baum"?",
          "options": [
            { "label": "Traum" },
            { "label": "Haus" },
            { "label": "Stuhl" },
            { "label": "Buch" }
          ],
          "correct_index": 0
        }
      ]
    }
  }
}
```

Die Engine wählt pro Durchlauf eine Fassung, meidet dabei die zuletzt
benutzten (bis zu drei, solange der Pool größer ist) und zeigt bei
wiederholtem Spielen erkennbar eine andere Fassung — auch die
Antwortreihenfolge steht dann nicht mehr an derselben Stelle.

**`generated`** — Vorlage plus Zahlenbereiche plus Bedingungen, für
Aufgaben, die sich rechnen statt schreiben lassen (Mathematik, Phase 3):

```json
"generated": {
  "template": {
    "question": "{a} + {b} = ?"
  },
  "ranges": {
    "a": { "min": 1, "max": 10 },
    "b": { "min": 1, "max": 10 }
  },
  "constraints": [
    { "left": "a", "operator": "<=", "right": "b" }
  ]
}
```

`{name}`-Platzhalter in jedem Textfeld der Vorlage werden gegen die gezogenen
Werte aufgelöst. `constraints` ist optional; jede Bedingung vergleicht einen
gezogenen Wert (`left`) mit einer Zahl oder einem anderen gezogenen Wert
(`right`) über `<`, `<=`, `>`, `>=`, `==` oder `!=`.

**Steht ein Platzhalter allein im Feld, kommt eine Zahl heraus, kein Text.**
`"question": "Wo liegt die {ziel}?"` ergibt einen Satz, `"target": "{ziel}"`
dagegen die Zahl `14`. Das ist der Unterschied zwischen einem spielbaren
Zahlenfeld und dem Fehlerpfad — Felder wie `target`, `min` oder `correct_index`
erwarten Zahlen und würden eine Zeichenkette zurückweisen. Für Textfelder
ändert sich nichts: Dort steht der Platzhalter praktisch nie allein.

🟡 `generated` kennt weiterhin keinen abgeleiteten Wert (z. B. die Summe `a+b`
als eigene Antwort) — nur gezogene Bereichswerte lassen sich einsetzen. Für
`sorting` und `number_line` reichte das; ein Rechen-Typ, der Aufgabe **und**
Ergebnis erzeugen muss, braucht die Erweiterung. Sie ist bewusst offen und
keine Lücke, die stillschweigend umgangen werden sollte.

**Beide Erweiterungen sind reine Autoren-Werkzeuge.** Eine Event-Komponente
bekommt in jedem Fall eine fertig aufgelöste, einzelne Aufgabe — sie sieht
weder `pool` noch `generated` noch eine Fassungs-`id`.

---

**Physikprofil Version 2 (`physics_profile.version: 2`):** Optionales Profil für gemeinsame Bewegung mit Seil, Zuglast, Träger, Griffen und Stab. Felder: `world` (wie Version 1, zusätzlich kinematische Körper für Träger), `art`, optional `contact_sounds`, `movement` (`tool`: `none`, `rope` oder `staff`; `actions` aus `move`, `jump`, `grip`, `tool`; `rope` mit `graphic` `strand`/`hair`/`yoyo` und Zug-/Steuerwerten; `staff` mit Längen-, Motor- und Balancegrenzen), `grips` (Leitern und Flächen für Aufwärtsrichtung), `anchors` (Modus `carry`, `pull`, `pivot` oder `push`, jeweils `position` in Weltmetern oder `body` mit `local`; `pull`/`push` brauchen einen dynamischen Körper, `carry` einen bewegten), `paths` (kinematischer Körper startet bei `points[0]`; hält an, bevor er einen dynamischen Körper einklemmt), `switches` (nur für Zuganker) und `exits` (Sensor mit `art`). Zusätzlich optional: `plates` (Druckplatten als statische Sensoren mit `hold` `momentary` oder `latch`), `exits[].alternatives` (je Alternative gemeinsam erforderliche `switches`/Platten-IDs und `targets` auf statische Zielsensoren; Ausgang gilt, sobald eine Alternative erfüllt ist), `breaks` (`id`, `joint`, `at_tick`: einmalige Freigabe eines vorab definierten Gelenks) und `fluid` (`water`-Definition mit `baseline`, optional `level`-Pegelkurve, `waves`-Zügen mit `physical` und Anteilen `amplitude`/`wavelength`/`direction`/`period`, `flows`-Abschnitten; `swimmer` mit `surface_band`, `stroke_speed`, `climb_out_speed`; `floaters` mit dynamischem Körper `body`, `mass`, `linear_drag`, `buoyancy_factor`). Dieselbe `water`-Definition nutzt die Bootsfahrt in `hill-sailing-v1` (dort in Meterachsen y nach oben, im Kletterlevel ausdrücklich nach y unten umgerechnet). Bewegungsmodi erweitern `MOVEMENT_MODES` um `swim` (Index 8). Reserviert sind Körper-IDs mit `terrain_`, `platformer_`, `staff_`, `anchor_`, `grip_` sowie die Materialien `platformer_terrain`, `platformer_player`, `platformer_staff`. Der Spielstand hält Eingabeänderungen mit Tick, quantisierten Achsen, Modus und gehaltenen Aktionen; alte Version-1-Profile und Level ohne Profil bleiben unverändert.

**Hill-Climb-Profil `hill-sailing-v1`:** Endliches Segelprofil (`mode distance`, `brake_control: true`, `allow_upgrades: false`, keine Münzen, keine Aufrüstung, kein Anhänger, kein Endlosmodus). `sailing` enthält `hull_asset_id`, `hull_half_length`, `hull_half_height`, `mass`, getrennte `support_points` (`bow`/`stern`), `spring`, `damping`, `max_buoyancy_force`, `sail_force`, `wind_direction` (±1), optional `crosswind`, `water_drag`, `sail_response`, `sail_decay`, `tilt_limit`, `water` (gemeinsame Definition mit mindestens einem physischen Wellenzug), aufsteigende `safe_marks` (`id`, `x`, `y`; erste am oder vor `track_start_x`), optional `paddle` (`boost_ticks`, `charge_ticks`, `thrust_factor`; Standard 30/300/0,5), `track_start_x`, `finish` (`arrival` oder `breakthrough` mit `breakthrough {x, min_speed}`), `pursuit {start_gap, speed, catch_gap, acceleration}` (nicht zusammen mit `projectiles`), `projectiles` (je `id`, `at_x`, `warn_ticks`, `flight_ticks`, `from`, `to`, `radius`; jede Salve braucht eine sichere Marke davor, Ziel wird nach Warnung nicht nachgeführt), `obstacles {id, from_x, to_x, slow}` in aufsteigender Reihenfolge und `routes` als erlaubte Varianten-Kennungen. Gespeicherte Fahrten tragen `profile: hill-sailing-v1`, optional `route` (muss in `routes` stehen) und dieselben `actions` wie die Fahrt (nur Eingaben, Paddelflanken aus dem Wechsel von `nitro`).
### 5.11 `memory` (ab V2)

Drei bis acht Paare aufdecken. Inline steht die Aufgabe in `config`. Mit `config.ref` liegt sie in einem Objekt der Art `memory` mit Fassungen je Lernstufe unter `variants`. Eine Fassung kann auch einen `pool` mit einer eindeutigen `id` je Aufgabe enthalten.

```json
{
  "type": "memory",
  "config": {
    "question": "Finde, was zusammengehört.",
    "pairs": [
      { "first_image": "anker.png", "second": "Anker" },
      { "first": 3, "second_image": "drei-punkte.png" },
      { "first_image": "boje.png" }
    ]
  }
}
```

- Die erste Karte braucht `first` (Text oder Zahl) oder `first_image` (Antwortbild). Für die zweite Karte sind `second` und `second_image` verfügbar. Fehlen beide, wird die erste Karte verdoppelt. Eine Karte darf Bild und Text zugleich tragen.
- Derselbe Text (getrimmt und kleingeschrieben) oder dieselbe Bild-ID darf nur in einem Paar vorkommen. Zahlen werden mit Dezimalkomma dargestellt und als angezeigter Text verglichen.
- `question_simple` und `question_audio_path` sind freiwillig. `speak_cards: true` liest den Kartentext beim Aufdecken vor, sofern Ton aktiviert ist. Die Vorgabe ist `false`.
- Bindbar sind die Fragefelder, die ganze Liste `pairs`, `first` und `second` als Text oder Zahl und beide Bildfelder als Medienverweise der Rolle `answer`. `get_schema("memory", 2)` enthält ein Beispiel mit Datenpool.
- Ein Fehlgriff zählt, wenn der Partner der zuerst aufgedeckten Karte schon einmal offen lag. Bis einschließlich `floor(pairs.length / 2)` Fehlern zählt die Aufgabe für den Stern. Die Ausgabe `answer` enthält die ursprünglichen Paarnummern ab 1 in Fundreihenfolge.

---

### 5.12 `light_sequence` (ab V2)

Lichter nachtippen oder ein Muster fortsetzen. Inline steht die Aufgabe in `config`. Mit `config.ref` liegt sie in einem Objekt der Art `light_sequence` mit Fassungen je Lernstufe unter `variants`, wahlweise mit einem `pool`.

```json
{
  "type": "light_sequence",
  "config": {
    "question": "Wie geht das Muster weiter?",
    "mode": "continue",
    "signals": [
      { "id": "kreis", "label": "Kreis" },
      { "id": "dreieck", "label": "Dreieck" }
    ],
    "sequence": ["kreis", "dreieck", "kreis", "dreieck", "kreis", "dreieck"],
    "hidden": 2
  }
}
```

- `signals` hat 2 bis 5 Einträge mit eindeutiger `id` und `label`, `image` (Antwortbild, transparent freigestellt, ohne Farbfläche dahinter dargestellt) ist freiwillig. Farbe, Ton und ohne Bild auch die Form folgen fest der Reihenfolge in `signals`: blauer Kreis, oranges Dreieck, grünes Quadrat, lila Raute, gelbes Sechseck. `label` passend dazu oder neutral benennen, nie mit einer anderen Farbe.
- `sequence` hat 3 bis 10 Einträge, jeder die `id` eines Signals.
- `mode: "repeat"` startet automatisch nach der Frage, bei ausgeschaltetem Ton oder Wiedergabefehler sofort. Während des Zeigens sind Eingabe und Wiederholung gesperrt. Die Folge beginnt bei `start_length` (Vorgabe 2) und wird nach jedem Erfolg eins länger, bis sie ganz ist. Nach einem Fehler leuchtet dieselbe Länge erneut. `hidden` ist hier nicht erlaubt.
- `mode: "continue"`: Die Folge steht als Reihe da, die letzten `hidden` Plätze (1 bis 3, Pflicht) sind leer und werden der Reihe nach gefüllt. Davor bleiben mindestens drei sichtbar. `start_length` ist hier nicht erlaubt.
- Jeder Fehltipp kostet den Stern. „Noch einmal zeigen“ kostet nichts. Die Ausgabe `answer` nennt je Platz die zuerst getippte Signal-ID.
- Bindbar sind die Fragefelder, die ganze Liste `sequence` und einzelne Einträge als Text. `get_schema("light_sequence", 2)` enthält ein Beispiel mit Datenpool.

### 5.13 Interaktive Medien und Bilderbuch (V2)

**Präsentationsprofile (Erzählbühne):** `dialog`, `storybook`, `multiple_choice`, `reward` und `image_search` akzeptieren statt ihrer bisherigen Zeichenkette zusätzlich ein Objekt `{"version":1,"preset":"ConversationScene"}` mit optional `session_id`, `stage_ref`, `bindings` (Rolle auf `{id,version}` aus `world_config.presentation`) und `overrides` (nur freigegebene Stilfelder). `interaction_scene` und `gesture` akzeptieren dasselbe Objekt direkt. Ohne Profil bleibt der bisherige Pfad samt Speicherform gültig. Weltdefinitionen stehen versioniert unter `world_config.presentation` nach `theme`, `location`, `character`, `object`, `motion` und `preset`; Referenzen nennen `id` und `version`. Ein Profil und freie Legacy-Ebenen (`scene`, `pages[].layers`, nichtleere `scenes[].layers`) schließen sich im selben Ereignis aus. `interaction_scene.scenes[]` trägt optional `stage` (gemeinsame Form `$defs.scene_stage`, `$defs.storybook_stage` ist ein Verweis darauf) und `duration_ms` (500–120000); bei aktiver Bühne bleibt `layers` leer. `actions[].zone.object_id` bindet eine Zone an ein Objekt derselben Szene (lokales Rechteck, inverse Transformation derselben Pose). Das Profil `presentation` der Reveal-Darstellung heißt im Schema jetzt `$defs.presentation_reveal`.

**Wimmelbild:** Die bestehende Bildsuche bleibt unverändert, wenn keine neuen Felder gesetzt sind.
`mode: "explore"` bietet freies Erkunden ohne Wertung; optional `find_count` als Freigabebedingung.
`mode: "listen_find"` spielt `prompt_sound_asset_id` (sfx) als Suchreiz ab. `required: false`
kennzeichnet freiwillige Hotspots; `find_count` und `find_all` beziehen sich nur auf Pflichtziele.
`max_zoom` 1–6, `image_aspect` 0.4–3 (Breite/Höhe, Standard 16:9). Finger/Maus/Pfeiltasten
verschieben, Pinch/Rad/Knöpfe zoomen; die Trefferfläche bleibt am Bild. Jede Zone hat
weiterhin x/y/radius (Prozent), optional `shape: "rectangle"` mit width/height oder
`shape: "polygon"` mit 3–24 Koordinatenpaaren. `description`, `audio_path` (voice) und
`sound_asset_id` (sfx) sind unabhängig. `layer` definiert ein eigenes Objekt mit
`sprite`, x/y (Mitte), width/height (Prozent) und optional `frames` aus sprite/duration_ms.
Hintergrund bei beweglichen Objekten **ohne statisch eingebranntes Objekt** erzeugen.
`hide_after` blendet Ziel und Objekt nach der Animation aus. Mit `motion` am Ziel
kann sich die separate Ebene über `waypoints` bewegen: pro Wegpunkt x/y (Bildprozent,
Mitte des Sprites) und duration_ms (100–10000); maximal 24 Wegpunkte.
`motion.during: "follow"` (Standard) bewegt die Treffermitte und ein etwaiges Polygon
mit der Ebene, `"disabled"` sperrt Pointer- und zugängliche Zieltreffer während
der Bewegung. Einmal beendete Wege bleiben am Endpunkt, erneute Entdeckung spielt
dort die Medien; bei hide_after bleibt das Objekt verborgen. Reduzierte Bewegung
setzt ohne Zwischenbewegung an den Endpunkt. Freies Erkunden direkt inline anlegen.

**Klangwerkstatt:** `light_sequence` behält die beiden alten Modi. Neue Modi
`free_play` (keine Bewertung, sequence darf leer sein), `guided_melody` (visuelle Hilfe,
`show_hint: false` für Hör-/Merkmodus) und `rhythm` (optionales `timing_ms` in
streng ansteigenden Millisekunden ab der ersten Note und `timing_tolerance_ms`, Default
600 ms). `count_taps` (ein Pad, Folge mit derselben ID in der erwarteten Anzahl,
Tippanzahl prüfen und korrigieren, ohne Zeitdruck) eignet sich für Silben und Impulse.
Sonst 2–24 Pads, Folgen bis 64; `step_ms` 150–3000. Pads dürfen
`sound_asset_id` (sfx), `shape`, `color` (#RRGGBB), `key` (eindeutige Taste),
`x`/`y`/`size` (Prozent) definieren. Mit `instrument_background` (background)
müssen die Pads positioniert sein. Optional `hit_shape: "circle"`, `"rectangle"`
oder `"polygon"` mit 3–24 `hit_polygon`-Punkten (Prozent innerhalb des Pad-Quadrats,
nicht des Gesamtbildes) setzt dieselbe sichtbare und anklickbare Kontur; Tastatur-
und Controller-Bestätigung funktionieren über den fokussierbaren Pad-Button.
Ohne Sample erklingt der vorhandene Signalton.
Ein Pad mit `image` kann `reaction: "swing"` setzen. Das Bild schwingt beim Auslösen des Pads.
Es gibt keine eingebauten Musikwerke. Freies Spiel direkt inline, Aufzeichnung und
Replay bleiben lokal in der laufenden Aktivität. Für Audio-Zuordnung können
`multiple_choice.options[*].sound_asset_id` oder audio_path, ein
`stimulus_sound_asset_id` sowie `word_match.pairs[*]` mit eigenen Audiofeldern
verwendet werden. `memory.pairs[*].first_sound_asset_id` und second_sound_asset_id
erweitern dieselbe Paarmechanik. Audiokarten beim Autor auch mit zugänglicher visueller
Alternative versehen. Keine Mikrofonfunktion.

**Bilderbuch `storybook`:** ungewertete Inline-Erzählung, die jederzeit zum nächsten
Missionsschritt übergeht. Konfiguration:
```json
{"type":"storybook","config":{
  "title":"Die Reise","auto":true,"turn_ms":550,"paper":"cream",
  "pages":[
    {"id":"start","illustration":"<illustration-id>","alt":"Abenteuer beginnt",
      "segments":[{"text":"Wir machen uns auf den Weg.","audio_path":"<voice-id>"}]},
    {"id":"ziel","illustration":"<illustration-id>",
      "segments":[{"text":"Wir sind da!","reading_ms":2500}]}
  ]
}}
```
1–60 eindeutige Seiten-IDs, 1–32 Text-/Sprachabschnitte pro Seite. Sprecherabschnitt
steht als kontrastreiches Overlay über der Illustration; Automatik blättert erst nach
der letzten Passage. Optional cover (cover), turn_sound_asset_id (sfx),
paper cream/white/dark, layout single/spread/comic, Seitenlayout und text_position, Seiten sound_asset_id und spritebasierte layers wie im Wimmelbild.
Ohne Ton/bei Fehler gibt es eine Lesedauer. Zurück, Weiter, Pause/Fortsetzen, Replay,
Automatik aus, Text ein/aus und Überspringen sind jederzeit sichtbar. Buchseiten bleiben
eine normale Erzählsequenz; verpflichtende Aufgaben stehen als eigene Events davor/danach.
Für filmische, bildschirmfüllende Bildfolgen `presentation: "cinematic"` wählen
(Buch bleibt Standard). Pro Seite `camera: {start:{x:0.4,y:0.5,zoom:1.0},end:{x:0.65,y:0.5,zoom:1.3}}`:
x/y sind normierte Bild-Fokuspunkte, Zoom 1–3 setzt auf randloses Cover auf.
`duration_ms` (500–120000) ist Mindestdauer, niemals Abschneiden der Stimme.
`transition` cut/fade/dissolve (Standard dissolve), `transition_ms` 100–5000,
optionale `music_asset_id` (music), `music_volume` 0–1 (Standard 0.65),
`captions` Standard false. Untertitel bleiben zuschaltbar und bei stummem Ton
sichtbar. Reduzierte Bewegung deaktiviert Kamerafahrt und Übergang.
Statt einzelner Kamerapunkte genügt `camera_preset`: static, slow_pan_left,
slow_pan_right, slow_pan_up, slow_pan_down, gentle_zoom_in, gentle_zoom_out.
Explizites `camera` hat Vorrang. Layer können ohne Sprite-Sheet bewegt werden:
`motion_preset` static, float, bob, sway, slide_in_left, slide_in_right, fade_in,
gentle_glow; `motion_ms` 200–20000 (Standard 1100 für Einblenden, 1400 für bob,
sonst 3600), `motion_delay_ms` 0–60000. `parallax_depth` -1 bis 1 (Standard 0
Bildplane, positive Werte Vordergrund, negative Ferne); nur Translation im
Kamerabezug, keine eigenständige Größenänderung. Alle Bewegungen nutzen dieselbe
pausierbare Shot-Zeit; bestehende Sprite-Frames können kombiniert werden.
Für Flugbewegungen im Bild `motion_preset: "fly_path"` plus
`flight: {to:{x:74,y:42}, control:{x:52,y:15}}` verwenden. Bildkoordinaten
0–100 wie Layer-Anker. Optional `from` (sonst x/y des Layers), `control`
für Bézier-Bogen (sonst gerade), `vanish_on_arrival: true`, `sound_asset_id`
(Start-SFX). Optional `flight.impact: {effect:"burst",duration_ms:850,
sound_asset_id:"<sfx-id>"}` mit sparkle/ring/burst, Dauer 300–3000 ms.
Die Flugzeit ist motion_ms (Standard 1600), motion_delay_ms verzögert.
Der Shot endet nicht vor Ablauf der Flug- und Effektzeit. Größe bleibt gleich,
die Ankunftseffekte werden ohne neue Bilddateien erzeugt. Cues werden beim
Überqueren genau einmal abgespielt, Pause beendet laufende Cue-SFX,
Wiederholen/Zurück-und-erneut-Abspielen setzt sie zurück. Reduzierte Bewegung
zeigt den ruhenden Endzustand und einen stationären Effekt.
Für Hoch-/Querformat zentrale Motive mit Randreserve zeichnen. Die Stimme bleibt
schlichter Erzählertext, Musik leiser während der Sprache, keine Textseite vor/nach
einem Shot nötig.
Für ein interaktives Bilderbuch zuerst `storybook` (Einleitung), dann
`interaction_scene` (eine eigenständige Mitmachhandlung), danach ein weiteres
`storybook` (Fortsetzung) in der gleichen Mission anordnen. Das Überspringen
eines Buchabschnitts überspringt damit niemals die echte Handlung. Standard-Gamepads:
Steuerkreuz/Stick bewegt den sichtbaren Fokus, A bestätigt den fokussierten Button.

---

**Ankleiden `dress_up`:** ungewertetes Anziehspiel; Schema und vollständiges Beispiel
über `get_schema("dress_up",2)`. Figur und passende transparente Kleidungsstücke
als sprites (Grundfigur immer bekleidet). `ratio` 0.35–1.5 (Standard 0.65);
normierte Mittelpunktanker `x,y,w,h` in 0–1 für Trefferzonen und Kleidungsbilder.
Ein Kleidungsstück kann mehrere Slots belegen, z. B. Kleid Oberkörper+Beine;
das neue Teil ersetzt automatisch kollidierende Teile. `layer` steuert die
Zeichenreihenfolge (0–100), `thumbnail.sprite` optional für die Vorschau.
Der Schrank liegt dauerhaft unten. Ein horizontales Wischen scrollt nativ, ein
Zug nach oben hebt das Teil aus dem Schrank. Maus kann horizontal scrollen oder
ziehen; alternativ Teil und Ziel antippen, mit × ausziehen oder zurücksetzen.
Optional `wardrobe_background` (Rolle background) als gerenderte leere Schrankkulisse;
`items[].preview_scale` 0.4–1.2 steuert nur die Vorschau, die echten Anker bleiben unabhängig.
`figure.rest_frames`, `blink_frames`, `react_frames` (je 1–12 Sprite-Dateien),
`frame_ms` 80–600, optional `figure.motion_id` für die Reaktion aus der globalen
Animationsbibliothek. Alle Ganzkörperframes müssen dieselbe aufrechte Pose,
Leinwand und Anker besitzen: nur Kopf, Blick und Mimik verändern; niemals
abgetrennte Gliedmaßen oder unterschiedliche Körpergröße. Fehlende optionale
Frames nutzen die Grundfigur, reduzierte Bewegung bleibt beim Ruhebild. Optional konkretes
`goal.required_items` und/oder `goal.required_slots`; ohne Ziel ist das Spiel
frei und jederzeit abschließbar. Keine Bewertung von Geschmack, Körper oder
Erscheinung. Optionale kurze Aufgabe/Vertonung, sonst ikonische Steuerung.

## 6. Vorlesemodus — zwei Textfassungen

Questoria ist auch für Kinder gedacht, die noch nicht lesen können. Dafür gibt
es zwei Modi, die das Kind (oder ein Elternteil) jederzeit umschalten kann:

| Modus | Text | Antworten | Vorlesen |
|---|---|---|---|
| **Bilder & Vorlesen** (Standard) | `text_simple` / `question_simple`, Rückfall auf `text` / `question` | Bild über jeder Antwort, Ziffern 1–4 | automatisch beim Öffnen |
| **Selbst lesen** | `text` / `question` | nur Text, Buchstaben A–D | nur auf Knopfdruck |

**Was das für Autoren heißt:**

- `text_simple` ist **kein Übersetzungsduplikat**, sondern die vorgelesene
  Fassung: kürzere Sätze, weniger Nebensätze, keine Schachtelungen. Eine Zeile
  aus zwei Hauptsätzen ist gut, ein Satz mit drei Kommas ist es nicht.
- Fehlt `text_simple`, liest die Engine `text` vor. Das ist erlaubt und für
  kurze Zeilen richtig — es ist kein Fehler, aber auch keine Ausrede für
  Schachtelsätze.
- `image` bei Multiple-Choice-Antworten ist im Vorlesemodus **die einzige
  Information, die ein nicht-lesendes Kind bekommt.** Fehlt es, sieht das Kind
  eine leere Fläche mit einer Ziffer und rät.
- Vorproduzierte Sprachaufnahmen gehen immer vor der automatischen
  Sprachausgabe. Fehlt die Datei, spricht das Gerät selbst.

**Wo überall eine Aufnahme hingehört** — der Anspruch ist, dass die Gerätestimme
in einer fertigen Welt nie zu hören ist:

| Was | Feld | Wo es steht |
|---|---|---|
| Dialogzeile | `audio_path` | in der Episodendatei, an der Zeile |
| Ansage eines Spiel-Events | `intro_audio_path` | in der Episodendatei, am `config` |
| **Fragetext einer Aufgabe** | `question_audio_path` | in der Event-Datei, an der Variante bzw. am Pool-Eintrag (Abschnitt 5) |
| Antwortoption in `multiple_choice` | `options[].audio_path` | am Eintrag in `options`, optional, aus dem Pool bindbar |
| Wortkarte in `word_match` | `pairs[].audio_path` | am Eintrag in `pairs`, optional, aus dem Pool bindbar |
| Gegenstand und Korb in `sorting` | `categories[].audio_path`, `items[].audio_path` | am jeweiligen Eintrag, optional, aus dem Pool bindbar |
| Rückmeldung einer Aufgabe | `feedback_correct_audio_path`, `feedback_wrong_audio_path` | in der Event-Datei, an der Variante bzw. am Pool-Eintrag |
| Torfrage im Kletterlevel | `question_audio_path` | am Eintrag in `gates` (Abschnitt 5.10) |
| Zeile im Kletterlevel | `audio_path` | am Eintrag in `lines`. Die Stimme folgt aus `speaker_name`, „Käptn Flocke“ sucht `kaeptn_flocke` in `voices.json` |
| Satz zu einem Ding im Atelier | `description_audio_path` | am `item`. Das Vertonungswerkzeug sammelt dieses Feld noch nicht ein, die Aufnahme einzeln erzeugen |
| Fortsetzen-Dialog, Erfolgs-Nachricht | — | fest in der Engine, `data/audio/engine/` (Skript `generate_engine_lines.py`) |

**Was bewusst keine Aufnahme bekommt:** Multiple-Choice-Antworten zeigen im
Vorlesemodus Bild und Ziffer statt Text — da ist nichts zu sprechen. Bei
`word_match` werden die Wörter **nie** vorgelesen, das ist die Lernziel-
Entscheidung aus Abschnitt 5.6 und keine Lücke. Sortier-Körbe und -Gegenstände
tragen Bild oder Wort und werden nicht einzeln gesprochen.

**Ausnahme `spoken_everything`:** In einer Welt mit `spoken_everything: true`
fallen die drei Ausnahmen weg. Die Vollprüfung verlangt dort für jeden sichtbaren
Text eine Aufnahme und meldet jede fehlende als Blocker `missing_voice` mit Pfad:
Dialogzeilen, jede Aufgabe samt Antwortoptionen, Wortkarten, Gegenständen und
Körben sowie beide Rückmeldungen. Fehlt eine Datei zur Laufzeit, versucht das Spiel
sie einmal neu zu laden und spricht dann mit der Computerstimme; das Ergebnis
trägt `audio_failed`.

---

## 7. Was NICHT ins Content gehört

Content ist für alle Kinder identisch und liegt schreibgeschützt im Git-Repo.
Alles, was sich pro Kind unterscheidet, gehört in den Spielstand in der
Datenbank — nie in eine JSON-Datei:

| Gehört in den Spielstand | Nicht ins Content, weil |
|---|---|
| ob ein Node/eine Etappe offen, aktuell oder erledigt ist | unterscheidet sich pro Kind |
| Sterne pro Etappe | Ergebnis, kein Inhalt |
| welche Karten ein Kind besitzt und wann es sie bekam | Besitz, kein Inhalt |
| gewählte Lernstufe, Vorlese-/Lesemodus, Ton an/aus | Einstellung, kein Inhalt |
| Story-Merker, Inventar und Statistiken | Ergebnis, kein Inhalt |
| **erreichte** Erfolge (wer welchen Schlüssel wann bekam) | Ergebnis, kein Inhalt — die **Definition** eines Erfolgs (Titel, Bild, Bedingung) ist dagegen Content und gehört in `achievements[]` (Abschnitt 2, ADR-010) |

Der Beispiel-Content des Design-Prototyps führt `status`, `stars` und `earned`
mit — das ist Prototyp-Pragmatik, damit die Screens ohne Datenbank etwas
anzeigen. Ins echte Content-Repo gehören diese Felder nicht.

---

## 8. Vollständiges Episoden-Beispiel

```json
{
  "episode_id": "arc_01_foosha",
  "active_map_id": "east_blue",
  "node_id": "dorf",
  "background": "hafendamm.webp",
  "events": [
    {
      "type": "dialog",
      "config": {
        "lines": [
          {
            "position": "left",
            "sprite": "shanks_neutral.png",
            "name": "Shanks",
            "text": "Hey Luffy, du bist noch viel zu jung, um allein auf die See hinauszufahren!",
            "text_simple": "Luffy, du bist noch zu klein für das Meer!",
            "audio_path": "audio/voices/shanks_arc_01_foosha_001.mp3"
          },
          {
            "position": "right",
            "sprite": "luffy_wuetend.png",
            "name": "Luffy",
            "text": "Bin ich nicht! Ich werde der König der Piraten!",
            "text_simple": "Bin ich nicht! Ich werde König der Piraten!"
          }
        ]
      }
    },
    {
      "type": "multiple_choice",
      "config": { "ref": "kompass_001" }
    },
    {
      "type": "dialog",
      "config": {
        "lines": [
          {
            "position": "left",
            "sprite": "shanks_lacht.png",
            "name": "Shanks",
            "text": "Na gut, den Kompass hast du verstanden. Nimm das hier mit.",
            "text_simple": "Gut gemacht! Das hier ist für dich."
          }
        ]
      }
    },
    {
      "type": "reward",
      "config": { "card_id": "kompassrose" }
    }
  ]
}
```

Das ist der Punkt der Umstellung: **Dialog → Handlung → Konsequenz → Dialog**,
nicht Dialog → Quiz → Ende.

---

## 9. Checkliste vor dem Commit

- [ ] Jede Episode hat mindestens ein Event, und jedes `type` steht in der
      Tabelle aus Abschnitt 5.0 — keine erfundenen oder nur vorgemerkten Typen
- [ ] Jedes `config.ref` trifft eine Datei unter `events/`, deren `type`
      identisch ist
- [ ] Jede ausgelagerte Event-Datei hat eine Variante für JEDE `id` aus
      `difficulty_levels` — auch beim Nachtragen einer einzelnen neuen Datei in
      einer bestehenden Welt: alle Lernstufen der Welt, nicht nur die gerade
      gebrauchte
- [ ] Keine Aufgabeninhalte (Frage, Antworten, Ziele) inline in der Episode —
      die gehören in die ausgelagerte Datei
- [ ] Jede ausgelagerte Aufgabendatei trägt `learning_objectives`, und jede ID
      darin steht im Lernziel-Katalog unter `docs/knowledge/` (Abschnitt 5.0.1)
- [ ] Jede referenzierte Datei (`background`, `sprite`, `audio_path`, `image`,
      `asset`, `illustration`) liegt tatsächlich im Ordner
- [ ] `episode_id`, `event_id`, `cards[].id` sind jeweils eindeutig innerhalb der Welt
- [ ] `active_map_id` existiert in `world_config.json → maps`, und `node_id` existiert auf genau dieser Map
- [ ] Jede `nodes[].episode_ref` und jede `stages[].map_id` trifft ein existierendes Ziel
- [ ] Jede `card_id` eines `reward`-Events existiert in `cards.json`
- [ ] `rarity` ist einer der drei erlaubten Werte — keine erfundenen Stufen
- [ ] `set`-Schreibweise innerhalb der Welt konsistent (sonst zerfällt die Trophäenhalle in Extra-Gruppen)
- [ ] Multiple-Choice-Antworten haben `image`, wenn die Welt den Vorlesemodus unterstützt
- [ ] Jedes `word_match`-Event hat 3–4 Paare, jedes mit einem echten Bildnamen unter `answers/`; kein Wort und kein Bild doppelt, kein Lesewort in der Frage
- [ ] Jedes `memory`-Event hat 3–8 Paare mit einer ersten Karte. Texte und Antwortbilder bleiben zwischen den Paaren eindeutig. Bei Leseaufgaben bleibt `speak_cards` ausgeschaltet.
- [ ] Jedes `light_sequence`-Event hat 2–5 Signale und 3–10 Lichter aus deren IDs. `hidden` steht nur bei `continue`, `start_length` nur bei `repeat`.
- [ ] Kein `status`, `stars` oder `earned` im Content — das ist Spielstand (Abschnitt 7)
- [ ] Alle Koordinaten sind Prozentwerte zwischen 0 und 100, keine Pixel
- [ ] JSON ist valide (kein Trailing Comma, korrekte Anführungszeichen) — im Zweifel durch `jq .` jagen
- [ ] Welten per MCP: `world_bible` steht vor Gebieten und Missionen, und jede `area_ids`-/`mission_ids`-/`revealed_by_mission`-Angabe trifft ein vorhandenes, nicht abgelöstes Ziel (Abschnitt 10)

---

## 10. Weltkanon, Story-Bögen und Fakten (nur über MCP)

Diese drei Arten halten die Geschichte einer Welt für Autoren und Mitwirkende fest. Sie sind **kein Spielinhalt**: Die Spieler-API liefert sie nie aus, und die Engine kennt sie nicht. Sie entstehen mit `upsert_content` im Entwurf, `get_schema(type, 1)` nennt Beispiele und Bezugsregeln. Die Typ-Tabelle aus Abschnitt 5.0 gilt nur für Events; diese Arten haben keine Angular-Komponente.

| Art | ID | Pflichtfelder | Bezüge |
|---|---|---|---|
| `world_bible` | Welt-ID, genau eines je Welt | `premise`, `tone`, `art_direction`, `facts[{id, text}]`, `open_threads[{id, summary}]` | `facts[].id` und `open_threads[].id` jeweils eindeutig |
| `story_arc` | bei Neuanlage weglassen | `title`, `summary`, `area_ids[]`, `mission_ids[]` | jede ID einmal, Gebiete aus `maps`, Missionen vorhanden |
| `story_fact` | bei Neuanlage weglassen | `text`; optional `revealed_by_mission` | Mission vorhanden |

Der Kanon ist das, woran sich Beiträge anderer Autoren messen lassen: Was steht fest (`facts`), was ist noch offen (`open_threads`), in welchem Ton und Bildstil wird erzählt. Trage ihn **zuerst** ein, bevor Gebiete und Missionen entstehen, und führe ihn bei jeder Änderung der Geschichte nach.

**Ablösen statt löschen.** Nichts in einer Welt wird gelöscht; eine ID wird nie neu vergeben. Wird ein Objekt durch ein anderes ersetzt, markiert `deprecate_content` es als abgelöst. Danach darf kein aktuelles Objekt mehr darauf verweisen, die Vollprüfung nennt die Stelle und den Ersatz. Nicht ablösbar sind `world`, `galaxy_entry`, `arc_overview`, `cards` und `world_bible`.

### Logik und Aufmerksamkeit (V2)

`logic_path` ist ein Inline-Ereignis. In `mode: robot` oder `path` besteht
das rechteckige Raster aus S (Start), G (Ziel), # (Mauer), . (Weg), K
(Schlüssel), D (Tür) und X (Schalter). Ein Autor nennt eine erlaubte
Befehlskette als Lösungszeuge; jede erfolgreiche Lösung zählt. Alle G
besuchen, X mit act schalten, auf G enden. Bei path dürfen Nachbarfelder
auch direkt angetippt werden. `twice` und `if_blocked` verändern genau
den nächsten Befehl. Die Ausführung ist auf höchstens 80 Schritte begrenzt.
`board` und `solution` dürfen gemeinsam aus einer Poolziehung stammen;
die Flussprüfung validiert den eingesetzten Lösungszeugen.

`mode: network` nutzt Kacheln in einem Rechteck. Die Anschlussbits sind
N=1, O=2, S=4, W=8, Drehungen 0–3. Anschluss und Gegenanschluss müssen beide
vorhanden sein. Schalter unterbrechen den Fluss. Feste Kacheln drehen sich
nicht. Eine Lösung ist eine Liste von Drehungen, die alle Ziele erreicht;
auch andere funktionierende Verdrahtungen gelten.

`attention` bietet filter (passende Reize nach tags/exclude_tags auswählen),
sequence (Reizfolge mit wiederholbaren IDs), go_no_go (einen Reiz antippen
oder bewusst warten). Runden haben eigene Regeln und Medien, optionale
Bewegung lässt sich pausieren; auch ohne Ton und ohne Zeitdruck spielbar.
`free: true` zählt nicht als bewertete Aufgabe. Mit Hilfe bleibt Abschluss
erreichbar. Siehe `get_schema(type, 2)` für vollständige Felder,
MCP-Arbeitsbeispiele und Medienrollen.

Reizfilter unterstützen all/staggered/waves (spawn_pattern), spawn_interval_ms und individuelle spawn_ms. duration_ms friert die Bewegung ein und zeigt alle Ziele – keine Zeitstrafe. motion_ms steuert die Bewegungsgeschwindigkeit, hit_size die Mindestgröße eines Reizknopfs (44–140 px). Langsam, Pause und Alles zeigen sind immer verfügbar. measure_response_ms erlaubt optional eine freiwillige, nur lokal angezeigte Zeitmessung; sie wird weder gespeichert noch gewertet.

### Mitmach- und Prozessszenen (V2)

Ein Inline-Event `interaction_scene` läuft ohne zusätzliche REST-Route. Die
MCP-Mechanikbeschreibung liefert vollständige Beispiele für Waschen und Rezept.
`mode` ist `guided`, `free` oder `process`; in allen drei Modi gelten
dieselben Aktionen. Szene und Werkzeug können frei durch Inhalte definiert
werden. Region `x,y,width,height` ist jeweils ein normierter Anteil der Bühne.
Layer verwenden geschützte Sprite-IDs, `idle` und `reaction` enthalten bis
zu 24 konsistente Frames, `frame_ms` in 50–2000 ms. Layer mit `when` erscheinen
ab dem genannten Variablenminimum. `next_scene` löst Ortswechsel aus;
`scene_choice` erlaubt freie Wahl. `after` und `requires` sperren Aktionen
bis erledigten Vorgängern bzw. Mindestzuständen, `changes` setzen oder
addieren Mengen atomar innerhalb der definierten Grenzen.

`tap`, `drop`, `stroke`, `hold`: Pointer-Eingabe und gleichwertige
Werkzeugwahl+Anwenden-Alternative. Streichen zählt eindeutige Zellen der
6×6-Zielmaske; `mask_remove` entfernt Einträge auf derselben Region während
der Folgeaktion. Ausnahme: `stroke` mit `effect: sparkle` ohne `mask` ist
eine wiederholte Pflegebewegung (z. B. Streicheln/Bürsten). Je 10 % gezielte
Bewegung relativ zur Region gewinnt einen Fortschrittspunkt, auch beim
Wiederholen derselben sinnvollen Strecke; Tippen, Stillhalten und kleines
Zittern zählen nicht. Die 36 gespeicherten Fortschrittstoken bleiben kompatibel,
Maskenzellen werden nicht als sichtbare Rasterflächen gezeichnet.
Standardziel 28/36, bei Halten 6×180 ms, bei Tippen/Ablegen
ein Kontakt. Erledigte Aktionen zählen einmal; `repeatable` erlaubt
Mehrfachwirkung innerhalb der Grenzen. `optional` erlaubt Nebenhandlungen;
`allow_skip` und `scene_choice` sind ausdrücklich optional. Freies Spielen
ist ohne Scheinwertung abschließbar, Pflichtaktionen in geführten Szenen
führen zum normalen Missionsfortschritt. Vorlese-Audio und Effektton sind
austauschbare geschützte Asset-Referenzen. Bei Pause/Fortsetzen bleiben
Variablen, Masken, Szene und erledigte Schritte im laufenden Spielstand.
Keine permanente Begleiterinstanz quer zu abgeschlossenen Missionen.

Ausführbare, versionierte Konfigurationen und Referenzpfade stehen im
`get_schema(type=interaction_scene, version=2)`-Ergebnis. Beispielwelten
müssen die Beispielmedien durch existierende Asset-IDs ersetzen; keine
Vorlagenmedien werden automatisch erzeugt.

Ergebnisfelder bei expliziten `outputs` als object: `completed` (boolean,
Missionsschritt abgeschlossen), `solved` (boolean, alle Pflichtaktionen),
`skipped` (boolean), `finished_actions` (number), `action_ids` (Textliste
in Content-Reihenfolge) und `state_values` (Zahlenliste in der Reihenfolge
von variables). Die Autorenprüfung simuliert begrenzt die erreichbaren
Zustände und warnt bei abgeschnittener Variantenmenge. So können weitere
Dialoge, Ausgaben, Rezepte und Belohnungen die tatsächlichen Zustandswerte
aus dem Spielstand lesen.


Ein Sprite-Frame darf bis zu zwölf `anchors` mit id,x,y in seiner lokalen
Bildfläche benennen. `attachment` einer weiteren Ebene referenziert
`layer` und `anchor` sowie optional `offset_x/offset_y`: Der Mittelpunkt
des Anbaus folgt dann dem Frame-Anker. Ohne aktiven Anker gilt die
ursprüngliche Ebenenposition. Keine verschachtelten oder zyklischen Anbauten.
Tastatur und Standard-Gamepad verwenden dieselben sichtbaren Schaltflächen
(D-Pad/Stick zum Fokuswechsel, A zum Auslösen).

Eine Strichaktion kann unter `mask.sprite` ein transparentes genau zur
Zielregion passendes Maskenmotiv liefern. Die 6×6-Zellen zeigen jeweils
ihren Ausschnitt, sodass beispielsweise Schlamm gezielt verschwinden kann.


Objektive Prozessaufgaben können ausdrücklich `scored:true` setzen
(nur mode process, mindestens eine Pflichtaktion, kein Überspringen).
Mehrere getrennte Events ermöglichen die bestehende Sternformel;
nur ein eindeutig falsch gewähltes Werkzeug am korrekten Ziel zählt als
Versuch, nicht Hilfe, Undo, Abbruch, ungenaue Bewegung oder Zeit.
Freie Pflege und kreative Experimente haben keine Lernwertung.

**Mitmachgeschichte im Bilderbuch:** Innerhalb derselben Mission die
normalen Erzählseiten bis zum Hilfewunsch zunächst als Bilderbuch-Event
anordnen, danach `interaction_scene` mit eigener Aufforderung,
Vorleseaufnahme, Figur und Werkzeugen, anschließend das nächste
Bilderbuch-Event mit der Erfolgsseite. Für freiwillige Erzählung
`allow_skip:true`, für echte objektive Aufgaben `scored:true` stattdessen
als eigenen Schritt. Die normale Episode wechselt unmittelbar nach
Fertig/Überspringen weiter; kein zweiter Missionsablauf, keine Pflichtfrage.
Ein vollständig übersprungener Buchabschnitt darf nicht automatisch die
externe Interaktionsaufgabe überspringen, sondern diese selbst bietet
ihren bewussten optionalen Überspringen-Knopf.

### Mengen-, Raster- und Instrumentenwerkzeuge (V2)

Die gemeinsamen Werkzeuge erscheinen im normalen Eventloader. `get_schema(quantity_board, 2)`,
`get_schema(cell_grid, 2)` und `get_schema(measuring_tool, 2)` liefern Felder,
Grenzen, Referenzregeln und direkt einsetzbare Missionsbeispiele. Inline kann
`free_play: true` gesetzt werden; freie Werkzeuge schließen als Story ab und
verändern keine Sterne. Aufgaben mit Ziel können zusätzlich als eigene Eventdatei
mit Lernstufenvarianten und festen Pools angelegt werden. Eine Bestätigung ist
ein Versuch, nicht jeder Zwischenzug. Rückgängig, Neustart, optionaler Tipp,
vorlesbare Frage und gespeicherter Zwischenstand gelten für alle drei.

- `quantity_board`: Bis zu acht Gruppen mit Kapazität, Anzahl, optionalem
  Stückbild und Stückwert. Eine feste Menge lässt sich durch Tippen oder
  Verschieben verändern. Gleiche Werte wechseln 1:1, gewichtete Bündel werden
  beim Wechsel automatisch zusammengefasst oder entbündelt. Mit
  `inventory` wird die gewichtete Gesamtmenge begrenzt. `weight_scale`
  stellt Teilstücke als Brüche dar, z. B. vier Viertel mit Gewicht 1 und ein
  Ganzes mit Gewicht 4. `solution` belegt eine erreichbare Anordnung;
  `rules` akzeptiert alternativ alle Lösungen mit passenden linearen
  Beziehungen (Koeffizienten pro Gruppe, Vergleichsoperator, Ziel). So
  lassen sich etwa 10 Einer + 1 Zehner, 20 als beliebige Zerlegung, gleich
  gefüllte Gruppen oder zwei Reihen mit je vier Stück formulieren.
- `cell_grid`: Rechteck (max. 10 × 10) oder dreieckige Mauer, editierbare
  Zellen mit optionaler Vorgabe und Sperre. Palette aus Text-/Zahlsteinen,
  Bildern und Farben; -1 bedeutet leer. Exakte Beispiele oder Regeln:
  `sum` (absolute Summe oder Zielzelle), `same` (Spiegelung/Muster),
  `distinct` (unterschiedliche Zahlen), `count` (Häufigkeit) und
  `runs` (aufeinanderfolgende Blöcke gleicher Option für Nonogramme).
  Optionale Häufigkeitsbalken zählen alle Palettenwerte. Große Raster
  scrollen in beiden Richtungen. Mengen werden nicht durch ein neues
  numerisches Aufgabenformat dupliziert.
- `measuring_tool`: Analoge Uhr (Minuten seit Mitternacht bis 1439, gekoppelte
  Zeiger, Fingerdrehung, Stunden-/Minutenwahl), Zeitachse, Kalender
  (UTC-Startdatum und Tagesabstände), Waage, Lineal, Thermometer, Füllstand
  und Kasse. Ganzzahlig quantisiert; `scale` teilt Werte für Dezimalanzeige
  (z. B. 100 Cent = 1 Euro mit scale 100). Ziel mit optionaler Toleranz.
  Waage/Kasse können einzelne Stücke mit `denominations` aufnehmen;
  `piece_solution` belegt eine erreichbare Kombination. Gegenwert bzw.
  Preis steht in `reference`. Beim Lineal kann der zu messende Gegenstand
  mit `measure` gezeigt werden. Bei Kalender `calendar_start` angeben.

Die Autorenprüfung prüft jede feste Variante und gebundene Zahlenkonfiguration
auf Lösbarkeit anhand eines Beispiels. Die Engine wertet in den Regeln
gleichwertige Lösungen aus; sie benötigt keine Server-Spiellogik. Geeignete
Datenpools und compose-Schritte können Anfangsmengen, Regeln, Zielwerte und
Fragetexte über die in Discovery gelisteten Felder einsetzen. Die Grafiken
werden über reguläre Medien-IDs referenziert; ohne Bild erscheinen verständliche
Punkte und Instrumentenmarkierungen in den Weltfarben.

### Heldensammlung und Begegnungen (`squad_battle`, v2)

Der Kampf ist ein Inline-Schritt außerhalb von Rundenschleifen. `roster_id` bestimmt die Sammlung dieses Profils in der aktuellen Welt. In mehreren Missionen denselben Heldenkatalog (`heroes`, gleiche IDs, Reihenfolge und Werte) verwenden. Startfiguren tragen `starter: true`, weitere Figuren brauchen `fragment_item_id` und `recruit_cost`. Optionales Training kostet `train_resource_id` und `train_cost` je Stufe und endet bei `max_level` (max. 60). Reguläre Missionspakete vergeben Fragmente und Rohstoffe.

Verweise auf Gegenstände und Rohstoffe für Rekrutierung, Training, Rang und Ausrüstung dürfen nach der Aliasauflösung mit einer Ziffer beginnen. Für Helden, Teams und Ausrüstungsplätze bleiben Buchstabe oder Unterstrich am Anfang Pflicht.

`team_size` erlaubt 1–6 Helden, `waves` 1–5 Gegnergruppen mit jeweils 1–6 Gegnern. Die ersten zwei Positionen stehen vorne und werden von Einzelangriffen zuerst anvisiert. `sprite` ist optional (vorhandenes Sprite aus derselben Welt).

Jede Einheit enthält `hp`, `attack`, `speed`, Rolle, optionale Tags und 1–4
`abilities` (stabile ID, Label, Effekt, Ziel, Stärke, Abklingzeit).
Effekte: damage, heal, shield, poison, weakness, cleanse, drain, taunt, expose, regenerate. Ziele: enemy, ally, self,
all_enemies, all_allies. Ein Einzel-Grundangriff ohne Bedingung und Abklingzeit ist
Pflicht. `requires_tag` verlangt eine andere lebende verbündete Figur mit dem Tag;
`bonus_below_half` verstärkt den Effekt bei schwachen Zielen in Prozent.
`synergy` gibt beim Start ein Schild, wenn genug Verbündete denselben Tag besitzen.
Statuswerte: Schwäche (`weakness`) multipliziert den Schaden mit 0,7, Entblößung (`expose`) mit 1,3. Gift und Regeneration wirken mit 8 Prozent der maximalen LP je eigenem Zug, aufgerundet. Bei poison, weakness, expose, taunt, regenerate und cleanse ist `power` keine frei skalierbare Prozentangabe; die Wirkdauer folgt aus `duration`. `cleanse` entfernt Gift, Schwäche und Entblößung. Objektwahl, Befreiung und gezielte Zerstörung bleiben eigene Interaktionen außerhalb des Kampfes; einmal je Begegnung (`once_per_encounter`) gilt nur für eindeutig benannte Aktionen mit ihrer Wirkdauer, nicht für abgeleitete Abklingzeit-Zähler.
`reinforcements` (0–200; Schildbonus maximal 20) kann statisch angegeben oder als Zahlenwert eines vorigen
Schritts gebunden werden, etwa das begrenzte Ergebnis eines Tor-Läufers.
Zugfolge wird deterministisch nach Tempo sortiert; Abklingzeiten zählen eigene
Züge. Manuelle Auswahl oder Autoplay, Wiederholung nach Niederlage ohne Kosten.

Optionales Profil `tactics`: `party` ist die geordnete Besetzung aus bekannten
eindeutigen Katalogmitgliedern (höchstens `team_size`, freie Grundattacke immer
enthalten), je Figur listet `abilities` die erlaubten Aktionen. `once_per_encounter`
nennt Aktionen aus dieser Besetzung, die je Begegnung nur einmal wirken.
`training: true` kennzeichnet eine Trainingsbegegnung mit freier Auswahl aus dem
eigenen Kader und ohne Pflichtvergütung. Mit aktivem Profil wartet der Heldenzug
ohne Zeitgeber auf Fähigkeit und Ziel; ein Basisschlag lädt 50, Spezialaktionen
ab 100 Ladung und leeren sie, Vorderreihe, Provokation, Gruppenziele und
Verbrauch gelten über Wellen hinweg. Unzulässige Züge ändern nichts; Vorschau,
Ausführung, Automatik und Nachspielen nutzen dieselben zulässigen Züge. Der
Storyeinsatz verändert nie das gespeicherte Wunschteam. Ohne `tactics` gilt der
bisherige Ablauf. Die MCP-Beispiele `tactics_story` und `tactics_training` in
`get_schema(squad_battle, 2)` zeigen beide Varianten mit derselben Mechanik.

Optionale deklarierte Ausgabe: `completed` und `victory` (boolean),
`rounds`, `survivors`, `team_power` (number; Summe überlebender Heldenstufen).
Nur ein gewonnener Kampf geht weiter. Vorbereitung und Aufstellung werden beim
Sieg im selben Journalzug gespeichert, mit erneuter deterministischer Prüfung
des Zugverlaufs und Ressourcenabzug; ein wiederholter Journalzug erzeugt keine
zweite Buchung. Während des Spiels wird der Zugverlauf im Missionsschritt
gesichert. Rangaufstieg: `max_rank` 2–5, `rank_cost` und genau eine
`rank_item_id` oder `rank_resource_id`. Jeder Rang erhöht LP und Stärke um
15 % der Grundwerte, zusätzlich zum Stufenbonus. Optionale `equipment`-Liste:
bis zu 12 Optionen für höchstens sechs Slots mit `slot`, `item_id`, `label` und
einem oder mehreren Boni `hp`, `attack`, `speed`, `shield`. Ein vorhandenes Item
wird aus dem Inventar in den Slot übernommen; Ablegen oder Wechsel gibt das alte
Item in derselben Buchung zurück. Bestehende Vierplatzstände bleiben unverändert
lesbar. Alle Buchungen laufen atomar beim Sieg. Gegner verwenden die
festgelegten Grundwerte. Fähigkeitsbäume und dedizierte Stadt-Trainingsgebäude
sind noch nicht Teil dieses Vertrags. Der Mechanikenkatalog enthält ein vollständiges
Konfigurationsbeispiel (Ressourcen/Items dort bei Bedarf vorher anlegen).

### Bahnen-Verteidigung V2

`lane_tower` ist ein ungewerteter, eigenständiger Missionsschritt. Das Brett rechnet in
nullbasierten Bahnen (2–6) und Tiefe (3–10); die Zielseite ist Tiefe 0. Desktop
und Hochformat verwenden dieselben Regeln und denselben Spielstand. Wellen werden
in festen 100-ms-Takten simuliert. Ein `speed` von 5 bewegt einen Gegner pro
Takt um 5/100 eines Feldes. `cooldown` steuert die Nachladezeit nach jeder
Platzierung, `interval` die automatische Wirkung einer Figur bzw. den Angriff.
Wellenstart `at` und Abstand `spacing` sind ebenfalls Takte. Maximal 240 Gegner.

`defenders` enthält Typen mit Kosten, Leben, Stärke, Reichweite, Nachladezeit,
Wirkungsintervall und optionaler Freischaltwelle. Rollen: `shooter` (vorderster
Gegner der Bahn in Reichweite), `blocker` (hält Gegner auf), `generator`
(Vorrat erzeugen), `burst` (einmaliger Impuls in Reichweite) und `support`
(Unterlage auf Wasser). Gegner haben Leben, Tempo, Angriffsintervall, Schaden und
Rüstung. `terrain` kann Felder blockieren oder zu Wasser machen. Optional können
Spieler den regelmäßigen und erzeugten Nachschub mit `collect_supply` einsammeln.
Vor dem Start können Figuren ohne Kostenverlust entfernt werden; während der
Runde gibt Entfernen keine Erstattung. `last_defense` stellt pro Bahn einen
einmaligen Schutz bereit; danach verbrauchen durchkommende Gegner Zielschutz.

Pause, verlangsamte Spielzeit, Tastatur-/Controller- und Toucheingabe, sowie
Fortsetzen nach Neuladen sind Bestandteil des Spiels. Sieg führt erst über
„Weiter“ zum bestehenden Missionsablauf und dessen Belohnungen. Eine Niederlage
erlaubt einen kostenlosen Neustart, sie kostet keine Stadtressourcen. Kein
Lernzwang; optionale Aufgaben können eigenständige Missionsschritte sein.
Eigene Sprite-IDs der Rolle sprite und ein optionaler Hintergrund werden
über den vorhandenen Content-Vertrag geladen. Mehrere vollständige Beispiele
stehen direkt im MCP-Mechanikleitfaden `get_schema(type: "lane_tower", version: 2)`.


### Erste Echtzeit-Strategie V2

`strategy_simulation` ist ein ungewerteter Missionsschritt, kein eigenständiger
Welttyp. Konfiguration komplett über `get_schema(type: "strategy_simulation",
version: 2)`: Karte (4–20 Felder je Richtung), blockierte Felder, Ressourcen,
Gebäude, Einheiten, Startinstanzen, zu schützendes Gebäude und ein Siegziel
(`defeat` bzw. `stockpile`). Zeitangaben sind 50-ms-Takte; Dauer bis fünf
Minuten. Grundflächen und Kosten werden mit denselben Kernregeln wie die Stadt
geprüft, der Partiebestand ist aber isoliert. Optional vorhandene
`sprite_asset_id` der Rolle sprite suchen und verwenden. Der Stand ist mit
Befehlen und Flugzeiten wiederaufnehmbar. Keine frei aus der Partie erzeugten
Stadtressourcen oder autoritativen Mehrspieler-/Wettbewerbsbelohnungen. Weitere
Strategiemodule wie Handel, Belagerung und Mehrspieler sind noch nicht verfügbar.

Optionaler Tech-Tree: `research` (1–12 eindeutige Forschungsdaten: `id`,
`label`, optional `description` und `sprite_asset_id`; `facility` als ID
eines Gebäudetyps, `costs`, `duration_ticks` 1–1200, optional `requires`
als Forschungs-IDs). Kosten bei Einreihen atomar abziehen; FIFO bis vier
Aufträge. Eine Voraussetzung darf vorher eingereiht sein, freigeschaltet
ist sie erst nach Abschluss. Forschung rückt nur bei einem fertigen eigenen
Forschungsgebäude des angegebenen Typs voran. `requires_research` in
Gebäuden und Einheiten sperrt Bau bzw. Ausbildung, optional
`unit_damage_bonus: {"unit":"guard","amount":2}` steigert tatsächlichen
Schaden eigener Einheiten. Abhängigkeiten einschließlich des
Forschungsgebäudes müssen azyklisch sein. Der isolierte Spielstand speichert
Tech-Abschluss und verbleibende Zeit, alte Partien ohne Forschung bleiben
unverändert. Beispiel `research_lab` in `get_schema`.

Optionales Modul `logistics`: `step_ticks` 1–200 je Kartenfeld,
`max_carriers` 1–12, optional `carrier_sprite_asset_id` (sprite) und
`starting_routes` (0–12 mit source, target, resource_id, amount). Die
Routen verweisen auf eigene Startgebäude und wiederholen Lieferungen bis
zum Abbruch. Lokale `storage` je Gebäudetyp mit resource_id/capacity,
`recipe` mit inputs, outputs und duration_ticks; Neubauten starten leer,
`starting_buildings.stock` ist der einmalige Startbestand. Zutaten werden
atomar verbraucht, Platz für alle Erzeugnisse und unterwegs befindliche
Frachten reserviert. Blockierte Wege warten und berechnen neu, Abbruch
oder Zielverlust sendet beladene Träger zur Quelle zurück. Auslieferungen
werden nur bei tatsächlichem Eingang gebucht. Ziel `delivery` verwendet
destination (eigenes Startlager), resource und amount. Beispiel
`logistics_lab`; passende Raster-Sprites aus dem eigenen Zielkontext
verwenden. Der globale Bestandsledger und alte Partien ohne Modul bleiben
unverändert. Kein Austausch zwischen freiem Partieinventar und Stadt,
noch kein Handel, Bewohnerbedarf oder Wasser-/Lufttransport.

Optionales Modul `civic` setzt `logistics` voraus. `cycle_ticks` (20–1200)
steuert den Versorgungstakt, `housing` definiert Gebäudetyp, `capacity`,
`initial` und `needs` je Bewohner (bei leerem Haus Bedarf für eine Person).
Bedarf wird atomar aus dem lokalen Lager verbraucht, bei Versorgung steigt
die Zufriedenheit um 25 und ab 75 wächst die Einwohnerzahl um eins; bei
Mangel sinkt sie um 25 und ab ≤25 wandert ein Einwohner ab. `currency`
bezeichnet den globalen Geldrohstoff. `offers` (bis 12) definieren begrenzte
`lots`, `market`-Gebäudetyp, `direction` (`import`/`export`), `resource_id`,
`amount` und festen `price` pro Los. Handel erfolgt nur am fertigen eigenen
Markt, mit lokalem Lagerplatz einschließlich Reservierungen und tatsächlichem
Geldbestand; Waren müssen intern über echte Logistikrouten transportiert
werden. Ziel `population` mit `amount` zählt tatsächliche Bewohner.
MCP-Beispiel `civic_lab` nutzt wiederverwendbare Rastermedien.

Optionales `economy` über `civic` und `logistics`: `jobs` je Gebäudetyp
mit `slots`, `minimum`, `initial`, Rollen construction/recipe/production/
training/research/transport/service. Zuweisung aus tatsächlicher Bevölkerung,
Engpässe stoppen betroffene Arbeit, laufende Aufträge behalten Restzeit.
`tiers` definiert bis fünf Wohnstufen auf demselben Wohngebäude, lokale
`needs`, `capacity`, `tax` sowie erforderliche `services` (Gebäudetyp/Radien).
`promotion_cycles`/`demotion_cycles` verzögern Stufenwechsel. `maintenance`
bucht periodische globale Kosten; unbezahlt pausiert Arbeit. `suppliers`
haben echte Kasse und pro Ware Lagerkapazität/Startmenge; `prices` verknüpft
bestehende Angebote, Handelspartner und Min-/Max-Preis. Marktpreis sinkt
linear mit Bestand beim Partner; tatsächlicher Tausch bezahlt beide Seiten.
`logistics.plans`: Reihenfolge aus 2–8 Stopps, `site` eigene Start-ID,
`resource_id`/`amount` für die Fahrt zum nächsten Stopp, `reserve` am
Quellort und `wait_ticks` vor Abfahrt. `active` startet die Route automatisch;
sonst kann Spieler sie aktivieren. Nur echte Ankunft schaltet nächsten Stopp
frei. `track_production` aktiviert kumulative tatsächlich erzeugte Mengen.
Beispiel `economy_lab` demonstriert Personaleinsatz, Markt, gestufte Versorgung.
Optionales Modul `terrain`: `tiles` überschreibt die Standardoberfläche
(Land, Höhe 0) pro Rasterfeld mit `surface` land/water/rock, `height` 0–9,
optional `biome`, `buildable`, `tunnel` und eigener Rastergrafik
`sprite_asset_id` (Rolle sprite). `blocked` bleibt ein harter Bodenblock.
`movement` ordnet Einheitentypen (`unit`) die Profile land, water, air,
underground zu; optional maximale Steigung (`max_slope`, Standard 1 für
Land) und Belagerungsbonus gegen Gebäude (`siege_bonus`). Luft ignoriert
statische Bodenhindernisse; Untergrund braucht Tunnelzellen. `passages`
enthält bidirektionale Übergänge zwischen Zellen (`from`, `to`, optional
`level` 0 oder 1) und erlaubte Profile. Zielzellen müssen tatsächlich
begehbar sein. Normale Einheiten und Bodenwaren folgen unabhängig
berechneten Wegen; Waren umgehen Einheiten und erkennen offene Tore und
fertige Brücken, benutzen aber keine separaten Untergrund-/Oberseitenknoten.

Optionales `opponent` ist **ausschließlich lokaler Solo-Gegner** mit eigenem
Startkonto `initial`, geschützter `reserve`, `think_ticks`, `max_buildings`,
`max_units`, `build_radius`, `risk` und `aggression` (0–100). Optionale
`building_targets`/`unit_targets` je Typ, Anzahl, Priorität; `research_priority`
verweist auf freigegebene eigene Forschung, `trade_offers` auf reale Angebote
mit konfigurierten Partnerkonten. KI nutzt dieselben validierten Bau-,
Ausbildungs-, Forschungs- und Bewegungsbefehle mit eigenem Konto, keine
zusätzlichen Ressourcen oder verdeckten Zielkoordinaten. Fehlende Produzenten
werden bedarfsabhängig wieder aufgebaut, falls Mittel und Platz bestehen;
Forschung und Ausbildung behalten ihre eigenen Zeiten. Taktische Befehle
verwenden sichtbare Gegner bzw. erkundbare Randbereiche und Rückzug bei
niedrigen Lebenspunkten. Spielerjournal enthält ausschließlich Spielerbefehle;
KI-Befehle werden aus Regeln und Takt bei Wiederaufnahme erneut bestimmt.
Beispiel `opponent_lab` kombiniert reale Wirtschafts- und Forschungs-KI mit
einem 20s-Schutzziel. Kein Lobby-/Mehrspieler-Modus.

`opponent.local` aktiviert die gleiche räumliche Wirtschaftsregel auch für
den Gegner. `starting_routes`, `plans`, optional `max_carriers` beschreiben
eigene gegnerische Startverbindungen; `starting_buildings.stock` ist bei
Gegnergebäuden dann erlaubt. Beide Seiten nutzen dieselben Gebäude-/Rezept-/
Wohn-/Jobkataloge, aber eigene Lager, Arbeitskräfte, Bewohner, Aufträge,
Routen und Geld. Lieferungen entstehen aus echten Beständen, die KI ordnet
Arbeit zu, erkennt lokale Bedarfsengpässe und verbindet erreichbare Lager.
Marktpartner bleiben eine gemeinsame begrenzte Bilanz, kein doppelt geführter
Vorrat. Beispiel `opponent_local_lab` zeigt autonomes Wohnen und Handeln.
Gewöhnliche Routen können `reserve` (Mindestbestand am Quelllager) und
`fallbacks` (bis 3 alternative eigene Ziellager) enthalten. Bei blockiertem
oder ausgefallenem Ziel wird tatsächlicher freier Platz und Pfad geprüft,
dann wechselt dieselbe Ladung und Reservierung zur Alternative. Bei keiner
Alternative wartet bzw. kehrt die Fracht nach der bestehenden Verlustregel
zurück. Die KI darf eigene Tore, Reparaturen, Formationen und atomare
Maueraufträge mit tatsächlichen eigenen Kosten nutzen.

`fortifications` ordnet einfeldrigen Gebäudetypen (`building`) Rollen
wall/gate/ramp/tower/bridge zu. `build_on` erlaubt ausdrücklich
angegebene Oberflächen (Standard Land, Brücke Wasser). Ein geschlossenes
Tor sperrt nur den Boden; Oberseiten begehbarer Befestigungen (Level 1)
verbinden sich über fertige Rampen. Der Spieler schaltet Boden-/Oberseitenziel
um. Die Karte zeichnet eine Mauerlinie aus Start, orthogonalem Eckpunkt und
Ende; ein optionales Tor in der Mitte ersetzt ein Segment. Bestätigung bucht
alle Kosten atomar oder keine. Tore lassen sich nicht auf einer eigenen
stehenden Bodeneinheit bzw. einem Warenkurier schließen. `armor` reduziert
Schaden, `repair` stellt pro bezahltem Befehl eine feste Menge (`amount`)
bis Maximalgesundheit her. Türme können eine Waffe mit `damage`, `range`,
`attack_ticks`, `projectile_ticks`, optional `crew_required` tragen.
`collapse` bestimmt retreat (nächstes legal unbesetztes Bodenfeld) oder
loss (Verlust eingeschlossener Einheit) bei Einsturz. Gruppen verteilen sich
auf verschiedene erreichbare Nachbarziele und warten bei Engpässen; neue
Wege werden pro Bewegung aus dem aktuellen Zustand berechnet. Befehle,
Befestigungszustände und Ebene sind Teil der deterministischen Wiederholung.
Das unveröffentlichte MCP-Beispiel `crossing_lab` zeigt alle Rollen.
Bewegungsprofile können `width` 1–3 Felder (quadratische Grundfläche)
und optional `seat_cost` 1–12 definieren. Der gesamte Fußabdruck muss für
Boden, Steigung und andere Einheiten legal sein, dieselbe Breite bestimmt
Startplätze und Kampfdistanz. `transport` definiert `capacity` Sitzplätze
(1–12), zugelassene `profiles`, `range` (1–3 Felder) für Ein-/Ausstieg und
`loss` (retreat/loss bei Carrierverlust). Benutzer wählen das Transportmittel,
tippen einzuladende eigene Figuren oder die Ausstiegsaktion an. Passagiere
behalten ID, Gesundheit und Typ; an Bord haben sie keinen eigenen
Kampf-/Bewegungsauftrag. Mehrereinheitenbefehle werden vollständig geprüft
oder verworfen. Carrierverlust evakuiert nur auf legale freie Felder.
`formations` bietet die auswählbaren Muster spread/line/column/wedge/square
(default alle); Formation und Ausrichtung wählen verschiedene erreichbare
Zielfelder. Bis zu acht Wegpunkte, einmalig oder als Patrouille, werden in
Reihenfolge gespeichert und erneut berechnet; bei temporärem Hindernis
wartet der Auftrag, Stoppen ersetzt ihn. Optionales `owner` je Gelände
(player/enemy/neutral) begrenzt Bauflächen einer Partei. `operations`
(0–12) erlaubt konfigurierte Geländearbeit: ID/Label, berechtigte Einheitentypen
`units`, Reichweite (1–3 Felder), `from` Oberflächen, Kosten, mindestens
eine Änderung in `change` (surface, height, tunnel, buildable, owner oder
eigene Sprite-ID) und optional `temporary_ticks` 1–1200. Dämme, Gräben,
Tunnel oder mobile Übergänge entstehen ausschließlich als Datenregeln,
werden atomar bezahlt und speichern permanente bzw. zeitlich begrenzte
Feldzustände unabhängig vom Content. Besetzte Zellen und konkurrierende
temporäre Änderungen sind gesperrt. Dauerhafte Gebäude brauchen auch nach
Ablauf zulässigen Baugrund. Bei Ablauf und Einsturz gelten die konfigurierten
Rücksetz-/Verlustregeln für Einheiten und Warenkurier. Landwaren nutzen jetzt
ebenfalls Steigungsgrenzen und deklarierte Bodenpassagen.
Ohne das Modul gilt der bisherige
Bewegungs- und Bauvertrag unverändert.

Für `card_duel` sind die neuen eigenständigen Profile `gwent`, `pokemon`,
`lorcana` und `snap` vorgesehen (eigene Weltthemen und Medien, keine
nachgebauten kommerziellen Karten). Zu passenden Zonen, Deckgrenzen,
Handkarten, Energie, Tinte, Runden, Orten und Regeln immer
`get_schema(type: "card_duel", version: 2)` lesen. Die alten Profile
`rows`, `endurance`, `matching` bleiben für bestehende Inhalte erhalten.

## Boden-, Flug- und Tor-Läufer (V2)

Ein Inline-Event `runner` spielt eine endliche, deklarativ verfasste Strecke
als autonome 20-Hz-Simulation mit der vorhandenen Missionslaufzeit.
`profile`: `ground`, `flight`, `troop`; `title`, `length` (24–2400 m),
`speed` (2–16 m/s), `health` (1–10) sowie entweder `rows` oder `course` sind Pflicht. Bei `course` werden wiederverwendbare `{id,phase,length,rows,checkpoints?}`-Chunks über `sequence` zusammengesetzt: Intro zuerst, Finish zuletzt, Body und Recovery dazwischen. Recovery enthält nur sichere Fundstücke/Ringe/Verbündete. Ein Slot darf 1–4 gleich lange Varianten derselben Phase anbieten; der feste optionale `seed` (1–2147483646, Standard 1) wählt deterministisch je Slot. Es gelten max. 32 Chunks und Slots, 64 Reihen je Chunk, 400 Bibliotheksreihen und 200 zusammengesetzte Reihen. Chunks verwenden lokale Meterwerte mit speed m Puffer an den Rändern; Gesamtlänge muss `length` entsprechen. Lokale Kontrollpunkte werden in globale Werte umgerechnet; alle Varianten werden lokal und die ausgewählte Strecke einschließlich Übergänge und Ziele global geprüft.
Jede Reihe hat ganzzahliges `at` (Meter), mindestens zwei Sekunden Fahrweg
Abstand zur vorherigen Reihe und mindestens 2 m Abstand zum Ziel. Ein
Objekt je `lane` (0–2), beim Flug zusätzlich `altitude` (0–2).
Mindestens ein sicher passierbarer Weg bleibt in jeder Reihe frei.

- `ground`: pickup, block, hurdle (Sprung), overhang (Rutschen).
- `flight`: pickup, ring, block, enemy (gerichteter Impuls auf gleicher Spur/Höhe).
- `troop`: pickup, block, enemy, ally, gate. Tore jeweils als Reihe aus
  drei Alternativen, `operation` add/subtract (0–200), multiply/divide (1–10).
  Der sichtbare Trupp bleibt zwischen 1 und `max_troop` (höchstens 200).
  `initial_troop` standardmäßig 5; optional `team_power` 0–200 (auch
  typgebunden, etwa aus Helden-RPG), zum Anfang zuaddiert, dann gedeckelt.

Pickup/Ring `amount` 1–100; optional `resource_id` ist eine vorhandene Welt-ID
und meldet gesammelte Mengen über den bestehenden Missionsresultat-Vertrag.
Ally/Enemy `amount` 1–200. Optional `required_collect` als Gesamtzahl der
Fundstücke, `checkpoints` (aufsteigende Meterwerte), `background`,
`player_sprite` oder Objekt-`sprite` als geschützte Medien. Die Beispiele im
MCP-Katalog zeigen alle drei Profile. Kein proprietärer Ranglisten-/Save-/REST-Pfad.

Es gibt keine Quizwertung. Nach erfolgreicher Strecke meldet der Schritt
`completed` und die optional deklarierten numerischen Felder `team_power`,
`troop_count`, `score`, `distance` (Meter), `hits`, `gates_passed`,
`enemies_defeated`. Belohnungen laufen über bestehende Erst-/Wiederholpakete.
Ein Abbruch oder eine Niederlage vergibt nichts. Der Wirtschafts-Nachweis
setzt nur unvermeidbare Ressourcen (dieselbe Ressource auf allen Bahnen
einer Reihe) und feste Belohnungspakete voraus; optionale Beute ist Zusatz.
Pause und Unterbrechung sichern die Strecke am letzten Haltepunkt bzw. die
zuletzt abgeschlossene Reihe; erneuter Versuch beginnt mit derselben festen
Strecke. Eingabe: Wischen, Pfeiltasten/WASD, Controller, sichtbare Tasten, beim
Flug Leertaste für Impuls, X für Boost.

Die 2,5D-Fassung verwendet eine scrollende perspektivische Bahn bzw. einen
räumlich getrennten Flugkorridor. Spuren/Höhen werden gerendert interpoliert,
die Simulationsentscheidungen bleiben am festen Tick. Standardmäßig gibt es
sanfte Kurven; optional `curves` mit bis zu 48 Kontrollpunkten
`{at,offset}` (Meter aufsteigend, Mindestabstand max(6,speed),
offset −1.5..1.5 Spurbreiten); `[]` legt eine gerade Strecke fest.
Kurven sind dieselbe Projektion für Bahn, Kulisse, Hindernis und Figur,
keine zusätzlichen Kollisionen.

Optional `player_animation`: `idle`, `jump`, `slide` je `{sprite}`,
`run` und `flight` als Listen mit 1–12 `{sprite}`. Konsistente
Originalframes gleicher Leinwand und Fuß-/Fluganker benutzen; Sprites bleiben
größenstabil. Ohne passende Pose zeichnet der Renderer eigenständig
artikulierte Lauf-/Sprung-/Rutschposen, im Flug ein Original-Fluggerät
mit Bank/Pitch. Das alte `player_sprite` bleibt als Standfigur bzw.
optional Pilot im Fluggerät verwendbar. `scenery` ist eine optionale Liste
von 1–12 geschützten `{sprite}`-Kulissen ohne Kollision.

Kein 3D-GLB-Kernel, Chunk-Generator, Endless-Modus oder Profilwechsel.
Das reale Tablet-Performancebudget und die Geräteabnahme bleiben offen.

### Eigenständige Helden-RPG-Welt (`world_type: hero_rpg`)

`world.hero_rpg` enthält `roster_id`, `team_size` (1–6) und `heroes` nach dem
Heldenkatalog der squad_battle-Mechanik. Jede Kampfmission übernimmt dieselben
drei Werte exakt, legt aber eigene Gegnerwellen, Titel und Synergien fest.
Die RPG-Startseite verwendet vorhandene Etappen, Ortsknoten, optionale Missionen
und Boss-Knoten als Kampagne. Ein vorhandener Boss braucht mindestens eine
squad_battle-Begegnung. Erhöhe die Schwierigkeit durch die Werte, Fähigkeiten
und Wellen der jeweiligen Begegnung; es gibt keine versteckte automatische
Gegnerskalierung. Storyschritte können vor und nach einem Kampf erscheinen.
Items, Ressourcen und Missionsbelohnungen gehören zur Welt, ohne dass eine
Stadt oder eine eigene zweite Belohnungslogik nötig wäre.
Rekrutierung, Aufstellung, Stufen, Ränge und Ausrüstung sind im RPG-Menü sofort
speicherbar. Der atomare Spielstandzug prüft die exakt gebundene Weltfassung,
Sammlungsrevision, Katalog und Mittel. Die Mission selbst verwendet anschließend
denselben Heldenbestand; bei geändertem Team beginnt eine laufende
Kampfbegegnung neu. Normale Abenteuer mit eingebettetem squad_battle ändern sich
nicht. Bezahlte Heldenstufen, Ränge und Ausrüstung dürfen bei einem Releasewechsel
nicht verschwinden.

Optionales gemischtes Profil `campaign_policy`: `{"mode":"mixed","roster_after_node":{"map_id":"…","node_id":"…"}}`.
Damit verlangt jede Hauptmission (Knoten außer Truhen, nicht `optional`) ein Feld
`encounter: "story" | "battle"`. `story` verbietet squad_battle-Begegnungen in
der Mission, `battle` verlangt mindestens eine. Vor dem Freischaltungsknoten darf
keine erreichbare Begegnung liegen, die Freischaltung selbst ist eine
Pflichtmission ohne Kampf (`story`), und danach muss mindestens eine spätere
Pflichtbegegnung folgen. Ein optionaler Knoten mit Erzählung oder Begegnung
blockiert nie den Pflichtweg; zwei freiwillige Knoten zwischen zwei Pflichtmissionen
bleiben getrennt erreichbar. Fehler nennen den konkreten Missionspfad.
Die Freischaltung liefert der Server als `hero_rpg.rosterUnlocked` (Mission-ID);
der Browser leitet sie zusätzlich aus der abgeschlossenen Pflichtmission ab. Vor
der Freischaltung ruft der Hub weder `prepare` noch Team- oder
Ausrüstungsvorschauen auf und zeigt weder leere Kampfwerte noch Spoiler; Kampagne
und Inventar bleiben zugänglich. Direkte Aufrufe, Vorbereitung, Training und
Speichern lehnen dasselbe Zugangsrecht ab. Ein bestehender Kader bleibt auch
nachträglich zugänglich. Ohne `campaign_policy` gilt das alte Profil: Kader von
Beginn an, jede Hauptmission außer Truhen und Freiwilligen braucht einen Kampf.
Trainingsbegegnungen tragen `tactics: {"training": true}` und zählen nicht als
Pflichtbegegnung. Je Held eigene Trainings- und Rangressourcen (Kosten je zwei,
Marks nur beim Erstabschluss) sind reine Inhaltsdaten der Missionen.

## Drei Welttypen (Schema 2)

`world.world_type` unterscheidet eigenständig `adventure` (Standard für bestehende
Welten), `single_game` und `hero_rpg`. Andere Werte und Konfigurationen, die
nicht zum Typ gehören, werden abgelehnt. Den Typ beim Erstellen festlegen;
`upgrade_world` kann die Konfiguration des vorhandenen Typs weiterentwickeln,
nicht aber den Typ wechseln.

Eine Single-Game-Welt verwendet `single_game.kind: "card_duel"` oder
`"micro_rally"` samt regulärer Spielkonfiguration und mindestens je einer gültigen Sieg- und
Niederlagen-Prämie (Stadtressourcen), optional Unentschieden. Beim Weglassen
der Unentschieden-Prämie gilt die Niederlagen-Prämie. Der Deckpool ist
für alle verfügbar; nur Kosmetik wird durch Items freigeschaltet. Eine
reguläre Partie vergibt Prämien genau einmal, Abbruch vergibt nichts.
Keine Weltkarten, Kapitel, Lernstufenauswahl oder künstlichen Missionen nötig:
`maps` und `arc_overview` im authored Weltobjekt weglassen.
`progression.required_path` kann `{"match":"loss","count":2}` enthalten
und rechnet konservativ die Prämie aus zwei beendeten Niederlagen.

Eine Helden-RPG-Welt enthält Karten und Kapitel und zusätzlich
`hero_rpg: {roster_id,team_size,heroes}` samt optionalem `campaign_policy`.
Dieser Katalog ist derselbe wie in den `squad_battle`-Begegnungen der Kampagne;
im alten Profil benötigen Hauptlevel einen Kampf, im gemischten Profil
entscheidet `encounter` je Hauptmission. Der RPG-Hub ermöglicht Ausrüstung,
Training, Rang und freie Teamaufstellung vor dem Kampf, im gemischten Profil
erst nach dem Freischaltungsknoten. Ein neues Release erhält erworbene Helden
und Ausrüstung. Beide Typen verwenden die gemeinsame Stadt und den
bestehenden Belohnungs- und Inventarkatalog.

Die direkte Rennwelt speichert daneben eine Bestzeit und prüft begrenzte Eingabe-Batches mit demselben deterministischen Rennkern; Abbruch vergibt nichts.

Die vollständigen Autorenbeispiele unter
`data/_authoring/examples/world-types/` enthalten je eine normale Stadt,
ein legendäres Bauwerk und nachvollziehbare Prämien-/Kampagnenfortschritte.
`get_capabilities` nennt die Welttypen separat von den Eventtypen.

## Micro Rally (V2)

Ein Inline-Event `micro_rally` ist ein endliches, datengetriebenes
RC-Rennen mit fester diagonaler 2,5D-Projektion, automatisch folgender Kamera
und Mini-Map. Die Strecke wird aus Weltkoordinaten in Metern berechnet,
nicht aus dem Bild. Optional `background` (Grundbild in Weltkoordinaten),
`vehicles[].sprite`, `obstacles[].sprite` und `scenery[].sprite`
(geschützte Asset-IDs). `theme` garden/workbench/courtyard wählt die
native Illustration, wenn keine eigenen Bilder vorliegen.
Optional `ground_texture`, `road_texture`, `edge_texture`, `ramp_texture` je `{texture_asset_id,meters,role?}`: unterschiedliche nahtlose Rastermedien der Rolle `texture` (Standard) oder explizit `background` für bereits so registrierte Worker-Rasterbilder (PNG/WebP/JPEG), `meters` 0,25–24 bestimmt die Wiederholbreite im Weltkoordinatensystem; die Bildproportionen bleiben erhalten. `ground_texture` wiederholt den Landschaftsboden, ein vollständiges `background`-Kartenbild hat Vorrang. Die Fahrbahn und Schulter bleiben beim Kamerawechsel ortsfest, die Rampentextur folgt deren Ausrichtung. `edge_style` `natural` oder `curbs`, `lane_markings` `subtle`, `none` oder `classic`. Naturmaterialien erhalten dezente Erdschatten und Reifenverdichtung, automatische Spurhilfe bleibt sichtbar. Keine Physik-/Toränderung; alte Strecken ohne diese Felder behalten die bisherige Darstellung.

- `id`, `title`, `mode` (training, time_trial, race), `width`/`height`
  30–240, `road_width` 6–14, `waypoints` (4–24 {x,y}, geschlossen),
  `laps` 1–9, `time_limit` 30–900 Sekunden, `opponents` 1–3 bei race,
  sonst 0. Jedes Segment mindestens 14 m bzw. road_width + 6 m; keine
  überschneidenden Segmentkorridore. Die gerichteten Tore liegen in
  Segmentmitten, der Startbereich davor. Sie sind nur in Reihenfolge und
  Fahrtrichtung wirksam. Infield, Rückwärtsfahrt oder Kollisionskorrektur
  lösen keine zusätzliche Runde aus.
- `vehicles`: 1–4 individuelle Autos, id/name, speed 7–18 m/s,
  acceleration 3–12, brake 6–18, steering 1.4–3.8, grip 2–12,
  mass .65–2 und color #RRGGBB. Optional `ai_skill` .5–1, `target_ms`
  (Zielzeit). KI fährt mit denselben Regeln, Fahrzeuge blockieren einander
  nicht. Native Fahrphysik bei 60 festen Ticks/s: Gas, Bremse, Rückwärts,
  Lenken, seitliche Trägheit, Drift, Grip, Offroad-Bremse.
- Optional `obstacles`: x/y, radius .6–3, height .4–4, label, optional
  period (120–1800 Ticks), active (mind. 30, period−30), phase. Hindernisse
  stehen weder in Toren noch auf der sicheren Mittellinie.
  `ramps`: x/y, radius 1–4, impulse 2–7. Sprungphysik beeinflusst
  Lenkung und Bodenhaftung; Streckenrand kann nicht übersprungen werden.
  `scenery`: x/y, size 1–16, sprite (Dekoration, kein Collider).
  Optional `surface_zones`: bis zu 20 nicht überlappende Kreise mit
  x/y, radius 1.2–5 (höchstens halbe Straßenbreite), kind
  mud/ice/boost. Mittelpunkte auf der Fahrbahn. Schlamm bremst und mindert
  Grip, Eis reduziert Traktion und Lenkhaftung, Boost verbessert
  Beschleunigung und Tempo (absolute 18 m/s bleiben). Wirkt auch auf KI
  und niemals in der Luft. Ohne Zonen unveränderte Fahrphysik.
  Zonen sind im Miniatur-Diorama sichtbar und im HUD bezeichnet.
  Reifenbewegung, Drift-/Schmutzspuren, Rampen und zeitabhängige Hindernisse
  sowie geschwindigkeitsabhängige Kamera folgen dem Simulationszustand,
  ohne Rückkopplung in die Physik. Bei Pause bleibt die Strecke stehen.
- Touch-Analoglenkfeld und gleichzeitig bedienbare Pedale, Pfeiltasten /
  WASD, Leertaste für Drift, Controller-Stick/Trigger. Optionen:
  Linkshänder, sanfte Lenkung und reduzierte Bewegung/Details.
  Unterbrechung/Pause sichert den Zustand. Kein Belohnungsanspruch
  aus abgebrochenem Lauf; neue Versuche beginnen auf derselben Strecke.
  Persönliche Bestzeit je Profil/Release/Strecke/Fahrzeug/Modus lokal,
  keine öffentliche Rangliste.

Nach regulärem Ziel meldet die Engine `completed`, `time_ms`,
`best_lap_ms`, `rank`, `collisions`, `laps` und `won`
(bool, erster Platz und optionale Zielzeit erfüllt). Vorhandene
Missionspakete und typisierte Folgeevents bleiben die einzigen
Belohnungswege. Drei lauffähige Original-Streckenbeispiele stehen in
`get_schema(type=micro_rally, version=2)`. Native Trainingseinführung
mit endlicher Runde, Zeitfahren und KI-Rennen verwenden denselben Kernel.
Keine 3D-Meshes, kein Cup-/Werkstatt-/Ghost-System, kein Multiplayer,
keine physische Geräte-/Performance-Abnahme in dieser ersten Fassung.

### Bergfahrt (hill_climb, V2)

Optional `vehicle_animation.run` mit bis zu zwölf echten Sprite-Frames, optional `jump` und `ground_anchor` (0,5–1). Gleiche Bildfläche je Frame, Bodenanker entspricht der sichtbaren Rad-/Hufkante am Standbild. Animation folgt der Strecke, nicht einer unabhängigen flackernden Skalierung.

Seitliche 2D-Fahrmechanik für Fahrzeuge oder Reittiere. `track` definiert
aufsteigende Stützpunkte `{x,y}` in Metern, Start x=0, Ziel `goal` muss
erreichbar sein. `coins` definieren Position, Höhe relativ zum Gelände und
Wert. `vehicle_kind` wheeled/mount, optionale `vehicle_asset_id` (sprite) und
`background_asset_id` (background), individuelle Fahrzeug-/Upgrade-/Gas-/
Boost-Bezeichnungen. `initial_upgrades` (Stufen 0–5) sorgt dafür, dass ein
Abenteuer-Level mit vorbereitetem Gefährt ohne verpflichtenden Kauf lösbar ist.
`garage_id` ist der stabile Schlüssel für dasselbe Gefährt innerhalb einer Welt.
`allow_upgrades` erlaubt Kauf im Garage-Bildschirm; Kosten und Münzen sind aus
dem aufgezeichneten 60-Hz-Eingabelog reproduzierbar.

Abenteuer: `mode: distance` (Standard), Abschluss am Ziel. Endlosfahrt:
`mode: endless` nur im bestehenden Single-Game-Welttyp. Das Höhenprofil wird
periodisch gespiegelt, die Fahrt endet bei Unfall bzw. begrenzter Sicherheitszeit.
Keine Übernahme frei behaupteter Münzen, Fahrzeugstufen oder Bestweiten.

#### Optionale Szenarioziele und Kartenereignisse

`strategy_simulation.config.scenario` definiert einen eigenen Sieg-/Niederlagenbaum
über referenzierte Ziel-IDs. Kombiniere `all`, `any`, `sequence` und `hold`
mit realen Mengen, Lieferung, Versorgung, Forschungsziel, Gebiet, Zeit und
Entitäten. `sequence` verlangt die Schritte in der festgelegten Reihenfolge;
`hold` zählt aktive Simulationsschritte und setzt bei Unterbrechung zurück
oder pausiert nach Autorenregel. Gleichzeitiger Sieg/Niederlage ergibt
standardmäßig Unentschieden. Die alte Einzelzieldefinition bleibt für bestehende
Welten kompatibel; bei vorhandenem Szenario gelten dessen Ziele.

Gebundene Auslöser (`at`, optionale Zielbedingung, `max`, Wiederholabstand)
können kurze Hinweise, zeitweilig gesperrte Rasterfelder, zulässige
Verstärkung oder einen definierten Nachschub auslösen. Keine Sofortschleifen;
blockierte Verstärkung wartet auf ein freies Feld. Triggersperren gehören zum
gespeicherten Partiezustand, nicht zu modifiziertem Content. Rezept-/Lagersystem,
Zeit und Replay bleiben gemeinsame Regeln. Beispiel: `scenario_lab` über
`get_schema("strategy_simulation", 2)`.

Questoria ist ausschließlich ein Solospiel, einschließlich KI-Gegnern und
KI-Handelspartnern. Multiplayer/Online-Lobbys sind nicht Teil des Produkts.

### Strategie: austauschbare Geschoss- und Flächen-VFX

Optional je Einheit in `units[].projectile_visual` oder Turmwaffe in
`terrain.fortifications[].weapon.projectile_visual`. Ohne Profil bleibt der
bisherige Lichtimpuls. Profilbeispiele:

```json
{"style":"arrow","trail":"glow"}
{"style":"straight"}
{"style":"beam","sprite_asset_id":"strahl.png"}
{"style":"lob","sprite_asset_id":"wurfobjekt.png","trail":"lightning","spin":true,"returns":true,
 "area":{"style":"lightning","radius":2,"warning_ticks":3,"duration_ms":600}}
{"style":"melee","impact_sprite_asset_id":"treffer.png"}
```

Stil und Sprite sind unabhängig: `arrow` und `lob` laufen auf unterschiedlich
hoher elliptischer Bildschirmkurve, `straight` linear, `beam` als direkter
Lichtstrahl, `pulse` als Lichtpunkt. Nahkampf zeigt die Angriffsbewegung der
Figur ohne separates Geschoss. Optionale `sprite_asset_id` und
`impact_sprite_asset_id` gehören zur Medienrolle sprite (freigestelltes Raster,
waagerechte Ausgangsrichtung nach rechts), `sound_asset_id` und
`impact_sound_asset_id` zur Medienrolle sfx. Das jeweilige Auftreffen kann
ein frei parametriertes Kreisgebiet (`area.radius` 1–4, Warnzeit in Ticks,
Dauer in Millisekunden) mit Stil ring, lightning (Licht von oben) oder burst
und einem optionalen `area.sprite_asset_id` zeigen. Rückflug verfolgt nur die
sichtbare Quellfigur und ist rein kosmetisch, genau wie Rotation, Lichtspuren
und die Flächen-Darstellung. Schaden, Treffer, Angriffstakt, Wegwahl,
`projectile_ticks`, tatsächliche Flächenschadensregeln und Replay bleiben
unverändert. Kein gesonderter VFX-Schaden. Unter Nebel werden nicht vollständig
sichtbare Strahlen und Flächen ausgelassen; reduzierte Bewegung lässt nur
statische Trefferhinweise zu.

Für tatsächlich flächenbezogene Fähigkeiten verwendet `development.abilities[].visual`
denselben Flächenstil, optional Sprite und Dauer; die sichtbare Kreisgröße kommt
aus dem echten `area_radius` der Fähigkeit. Darstellung beginnt ausschließlich
nach erfolgreicher Speicherung des Flächenbefehls und verursacht keine zweite
Wirkung. Einzelziel-Fähigkeiten bleiben unverändert.

### Strategie: flexible Szenarioziele

Alle Ziele haben `id`, `label` und `kind`; sie sind wie bisher über
`all`, `any`, `sequence` und `hold` kombinierbar. Beispiele:

```json
{"id":"wellen","label":"Zwei Verstärkungen abgewehrt","kind":"waves_resolved","triggers":["welle1","welle2"],"amount":2}
{"id":"begleitung","label":"Begleitung am Ziel","kind":"arrive","entity":"held","area":{"x":4,"y":3,"width":2,"height":2}}
{"id":"produktion","label":"Fünf Waren im Zeitfenster","kind":"production_window","site":"werkstatt","resource":"ware","start_tick":100,"end_tick":500,"amount":5}
{"id":"frist","label":"Rechtzeitig angekommen","kind":"deadline","item":"begleitung","end_tick":400}
{"id":"wertung","label":"Herausforderung geschafft","kind":"score","items":[{"goal":"frist","points":10},{"goal":"produktion","points":5}],"amount":10}
```

`waves_resolved` zählt die IDs tatsächlich erschienener Verstärkungen der
angegebenen Reinforce-Trigger erst nach deren vollständigem Verlust. Ein
blockiertes Spawnfeld zählt nicht. Ein wiederholter Trigger erzeugt derzeit
je Auslösung eine Verstärkung, die als einzelne Welle zählt. Das Ziel
`arrive` ist dauerhaft erfüllt, sobald die lebende benannte Starteinheit
(kein Gebäude, nicht als versteckter Passagier) das Zielrechteck erreicht.
`production_window` nutzt den tatsächlich erfassten kumulierten Warenoutput
und friert den Delta-Wert nach dem Endtick ein; der Starttick ist exklusiv,
der Endtick inklusiv. Es ist möglich, das Ziel schon innerhalb des Fensters
zu erfüllen; außerhalb produzierte Ware zählt nicht. `deadline` bleibt
erfüllt, wenn sein Teilziel spätestens am Endtick erfüllt wurde. `score`
summiert die autorisierten Punkte aktuell erfüllter Teilziele, ohne Währung
oder separate Belohnung zu erzeugen. Zyklische oder unbekannte Referenzen und
unmögliche Schwellen werden abgelehnt. Alte Szenarien erhalten keine neuen
gespeicherten Felder.

### Optionale taktische Aufträge (strategy_simulation)

`tactics` aktiviert Halten, verankerte Verteidigung, Begleitung eines Verbündeten und Rückzug. Eigene Sammelpunkte werden über tatsächlich erreichbare Wege angefahren; manuelle Bewegung ersetzt taktische Aufträge. `allow_disband` erlaubt freiwilliges Auflösen ohne Erstattung, nicht bei Transportern mit Passagieren. Die KI berücksichtigt erreichbare Schusspositionen, Deckung und den optionalen Rückzugsschwellenwert. Auch in `scale: large` verwendbar; kein Mehrspieler. Beispiel: `tactics_lab`. Für Gelände-Großkarten verwenden Bewegungsprofile, lokale Sektoren, statische Zielfelder und dynamische Platzbelegung getrennte Caches. Transport und Logistik folgen denselben Geländeregeln; Sichtfelder großer Karten werden als kompakte Bitfelder gespeichert.

### Bedienoberfläche der Lern- und Interaktionsmechaniken

Die gemeinsamen Aufgaben zeigen optionale Einstellungen, Zurücksetzen,
Hilfen und Alternativbedienung im Zahnrad oben rechts, nicht als ständig
sichtbare Knopfleiste. Lösungen werden direkt beim eigentlichen Spielzug
erkannt. Eine echte bewusste Auswahlabgabe bleibt dort, wo sie zur Mechanik
gehört (Mehrfachauswahl, Text/Zahlencode, frei gewählte Tonanzahl,
Roboterprogramm starten). Der Zahlenstrahl wertet Loslassen auf dem
Zahlenfeld bzw. direkte Auswahl aus; Tastatur: Pfeile und Eingabe.
Leitungsrätsel erkennen die Verbindung unmittelbar. Paare, Memory und
Sortierung behalten unmittelbare Treffer. Freie Klang- und Suchspiele
behalten ein bewusstes Ende, weil kein vorgeschriebenes Lösungskriterium
existiert. Die Fangspiel-Kugel selbst ist auch Tastatur-/Controller-Aktion;
der Wurf per Geste bleibt unverändert. Zauber wirken nach der richtigen
Zeichengeste; alternative Hilfe und Vorführung sind optional im Zahnrad.
Jump-&-Run-Bewegung und Zauberauswahl bleiben direkt, Einstellungen und
Stadtvorteile sind im Zahnrad gebündelt.

### Soloparteien (strategy_simulation)

Optional `factions` mit zwei bis acht eindeutigen Seiten `player`, `enemy`, `ai2` bis `ai7`, genau ein Mensch. Jeder Bot besitzt getrennte Ressourcen, tatsächliche Produktionsaufträge, Rekrutierung, Forschung und Epochen. Team und symmetrische Startbeziehungen, optional akzeptierte diplomatische Angebote und getrennte Sicht mit konfigurierter Bündnissicht, optionaler Sichtlinie und dauerhaftem Erkundungsbitset. Siegziel defeat verlangt Ausschalten der ursprünglich feindlichen Parteien, nicht bloß einen Pakt. Keine Multiplayerfunktion. Kompatibel: Grundwirtschaft, Kampf, Gelände, Taktik, Szenarien und Rundenfluss, Entwicklung ohne binäre Diplomatie/Fog/Kampagne sowie lokale Lager, Routen, Einwohner, Bedarf und Arbeitskräfte mit einem gemeinsamen endlichen Händlerkonto (bei aktivem logistics benötigt jede KI ein eigenes profile.local). Große Karten im Basismodul; Management, Operations und andere noch binär gebundene Spezialmodule werden in dieser Kombination derzeit ausdrücklich abgelehnt. Beispiele `factions_lab`, technische 4-/8-Parteien-Probes.

### Solo-MOBA (strategy_simulation)

Opt-in `moba` im selben Strategiekern, ohne Mehrspieler oder separates Simulationssystem. Referenz: `tools/strategy/moba-fixture.json` (20 Heldentypen, 80 aktive Fähigkeiten, 20 passive Effekte, fünf Positionen, drei Wege, neutrale Lager). Für das Weltdesign sind eigene konsistente Sprites, Karten- und Effektmedien einzusetzen. `moba.selection` ist der einmalige Charakter-/Rollenwechsel vor Tick 1. `moba_pick` wählt aus `characters` und `positions`, `moba_direction` steuert den festen `player_hero` mit dx/dy -1..1, Null beendet die Bewegung. `moba_attack` priorisiert ein Ziel (null löst den Fokus), `moba_buy` kauft Equipment am eigenen Kern. Aktive Fähigkeiten nutzen die gewohnten ability-Befehle, Passives werden automatisch ausgelöst. Bots übernehmen übrige Rollen; neutrale Lager und zwei Arten großer Lagerbelohnungen können Team-Buffs gewähren. Minions, geordnete Türme, gegnerischer Kern und Respawns verwenden echte Simulationsregeln. Optional `lanes[].minions` und `enemy_minions` (1–6 Typen, Wiederholungen erlaubt) mischen Wellen deterministisch. Nur im MOBA-Profil: `effect:dash` verwendet ground-target via ability_area, target ally, area_radius 1, amount/range 1–6; keine Wanddurchquerung. `effect:stun`, target enemy, amount 1, duration_ticks 1–120, stoppt echte Bewegung, Standardangriff und aktive Fähigkeiten; kein Gebäudestun. Das Journal sichert Wahl, Bewegung, Zielfixierung und Kauf; Restore spielt diese deterministisch wieder ab. Der Modus bleibt rasterbasiert; kontinuierliche Physik, ausgefeilte taktische Team-Planung oder komplette visuelle Welten sind nicht Teil dieses Kernprofils.

### Missionsübergreifende Werkstatt in Strategieproduktion (V2)

Optionales Feld `strategy_simulation.config.operations.products[].project_slot`: Projektplatz der gleichen Welt. Die Quelle ist ein `assembly_composer`-Event mit demselben `store_slot`, `definition_id` und `definition_revision`. Der Empfängerboard enthält dieselbe Teile-/Regeldefinition, aber keine store_slot/restore_slot-Felder. Übernahme erfolgt bewusst im Produktpanel, erzeugt nur eine unveränderliche Rezeptrevision, keine physische Ware; Produktion und Verkauf nutzen die bestehenden Lager-/Personal-/Preisregeln. Fehlende Quelle, andere Definition oder bereits übernommene Revision werden abgelehnt. Details und reproduzierbare Proben: `docs/mechanics/assembly.md`.


### Unabhängige Spiel- und Lernschwierigkeit (V2, optional)

Bei neuen adaptiven Spielwelten kann `difficulty_levels` den physischen Spielregeln zugeordnet werden: genau je eine Variante `game_stage: 1`, `2`, `3`, beispielsweise IDs `gentle`, `medium`, `tricky`. Ohne diese Zuordnung bleibt das bisherige Weltverhalten unverändert. Varianten ändern dann nur Raster, Hindernisse, Zugbudget und andere Spielkomplexität; fachliche Werte werden weiterhin separat aus `data_pool` mit `learning_objective` und `stage` gezogen. Beispiel: Spielstufe 3 ist ein 4×4-Raster, Fachstufe 1 liefert Zahlen bis 5; Spielstufe 1 ist ein 2×2-Raster, Fachstufe 3 liefert Zahlen bis 20. Nutze dieselbe Poolbindung in allen Spielvarianten. Profilweit kann `set_game_rule(profile_id, rule)` `auto` (wie im Spiel gewählt) oder 1–3 festlegen; `set_learning_rule` bleibt davon unabhängig. Die tatsächliche Spielvariante wird für den Lauf eingefroren, nicht bei Wiederaufnahme neu gewählt.

Fachliche Evidenz stammt ausschließlich von bewusst getroffenen, eindeutig bewertbaren Antworten. Pro neue Mechanik wird die Engine-`learningEvidence`-Schnittstelle verwendet, mit stabiler Itemnummer und gegebener/erwarteter Antwort; zufällige Kaskaden, Spielausgang, Ziehen ohne Abgabe, Undo, Zeitablauf oder motorisches Verfehlen sind keine Fachantwort. Deklariere ein eindeutiges Lernziel je überprüfbarer Antwort, keine mehrdeutige Sammlung von Lernzielen. Automatische Vorlesemodalität, manuelle Vorlesehilfe, fachlicher Hinweis, Bedienerklärung und Audiofehler bleiben unterscheidbar. Keine Bewertung oder Rangliste für Spielaktivität.
## Lautwerkstatt (V2)

Setze für ein `arrangement` mit `mode: "semantic_path"` den Block `phoneme_blend`. Verwende eine Sequenzregel mit genau einem Zielwort und bekannten Lauten. Jeder Knoten braucht ein Bild und eine Einzellautaufnahme. Das Zielwort braucht eine eigene Aufnahme. Nur die Phase `independent` liefert Lernnachweise. `guided` führt durch die Kette, `practice` lässt sie frei üben.

Beispiel für den Block im [vollständigen Event-Config-Beispiel](../../tools/m3/phoneme-blend-fixture.json).

```json
{
  "phase": "independent",
  "known_tokens": ["m", "a", "sch"],
  "chunks": [{"tokens": ["m", "a"], "audio_path": "fixture-ma.mp3"}],
  "result_sprite": "fixture-fused.png",
  "reaction": "fixture-open.png"
}
```
## Optionale Spielgrafik (V2)

Für Erzähltexte lässt sich im Weltstil eine eigene Fläche setzen, etwa mit `ui_art.story_caption: "story-caption.webp"` und `ui_art_ink.story_caption: "light"`.

`ui_art.settings_icon` ersetzt das Zahnrad im Spielmenü. `ui_art.puzzle_tray` gestaltet die Ablage für Puzzleteile. Beide Felder verweisen auf Rasterbilder des Entwurfs.

Roboter- und Netzwerkpfade können ein eigenes `background` verwenden. Beispiel für Robotergrafik: `"art": {"command_block": "block.webp", "goal": "goal.webp"}`. Beispiel für Netzwerkgrafik: `"network_art": {"source": "source.webp", "connector": "connector.webp"}`. Die Felder zeigen auf Bilddateien des Entwurfs.
