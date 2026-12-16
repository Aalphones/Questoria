# Phase 3 – Entwürfe atomar bearbeiten

## Kontext

[Vertrag und Reihenfolge](README.md) · backend/src/Authoring/, Migrations/sql unter backend/src, Masterplan § 5 und ADR-028/030. Konventionen unter docs/conventions/ für die betroffenen Dateien beachten.

## Akzeptanzkriterien

Zwei unterschiedliche Änderungen derselben Revision ergeben genau einen Erfolg. Wiederholung desselben Auftrags liefert dieselben IDs. Eine ungültige zweite Operation hinterlässt weder erste Änderung noch Revisionssprung.

## Umsetzung

- [ ] Transportfreie PHP-Anwendungsdienste für Anlage, Lesen und Mutation schreiben. Neue Entwürfe reservieren Welt-ID und Besitzer ohne Katalogeintrag. Bestehende eigene Welt aus exakt bezeichnetem Release kopieren. Änderungen nur im offenen Entwurf zulassen.
- [ ] Einzeländerungen als Batch mit einer Operation ausführen. In einer Transaktion Rechte, Wiederholung, Revision und Schema prüfen, alle Operationen auf den Zielstand anwenden, Revision einmal erhöhen und Antwort speichern. Bei Fehler vollständig zurückrollen. Vorwärtsverweise als offene Befunde bis zur Vollprüfung führen.
- [ ] Sortierte, nach Zugriff gefilterte Listen und Objektabfragen mit Referenzen implementieren. Gegen Basis oder leeren Stand vergleichen, hinzugefügte, geänderte und entfallene IDs sowie Risiken für gespeicherte IDs melden. Aufrufbeispiele ohne MCP dokumentieren.
- [ ] Ergebnis und offene Grenzen unten festhalten. Phasenstand in README und STATE.md nachführen.

## Report-Back
