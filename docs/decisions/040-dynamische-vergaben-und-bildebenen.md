# ADR-040 · Dynamische Vergaben aus freigegebener Auswahl und Bildebenen

Angenommen am 22.12.2026 für M3. Ergänzt [ADR-035](035-missionsergebnis-und-vergabe.md) und [ADR-039](039-durchrechnung-und-vergabestellen.md).

## Vergabe aus einer Auswahl

Ein `reward`-Schritt nennt genau eine Vergabeart: `card_id` (Karte, fest oder aus einer Ziehung), `reward_id` (Belohnungspaket, fest oder aus einer Ziehung) oder `choice`. Eine Auswahl enthält `card_ids` und `reward_ids` mit zusammen höchstens 50 verschiedenen Einträgen, ein Verfahren (`random` oder `listed`) und optional `exclude_owned`. Die Obergrenze hält eine Auswahl überschaubar und die Vergabestellen eines Releases klein. Der Release liefert die Auswahl unverändert als Vergabestelle des Schritts aus, `ContentReader::economy` und `award.rules.ts` lesen dieselbe Form.

Der Zeitpunkt folgt aus der Position. Ein Schritt im `rounds`-Abschnitt vergibt je Runde, ein Schritt danach einmal beim Abschluss. Es gibt dafür kein eigenes Feld, weil ein zweiter Zeitgeber neben dem Ablauf der Eventliste dem Schnitt aus ADR-004 widerspräche.

Die Wahl entsteht im Browser aus dem Startwert des Laufs, dem Schritt und der Runde. `EpisodeRun.offerAward` bestimmt sie aus den noch möglichen Kandidaten und sichert sie vor der Anzeige im Schrittzustand (`cursor.award`). Danach zeigt jede Sitzung, auch nach Neuladen, Wiederholung oder Gerätewechsel, dieselbe Vergabe. `null` bedeutet erschöpfte Menge: Der Schritt schließt ohne Vergabe ab. Mit `exclude_owned` zählen vorhandene Karten, bereits vorgemerkte Vergaben der Mission und Pakete als erworben, die weder Ressourcen noch Gegenstände enthalten und deren Karten, Pläne und Medaillen alle schon besessen werden. Pakete mit Ressourcen oder Gegenständen bleiben immer wählbar, weil sie sich legitim wiederholen lassen.

Der Reducer prüft Zulässigkeit statt der exakten Wahl. Ein nicht abschließender Zug darf nur eine gültige Wahl sichern (aus dem Kandidatenkreis, bei leerer Menge `null`) und nichts vormerken. Der abschließende Zug muss genau die gesicherte Wahl vormerken. Der Reducer rechnet die Zufallswahl nicht nach, weil nach einem Konflikt der Bestand der Welt ein anderer sein kann als bei der ersten Wahl. Das ändert nichts am Schutz: Eine Karte außerhalb der Auswahl oder ein nicht gesichertes Ergebnis wird abgelehnt, ein verändertes Client-Skript kann innerhalb der Auswahl wählen (siehe Grenzen).

Rundengewinne werden sichtbar vorgemerkt und beim erfolgreichen Abschluss gemeinsam gebucht. Buchung, Quittung, Doppelbuchungsschutz und Erstabschlusssperre bleiben wie in ADR-035. Eine zweite Inventarverwaltung entsteht nicht. Namen und Bilder zeigt der Browser aus `rules.labels`, die der Katalog aus Karten, Ressourcen, Gegenständen, Plänen, Medaillen und Paketen ableitet.

## Bildebenen

`layout: "layered_image"` ist eine weitere Präsentationsvariante des `reveal`, nicht ein neuer Eventtyp. `layers` (1 bis 12) legen transparente Bilder auf eine gemeinsame Bezugsfläche mit festem Seitenverhältnis (`aspect_ratio`, Standard 16:9). Position und Breite sind Prozentwerte der Fläche, `opacity` ein Anteil, `z_index` ordnet, bei Gleichstand gilt die Listenreihenfolge. Pixel und Bildschirmmaße kommen im Content nicht vor. Die Fläche skaliert mit dem verfügbaren Platz, dadurch ist dieselbe Eingabe auf jedem Bildschirm dieselbe Anordnung. Medien gelten als normale `$asset`-Verweise der Rollen sprite, illustration, prop, answer oder background und unterliegen derselben Zugriffs- und Releaseprüfung wie alle Medien.

Das ergänzt Critical Rule 7 (Prozentwerte auf 2D-Karten) für Bilder innerhalb einer Fläche und berührt Rule 3 nicht. Dialoge behalten zwei Bühnenplätze. Eine neue Kartengenerierung entsteht nicht.

## Wo geprüft wird

PHP prüft Verweise, Rollen und Grenzen (`AwardRules`, `DataFlow`, `RoundRules`) und spielt Missionen mit Vergabeauswahl durch. Der Browser wählt und bucht. Änderungen an Auswahlregeln in `award.rules.ts` werden mit `AwardRules.php` und `ContentReader::award` gemeinsam geändert.

## Grenzen

- Ein veränderter Client kann innerhalb einer Auswahl die Vergabe wählen. Er kann keine Karte oder kein Paket außerhalb der Auswahl vormerken.
- Ein langes Freispiel lässt die Vormerkungen bis zur Speichergrenze von 256 KiB wachsen. Danach lehnt der Speicher den Zug ab. Deshalb gilt: Freispiel mit vielen Vergaben ist kein Ziel dieser Entscheidung.
- Ob eine Auswahl sinnvoll ist (zum Beispiel alle Kandidaten besessen), prüft die Vollprüfung nicht, weil der Bestand erst im Spiel entsteht. Sie zeigt sich dort als „Diesmal gibt es nichts Neues“.
- Der Browserlauf der Bildebenen auf Tablet-Breiten ist nicht Teil dieser Entscheidung.
