# Phase 4 – Medien registrieren und Entwürfe validieren

## Kontext

[Vertrag und Reihenfolge](README.md) · data/_authoring/ASSET_REQUIREMENTS.md, backend/src/Authoring/, ADR-028/029 und Schema-Katalog. Konventionen unter docs/conventions/ für die betroffenen Dateien beachten.

## Akzeptanzkriterien

Ein vollständiger Entwurf besteht full. Entfernte Datei, fremdes Medium oder gebrochene Missionskette benennt die fehlerhafte Referenz ohne fremde Details. Änderungen entwerten alte Freigabestände.

## Umsetzung

- [ ] Neue neutrale lokale Beispielmedien mit geklärter Herkunft außerhalb des Webroots registrieren. Bestehende erlaubte Medien inventarisieren, keine Profilbilder als Weltmedien übernehmen. Hash, MIME aus Inhalt, Größe, Rolle, Tags, Lizenz, Besitzer, Nutzungsbereich und Status erfassen. Pfade ausschließlich serverseitig bestimmen.
- [ ] Suche und Einzelabruf nach Welt und Verwendungsrecht einschränken. Geschützte lokale Vorschau an Account und Kontext binden. Keine fremden Hash-Treffer, absoluten Pfade oder externen Downloads. Fixture-Einrichtung dokumentieren.
- [ ] fast prüft Struktur und direkte Verweise, full zusätzlich gesamten Graphen von der Startkarte über Marker, Missionen, Freischaltungen, Varianten und ausgelagerte Events bis zu Bild und Ton. Fehlende Ziele, unzulässige Zyklen in Voraussetzungen, falsche Rollen, fehlende Rechte und Hashabweichung blockieren. Report an Revision und deterministischen Inhaltshash binden.
- [ ] Ergebnis und offene Grenzen unten festhalten. Phasenstand in README und STATE.md nachführen.

## Report-Back
