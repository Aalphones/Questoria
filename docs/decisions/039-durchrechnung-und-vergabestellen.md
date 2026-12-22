# ADR-039 · Durchrechnung der Mission und Vergabestellen aus dem Content

Angenommen am 21.12.2026 für M3. Ergänzt [ADR-035](035-missionsergebnis-und-vergabe.md) und [ADR-038](038-datenpools-und-dynamische-felder.md).

## Durchrechnung vor dem Release

Typen und Reihenfolge allein zeigen nicht, ob eine gezogene Kombination spielbar ist. Zwei Pools können je für sich gültig sein und zusammen eine Frage ergeben, deren richtige Antwort doppelt dasteht. Die Vollprüfung in Version 2 spielt deshalb jede Mission mit deklarierten Ausgaben durch: alle möglichen Ziehungen, je Aufgabe einen richtigen und einen falschen Verlauf, jede Lernstufe mit allen Fassungen, jeden Rundenwechsel. Die eingesetzten Werte müssen dieselben Regeln erfüllen wie eine feste Aufgabe.

Gleichwertige Zwischenstände zählen einmal. Gleichwertig heißt, dass alle später gelesenen Werte und der Ziehzustand übereinstimmen. Bei Runden endet die Rechnung, sobald sich die Menge der Rundenanfänge wiederholt. Übersteigt eine Mission die Rechengrenze, läuft eine feste Stichprobe, und die Prüfung meldet `limited_coverage` als Hinweis. Eine unvollständige Prüfung gilt also nie still als vollständige. Die Stichprobe hat einen festen Startwert, damit dieselbe Revision immer dieselbe Prüfsumme bekommt.

Die Regeln für Ziehen, Kombinieren und Einsetzen stehen damit in PHP und TypeScript. Alternative war, die Prüfung in den Browser zu legen. Dann hinge die Freigabe eines Releases an einer Angabe des Clients. Wer `data-draw.ts`, `data-compose.ts` oder `data-context.ts` ändert, ändert `PoolDraws.php` und `DataValues.php` im selben Commit.

An einer Stelle ist PHP absichtlich strenger. Ein Element, das die Quelle zulässt, muss das verlangte Feld auch dann besitzen, wenn die feste Reihenfolge es nie erreicht.

## Mechanikbeschreibung

`get_schema` liefert je Mechanik Felder, Grenzen, Standardwerte, Ausgaben, Zusammenspiel und zwei Beispiele. Felder und Ausgaben entstehen bei jeder Abfrage aus Schema und Prüfcode, nur Text und Beispiele stehen in `data/_authoring/schemas/v2/mechanics.json`. So kann die Beschreibung nichts anbieten, was die Prüfung ablehnt. `get_capabilities` nennt je Version eine Prüfsumme über Schema, Katalog und Mechaniken. Gleiche Prüfsumme heißt gleicher Vertrag, unabhängig von Zeilenenden.

## Vergabestellen

Der Release nennt je Mission die Schritte, die eine Karte vergeben, mit fester Karten-ID oder mit dem Verweis auf einen Wert des Laufs. Der Reducer vergleicht jeden gespeicherten Schritt damit. Ein Zug darf genau ein Ergebnis für den laufenden Schritt und die laufende Runde anfügen und dazu genau die Karte vormerken, die der Content an dieser Stelle nennt. Eine andere, zusätzliche oder fehlende Karte, ein Paket oder ein verändertes früheres Ergebnis verwirft den Zug, bevor etwas gespeichert ist. Der Abschluss prüft das Ziel der Vormerkung noch einmal gegen Vergabestelle und Kartenset. Buchung, Quittung und Erstabschlusssperre folgen unverändert ADR-035.

Pakete und Auswahlen aus Schritten kamen mit [ADR-040](040-dynamische-vergaben-und-bildebenen.md) dazu. Eine neue Vergabeart erweitert `economy.mission.*.awards` und `award.rules.ts` gemeinsam.

Welten der Version 1 haben keine Missionsregeln und behalten ihr bisheriges Verhalten.

## Grenzen des Nachweises

PHP prüft Konto, Profil, Welt, Release, Speicherformat und Revision, wertet aber keine Spielregeln aus. Ob eine Antwort richtig war, welche Karte gezogen wurde und wann ein Schritt endete, sind Angaben des Browsers. Die Prüfung schützt vor Doppelbuchung, fehlerhaftem Content und veralteten Zügen. Wer den eigenen Client verändert, kann den eigenen Spielstand verändern. Deshalb begründet ein Spielstand nie Rechte, Ranglisten oder Vergaben an andere Konten.

Die Durchrechnung belegt, dass jede geprüfte Kombination spielbar ist. Ob eine Aufgabe fachlich stimmt, prüft sie nicht.
