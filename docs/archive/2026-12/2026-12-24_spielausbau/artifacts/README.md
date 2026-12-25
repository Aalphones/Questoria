# Entwurf der neuen Oberfläche

Von Sascha am 24.12.2026 freigegeben: „Ja, so bauen“. Ergänzung dazu: Unerkundete Viertel sind leer und danach bebaubar, darin stehen höchstens Ruinen, die mit gesammelten Materialien aufgebaut werden. Das ist im Entwurf eingebaut.

## Ansehen

Dieses Repository ist öffentlich. Bilder von Welten gehören deshalb nicht hinein, hier liegen nur die Quellen. Die lauffähige Fassung mit allen Bildern in einer Datei liegt im Google Drive: `data/themes/nachtatelier/_entwuerfe/oberflaeche/questoria-oberflaeche.html` (Verknüpfung auf `Meine Ablage\U105_Questoria\nachtatelier`), dazu der Bildordner `_oberflaeche-bilder/`. Im Verwalter steht sie im Reiter „Artefakte“.

Oben lassen sich Bildschirm, Gerät (844 × 390, 390 × 844, 1180 × 820, 1600 × 900) und Welt wählen. Über die Adresse geht es auch: `?schirm=stadt&geraet=844x390&welt=nachtatelier`. Bildschirme: `anmeldung`, `galaxie`, `profil`, `start` (erster Besuch), `karte`, `dialog`, `klettern`, `aufgabe`, `ergebnis`, `atelier`, `stadt`, `bauen`, `ideen`, `sammlung`, `menue`.

## Dateien

| Datei | Inhalt | Phase |
|---|---|---|
| `oberflaeche.html`, `.css`, `.js` | Rahmen, Weltkleider, alle Bildschirme, Symbole in `P` | 1 bis 7, 12 |
| `galaxie.js` | Anschauung für Farben und Bedienung über der Galaxie. Die echte Galaxiekarte bleibt technisch, wie sie ist | 2 |
| `iso.js` | Stadt auf 2D-Canvas: Projektion, Zwischenspeicher für den Boden, Tiefe, graue Viertel, Bauen, Straßen, Ruinen | 9, 11 |
| `stadtbilder.cjs` | Bildaufträge für Gebäude, Ruinen und Boden an ComfyUI. Braucht den Ablauf „Krea2 Txt2Img“ als `krea2.json` daneben, Bedienung in `data/_authoring/image-prompts/GENERATING.md` | 16 |
| `frei_stadt.py` | Weißen Grund und Erdsockel entfernen, verkleinern, Bodentexturen nahtlos machen | 16 |

## Was gilt und was Beispiel ist

- **Verbindlich:** Aufbau, Ecken-Regel, Maße, Verhalten, Farben des neutralen Rahmens und beider Weltkleider.
- **Beispiel:** Texte, Preise, Mengen, alle Bilder. Die Bilder stammen aus eigener Erzeugung, jede Welt bekommt eigene.
- **Nicht nachbauen:** globale Variablen, Zeichenketten als HTML und die feste Stadt in `iso.js`. Der Entwurf zeichnet die Stadt in jedem Bild neu, die Umsetzung nur bei Änderungen.

## Erfahrungen mit den Stadtbildern

- Rund eine Minute je Bild in 1024 × 1024. Von 24 Motiven brauchte nur der Markt einen zweiten Anlauf, vier flache Motive einen größeren Zuschnitt.
- Flache Motive (Park, Brunnen, Baum) stellt das Modell gern auf einen Sockel oder ein Dach. `frei_stadt.py` schneidet ihn ab, die Höhe steht je Motiv in `so`.
- Weiße Reste in Laub und Durchblicken verlangen eine kleinere Schwelle als weiße Wände, siehe die Namensliste im Skript.
- Der Boden muss einmal in einen Zwischenspeicher. Mit gekachelten Texturen in jedem Bild blieb der Browser stehen, danach waren es 60 Bilder je Sekunde am Desktop. Am Telefon ist nicht gemessen.
- Ruine und fertiges Gebäude entstanden aus zwei getrennten Aufträgen und passen nur ungefähr zusammen. Für echte Welten die Ruine aus dem fertigen Bild ableiten.
