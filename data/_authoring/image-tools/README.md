# Bild-Werkstatt — Nachbearbeitung

Lokale Werkzeuge, die aus einem Rohbild der Bildmaschine eine Datei machen, die die Engine direkt ausliefern kann. Die Erzeugung selbst steht nebenan in [../image-prompts/GENERATING.md](../image-prompts/GENERATING.md).

**Warum das lokal passiert und nicht auf dem Server:** Die App soll später offline laufen. Alles, was der Browser braucht, muss fertig auf der Platte liegen — keine Bildverarbeitung zur Laufzeit, keine Abhängigkeit von PHP-Erweiterungen, die auf einem Shared Host da sind oder eben nicht. Ein Bild wird genau einmal umgerechnet: hier, vor dem Hochladen.

| Werkzeug | Wofür |
|---|---|
| `format_assets.py` | Größe und Dateiformat ins Ziel bringen — webp für Szenen, feste Pixelmaße für Karten, Antwortbilder und Icons |
| `cutout.py` | Hintergrund entfernen, echten Alphakanal setzen — für Charakter-Sprites und Erfolgs-Icons |
| `swap_expression.py` | Gesichtsausdruck einer Figur ändern, Körper bleibt pixelgleich — braucht die laufende ComfyUI mit FLUX.2 klein |
| `city_sprite.py` | Gebäude, Ruinen und Bodentexturen der Stadt aus Rohbildern fertig machen, mit Sichtblatt |

## Einrichten

Einmalig, dauert ein paar Minuten (rembg zieht eine Rechenbibliothek mit):

```bat
uv venv data\_authoring\image-tools\.venv --python 3.12
uv pip install --python data\_authoring\image-tools\.venv\Scripts\python.exe -r data\_authoring\image-tools\requirements.txt
```

