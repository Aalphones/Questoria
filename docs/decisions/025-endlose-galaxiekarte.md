# ADR-025 — Die Planetenkarte wird zur Laufzeit erzeugt, nicht aus Kacheln gebaut

**Datum:** 13.11.2026 · **Status:** angenommen

## Kontext

Die Planetenkarte war eine Kachelkarte wie Etappen- und Ortskarte: ein
erzeugtes Himmelsbild, Welten als Knoten darauf. Sascha will dort den Eindruck
einer **unendlichen Galaxie mit unendlich vielen Welten** — in jede Richtung
ziehbar, hinter jeder Welt die nächste. Eine endliche Kachelkarte kann das
nicht, und sie unendlich zu machen hieße unendlich viele Bilder zu erzeugen.
Nach einem Klickdummy (`docs/archive/2026-11/2026-08-31_karten-ueberarbeitung/entwuerfe/galaxie-karte-klickdummy.html`)
entschieden: „so gefällt mir das".

## Betrachtete Optionen

1. **Die Kachelkarte endlos machen, Kacheln nachladen.** Braucht unendlich viele
   erzeugte Bilder, und das Kachelsystem sieht Nebel und Freischaltung vor, die
   es in der Galaxie nicht gibt. Verworfen.
2. **Welten als DOM-Elemente über einem gerechneten Hintergrund.** Die Position
   jedes Elements müsste pro Bild neu gerechnet werden — auf dem Tablet zu teuer.
   Verworfen.
3. **Ein eigenes Bauteil mit `<canvas>`, dessen Inhalt zur Laufzeit aus
   Zufallszahlen entsteht.** Gewählt.

## Entscheidung

**`ui/galaxy-canvas/` (`qst-galaxy-canvas`) ersetzt `map-canvas` auf der
Planetenkarte; `map-canvas` bleibt für Etappen- und Ortskarte unberührt.** Ein
Bauteil, das Kachelkarte und endlose Karte könnte, wäre ein Bauteil mit zwei
Hälften: die Galaxie hat keinen Rand, keine Kacheln, keinen Nebel.

**Erzeugt statt gespeichert.** Eine reine Funktion `hash(a, b, salt) → [0,1)`
liefert zu jeder Gitterzelle (900 Weltpixel) immer dieselben Zahlen: Sterne,
einen Nebelfleck, höchstens eine Welt mit Name, Größe, Farbton und Ring. Es
gibt keine Datenmenge und keinen Rand; kehrt man an eine Stelle zurück, sieht
sie gleich aus. Hashfunktion und Verteilungswerte stammen unverändert aus dem
Klickdummy, wo sie abgenommen sind — wer sie ändert, verschiebt jede Welt.
Zwischenspeicher je Zelle, bei über 1500 Einträgen geleert.

**Drei Arten von Welten.**

| Art | Darstellung | Bedienbar |
|---|---|---|
| installiert | leuchtend, Weltbild als Kugel, pulsierender Ring, Namens-Schild mit Status | ja |
| entdeckt (erzeugt, höchstens 2300 Weltpixel von einer installierten) | blass, gestrichelter Ring, „· verschlossen" | nein, Meldung |
| unbekannt (weiter draußen) | graue Scheibe mit „?", nie unter 30 % Deckkraft | **nein** |

**Die Fragezeichen-Welten sind leer.** Sie sind keine Zusage, dass dort je eine
Welt erscheint, und deshalb weder antippbar noch beschriftet; die Legende
sagt „Dahinter geht es immer weiter", nicht „Hier kommt eine Welt". Erzeugte
Welten halten 650 Weltpixel Abstand zu installierten.

**Installierte Welten bekommen ihre Lage automatisch**: Welt `i` der Liste
sitzt auf einer Goldwinkel-Spirale (`winkel = i · 2,39996`, `radius = 900 · √i`),
Welt 0 im Ursprung. Eine neu installierte Welt erscheint ohne Content-Änderung
an einer vorhersehbaren Stelle. `tile_id`, `x`, `y`, `size` in
`installed_themes` werden nicht mehr gelesen. Ein Preis dieser Wahl: wer die
Reihenfolge der Liste ändert, verschiebt die Welten.

