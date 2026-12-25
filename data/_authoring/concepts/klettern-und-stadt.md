## Idee

Ein Viertel ist dunkel geworden. Die Spielfigur klettert über Höfe und Dächer, sammelt Material, baut die Häuser wieder auf und bringt am Ende das große Licht zurück. Für Kinder von 6 bis 10, auch ohne sicheres Lesen. Ausgeführtes Beispiel: die Welt „Laternenhof“ unter `data/_authoring/examples/laternenhof/`.

## Spielgefühl

Abwechselnd zwei Minuten klettern und in Ruhe bauen. Kein Zeitdruck, kein Verlieren. Jeder Lauf bringt genug für den nächsten Bau, und jeder Bau sieht man.

## Ablauf

1. Drei Dialogzeilen: Was ist passiert, wer hilft, wo steht das Ziel (der dunkle Turm ist von Anfang an zu sehen).
2. Erstes Level ohne Tore: laufen, springen, Garn und zwei Knöpfe.
3. Feier der Figur, Sammelkarte, erstes Wohnhaus in der Stadt.
4. Erste Werkstatt, sie liefert Garn nach. Schmuck nach Lust.
5. Zweites Level mit einem Fragentor und einer Lichterfolge.
6. Aus Garn und Knöpfen die Laterne flicken.
7. Drittes Level: dunkle Lücken, die nur die Laterne zeigt, Fundstücke für die Ruinen.
8. Turm aufbauen. Danach: alle Knöpfe, alle Karten, alle Gebäude.

## Orte

| Ort | Aussehen | Was dort passiert | Was ihn öffnet |
|---|---|---|---|
| Hof | warmer Innenhof mit Laternenschnur | erste Mission, erste Häuser | Start |
| Treppe und Dächer | schmale Gasse, dann Ziegeldächer bei Nacht | Tore, Lichterfolge, Laterne | erste Missionen |
| Atelier | Regale voller Garn und Stoff | Dinge flicken | Werkstatt gebaut |
| Stadt | drei Viertel mit Wasser und zwei Ruinen | bauen, Aufträge abholen | jede Mission öffnet ein Viertel |

## Figuren

| Figur | Aussehen | Wesen und Wunsch | Sprechweise |
|---|---|---|---|
| Spielfigur | feste, klein lesbare Merkmale: Jackenfarbe, Haare, ein Gegenstand | neugierig, will das Licht zurück | kurze Sätze, fragt nach |
| Begleiter | leuchtendes kleines Wesen | kennt den Weg, macht Mut | warm, ein Satz je Zeile |

## Mechaniken

| Mechanik | Wo | Steigerung |
|---|---|---|
| `platformer` | jede Mission | 0, 1, 2 Tore, dann mit Kraft |
| `light_sequence` | zweite Mission | Länge wächst mit jedem Erfolg |
| `memory` | dritte Mission | 4 Paare aus Dingen der Welt |
| Stadt (`base.city`) | zwischen den Missionen | Wohnhaus, Werkstatt, Schmuck, Ruine |
| Kraft (`light`) | vor der dritten Mission | öffnet dunkle Wege |

## Sterne und Sammelziele

| Level | Gewertete Aufgaben und Weg zu 1, 2 und 3 Sternen | Balken und Sternanzeige | Gewinn und Fundort | Vergabe und Wiederholung | Bild und Ton |
|---|---|---|---|---|---|
| Hof | Fundmodus: Tür 1, je Knopf 1 | Knöpfe in der Leiste | Sammelkarte, erster Abschluss | Karte einmal, Garn bei jeder Wiederholung | Kartenbild |
| Treppe | Fragentor und Lichterfolge, im ersten Versuch | Schritte und Sternplätze | Medaille des Gebiets | Medaille einmal | Medaillenbild |
| Turm | zwei Tore und Memory | Schritte und Sternplätze | Sammelkarte | Karte einmal | Kartenbild |

Vor dem Start nennt die Leiste das fehlende Stück, nach dem Abschluss zeigt die Karte die besten Sterne. Alles ist auch mit Hilfe erreichbar.

## Erfolgsanimationen und Easter Eggs

Die Spielfigur jubelt beim ersten Abschluss, dreht sich bei neuer Bestleistung, winkt bei Wiederholung und tanzt zum Gebietsabschluss. Bei reduzierter Bewegung steht das Schlussbild sofort.

| Ort | Auffälliges Detail | Freiwilliger Auslöser | Visuelle Pointe | Wiederholung und Rückkehr | Bewegungen, Requisiten, Schlussbild und Ton |
|---|---|---|---|---|---|
| Dächerkarte | eine Laterne mit Katzenschwanz | antippen nach dem Abschluss | die Katze wacht auf, gähnt und rollt sich wieder ein | beliebig oft, ohne Belohnung | drei Bilder, Schlussbild schlafend |

## Bildstil

Warm hand-painted storybook animation look with clean rounded shapes, soft two-tone shading, thin darker outlines around each form, rich teal, amber and brick colours and finely textured natural materials.

## Asset-Bedarf

| Was | Wofür | Quelle | Urheber | Lizenz | Nötige Änderungen | Zielformat |
|---|---|---|---|---|---|---|
| Karten und Knotenbilder | Überblick, Gebiete, Missionen | Krea 2 lokal | selbst erzeugt | own | Zielgröße | WebP |
| 4 Hintergründe | Level und Atelier | Krea 2 lokal | selbst erzeugt | own | 1920×1080 | WebP |
| Figur: Stand, Sprung, Jubel | Klettern und Feiern | Krea 2 und FLUX.2 lokal | selbst erzeugt | own | freistellen, Fußlinie | WebP |
| Hauskarten je Gebäude und Stufe, 2 Ruinen | Stadt | `image-prompts/CITY.md` | selbst erzeugt | own | `city_sprite.py` | WebP bis 60 KB |
| Boden und Straße | Stadt | Krea 2 lokal | selbst erzeugt | own | nahtlos | WebP |
| Sammelkarten, Medaille, Erfolgsbilder | Sammlung | Krea 2 lokal | selbst erzeugt | own | freistellen | WebP |

## Offene Fragen

- Welches Thema, welche Figur, welches Zielbild am Ende?
- Vorgelesene Stimmen ja oder nein?
- Musik und Geräusche je Welt?
- Reine Spielwelt oder mit Lernzielen in den Toren?
