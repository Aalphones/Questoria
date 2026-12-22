# Phase 1 · Figuren und Bildstil

## Kontext

[Figuren](figuren.md), [Drehbuch](drehbuch.md), [Prompts für ChatGPT](prompts-chatgpt.md) · T/`ASSET_REQUIREMENTS.md` Abschnitte 2 und 10 und die Vorgaben für Jump-and-Run-Figuren, T/image-prompts/. Alle 26 Bilder liegen als `<figur>_<gefühl>.png` unter `data/themes/nachtatelier/_entwuerfe/`, noch mit einfarbigem Hintergrund. Die Grundbilder kommen aus ChatGPT, die Gefühle aus FLUX.2 klein. Die Phase stellt frei (`cutout.py`), schneidet einheitlich zu und spielt ein. Arbeitsbilder liegen lokal unter `data/themes/nachtatelier/` und nicht in Git.

## Umsetzung

- [ ] Websuche nach „Nachtatelier“, „Flicklinge“, „Schnittlinge“ und „Tock“ (heißt schon der Uhrenhund in einem US-Kinderbuch, Ersatzvorschlag „Takto“) als Titel oder Figurennamen in Kinderbuch, Serie und Spiel. Treffer mit Quelle im Report-Back, bei Verwechslungsgefahr Sascha fragen.
- [x] Romy zuerst: drei verschiedene Entwürfe nach der Beschreibung, `neutral`, Ganzkörper. Sascha wählt einen aus. Erst danach weiter.
- [x] Aus dem gewählten Bild als Referenz die vier Gefühle von Romy. Jacke mit rotem Reißverschlussanhänger, Bleistift im Haar, zwei Schnürsenkelfarben, Knopf am Handgelenk und Fingerhut müssen auf jedem Bild stimmen.
- [x] Elian, Jaro, Tilda und Opa August je `neutral`, dann alle vier Helden nebeneinander legen und die Silhouetten vergleichen. Zu ähnliche Figuren ändern, bevor weitere Gefühle entstehen.
- [x] Übrige Gefühle laut Tabelle, vier Flicklinge und ein Schnittling. Zusammen 26 Bilder.
- [ ] Romy für das Jump and Run: steht, vier Laufbilder, springt. Passen die Laufbilder nicht zusammen, gilt der Rückfall aus dem Spielmodi-Plan.
- [ ] Freistellen und zuschneiden, alle Gefühle einer Figur mit demselben Ausschnitt. Schaums Seifenblasen auf Löcher prüfen, auf dunklem und hellem Grund.
- [ ] Jedes Bild ansehen: Hände, Augen, Freistellung, keine Schrift, keine Ähnlichkeit mit bekannten Figuren.

## Abnahmekriterien

- [ ] Sascha hat Romys Entwurf und die Gruppe der vier bestätigt.
- [ ] Alle im Drehbuch genannten Kombinationen aus Figur und Gefühl liegen vor, freigestellt und im geforderten Format.
- [ ] Abweichungen von den Prompts in `prompts-chatgpt.md` sind dort nachgetragen, die neutralen Bilder als Referenz aufbewahrt, damit Kapitel 2 dieselben Figuren trifft.

## Report-Back

Vorab am 22.12.2026 erledigt: 26 Bilder erzeugt und einzeln angesehen, noch nicht freigestellt.

- Lässt man FLUX.2 klein das ganze Bild ändern, verschwinden Hände, Schnurrbart oder Knopfaugen. Verlässlich ist nur der Weg über den Kopf: quadratischen Kopfausschnitt auf 832 × 832 vergrößern, nur den Ausdruck ändern lassen (4 Schritte, Führungsstärke 1.0, Ausschnitt als Referenz), dann allein die veränderten Stellen mit weichem Rand auf das Originalbild setzen. Der Körper bleibt so in allen Gefühlen gleich.
- Wörter wie „blush“ weglassen, auch verneint: Sie erzeugen rote Wangen. Wesen ohne Nase bekommen leicht eine, das im Prompt ausschließen.
- Der Schnittling war beige und wurde rechnerisch entfärbt.
