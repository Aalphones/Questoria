# Phase 6 · Dynamische Belohnungen, Bildebenen und Abschluss

## Kontext

[Kontrakt und Prüfweg](README.md) · [Konventionen](../../conventions/) · M3-Quittungen, `frontend/src/app/features/events/reward/`, `features/episode/episode-run.ts`, geschützte Medienauslieferung, Präsentation aus Phase 3 und Beispiele aus Phase 5. Die bisherigen Karten bleiben fertige Bilder. Beide Erweiterungen haben SOLL-Priorität.

## Umsetzung

- [ ] Statische und dynamische Vergaben aus der freigegebenen Auswahl pro Runde oder einmal nach Abschluss ermöglichen. Optional bereits erworbene IDs vor der Auswahl ausschließen. Bei erschöpfter Menge ohne erneute Vergabe abschließen. Auswahl vor Anzeige festhalten, in Phase 4 validierte Grenzen und Quittungen wiederverwenden. Rundengewinne sichtbar vormerken und nur beim erfolgreichen Missionsabschluss gemeinsam buchen. Freispiel über bewussten Abschluss beenden. Keine zweite Inventarverwaltung.
- [ ] Transparente Bildreferenzen als Präsentationsvariante layered_image übereinander anzeigen. Gemeinsame responsive Bezugsfläche, relative Position, Skalierung, Deckkraft und z_index festlegen. Bei Gleichstand Listenreihenfolge verwenden. Nur zugängliche Assets im selben Release zulassen. Keine neue Kartengenerierung.
- [ ] Beide Erweiterungen durch Schema, MCP, Validierung, Dokumentation und Beispiele führen. Mit identischen Eingaben auf unterschiedlichen Bildschirmgrößen sowie bei Wiederaufnahme prüfen. Bei technischem Hindernis die jeweils andere Erweiterung unabhängig abschließen.
- [ ] Abschlussbericht mit Funktionsumfang, begründeten Architekturentscheidungen, neuen und geänderten Event- und Contenttypen, Datenmodell, MCP-Änderungen, Migrationsbedarf, vollständigen Beispielkonfigurationen, Prüfungen und Ergebnissen, Einschränkungen und Restpunkten verfassen. Je Anforderung Umsetzung und Prüfstatus getrennt kennzeichnen. Manuelle Nachweise und ausgelassene Automatisierung explizit ausweisen.

## Abnahmekriterien

- [ ] Gleiche Eingaben ergeben dieselbe Ebenenfolge und dieselbe Vergabe. Wiederholung nach Verbindungsabbruch und Wechsel der Bildschirmgröße ändern den Bestand nicht.
- [ ] Abschlussbericht und M3-Abnahmestand sind konsistent. Blockaden, Teilumsetzungen und ungeprüfte Fälle sind erkennbar. Keine Welt wurde veröffentlicht.

## Report-Back
