# Stadtbilder: Gebäude, Schmuck, Ruinen, Böden

Ein Gebäude steht im Spiel mit den Ecken seines Fundaments auf den Ecken der Kacheln (`sprite_base`, [ADR-061](../../../docs/decisions/061-bodenanker-und-pflaster-aus-der-strasse.md)). Den Boden darunter malt das Spiel. Alle Bilder einer Welt brauchen deshalb denselben Blickwinkel und dasselbe Licht. Modell: Krea 2 Turbo, 1:1, 1024×1024, 8 Schritte ([Bedienung](GENERATING.md)). Nachbearbeitung: [`city_sprite.py`](../image-tools/README.md#stadtbilder).

## Gebäude

Jeder Auftrag besteht aus sechs Teilen in dieser Reihenfolge. Nur `{MOTIV}` wechselt, alles andere bleibt wörtlich gleich.

```
{ART_STYLE} Isometric game building sprite: {MOTIV} {BLICKWINKEL} {GRUNDFLÄCHE} {LICHT}
```

`{ART_STYLE}` ist der Satz aus `art_style` der Welt, wörtlich und am Anfang.

**`{BLICKWINKEL}`**
```
Its footprint reads as a flat diamond, one corner of the building pointing straight down towards the viewer. The camera looks down from the front corner at a classic two-to-one isometric angle like a building in a city-building strategy game, so the left facade and the right facade are both fully visible and all vertical lines stay parallel.
```

**`{GRUNDFLÄCHE}`**
```
The building stands directly on nothing: no ground plate, no plinth, no paving, no lawn, no base slab. Its walls end in a clean straight foundation edge on both visible sides; real doorsteps stay.
```

**`{LICHT}`**
```
Rich hand-crafted detail in every corner, crisp edges, sunlight from the upper left, no cast shadow on the ground. The place lies deserted, every sign is a plain blank board. The whole object floats centred with a wide empty margin on a plain pure white background.
```

Der weiße Grund ist Pflicht, `city_sprite.py` stellt daran frei. Ein Brunnenrand oder eine Treppe gehört zum Motiv, Pflaster, Wiese oder Wasser darum nicht.

## Familien und Stufen

Jede Gebäudeart hat eine **Familienzeile** mit drei bis vier Merkmalen: Dachfarbe, Wand, Tür, ein wiederkehrendes Ding. Sie steht wörtlich in jeder Stufe, sonst sieht Stufe 3 wie ein anderes Haus aus. Dach und **alle** Wandseiten bekommen eine Farbe: Was offen bleibt, würfelt das Modell je Stufe neu.

```
a tomato-red clay tile roof, dark brown timber beams over cream plaster, a round blue front door and one small brass lantern on an iron bracket beside the door
```

```
cobalt blue plaster walls on every side of the house, a white stepped gable, a dark slate-grey tile roof, tall white-framed windows, a red front door and one small brass lantern on an iron bracket beside the door
```

Vor der Familienzeile steht, was die Stufe ausmacht. Von Stufe zu Stufe höher und reicher:

| Stufe | `{MOTIV}` |
|---|---|
| 1 | `a tiny one-storey cottage with {FAMILIE}.` |
| 2 | `a two-storey house, taller and wider than a cottage, with two dormer windows, flower boxes, a small side annex and {FAMILIE}.` |
| 3 | `a tall three-storey townhouse, the richest of its family, with wrought-iron balconies full of plants, a roof garden with string lights, a striped awning and {FAMILIE}.` |

Werkstätten brauchen ein Zeichen, das man ohne Schrift liest (großes Spinnrad, Riesennadel auf dem First), und je Stufe ein neues Teil (Trockenboden, Wasserrad, Turm). Schmuckstücke sind ein einzelnes Ding (`a single tall ornate iron street lamp post …`), mit `a single` am Anfang, sonst entstehen Gruppen.

Grundflächen: 1×1 für Häuser und Schmuck, 2×2 für Zentrale, Werkstätten und Wahrzeichen. Die Fläche steht nur in den Spieldaten und in den Einstellungen von `city_sprite.py`, nicht im Prompt.

**Rechteckige Grundflächen** (3×1, 4×1, 3×2, 2×3): Jeder Stadtbeitrag bringt welche mit. Hier nennt das Motiv zusätzlich, welche Seite die lange ist und wie viel länger, etwa `The long front faces the lower left and is three times as wide as the short gable end that faces the lower right.` `columns` ist die Seite unten links, `rows` die Seite unten rechts. Die drei Bodenpunkte in `city_sprite.py` meist von Hand setzen (`base`), die Unterkante reicht dem Werkzeug oft nicht.

## Ruinen

Eine Ruine entsteht **aus dem fertigen Rohbild** mit FLUX.2 klein 9B (Skill `flux2-bilder`, Bild als Referenz), damit Umriss und Merkmale stimmen. Ein neu erzeugtes „ruined tower“ ist ein anderer Turm.

```
Image 1 is the building. Show exactly this building from the same camera angle after many years of neglect: {SCHADEN}. Keep the silhouette, the size in the frame, the distinctive features, the colours under the dirt and the foundation edges of Image 1, without any ground plate. Windows are dark and boarded, roof tiles are missing, the walls carry cracks, ivy and weeds grow over the stones, the colours look faded and grey. Plain pure white background.
```

`{SCHADEN}` nennt das eine Teil, das beim Aufbauen sichtbar zurückkommt: `the big lamp at the top is dark and its glass is broken`, `the copper dome has a hole and no steam rises from the chimney`.

## Böden und Straßen

Kacheln wiederholen sich. Sie brauchen Draufsicht, gleichmäßiges Licht und kein Motiv. `city_sprite.py` macht sie nahtlos (`"texture": true`). Wie das Spiel sie einsetzt: [ADR-060](../../../docs/decisions/060-stadtboden-und-wasser.md).

```
A perfectly flat top-down texture photograph seen exactly from above: {MATERIAL}, evenly spread over the whole picture from edge to edge, even diffuse light, uniform and calm, fine hand-painted animated film look.
```

`{MATERIAL}` etwa `a calm short meadow of fine grass blades in soft muted sage and teal green, gentle broad patches of slightly lighter and slightly darker green, a handful of tiny white daisies spread far apart` (Boden, ruhig, damit Gebäude und Raster lesbar bleiben) oder `old street paving of small irregular rounded cobblestones in warm pale sand, honey and light apricot tones, stones of many slightly different shapes fitted closely in a loose organic mosaic, narrow soft brown joints` (Straße). Der Straßenbelag läuft auch unter Gebäude an der Straße ([ADR-061](../../../docs/decisions/061-bodenanker-und-pflaster-aus-der-strasse.md)). Straße und Boden müssen sich deutlich unterscheiden. Regelmäßige Reihen und Raster vermeiden: Beim Nahtlosmachen passen die Reihen an der Schnittkante nicht zusammen. Das fällt erst in der wiederholten Fläche auf, deshalb die Kachel zweimal nebeneinander und übereinander ansehen.

## Wasser und Ufer

Ufer, Ecken und Brücken setzt das Spiel aus zwei Materialien zusammen. Einzeln erzeugte Eck- und Kantenkacheln passen nicht nahtlos aneinander, deshalb keine bestellen.

Wasserfläche: eine ruhige Farbe ohne Verlauf mit wenigen kurzen hellen Strichen. Das Modell liefert gern Kiesel, Farbverläufe oder Regenringe; dann aus einer glatten Fläche und den Strichen eines zweiten Bildes zusammensetzen.

Ufermauer, 1536×512, nur waagerecht nahtlos machen (`seam_horizontally` in `city_sprite.py`), auf etwa 768×250:

```
{ART_STYLE} Flat straight-on front view of an old canal quay wall filling the whole wide frame from left edge to right edge: three level horizontal courses of weathered warm grey-beige stone blocks with rounded edges and narrow dark joints, the lowest course darker, damp and touched with green moss. Even flat light across the whole wall.
```

Dinge auf dem Wasser, 768×768, freistellen mit `{"plinth": 0, "hole": 40}` (lässt Lücken zwischen Blättern offen), dann auf 192 bis 320 px Breite:

```
{ART_STYLE} {DING} The single small object sits centred on a plain pure white background with generous white space around it, seen from a high three-quarter isometric view, lit from the upper left.
```

`{DING}` etwa `A small plump mallard duck …, floating, its lower half flat at the waterline.`. Ein Fisch wird genau von oben erzeugt und so gedreht, dass der Kopf nach unten links zeigt.

## Nachbearbeiten und prüfen

```bash
.venv/Scripts/python.exe city_sprite.py roh --out fertig --settings stadtbilder.json --sheet sichtblatt.png
```

Die Einstellungsdatei nennt je Bild die Grundfläche (`columns`, `rows`), bei schmaler Deko `share` und bei unklarer Unterkante die drei Bodenpunkte `base`. Das `sprite_base` aus `<name>.json` kommt neben `sprite_asset_id` in den Content, bei Ruinen als `ruin_sprite_base`. Über den Desktop-Worker genügt `footprint` am Auftrag (`request_asset_generation`), das Medium trägt dann `sprite_base`.

Am Sichtblatt jedes Bild ansehen: gleicher Blickwinkel (die Zielraute liegt auf dem Fundament), Türen gleich groß, gleiches Licht, keine Bodenplatte, Durchblicke frei, keine weißen Säume, keine Löcher in hellen Wänden, keine Schrift. Danach in der Stadt ansehen: Nachbarn dürfen sich nicht verdecken, und Stufe 2 muss man von Stufe 1 auf einen Blick unterscheiden.

## Probereihe

Laternenhof, 25.12.2026, Krea 2 Turbo und FLUX.2 klein 9B lokal: vier Häuser und zwei Werkstätten mit je drei Stufen, sechs Schmuckstücke, dazu zwei Ruinenpaare. Die Aufträge stehen wörtlich in [medien.json](../examples/laternenhof/medien.json).

| Was | Erzeugt | Verworfen | Grund |
|---|---|---|---|
| Häuser, Werkstätten, Schmuck | 24 | 4 (rund ein Sechstel) | Familienzeile ließ Dachfarbe oder Rückwand offen: ein Haus bekam in Stufe 1 ein anderes Dach und ab Stufe 2 eine zweite Wandfarbe, eine Werkstatt zwei Dachfarben |
| Ruinen | 2 | 0 | |
| Straßenbelag | 1 | 1 | Raster aus regelmäßigen Reihen ließ sich nicht nahtlos machen |

**Bewährt:**

- Die Sätze für Blickwinkel, Grundfläche und Licht wörtlich (damals noch mit gemaltem Grundstück): Alle Bilder standen im selben Winkel mit Licht von oben links, keines musste deswegen weg.
- Jede Fläche mit Farbe nennen (`walls on every side`, `one single … roof covering the whole building`).
- Schmuck mit `a single …`.
- Ruine aus dem fertigen Bild: Umriss, Maße und Grundstück blieben beim ersten Versuch. Die Farben verblassen stark. Soll die Wandfarbe erkennbar bleiben, steht sie im Schaden (`the turquoise tiles are cracked`).
- Heller Rauch oder Dampf bleibt nach dem Freistellen als deckender Fleck stehen und sieht aus wie aufgeklebt. Nicht ins Motiv schreiben; taucht er trotzdem auf, im Rohbild mit der Grundfarbe übermalen.