**Heimat-Knopf statt Minikarte.** Eine Minikarte einer endlosen Karte gibt es
nicht. Liegt die Heimatwelt (Welt 0) außerhalb des Bildes, sitzt am Rand ein
Knopf „Heimat · x,x Lj" mit Pfeil auf sie; Antippen fliegt hin. „Lj" ist nur
Anzeige: 100 Weltpixel.

**Eingabe und Zeichnen ohne Fremdbibliothek** (ADR-019): Ziehen mit Schwung,
Zwei-Finger-Zoom, Rad, Zoom 0,3 … 2,2, keine Grenzen. Gezeichnet wird mit einer
`requestAnimationFrame`-Schleife; bei „Bewegung reduzieren" kein Pulsieren, kein
Schwung, Flüge springen, und es wird nur bei Änderung neu gezeichnet.

**Farben aus Zweck-Tokens.** Das Canvas liest sie einmal beim Start vom Host
(`galaxy-palette.ts`); die Farbtöne erzeugter Welten und Nebel sind HSL-Rechenwerte
aus dem Hash, keine Design-Farben. Für Werte, die der Klickdummy roh nutzte,
gibt es `--color-galaxy-*`.

**Barrierefreiheit.** Das Canvas ist `aria-hidden`; daneben steht eine
unsichtbare Liste mit einem Knopf je **installierter** Welt. Fokus lässt die
Kamera zur Welt springen und zeichnet einen Fokusring.

## Folgen

- `data/hub/map_planetenkarte.webp` wird nicht mehr geladen (nicht gelöscht). Die
  Bildarbeit der Karten-Überarbeitung für diese Karte war damit vergebens.
- `hub_map` und `installed_themes[].tile_id/x/y/size` sind tot, bleiben aber im
  Schema, bis sie gesondert aufgeräumt werden (Follow-up).
- `features/main-hub/theme-card/` wird von der Planetenkarte nicht mehr benutzt.
- 🟡 Rechenaufwand auf dem Tablet ist am Gerät zu prüfen. Auswege, falls es
  ruckelt: Nebel nur bei Stillstand zeichnen, Vordergrundstaub streichen,
  Gerätepixel auf 1,5 begrenzen.

## Nachtrag 18.12.2026: Platz je Welt statt Listenindex

Bisher saß Welt `n` der Katalogliste auf Punkt `n` der Spirale. Mit geteilten und Community-Welten (M2 Phase 6) würde jeder Sichtbarkeitswechsel fremder Welten und jeder Filter die eigenen Planeten verschieben. Deshalb vergibt der Server bei der ersten Aktivierung einer Welt einen festen Platz `worlds.galaxy_slot` (höchster vergebener plus eins) und verwendet ihn nie neu. Der Katalog liefert ihn als `galaxy_slot`, `placeInstalledWorlds(slots)` setzt die Welt auf Spiralpunkt `slot`, und die Platzhalterfarbe hängt ebenfalls am Platz. Ausgeblendete Welten (Filter „Alle / Meine / Geteilt / Community“, Titelsuche) hinterlassen einen leeren Platz: das Canvas bekommt ihre Plätze als `reservedSlots`, damit dort keine erzeugte Welt erscheint. Folge: Platz 0 ist die zuerst aktivierte Welt der ganzen Installation, nicht die erste des Kontos — die Heimat eines neuen Kontos kann leer bleiben.

## Nachtrag 25.12.2026: Keine erzeugten Welten mehr

Sobald die erste richtige Welt verfügbar war, sollte die Galaxie aufgeräumt sein: die verschlossenen Planeten und Fragezeichen sahen wie leere Welten aus. Entfallen sind die erzeugten Welten samt Sternenstraßen, Zwischenspeicher, Meldung „noch verschlossen“ und `reservedSlots`; damit sind die Tabelle „Drei Arten von Welten“ bis auf die Zeile „installiert“ und der Absatz über die Fragezeichen-Welten überholt. Sterne und Nebel entstehen weiter aus `hash`, die Lage installierter Welten ist unverändert.
