# Phase 1 · Figuren und Bildstil

## Kontext

[Figuren](figuren.md), [Drehbuch](drehbuch.md), [Prompts für ChatGPT](prompts-chatgpt.md) · T/`ASSET_REQUIREMENTS.md` Abschnitte 2 und 10, T/image-prompts/. Alle 26 Bilder liegen als `<figur>_<gefühl>.png` unter `data/themes/nachtatelier/_entwuerfe/`, noch mit einfarbigem Hintergrund. Die Grundbilder kommen aus ChatGPT, die Gefühle aus FLUX.2 klein. Die Phase stellt frei (`cutout.py`), schneidet einheitlich zu und spielt ein. Arbeitsbilder liegen unter `data/themes/nachtatelier/`, einer Verknüpfung ins Google Drive (`U105_Questoria\nachtatelier`), und nicht in Git.

## Umsetzung

- [x] Für die [acht Feiern und vier Entdeckungen](README.md#belohnungen-und-versteckte-szenen) je Figur die nötigen Posen, Requisiten und Schlussbilder festhalten. Bezüge zu freigegebenen Vorlagen und endgültigen Namen an Phase 2 und 3 übergeben.

- [x] Websuche nach „Nachtatelier“, „Flicklinge“, „Schnittlinge“ und „Tock“ (heißt schon der Uhrenhund in einem US-Kinderbuch, Ersatzvorschlag „Takto“) als Titel oder Figurennamen in Kinderbuch, Serie und Spiel. Treffer mit Quelle im Report-Back, bei Verwechslungsgefahr Sascha fragen.
- [x] Romy zuerst: drei verschiedene Entwürfe nach der Beschreibung, `neutral`, Ganzkörper. Sascha wählt einen aus. Erst danach weiter.
- [x] Aus dem gewählten Bild als Referenz die vier Gefühle von Romy. Jacke mit rotem Reißverschlussanhänger, Bleistift im Haar, zwei Schnürsenkelfarben, Knopf am Handgelenk und Fingerhut müssen auf jedem Bild stimmen.
- [x] Elian, Jaro, Tilda und Opa August je `neutral`, dann alle vier Helden nebeneinander legen und die Silhouetten vergleichen. Zu ähnliche Figuren ändern, bevor weitere Gefühle entstehen.
- [x] Übrige Gefühle laut Tabelle, vier Flicklinge und ein Schnittling. Zusammen 26 Bilder.
- [x] Freistellen und zuschneiden, alle Gefühle einer Figur mit demselben Ausschnitt. Schaums Seifenblasen auf Löcher prüfen, auf dunklem und hellem Grund.
- [x] Jedes Bild ansehen: Hände, Augen, Freistellung, keine Schrift, keine Ähnlichkeit mit bekannten Figuren.

## Abnahmekriterien

- [x] Sascha hat Romys Entwurf und die Gruppe der vier bestätigt.
- [x] Alle im Drehbuch genannten Kombinationen aus Figur und Gefühl liegen vor, freigestellt und im geforderten Format.
- [x] Abweichungen von den Prompts in `prompts-chatgpt.md` sind dort nachgetragen, die neutralen Bilder als Referenz aufbewahrt, damit Kapitel 2 dieselben Figuren trifft.

## Report-Back

Vorab am 22.12.2026 erledigt: 26 Bilder erzeugt und einzeln angesehen, noch nicht freigestellt.

- Lässt man FLUX.2 klein das ganze Bild ändern, verschwinden Hände, Schnurrbart oder Knopfaugen. Verlässlich ist nur der Weg über den Kopf mit `data/_authoring/image-tools/swap_expression.py`, Regeln im Skill `flux2-bilder`. Ausschnitte (`--box`): Romy 254,0,448 · Elian 300,0,400 · Jaro 313,0,448 · Tilda 251,0,448 · August 280,0,448 · Schaum 200,500,512 · Knurps 190,300,640 · Zwirn 500,130,640 (Bild vorher auf 1200 × 1312) · Tock 290,330,500.
- Der Schnittling war beige und wurde rechnerisch entfärbt.

Abschluss am 28.12.2026:

- **Bilder:** 26 Figurenbilder liegen als 1024 × 1536 mit Transparenz unter `data/themes/nachtatelier/sprites/<figur>/`. Die Rohbilder bleiben unter `_entwuerfe/` als Referenz für Kapitel 2. Alle Gefühle einer Figur haben denselben Ausschnitt, die Fußlinie liegt 24 Pixel über der Unterkante.
- **Größen:** Die Körpergröße steckt im Bild: Elian 1470, Jaro 1390, August 1380, Romy 1340, Tilda 1310, Schnittling 1100, Tock und Schaum 720, Zwirn und Knurps 660 Pixel. Die Flicklinge sind damit etwa halb so groß wie die Jugendlichen, größer als ein Igel, damit man sie im Dialog erkennt.
- **Freistellung:** `cutout.py` ließ Hintergrundreste zwischen Romys Beinen und an Elian, Jaro, Zwirn und Tock stehen und ein Loch in Schaums Blasen. Beides ist mit einem Nacharbeitsschritt außerhalb des Repositorys behoben und auf hellem und dunklem Grund angesehen.
- **Namen (Websuche):** „Nachtatelier“, „Flicklinge“, „Schnittlinge“ und „Takto“ ergaben keinen gleichnamigen Titel und keine Figur. „Tock“ ist der Wachhund in [The Phantom Tollbooth](https://en.wikipedia.org/wiki/List_of_The_Phantom_Tollbooth_characters). Sascha hat entschieden: Tock bleibt.
- **Posen:** [Feiern und Easter Eggs](feiern.md).