Beim ersten Freistellen lädt `cutout.py` sein Erkennungsmodell nach (rund 176 MB, einmalig, landet unter `%USERPROFILE%\.rembg\`). Das dauert beim allerersten Lauf zwei Minuten und danach nie wieder.

Die Umgebung liegt außerhalb von Git — auf einer neuen Maschine die zwei Befehle oben wiederholen.

## Formate ins Ziel bringen

```bat
:: eine Datei
.venv\Scripts\python.exe format_assets.py roh.png --out ..\..\themes\pokemon\backgrounds\alabastia_labor.webp

:: ein Stapel in denselben Ordner
.venv\Scripts\python.exe format_assets.py roh\*.png --out-dir ..\..\themes\pokemon\answers\
```

Den Zieltyp leitet das Werkzeug **aus dem Zielpfad** ab — `backgrounds/` heißt 1920×1080 webp, `answers/` heißt 512×512 PNG, und so weiter. Passt der Pfad nicht ins Schema, `--kind` explizit angeben.

| Ordner im Ziel | Ergebnis |
|---|---|
| `backgrounds/`, `maps/`, `cover.webp` | 1920×1080, **webp**, Qualität 92 |
| `answers/` | 512×512, PNG mit Alpha |
| `cards/` | 630×880, PNG |
| `achievements/` | 128×128, PNG mit Alpha |
| `sprites/` | 1024×1536, PNG mit Alpha |

**Verzerrt wird nie.** Was stattdessen passiert, hängt davon ab, ob das Ziel Transparenz erlaubt:

| Ziel | Verhalten bei abweichendem Seitenverhältnis |
|---|---|
| Szenen, Karten, Sammelkarten (ohne Alpha) | **mittig zuschneiden** — das Motiv füllt die Fläche randlos |
| Sprites, Erfolgs-Icons, Antwortbilder (mit Alpha) | **vollständig einpassen**, Rest bleibt transparent |

Der Unterschied ist wichtig: Eine freigestellte Figur hat nach `cutout.py --trim` ein beliebiges Seitenverhältnis. Würde sie auf 2:3 zugeschnitten, verlöre eine schmale Figur Kopf oder Füße — genau das, was die Prompt-Vorlagen mühsam verhindern. Wo Transparenz erlaubt ist, darf Rand dazukommen; wo nicht, muss geschnitten werden.

Ist die Quelle kleiner als das Ziel, sagt das Werkzeug das ausdrücklich — dann lieber neu erzeugen als hochskalieren.

## Gesichtsausdruck ändern

```bat
.venv\Scripts\python.exe swap_expression.py romy_neutral.png --box 254,0,448 --prompt "Edit image 1: change only the expression to ..." --out romy_happy.png
```

Der Kopfausschnitt (`links,oben,kantenlänge`) geht vergrößert als Referenzbild an FLUX.2 klein. Vom Ergebnis kommen nur die veränderten Stellen mit weichem Rand zurück ins Original. Das Ausgangsbild muss noch seinen einfarbigen Hintergrund haben, also **vor** dem Freistellen. Regeln für den Prompt stehen im Skill `flux2-bilder`.

## Freistellen

```bat
:: Sprite: freistellen und auf die Figur zuschneiden
.venv\Scripts\python.exe cutout.py roh.png --out pikachu_neutral.png --trim

:: Erfolgs-Icon: enger Rand
.venv\Scripts\python.exe cutout.py roh.png --out icon.png --trim --margin 2
```

Standardmodell ist `isnet-anime` — auf gezeichnete Figuren trainiert und deutlich sauberer an Haaren und Ohren als das Allzweckmodell. Für nicht-figürliche Motive `--model u2net`.

**Das Ergebnis hängt am Prompt, nicht am Werkzeug.** Die Figur muss vor einer flachen, einfarbigen Fläche stehen, und diese Farbe darf **nicht in der Figur vorkommen** — sonst frisst das Freistellen Löcher hinein. `mid grey` ist der sichere Standard, Details in [../image-prompts/SPRITES.md](../image-prompts/SPRITES.md).

Das Werkzeug meldet, wie viel Prozent des Bildes am Ende Figur sind. Unter 5 % oder über 95 % ist etwas schiefgelaufen und es sagt das auch. Es warnt auch, wenn die Figur größtenteils durchscheinend ist: Runde, glänzende Dinge wie Perlen, Glas, runde Abzeichen oder ein Glühwesen verschwinden mit `isnet-anime` fast ganz, `--model u2net` stellt sie sauber frei.

## Stadtbilder

```bat
.venv\Scripts\python.exe city_sprite.py roh\ --out fertig\ --settings stadtbilder.json --sheet sichtblatt.png
```

Die Rohbilder entstehen nach [../image-prompts/CITY.md](../image-prompts/CITY.md). Aus jedem Bild wird ein WebP bis 60 Kilobyte und daneben `<name>.json` mit dem `sprite_base` für den Content (Anteile des fertigen Bilds, [ADR-061](../../../docs/decisions/061-bodenanker-und-pflaster-aus-der-strasse.md)): weißer Grund weg, auch in Durchblicken (ein vorhandener Alphakanal bleibt), drei Bodenpunkte bestimmt und geprüft. Die Vorprüfung bricht das Bild mit Grund ab, wenn die Kanten mehr als 3° von der 2:1-Projektion abweichen, das Seitenverhältnis nicht zu Spalten mal Zeilen passt, der Grund nicht durchsichtig oder weiß ist oder das Motiv den Bildrand berührt. Gleichnamige Läufe von ComfyUI (`turm_00001_.png`, `turm_00002_.png`) zählen als ein Bild, das neueste gewinnt. `rembg` braucht es dafür nicht.

Die Einstellungsdatei nennt je Bildname nur, was abweicht:

| Schlüssel | Wirkung | Vorgabe |
|---|---|---|
| `cells` | Kantenlänge einer quadratischen Grundfläche, 1 bis 8 | `--cells`, sonst 1 |
| `columns`, `rows` | Grundfläche in Feldern wie `width` und `height` des Gebäudes | `cells` |
| `base` | `{"left": [x, y], "front": [x, y], "right": [x, y]}`: die drei vorderen Bodenecken in Pixeln des Rohbilds, für Motive, deren Unterkante sie nicht zeigt (Baum, Laterne) | Vorschlag aus der Unterkante |
| `share` | Anteil der Grundfläche, den ein schmales Motiv füllt, 0.2 bis 1 | 1 |
| `plinth` | Höhe eines mitgemalten Sockels in Pixeln des Rohbilds, 0 schneidet nicht. Ältere Rohbilder mit Grundstück brauchen 14 | 0 |
| `hole` | Ab dieser Pixelzahl gilt eine weiße Fläche im Inneren als Durchblick. Bei Laub und Geländern kleiner, bei weißen Wänden größer | 150 |
| `holes_below` | Durchblicke nur unterhalb dieses Höhenanteils suchen, etwa 0.4 unter weißer Wäsche oder Schnee | 0 |
| `texture` | Boden oder Straßenbelag: nicht freistellen, sondern auf 512 Pixel nahtlos machen | `false` |

Das Sichtblatt zeigt alle Bilder im selben Maßstab wie im Spiel, darüber die Zielraute und eine gemeinsame Türhöhe, und Texturen zweimal nebeneinander. Jedes Bild ansehen: Weiße Reste, angefressene Flächen, eine Raute neben dem Fundament oder eine Tür in anderer Größe fallen dort auf.

## Die übliche Reihenfolge

Bei Sprites und Icons erst freistellen, dann formatieren — sonst schneidet die Formatierung an einem Rand herum, der gleich wegfällt:

```bat
.venv\Scripts\python.exe cutout.py roh.png --out zwischen.png --trim
.venv\Scripts\python.exe format_assets.py zwischen.png --out ..\..\themes\pokemon\sprites\pikachu\pikachu_neutral.png
```

Bei Szenen und Antwortbildern reicht der Formatierungsschritt allein.

## Kachelkarten

Kachelkarten haben eine eigene Kette, weil sie nicht als einzelnes Bild
entstehen, sondern als **eine** Leinwand, die anschließend zerschnitten wird —
nur so passen benachbarte Kacheln an ihren Rändern zusammen. Der ganze Ablauf
mit Prompt-Vorlage, Größen und Bedienfallen steht in
[../image-prompts/MAPS.md](../image-prompts/MAPS.md); hier nur die beiden
Werkzeuge:

```bat
:: Detail erzeugen - ueberlappende Kacheln durch FLUX.2, Kosinus-Ueberblendung
.venv\Scripts\python.exe refine_map_tiles.py leinwand.png detail.png ^
  --prompt-file ..\image-prompts\DETAIL_PROMPT.txt --steps 8 --denoise 0.48

:: Palette der Vorlage zurueckholen (gegen Farbdrift der Kacheln)
.venv\Scripts\python.exe match_map_colour.py detail.png leinwand.png fertig.png

:: Leinwand auf Zielgroesse bringen und in 1024er-Kacheln zerschneiden
.venv\Scripts\python.exe slice_map.py fertig.png leinwand.png 2048x1024 "[{\"id\":\"alabastia\",\"row\":0,\"col\":0,\"out\":\"...\\map_alabastia.webp\"}]"

:: Rueckfallebene: Nahtlinien eines schwachen Kachel-Laufs aufloesen
.venv\Scripts\python.exe heal_map_seams.py gekachelt.png nahtlos.png fertig.png
```

`refine_map_tiles.py` ist das Herzstück. Es macht die Kachelung selbst und
**mittelt die Überlappung nicht** — das erzeugt bei hohem Detailgrad
durchscheinende Doppelbilder, weil jede Kachel ihren eigenen Busch erfindet.
Stattdessen laufen die Kacheln der Reihe nach, und jede bekommt ihren
Ausschnitt aus der bereits geschärften Leinwand: sie sieht, was der Nachbar
gezeichnet hat, und führt es fort. Eingesetzt wird mit einem schmalen Saum.

Zwei Sparregeln, beide teuer gelernt: **erst auf Zielgröße bringen, dann
schärfen** (auf Zwischengröße schärfen kostet das Vierfache und mittelt die
neuen Details beim Herunterrechnen wieder weg), und **mit `--region` nur
schärfen, was ausgeliefert wird**.

`match_map_colour.py` zieht die Palette der Vorlage zurück ins Bild. Ohne das
wird eine Kachel heller, die nächste gelber, und der Weltstil driftet weg.

`heal_map_seams.py` ist nur noch Rückfallebene für Läufe mit wenigen
Schritten. Es braucht **zwei** Fassungen desselben Entwurfs: die gekachelt
nachgeschärfte (hat die Zeichnung, aber Nahtlinien) und eine rein
hochskalierte (nahtlos, aber weich).

Alle Werte, die Reihenfolge und die Fallen: MAPS.md, Abschnitt „Hochskalieren
— der Detailgrad hängt an drei Reglern".

## Nicht hierher gehört

Sammelkarten-Layout (Rahmen, Beschriftung, Druckbogen) — das ist Meilenstein 5 und passiert in der Engine, nicht in dieser Werkstatt. Hier entstehen nur die Motive.
