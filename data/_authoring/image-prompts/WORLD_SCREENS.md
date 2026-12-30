# Bilder für Galaxie, Kapitelauswahl und Kapitelpfad

Für Abenteuer gelten alle drei Bildschirme ([ADR-057](../../../docs/decisions/057-drei-ebenen-galaxie-kapitel-pfad.md), Aussehen in [ebenen.md](../../../docs/design/ebenen.md)). Helden-RPGs zeigen die Kampagne im Helden-Hub. Für Einzelspiele entfällt alles zu Kapiteln und Knoten. Die Anordnung berechnet das Spiel, die Welt liefert die Bilder. Jeder Prompt beginnt wörtlich mit `{ART_STYLE}`.

## Bedarf je Welt

| Bild | Feld | Rolle | Maß | Zahl |
|---|---|---|---|---|
| Weltinsel | `galaxy_entry.cover` | `cover` | 1024 × 1024, freigestellt, WebP | 1 |
| Logo | `galaxy_entry.logo` | `cover` | quer, freigestellt, 640 × 260 bis 1000 × 372 | 1 |
| Stimmungsbild der Kapitelauswahl | `arc_overview.tiles[].background` | `map` | 1024 × 1024, vollflächig | je Kachel der Übersicht |
| Kapitelbild | `arc_overview.stages[].illustration` | `illustration` | 1024 × 1536 | je Kapitel |
| Knotenbild | `nodes[].illustration`, abweichend `node_icon_asset_id` | `illustration` | 1024 × 1024 | je Mission und Truhe |

Die Beschreibung (`galaxy_entry.description`, bis 160 Zeichen) braucht außerdem eine Aufnahme (`description_audio_path`, Rolle `voice`).

## Weltinsel

Modell: FLUX.2 klein 9B mit Referenzbild (Skill `flux2-bilder`). Das Referenzbild legt den Blickwinkel fest: eine runde Sockelscheibe in leichter Aufsicht mit Weg-Ring am Rand, auf schlichtem grauem Grund. Dasselbe Referenzbild für jede Welt verwenden, damit die Inseln nebeneinander passen.

```text
{ART_STYLE} Image 1 is the layout guide for the camera angle: a round base disc seen slightly from above with a circular path around its edge. Repaint it as an extremely detailed miniature diorama standing on that same round {BODEN} disc with the same circular path ring. On the disc stand {MINDESTENS_VIER_DINGE_AUS_DER_WELT}. Different heights and a lively irregular silhouette. The whole diorama is centred and fully visible with generous empty margin on every side, isolated on a perfectly plain flat light grey background.
```

Mindestens drei Fassungen erzeugen, die detailreichste mit sauberem Rand wählen, freistellen ([image-tools](../image-tools/README.md)) und eingeschlossene Hintergrundreste entfernen. Kein Kreisausschnitt, keine Kugel, kein Schriftzug.

## Logo

Zuerst den Weltnamen als schlichte Schrift auf ein Bild setzen und als Referenz mitgeben, sonst verschreibt sich das Modell.

```text
{ART_STYLE} Image 1 shows the word "{NAME}". Turn it into a richly painted video game logo that spells exactly "{NAME}", one single line, the same letters in the same order: chunky {FARBE} letters with a thick dark outline and soft highlights, {EIN_KLEINES_ORNAMENT_AUS_DER_WELT}. Isolated on a perfectly plain flat mid grey background with empty margin on all sides.
```

Buchstaben für Buchstaben prüfen, freistellen.

## Stimmungsbild der Kapitelauswahl

Modell: Krea 2 Turbo (Skill `krea2-bilder`). Es liegt vollflächig hinter Kapitelkarten und Schrift und wird nach unten abgedunkelt.

```text
{ART_STYLE} A wide atmospheric landscape of {WELT_ALS_GANZES} at {TAGESZEIT}, seen from high above, the landmarks of every chapter visible in the distance, calm lower third, horizontal painting filling the entire frame. All signs are blank.
```

## Kapitelbild

```text
{ART_STYLE} Vertical poster illustration of {ORT_DES_KAPITELS}. The main subject fills the upper three quarters calmly and clearly, the bottom quarter is quiet {UNTERGRUND}. Full bleed scene.
```

Das untere Viertel trägt den Balken mit Nummer und Name. Jedes Kapitel bekommt ein eigenes, sofort unterscheidbares Motiv.

## Knotenbild

Der Knoten beschneidet das Bild rund und zeigt es etwa 80 px groß: ein einziges großes Motiv mittig, klarer Umriss, ruhiger Grund. Truhen-Knoten freistellen, ihr Bild steht auch im Truhen-Fenster.

```text
{ART_STYLE} A single {MOTIV_DER_MISSION} filling the centre of a square frame, bold readable silhouette, simple calm background, nothing important near the corners.
```

`special` zeigt das Symbol der Aufgabenart statt des Bildes, das Feld bleibt trotzdem Pflicht.

## Abnahme

Galaxie, Kapitelauswahl und Kapitelpfad in der Entwurfsvorschau bei Telefon quer, Telefon hoch und Desktop ansehen. Die Insel ist neben anderen erkennbar, das Logo lesbar, jedes Knotenmotiv klein zu unterscheiden.
