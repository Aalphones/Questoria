# Phase 17 · Sicherung, Auslieferung und Live-Abnahme

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · [Sicherung und Wiederherstellung](../../operations/backup.md), docs/operations/m3.md aus Phase 16, deploy.cmd, T/CLIENTS.md, backend/README.md. Ziel questoria.info. Keine Freigabe aus der Planung ableiten.

## Umsetzung

- [ ] Lokale Abnahme und offenen Stand prüfen. Exakte Version, Ziel, betroffene Profile, Migrationsbedarf, geplante MCP-Schreibvorgänge und Sichtbarkeit nennen. Freigabe für Betrieb einholen. Unmittelbar vor Änderung deploy.cmd backup ausführen, Datenbank und storage gemeinsam auf Vollständigkeit und Lesbarkeit prüfen. Aktuellen Programmstand und beide Kataloge für Rückweg sichern. Bei unklarer Sicherung stoppen.
- [ ] deploy.cmd backend vor deploy.cmd frontend ausführen. Nach Backend die Kompatibilität zum alten Client, beide Schemaressourcen, Login, Rechte und Altwelten prüfen. Erst dann Frontend aktualisieren. Während Mischbetrieb keine v2-Community-Welt aktivieren. Bei Fehler keine weiteren Freigaben. Vor erster v3-Speicherung altes Programm nur mit kompatiblen Daten zurücksetzen. Danach Schreibzugriffe organisatorisch unterbrechen, jüngste Stände sichern und kompatible Korrektur priorisieren. Wiederherstellung nur mit konkreter Freigabe und Bilanz zwischenzeitlicher Änderungen.
- [ ] Nur mit separat bestätigter Sichtbarkeit und dedizierten Profilen neue, eindeutig markierte Probewelten über MCP anlegen. Erzeugte IDs, Besitzer, Medien, Revisionen und Freigaben ohne Zugangsdaten protokollieren. Private Vorschau und Zugriffsschutz vor Freischaltung prüfen. Beide Basiswelten, die dynamischen Beispiele, den Beitrag mit Owner-Freigabe, Medienwechsel, Community-Sperre und zulässige Rücknahme im freigegebenen Umfang auf questoria.info nachvollziehen. Keine Änderung fremder Bestandswelten.
- [ ] Mit echtem Browser und Tablet Kernweg und getrennte Spielstände belegen. Neu laden, erneut abschließen, zwei Geräte synchronisieren und produktive Salden mit lokalem Nachweis vergleichen. Fehler mit Reichweite, Datenstand und Rückweg melden, betroffene Aktivierung anhalten. Nach Korrektur betroffene Abnahme wiederholen.

## Abnahmekriterien

- [ ] Ausgelieferter Stand, geprüfte Sicherung, aktive Releases, reale Geräte, MCP-Ergebnisse und unabhängige Salden sind belegt. Ein lokaler Durchlauf ersetzt keinen fehlenden Live-Nachweis.
- [ ] Jede neue Veröffentlichung und ihre tatsächliche Sichtbarkeit ist den freigegebenen Probe-IDs zugeordnet. Altwelten bleiben zugänglich.

## Report-Back
