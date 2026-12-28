# Phase 4 · Belmira bauen

## Kontext

[Der gerade Weg](README.md#der-gerade-weg) · [Kontrakt Stadt](../../archive/2026-12/2026-12-24_spielausbau/README.md#stadt) und der Entwurf dort unter `artifacts/` (Stadt, Bauen, Ideen) · T/image-prompts/`CITY.md`, T/image-tools/`city_sprite.py`, T/`JSON_SCHEMA_REFERENCE.md` (Basis, Gebäude, Ideen), Richtwerte im Bauprompt, Skill `krea2-bilder`. Vorbild ist Forge of Empires in Bildqualität und Vielfalt, übernommen wird daraus nichts.

## Umsetzung

- [x] Zehn verschiedene Gebäudetypen für den Bauerfolg erreichbar machen. Gleiche Häuser und Ausbaustufen zählen nicht mehrfach. Werkstattaufträge, Ausgaben und Lagerverluste dürfen die Sternwertung der Gassen weder erhöhen noch senken. Für Medaillen keine zusätzlichen Rohstoffe einplanen.

- [x] Raster 24 × 24 mit drei Vierteln, Kanal und festen Straßen: Altstadt (von Anfang an offen), Theaterviertel (nach Mission 3), Kanalviertel (nach Mission 5). Geschlossene Viertel sind leer bis auf Straßen und je eine Ruine, danach frei bebaubar.
- [x] Drei Ruinen: Sternwarte (Altstadt, 3 Zahnräder, die Laterne leuchtet länger), Theater (Theaterviertel, 5 Zahnräder, viel Freude und Garn nach jeder Mission), Mühle (Kanalviertel, 6 Zahnräder, stärkster Auftrag). Opas Werkstatt steht als fertiges Wahrzeichen da. Missionen 2 bis 5 enthalten je ein Zahnrad, die Gassen je drei, zusammen 13 von 14 nötigen; das fehlende kommt als Belohnung für die Fadengasse.
- [x] Gebäude und Stufen:

| Gebäude | Art | Stufen | Wofür |
|---|---|---|---|
| Atelier | Werkstatt, Haupthaus | 3 | öffnet das Atelier, höhere Stufe lässt Kräfte länger halten |
| Wohnhaus | Wohnen | 3 | Bewohner |
| Gartenhaus | Wohnen | 3 | wenige Bewohner, etwas Freude |
| Kanalhaus | Wohnen | 3 | viele Bewohner, nur am Kanalviertel sinnvoll |
| Waschsalon | Werkstatt | 3 | Garn über Aufträge |
| Bäckerei | Werkstatt | 3 | Garn passiv, Freude |
| Färberei | Werkstatt | 3 | viel Garn, größere Farbflecken beim Klettern |
| Knopfmacher | Werkstatt | 3 | ein Knopf als langer Auftrag |
| Café | Kultur | 1 | Freude |
| Markt | Kultur | 1 | Freude, Zugabe nach Missionen |
| Park, Brunnen, Blumenbeet, Baum | Schmuck | 1 | Freude |

- [x] Bilder nach `CITY.md`: 24 Stufenbilder, sechs Einzelbilder, drei Ruinenpaare, Opas Werkstatt, Baustelle, zwei Bodentexturen, Straße. Alle auf einem Sichtblatt vergleichen, Misslungenes neu erzeugen. Sascha sieht das Sichtblatt, bevor es hochgeladen wird.
- [x] Zahlen als Tabelle in dieser Datei festhalten, dann eintragen: Preise, Bewohner, Freude, Erträge, Aufträge, Lager. Bedingungen: Der Pflichtweg braucht höchstens 80 Prozent des Garns, das die Missionen bis dahin sicher bringen. Nach jeder Mission ist mindestens ein weiterer freier Bau bezahlbar.
- [x] Zwölf Ideen mit Knopfpreis: die zweiten und dritten Stufen von Waschsalon, Bäckerei und Färberei, dazu Gartenhaus, Kanalhaus, Knopfmacher, Café, Markt und Park. Mit den Knöpfen der Missionen und Gassen sind acht davon zu haben, der Rest über den Knopfmacher.
- [x] Zu jedem Gebäude ein Satz für den Zettel, in der Stimme der Bewohner und unter 90 Zeichen.
- [x] Hochladen, eintragen, Vollprüfung der Stadt.
- [ ] In der Vorschau auf questoria.info mit frischem und mit vollem Lager ansehen. Verlangt eine Anmeldung, deshalb nach Phase 5 verschoben; lokal mit dem echten Zeichner erledigt.

## Zahlen

Werte mit Schrägstrich gelten je Stufe. Das Lager fasst zu Beginn 100 Garn, 20 Knöpfe und 20 Zahnräder. Das Atelier hebt es auf 150 Garn und 25 Knöpfe (Stufe 2), dann auf 200 Garn und 30 Knöpfe (Stufe 3).

| Gebäude | Felder | Preis in Garn | Höchstens | Bewohner oder Arbeiter | Freude | Ertrag und Wirkung |
|---|---|---|---|---|---|---|
| Atelier | 2 × 2 | 0 / 30 / 45 | 1 | – | – | Kräfte halten 0 / 1 / 2 s länger, größeres Lager |
| Wohnhaus | 1 × 1 | 10 / 20 / 35 | unbegrenzt | 3 / 5 / 8 Bewohner | – | – |
| Gartenhaus | 1 × 1 | 12 / 20 / 35 | 8 | 2 / 3 / 5 Bewohner | 1 / 2 / 4 | – |
| Kanalhaus | 1 × 1 | 18 / 28 / 45 | 8 | 5 / 8 / 12 Bewohner | – | – |
| Waschsalon | 2 × 2 | 15 / 25 / 40 | 3 | 2 / 3 / 4 Arbeiter | – | 30 min: 3 / 4 / 6 Garn · 3 h: 8 / 12 / 16 Garn · nur Stufe 3, 8 h: 22 Garn |
| Bäckerei | 2 × 2 | 15 / 25 / 40 | 3 | 2 / 3 / 4 Arbeiter | 1 / 2 / 4 | von selbst 1 / 2 / 3 Garn je 30 min, acht Durchgänge |
| Färberei | 2 × 2 | 20 / 30 / 45 | 2 | 3 / 4 / 5 Arbeiter | – | 1 h: 5 / 7 / 10 Garn · 6 h: 14 / 20 / 28 Garn · Farbflecken 1 / 2 / 3 Felder größer |
| Knopfmacher | 2 × 2 | 25 / 35 / 50 | 1 | 3 / 4 / 5 Arbeiter | – | ein Knopf in 8 / 6 / 4 h |
| Café | 1 × 1 | 20 | 2 | – | 5 | – |
| Markt | 2 × 2 | 25 | 1 | – | 6 | 3 Garn nach jeder Mission; steht das Theater, gilt nur dessen höherer Wert |
| Park | 2 × 2 | 12 | 4 | – | 5 | – |
| Brunnen | 1 × 1 | 10 | 4 | – | 3 | – |
| Blumenbeet | 1 × 1 | 5 | unbegrenzt | – | 1 | – |
| Baum | 1 × 1 | 8 | unbegrenzt | – | 2 | – |
| Sternwarte | 2 × 2 | 3 Zahnräder | 1 | – | 5 | Kräfte halten 3 s länger |
| Theater | 3 × 3 | 5 Zahnräder | 1 | – | 20 | 5 Garn nach jeder Mission |
| Mühle | 2 × 2 | 6 Zahnräder | 1 | – | 3 | 1 h: 10 Garn · 8 h: 40 Garn |
| Opas Werkstatt | 2 × 2 | steht schon | 1 | – | 2 | – |

Flicken kostet 15 Garn (Schirm) und 20 Garn (Laterne).

**Ideen in Knöpfen:** Waschsalon 2 und Gartenhaus je 1 · Bäckerei 2, Park, Knopfmacher und Café je 2 · Färberei 2, Markt und Kanalhaus je 3 · Waschsalon 3 und Bäckerei 3 je 4 · Färberei 3 kostet 5. Zusammen 32. Missionen und Gassen bringen 16 Knöpfe, das reicht für die acht günstigsten.

**Was eine Mission sicher bringt:**

| Mission | Garn beim ersten Mal | Garn bei Wiederholung | Knöpfe | Zahnräder |
|---|---|---|---|---|
| 1 Fingerhut | 30 | 20 | 2 | 0 |
| 2 Waschgang | 36 | 22 | 2 | 1 |
| 3 Bühne | 40 | 24 | 2 | 1 |
| 4 Dächer | 44 | 26 | 2 | 1 |
| 5 Fadengasse | 50 | 28 | 2 | 2 |
| Bäckergasse | 30 | 20 | 2 | 3 |
| Kanalufer | 34 | 22 | 2 | 3 |
| Uhrturm | 38 | 24 | 2 | 3 |
| Stofftruhe | 10 | – | 0 | 0 |

**Pflichtweg:**

| Nach Mission | Pflicht | Garn bis hier | davon gebunden | frei |
|---|---|---|---|---|
| 1 | Schirm flicken (15) | 30 | 15 (50 %) | 15 |
| 2 | Wohnhaus (10), Laterne flicken (20) | 66 | 45 (68 %) | 21 |
| 3 | Wohnhaus auf Stufe 2 (20) | 106 | 65 (61 %) | 41 |
| 4 | Atelier auf Stufe 2 (30) | 150 | 95 (63 %) | 55 |
| 5 | Atelier auf Stufe 3 (45) | 200 | 140 (70 %) | 60 |

Das freie Garn reicht nach jeder Mission für mindestens einen weiteren Bau, ein Wohnhaus kostet 10.

**Bauerfolg:** Zehn Typen sind ohne eine einzige Idee baubar: Wohnhaus, Waschsalon, Bäckerei, Färberei, Brunnen, Blumenbeet, Baum und die drei Ruinen. Zentrale und Opas Werkstatt zählen nicht. **Gassen:** Für die Trophäen zählt, welche Knöpfe im Level berührt wurden, nie der Lagerbestand.

## Abnahmekriterien

- [x] Alle Gebäude haben auf dem Sichtblatt gleichen Blickwinkel, gleiches Licht und erkennbar dieselbe Handschrift. Jede Stufe ist reicher als die vorige und noch als dasselbe Haus zu erkennen.
- [x] Der Pflichtweg ist in der Vollprüfung bewiesen, die Rechnung steht hier.
- [x] Eine dicht bebaute Stadt sieht bei 844 × 390 geschlossen aus, ohne Lücken und ohne abgeschnittene Dächer.

## Report-Back

**Stand 28.12.2026:** Belmira liegt im Entwurf `42211308a1eccda2f144f2443c2c612a`, Revision 8, unveröffentlicht. Die Vollprüfung des Servers besteht alle fünf Schritte (Schema, Verweise, Fortschritt, Pflichtweg, Medien) ohne Blocker und ohne Warnungen. Sascha hat das Sichtblatt vor dem Hochladen freigegeben.

**Eingetragen:** drei Viertel mit Straßen und Kanal, 18 Gebäude (14 aus der Tabelle, drei Ruinen, Opas Werkstatt), zwölf Ideen, Preise, Belohnungen aller neun Missionen und 73 Bilder. Die Bilder liegen im Drive unter `data/themes/nachtatelier/stadt/`, ihre Server-IDs in `medien.json` daneben.

**Abweichungen vom Plan:**

- Die neun Missionen stehen schon als Hüllen im Entwurf (ein Platzhalterdialog, dazu ein leeres Kletterlevel in Mission 3 und die fertige Truhe). Ohne sie lassen sich Belohnungen, Viertel und Pflichtweg nicht prüfen. Phase 5 füllt sie unter denselben IDs.
- Die Baustelle zeichnet das Spiel selbst, ein Bild dafür entfällt.
- Statt zweier Bodentexturen gibt es ein Bodenbild, dazu Wasser und Ufer.
- Atelier und Sternwarte verlängern die Kräfte (Nadelmagnet, Flitzeschuhe, Riesenknopf). Eine länger leuchtende Laterne kennt das Spiel nicht.
- Der Kanal endet am Theaterviertel, Brücken gibt es nicht. Kaufbares Bauland ist nicht eingerichtet.

**Geprüft:**

- Mit den Regeln des Spiels gerechnet: Der Pflichtweg geht auf und endet mit 172 Garn, 14 Knöpfen und 14 Zahnrädern im Lager.
- Zehn verschiedene Gebäudetypen sind ohne Ideen und ohne Wiederholungen baubar. Gleiche Häuser, höhere Stufen, Atelier und Opas Werkstatt zählen nicht mit.
- Ein, zwei oder drei Trophäen einer Gasse hängen allein an den im Level berührten Knöpfen, unabhängig vom Lagerbestand.
- Im Zeichner des Spiels bei 844 × 390, 390 × 844 und 1600 × 900: frische Stadt, Stadt nach dem Pflichtweg und 400 Gebäude dicht an dicht, ohne Konsolenfehler und ohne abgeschnittene Dächer.

**Nicht geprüft:** Vorschau auf questoria.info (Anmeldung nötig), echtes Telefon.
