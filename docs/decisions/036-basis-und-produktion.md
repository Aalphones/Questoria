# ADR-036 · Raster, Lager und Produktionszeit

Angenommen am 21.12.2026 für M3. Ergänzt [Spielstand und Konflikte](034-spielstand-und-konflikte.md) und [Missionsvergaben](035-missionsergebnis-und-vergabe.md).

## Entscheidung

Der Browser wertet Basiszüge mit den Regeln des gebundenen Releases aus. Die leere Basis erhält ein kostenloses HQ mit der Instanz-ID `hq` auf Stufe 1. Seine Stufe ist das Basislevel. Weitere Instanzen erhalten die ID ihres Bauzugs. Das Raster beginnt links oben bei (0, 0). Ein Rechteck belegt Breite und Höhe in ganzen Zellen ohne Drehung. Beim Versetzen ersetzt es das eigene Rechteck. Die Stufenliste beginnt mit den Baukosten, jede weitere Stufe enthält nur ihren eigenen Preis. Gleiche Ressourcen werden vor der Deckungsprüfung zusammengezählt. Bau und Ausbau gelten sofort. Ein beim Abgleich bereits vollzogener Ausbau darf keine weitere Stufe kaufen.

## Lager und Zeit

Effekte der Version 1 bestehen aus Lagerboni und höchstens einem passiven Rezept pro Stufe. Die freie Menge einer Ressource ist ihr Grundlimit zuzüglich aller aktuellen Boni abzüglich Bestand und sämtlicher Bereitstellungen. Nur eingesammeltes Material ist ausgabefähig. Die Produktion belegt freie Plätze nach aufsteigender Instanz-ID. Eine letzte Charge kann teilweise passen. Sobald das Lager voll ist, verfallen alle Zeitreste der betreffenden Quellen. Auch eine Missionsvergütung kann das Lager füllen. Das Ergebnis nennt die fehlende Menge mit „Lager voll“. Einmalige Schlüssel gehören ins Gegenstandskonto. Pflichtmaterial braucht einen erneut erreichbaren Nachschub aus Wiederholungsmissionen oder Produktion.

Beim Laden liefert der HTTP-Header `Date` den Zeitanker, danach zählt die monotone Sitzungsdauer. Offline oder ohne Header gilt die Gerätezeit. Ein Zeitanker geht je Quelle niemals zurück. Volle Perioden und Reste werden mit BigInt berechnet und vor der Multiplikation durch den freien Platz begrenzt. Gespeichert werden sichere nichtnegative Ganzzahlen. Eine neue Quelle startet zum Bauzeitpunkt.

Vor einem Zug oder Releasewechsel gilt noch das alte Rezept samt Lagergrenze. Ändert sich Ressource, Menge oder Periode, geht die alte Bereitstellung ins Lager und der Rest verfällt. Ein unverändertes Rezept behält den Rest. Erst der erfolgreiche Zug schreibt alle Änderungen gemeinsam ins Journal. Die Anzeige darf denselben Rechenweg ohne Schreibzug nutzen. Beim Weltbesuch und bei der Rückkehr in den Tab wird abgerechnet. Damit entfällt ein Hintergrundprozess je Gebäude.

## Folgen

Es gibt keine zeitliche Obergrenze für Abwesenheit und keinen Vorrat jenseits der Kapazität. Die Offline-Uhr bleibt vom Spieler beeinflussbar. Ein Sprung in die Zukunft kann die weitere Produktion bis zu diesem Zeitpunkt anhalten. Die Prüfung der Erreichbarkeit von Pflichtmaterial gehört zur Autorenprüfung der konkreten Welt. Das Speicherformat bleibt unverändert.
