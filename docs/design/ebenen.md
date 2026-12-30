# Galaxie, Kapitelauswahl und Kapitelpfad

Die Galaxie gilt für alle [Welttypen](../../data/_authoring/JSON_SCHEMA_REFERENCE.md#drei-welttypen-schema-2). Abenteuer verwenden zusätzlich Kapitelauswahl und Kapitelpfad nach [ADR-057](../decisions/057-drei-ebenen-galaxie-kapitel-pfad.md). Helden-RPGs öffnen den Helden-Hub, Einzelspiele direkt die Partie. Die [Bildvorlagen](../../data/_authoring/image-prompts/WORLD_SCREENS.md) beziehen sich auf ein Telefon im Querformat.

## Gemeinsam

- **Farben:** Flächen, Schrift und Hauptknopf nehmen die Questoria-Palette (warmes Dunkelbraun, Terrakotta, Pergament), in jeder Welt gleich. Auswahlmarkierungen Gold (`--color-star`), Sperre Rot. Das Weltkleid gilt hier nicht.
- **Schrift:** Barlow Condensed kursiv, 700 und 800, Überschriften und Knöpfe in Versalien (SIL OFL, selbst gehostet). Fließtext in Aufgaben und Dialogen bleibt unverändert.
- **Kopfleiste** (etwa 8 % Höhe): links Zurück-Knopf als Winkel, daneben dunkler, rechts schräg abgeschnittener Titelbalken, rechts die Vorräte als Symbol mit Zahl, Stadt-Knopf, Menü, ganz rechts Heimat-Knopf zur Galaxie. In der Galaxie steht links das Menü statt Zurück.
- **Hauptknopf:** Rechteck mit leicht schrägen Streifen, Text links, rechts ein schwarzer Kreis mit Pfeil.
- **Trophäensymbol:** Medaille mit Band als SVG, erreicht golden, offen grau. Dasselbe Symbol an Weltinsel, Kapitelkarte, Knoten, Banner und Ergebnis.
- **Etikett „NEU“:** kleine Pille bzw. Fähnchen.

## Galaxie

- **Grund:** Weltraum mit Sternen und zarten Nebeln, ohne Bilddatei (`ui/space-sky`).
- **Weltinseln** (etwa 18 % Höhe, die gewählte 8 % größer): jede ein eigenes, unverwechselbares, sehr detailliertes Schaubild in leichter Aufsicht auf runder Sockelscheibe mit Weg-Ring, freigestellt. Mindestens vier erkennbare Dinge aus der Welt, unterschiedliche Umrisse und Höhen. Kein Kreisausschnitt, keine Kugel, kein Namensschild darunter.
- **Anordnung:** versetzt in drei Reihen, abwechselnd eine Insel (Mitte) und zwei Inseln (oben und unten) je Spalte, über die Fläche zwischen Kopfleiste und Fußfeld. Wird es breiter als der Bildschirm, wird waagerecht gezogen. Freie Plätze zeigen kleine, blasse, nicht anklickbare Planeten und Felsbrocken (`frontend/public/platz/`).
- **Auswahlmarkierung:** weicher Schein hinter der Insel, links und rechts je ein goldener Kreisbogen, innen dünne weiße Bogenstücke, vier kleine weiße Dreiecke in den Diagonalen, die nach innen zeigen. Die Bögen drehen langsam, die Dreiecke pulsieren; bei reduzierter Bewegung steht alles still.
- **Abzeichen unter der Insel:** „NEU“ (nie begonnen), dunkle Pille mit Pokal und Prozent der Trophäen (begonnen), rundes Schloss (nicht spielbar).
- **Oben links** unter der Kopfleiste eine Pille mit Pfeilen für den Weltenfilter, oben rechts die Suche.
- **Fußfeld** (etwa 20 % Höhe, volle Breite, halbdurchsichtig dunkel): links das Logo der Welt (ohne Logo der Name groß), daneben Dachzeile (Genre), groß „GESAMT ERHALTENE TROPHÄEN: 0 / 9“, darunter eine Zeile Beschreibung mit Vorleseknopf, rechts „LOS GEHT'S!“. Der Knopf führt immer in die Kapitelauswahl, auch bei nur einem Kapitel.

## Kapitelauswahl

- **Grund:** großes Stimmungsbild der Welt vollflächig, zum unteren Rand abgedunkelt. Oben rechts groß das Logo.
- **Linker Block** (untere Hälfte, etwa 30 % Breite): Weltname groß, darunter „KAPITELAUSWAHL“, Pille „0/2 ABGESCHLOSSEN“, darunter zwei Zeilen Anleitung in Versalien mit hervorgehobenen Wörtern.
- **Kapitelkarten:** Hochformat 2 : 3, etwa 42 % Höhe, unten bündig in einer Reihe rechts vom Block, die nächste Karte lugt am Rand hervor. Waagerecht mit Finger, Maus und Pfeiltasten durchblätterbar, rastet ein, beim Öffnen steht das aktuelle Kapitel sichtbar.
- **Aufbau einer Karte:** Vorschaubild randlos; unten dunkler Balken „01. KAPITEL“ und der Kapitelname; oben rechts Pille mit Trophäensymbol und Stand; offen und noch nichts gespielt: Fähnchen „NEU“, das oben links über die Kartenkante ragt.
- **Gesperrte Karte:** Bild stark abgedunkelt und entsättigt, rote Dreiecksecke oben rechts mit weißem Schloss, oben links rote Zeile mit der Bedingung („ERST KAPITEL 02 SCHAFFEN“), Balkentext grau. Antippen erklärt, was fehlt.

## Kapitelpfad

- **Grund:** derselbe Weltraum wie in der Galaxie.
- **Verbindungen:** dünne, weich geschwungene S-Linien. Hauptweg zickzack (Mitte, unten, Mitte, oben), Abzweige auf der Gegenseite in derselben Spalte. Waagerecht ziehbar, der gewählte Knoten wird in den sichtbaren Bereich gerückt.
- **Level-Knoten:** weißes gezacktes Zahnrad-Medaillon (etwa 13 % Höhe) mit rundem Vorschaubild, darunter ein Lorbeerbogen, rechts unten groß und kursiv die Nummer „01“, die über den Rand ragt, darunter dunkle Pille mit drei Trophäenplätzen. Oben rechts ein kleines rundes Spielart-Symbol.
- **Spezial-Knoten** (andere Spielart als Klettern im Mittelpunkt): Wappenschild in Stahlblau mit großem Spielart-Symbol statt Vorschaubild, Nummer und Trophäenpille wie oben.
- **Boss-Knoten:** größeres Wappenschild mit Krone, roter bis goldener Rand, Nummer und Trophäenpille.
- **Belohnungs-Knoten:** goldene Truhe in achtzackigem Sternrahmen mit warmem Schein, ohne Nummer und Trophäen; abgeholt: offene Truhe ohne Schein.
- **Entdeckung** und **Hinweisort:** kleine Raute mit „?“ bzw. „i“ am Abzweig.
- **Zustände:** geschafft und aktuell farbig mit grünem Lorbeer; offen vor dem ersten Spielen und gesperrt entsättigt blaugrau, Lorbeer grau.
- **Auswahlmarkierung:** unterbrochener, leuchtender Ring aus Kreisbogenstücken um den Knoten, langsam drehend, bewusst anders als in der Galaxie.
- **Unten links:** Leiste mit Pfeil, Welt-Logo und Gesamttrophäen, führt zur Kapitelauswahl.

## Level-Banner

- Hohe Karte rechts (etwa 23 % Breite, mindestens 300 px, 80 % Höhe), heller oberer Teil, dunkler unterer Teil. Im Hochformat als Blatt von unten.
- Oben ragt eine weiße Lasche mit der Nummer über die Kante, oben rechts ein Spielart-Abzeichen.
- Großes Vorschaubild auf hellem Strahlenkranz, das nach unten ins Dunkle ausläuft.
- Pille mit der Art („LEVEL“, „GEDÄCHTNISSPIEL“, „BOSS“, „BELOHNUNG“), darunter der Levelname groß kursiv in Versalien, darunter ein umrandetes Etikett mit Spielart-Symbol und Name.
- Pille „ZIELE“, darunter drei Zeilen mit Trennlinien: Trophäensymbol, Zieltext in Versalien, rechts die Belohnung als „+Zahl“ mit Materialsymbol bzw. Kartenbild. Darunter klein die Belohnung für Wiederholungen.
- Unten rechts „SPIELEN“, bei Truhen „ÖFFNEN“ bzw. „ABGEHOLT“. Gesperrt: Knopf grau, darüber der Grund.

## Nie

Shop, Kaufwährung, „Neues Angebot“, Überspringen-Knöpfe, Eintrittskarten, Ablauf-Countdown und zeitgesperrte Kapitel. Keine Figuren, Logos oder Bilder fremder Spiele.
