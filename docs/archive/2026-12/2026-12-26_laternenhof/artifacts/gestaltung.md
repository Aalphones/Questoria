# Gestaltung der drei Ebenen

Maße sind Anteile des Querformats der Vorlagen (Telefon quer). Entscheidung dazu: [ADR-057](../../../../decisions/057-drei-ebenen-galaxie-kapitel-pfad.md).

## Gemeinsam

- **Farben aus dem Bestand, nicht aus den Vorlagen:** Flächen, Schrift und Hauptknopf nehmen auf den drei Bildschirmen die Questoria-Palette, in jeder Welt gleich, Auswahlmarkierungen Gold (`--color-star`), Sperre Rot. Die Farbangaben weiter unten (gelb, blau, violett) beschreiben nur die Vorlagen.
- **Schrift:** Barlow Condensed kursiv, 700 und 800, Überschriften und Knöpfe in Versalien (SIL OFL, selbst gehostet wie die vorhandenen Titelschriften). Fließtext in Aufgaben und Dialogen bleibt unverändert.
- **Kopfleiste** (etwa 8 % Höhe): links blauer Zurück-Knopf als Winkel, daneben dunkler, rechts schräg abgeschnittener Titelbalken mit gelbem Titel, rechts die Vorräte als Symbol mit Zahl, Stadt-Knopf, Menü, ganz rechts blauer Heimat-Knopf zur Galaxie. In der Galaxie steht links das Menü statt Zurück.
- **Gelber Hauptknopf:** Rechteck mit leicht schrägen Streifen, Text links, rechts ein schwarzer Kreis mit Pfeil.
- **Troph\u00e4ensymbol:** Medaille mit Band als SVG, erreicht golden, offen grau. Dasselbe Symbol an Weltinsel, Kapitelkarte, Knoten, Banner und Ergebnis.
- **Gelbes Etikett „NEU“:** kleine gelbe Pille bzw. Fähnchen mit dunkler Schrift.

## Galaxie

- **Grund:** Weltraum mit Sternen und zarten Nebeln, ohne Bilddatei (`ui/space-sky`).
- **Weltinseln** (etwa 18 % Höhe, die gewählte 8 % größer): jede ein eigenes, unverwechselbares, sehr detailliertes Schaubild in leichter Aufsicht auf runder Sockelscheibe mit Weg-Ring, freigestellt. Mindestens vier erkennbare Dinge aus der Welt, unterschiedliche Umrisse und Höhen. Kein Kreisausschnitt, keine Kugel, kein Namensschild darunter.
- **Anordnung:** versetzt in drei Reihen, abwechselnd eine Insel (Mitte) und zwei Inseln (oben und unten) je Spalte, über die ganze Fläche zwischen Kopfleiste und Fußfeld. Wird es breiter als der Bildschirm, wird waagerecht gezogen. Freie Plätze im sichtbaren Bereich zeigen kleine, blasse, nicht anklickbare Planeten und Felsbrocken (`frontend/public/platz/`, lokal erzeugt mit Krea 2).
- **Auswahlmarkierung:** weicher blauer Schein hinter der Insel, links und rechts je ein gelber Kreisbogen, innen dünne weiße Bogenstücke, vier kleine weiße Dreiecke in den Diagonalen, die nach innen zeigen. Die Bögen drehen langsam, die Dreiecke pulsieren; bei reduzierter Bewegung steht alles still.
- **Abzeichen unter der Insel:** „NEU“ (nie begonnen), schwarze Pille mit Pokal und Prozent der Trophäen (begonnen), rundes Schloss (nicht spielbar, z. B. gesperrt).
- **Oben links** unter der Kopfleiste eine gelbe Pille mit Pfeilen für den Weltenfilter, oben rechts die Suche.
- **Fußfeld** (etwa 20 % Höhe, volle Breite, halbdurchsichtig dunkel): links das Logo der Welt (ohne Logo der Name groß), daneben gelbe Dachzeile (Genre der Welt), groß „GESAMT ERHALTENE TROPHÄEN: 0 / 9“ mit gelber erster Zahl, darunter eine Zeile Beschreibung mit Vorleseknopf, rechts der gelbe Knopf „LOS GEHT'S!“.

## Kapitelauswahl

