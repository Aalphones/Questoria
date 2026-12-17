# Phase 4 – Medien registrieren und Entwürfe validieren

## Kontext

[Vertrag und Reihenfolge](README.md) · data/_authoring/ASSET_REQUIREMENTS.md, backend/src/Authoring/, ADR-028/029 und Schema-Katalog. Konventionen unter docs/conventions/ für die betroffenen Dateien beachten.

## Akzeptanzkriterien

Ein vollständiger Entwurf besteht full. Entfernte Datei, fremdes Medium oder gebrochene Missionskette benennt die fehlerhafte Referenz ohne fremde Details. Änderungen entwerten alte Freigabestände.

## Umsetzung

- [x] Neue neutrale lokale Beispielmedien mit geklärter Herkunft außerhalb des Webroots registrieren. Bestehende erlaubte Medien inventarisieren, keine Profilbilder als Weltmedien übernehmen. Hash, MIME aus Inhalt, Größe, Rolle, Tags, Lizenz, Besitzer, Nutzungsbereich und Status erfassen. Pfade ausschließlich serverseitig bestimmen.
- [x] Suche und Einzelabruf nach Welt und Verwendungsrecht einschränken. Geschützte lokale Vorschau an Account und Kontext binden. Keine fremden Hash-Treffer, absoluten Pfade oder externen Downloads. Fixture-Einrichtung dokumentieren.
- [x] fast prüft Struktur und direkte Verweise, full zusätzlich gesamten Graphen von der Startkarte über Marker, Missionen, Freischaltungen, Varianten und ausgelagerte Events bis zu Bild und Ton. Fehlende Ziele, unzulässige Zyklen in Voraussetzungen, falsche Rollen, fehlende Rechte und Hashabweichung blockieren. Report an Revision und deterministischen Inhaltshash binden.
- [x] Ergebnis und offene Grenzen unten festhalten. Phasenstand in README und STATE.md nachführen.

## Report-Back

**complete · 16.12.2026.** Isolierte lokale MySQL 8.4.9 mit zwei Besitzern. Pro Welt 13 Medien registriert, Vorschau einer eigenen PNG-Datei mit 780 Bytes gelesen. Fremde Welt, fremder Entwurf und fremde ID ergaben jeweils `not_found`. Bestand unter data/ geprüft. Zwei globale MP3-Ansagen und eine Hub-WebP haben keine belegte Freigabe zur Weltnutzung. Keine Übernahme aus Probe, Hub oder Profilen. Herkunft und Einrichtung in [Asset Requirements](../../../../data/_authoring/ASSET_REQUIREMENTS.md).

Alle neun Eventtypen in einer Mission. Zwei Vollprüfungen der Revision 1 ohne Blocker mit identischem Hashpräfix `c3438a2f1e38`, sechs erwartete Warnungen für die fehlende Ersatzstufe. Entfernte und byteveränderte WAV-Datei an `events/0/config/lines/0/audio_path`, fremdes Bild und Rollenfehler an `background`, falscher Rückverweis an `node_id`. Alte Revision abgelehnt. Kachelzyklus an `nodes/1/tile_id`, ungültiger zweiter Zahlenzug am Vorlagenfeld `target`. Nach Korrektur zwei Missionen in Revision 7 ohne Blocker, Hashpräfix `ec605d865333`. PHP-Syntax und PHP-CS-Fixer ohne Befund.

Die Probe lief im PHP-Kern. Die dauerhafte A/B/C-Einrichtung bleibt offen. Große Wertebereiche bei generierten Wortpaaren können lange laufen. Die lokale Registrierung unterstützt PNG und WAV. Der Export muss unmittelbar erneut full prüfen und Revision, Hash und leere Blockerliste verlangen.
