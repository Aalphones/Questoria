# Phase 8 – Karte und Mission an Releases binden

## Kontext

[Vertrag und Reihenfolge](README.md) · frontend/src/app/services/content.service.ts, features/episode und Kartenaufrufer unter frontend/src/app, ADR-005/007/020/030. Konventionen unter docs/conventions/ für die betroffenen Dateien beachten.

## Akzeptanzkriterien

Ein Zeigerwechsel während der Mission mischt weder Events noch Medien. Neue Welten benötigen keine Verzweigung nach Welt-ID. Ein normaler Build hat keinen Zugriff auf die Entwicklervorschau.

## Umsetzung

- [ ] Katalog und Weltkontext typisieren. Release-ID an JSON-, Bild-, Audio- und Vorladeaufrufe weitergeben. Direkte Pfadbildung in Komponenten ersetzen. Caches und laufende Anfragen bei Accountwechsel verwerfen. Leeren Katalog und verweigerten Zugriff im bestehenden Layout behandeln.
- [ ] Beim Missionsstart Release festhalten, einschließlich nachgeladener Events. Wechsel erst auf der Karte nach Kompatibilitätsprüfung. Bei inkompatiblen IDs gebundenen Stand behalten und Wechsel melden. Freischaltungen aus der bisherigen Engine übernehmen.
- [ ] Entwicklungsmodus des ContentService ausschließlich in lokaler Konfiguration auf den isolierten Vorschaukatalog richten. Keine Draft-Auswahl im normalen Spiel. Lokalen Start und Rückkehr zum normalen Katalog dokumentieren.
- [ ] Ergebnis und offene Grenzen unten festhalten. Phasenstand in README und STATE.md nachführen.

## Report-Back