- **Grund:** großes Stimmungsbild der Welt vollflächig, zum unteren Rand abgedunkelt. Oben rechts groß das Logo der Welt.
- **Linker Block** (untere Hälfte, etwa 30 % Breite): Weltname groß gelb, darunter „KAPITELAUSWAHL“ weiß, gelbe Pille „0/2 ABGESCHLOSSEN“, darunter zwei Zeilen Anleitung in weißen Versalien mit gelb hervorgehobenen Wörtern.
- **Kapitelkarten:** Hochformat 2 : 3, etwa 42 % Höhe, unten bündig in einer Reihe rechts vom Block, etwa 1 % Abstand, die nächste Karte lugt am Rand hervor. Waagerecht mit Finger, Maus (ziehen und Rad) und Pfeiltasten durchblätterbar, rastet ein, beim Öffnen steht das aktuelle Kapitel sichtbar.
- **Aufbau einer Karte:** Vorschaubild randlos; unten schwarzer Balken „01. KAPITEL“ und kleiner der Kapitelname; oben rechts schwarze Pille mit Trophäensymbol und „0/36“; offen und noch nichts gespielt: gelbes Fähnchen „NEU“, das oben links über die Kartenkante ragt.
- **Gesperrte Karte:** Bild stark abgedunkelt und entsättigt, rote Dreiecksecke oben rechts mit weißem Schloss, oben links rote Zeile mit der Bedingung („ERST KAPITEL 02 SCHAFFEN“), Balkentext grau. Antippen erklärt, was fehlt.

## Kapitelpfad

- **Grund:** derselbe Weltraum wie in der Galaxie.
- **Verbindungen:** dünne, weich geschwungene S-Linien von Knoten zu Knoten. Hauptweg zickzack (Mitte, unten, Mitte, oben), Abzweige auf der Gegenseite in derselben Spalte. Waagerecht ziehbar, der gewählte Knoten wird in den sichtbaren Bereich gerückt.
- **Level-Knoten:** weißes gezacktes Zahnrad-Medaillon (etwa 13 % Höhe) mit rundem Vorschaubild, darunter ein Lorbeerbogen, rechts unten groß und kursiv die Nummer „01“, die über den Rand ragt, darunter schwarze Pille mit drei Trophäenplätzen. Oben rechts ein kleines rundes Spielart-Symbol (Klettern, Memory, Lichter, Frage, Suche, Puzzle, Gespräch).
- **Spezial-Knoten** (andere Spielart als Klettern im Mittelpunkt): Wappenschild in Stahlblau mit großem Spielart-Symbol statt Vorschaubild, Nummer und Trophäenpille wie oben.
- **Boss-Knoten** (schweres Kapitelende): größeres Wappenschild mit Krone, roter bis goldener Rand, Nummer und Trophäenpille.
- **Belohnungs-Knoten:** goldene Truhe in achtzackigem Sternrahmen mit warmem Schein, ohne Nummer und Trophäen; abgeholt: offene Truhe ohne Schein.
- **Entdeckung** (vorhandene versteckte Szene) und **Hinweisort:** kleine Raute mit „?“ bzw. „i“ am Abzweig.
- **Zustände:** geschafft und aktuell farbig mit grünem Lorbeer; offen vor dem ersten Spielen und gesperrt entsättigt blaugrau, Lorbeer grau.
- **Auswahlmarkierung:** unterbrochener, leuchtend blauer Ring aus Kreisbogenstücken rund um den Knoten, langsam drehend. Sie ist bewusst anders als in der Galaxie.
- **Unten links:** Leiste mit Pfeil, Welt-Logo und Gesamttrophäen „0/270“, führt zur Kapitelauswahl.

## Level-Banner

- Hohe Karte rechts (etwa 23 % Breite, mindestens 300 px, 80 % Höhe), heller oberer Teil, dunkelblauer unterer Teil. Im Hochformat als Blatt von unten.
- Oben ragt eine weiße Lasche mit der Nummer über die Kante, oben rechts ein Spielart-Abzeichen.
- Großes Vorschaubild auf hellem Strahlenkranz, das nach unten in das Dunkelblau ausläuft.
- Weiße Pille mit der Art („LEVEL“, „GEDÄCHTNISSPIEL“, „BOSS“, „BELOHNUNG“), darunter der Levelname groß kursiv in Versalien, darunter ein schwarz umrandetes Etikett mit Spielart-Symbol und Name.
- Pille „ZIELE“, darunter drei Zeilen mit Trennlinien: Trophäensymbol (erreicht golden), Zieltext in Versalien, rechts die Belohnung als „+Zahl“ mit Materialsymbol bzw. Kartenbild. Darunter klein die Belohnung für Wiederholungen.
- Unten rechts der gelbe Knopf „SPIELEN“, bei Truhen „ÖFFNEN“ bzw. „ABGEHOLT“. Gesperrt: Knopf grau, darüber der Grund.

## Nicht übernehmen

Shop, „Neues Angebot“, Überspringen-Knöpfe, Kaufwährungen, Eintrittskarten, Ablauf-Countdown und zeitgesperrte Kapitel (Sascha, 26.12.2026). Keine Figuren, Logos oder Bilder des fremden Spiels.
