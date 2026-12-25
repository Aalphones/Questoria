# ADR-050 · Klettern als Eventtyp für jede Welt

**Angenommen am 24.12.2026.** Ergänzt [ADR-047](047-platformer-auf-2d-canvas.md), [ADR-004](004-event-engine.md) und [ADR-039](039-durchrechnung-und-vergabestellen.md).

## Entscheidung

Laufen und Springen wird der Eventtyp `platformer`. Jede Welt der Schemaversion 2 kann Kletterlevel bauen, ohne dass dafür Programmcode entsteht. Das Level steht als Textzeilen in der Konfiguration, dazu 0 bis 5 Fragentore und die Fundsachen fürs Lager.

- **Antworten heißt stehen.** Wer 0,6 Sekunden ruhig auf einem Block steht, antwortet. Darüberlaufen zählt nicht, und je Stehen zählt genau eine Antwort. So löst niemand im Vorbeilaufen etwas aus.
- **Ein Tor ist zugleich Haltepunkt.** Es gilt als betreten, sobald die Figur seinen Spaltenbereich erreicht. Die Schranke sperrt die ganze Spalte, damit niemand über das Tor klettert.
- **Bewertet wird nur, was Fragen stellt.** Ein Level mit Toren meldet `scored`, eines ohne `story`. Alle Fassungen eines Levels haben Tore oder keine, sonst hinge die Bewertung an der Ziehung.
- **Es gibt kein Verlieren und keine Zeit.** Nach drei Stürzen an derselben Stelle spannt sich eine Brücke. „Hilf mir rüber“ trägt die Figur bis zum nächsten Haltepunkt oder geschlossenen Tor. Die Frage bleibt zu beantworten, danach lässt sich die Hilfe erneut drücken.
- **Fäden zählen bei jedem Lauf, Knöpfe und Fundstücke je Mission einmal.** Der Spielstand Version 4 merkt sich je Mission die Fundstellen als Spalte und Zeile. Deshalb darf nur ein Level je Mission Knöpfe oder Fundstücke enthalten.
- **Der Browser bucht nur, was der Server nennt.** `ContentReader` liefert je Mission die Höchstmenge und die Stellen der Fundsachen aus dem Release. Ein verändertes Laufergebnis bringt nicht mehr ein, als im Level liegt.
- **Bei vollem Lager bleibt das Stück im Level.** Knöpfe und Fundstücke gelten erst als gefunden, wenn sie gebucht sind.
- **Das Pausemenü gehört der Mission.** Das Level meldet nur an, was es beitragen will (`StagePause`), hier „Hilf mir rüber“. Solange das Menü offen ist, steht das Spiel.

## Alternativen

- **Level als Medium statt als Text:** Ein Autor könnte es im Entwurf weder lesen noch einzeln ändern, und die Prüfung bräuchte einen eigenen Dateityp.
- **Antworten per Knopf neben dem Spiel:** Einfacher zu bauen, aber das Klettern wäre nur Kulisse für eine normale Auswahlaufgabe.
- **Fundstücke je Lauf neu vergeben:** Ohne neue Spielstandversion möglich, aber ein kurzes Level ließe sich endlos nach dem seltensten Stück abgrasen.
- **Tore und Belohnungen im Backend prüfen:** Verstößt gegen den Schnitt aus ADR-004. Der Server kennt Regeln und Höchstmengen, gespielt wird im Browser.

## Konsequenzen

- Spielstand Version 4 enthält Version 3 vollständig. Ein alter Tab kann einen neueren Stand nicht überschreiben, er fordert zum Neuladen auf.
- Zeichen und Torform stehen zweimal, in `level.ts` und `gates.ts` sowie in `LevelRules.php`. Beide Seiten nur gemeinsam ändern. Dasselbe gilt für `climb.rules.ts` und `ClimbRules.php`.
- Der Server lehnt unschaffbare Level ab und nennt Zeile und Spalte. Seine Sprungweiten liegen unter dem, was die Figur im Browser schafft. Er lehnt deshalb auch einzelne Grenzsprünge ab, die mit genauem Timing gingen. Wer Tempo, Sprung oder Schirm ändert, misst neu und zieht `LevelReach.php` nach.
- Bis die Ausstattung kommt, zeichnet die Komponente einfache Formen in den Farben der Welt. `look` und `lines` nimmt der Vertrag schon an.
