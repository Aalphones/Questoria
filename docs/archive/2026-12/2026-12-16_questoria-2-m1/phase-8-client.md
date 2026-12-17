# Phase 8 – Karte und Mission an Releases binden

## Kontext

[Vertrag und Reihenfolge](README.md) · frontend/src/app/services/content.service.ts, features/episode und Kartenaufrufer unter frontend/src/app, ADR-005/007/020/030. Konventionen unter docs/conventions/ für die betroffenen Dateien beachten.

## Akzeptanzkriterien

Ein Zeigerwechsel während der Mission mischt weder Events noch Medien. Neue Welten benötigen keine Verzweigung nach Welt-ID. Ein normaler Build hat keinen Zugriff auf die Entwicklervorschau.

## Umsetzung

- [x] Katalog und Weltkontext typisieren. Release-ID an JSON-, Bild-, Audio- und Vorladeaufrufe weitergeben. Direkte Pfadbildung in Komponenten ersetzen. Caches und laufende Anfragen bei Accountwechsel verwerfen. Leeren Katalog und verweigerten Zugriff im bestehenden Layout behandeln.
- [x] Beim Missionsstart Release festhalten, einschließlich nachgeladener Events. Wechsel erst auf der Karte nach Kompatibilitätsprüfung. Bei inkompatiblen IDs gebundenen Stand behalten und Wechsel melden. Freischaltungen aus der bisherigen Engine übernehmen.
- [x] Entwicklungsmodus des ContentService ausschließlich in lokaler Konfiguration auf den isolierten Vorschaukatalog richten. Keine Draft-Auswahl im normalen Spiel. Lokalen Start und Rückkehr zum normalen Katalog dokumentieren.
- [x] Ergebnis und offene Grenzen unten festhalten. Phasenstand in README und STATE.md nachführen.

## Report-Back

- **Zeigerwechsel:** [Missions-Loader](../../../../frontend/src/app/features/episode/episode.ts#L115) und [ContentService](../../../../frontend/src/app/services/content.service.ts#L55) am Code abgeglichen. Missions-JSON, Event-Referenzen und Medien nutzen denselben aufgelösten Release-Kontext. Eine verspätete Antwort für eine andere Mission oder einen anderen Event-Schritt wird verworfen. Ein kompatibler Wechsel ist auf der Etappen- oder Ortskarte möglich. Inkompatible IDs und ein angefangener Lauf halten die bisherige Version, solange der Zugriff erlaubt ist. Die Freischaltung wertet weiter die vorhandenen Fortschrittsregeln aus.
- **Neue Welten:** Katalog, Kartenmarker und Missionsaufruf am Code auf datengetriebenen Ablauf geprüft. Mediadressen kommen aus der Welt- und Release-ID plus Asset-ID. Die Komponenten enthalten keine Verzweigung nach Welt-ID.
- **Vorschau:** Beide Angular-Builds kompiliert. Vorschau-API und Vorschau-Medienpfad wurden nur im Vorschau-Bundle gefunden. Der lokale PHP-Router schaltet Vorschau für normale Content-Pfade ab. [Start und Rückkehr](../../../../backend/README.md#lokale-entwicklervorschau) sind dokumentiert.
- **Prüfgrenze:** TypeScript, Angular-Lint, PHP-Syntax und beide Builds grün. Der Produktions-Build meldet acht CSS-Budgetwarnungen bei unveränderten Stylesheets. Browser-Sichtprüfung und Zeigerwechsel während einer tatsächlich gespielten Mission stehen für Phase 10 aus. Die Release-Bindung im persistenten Spielstand folgt in Phase 9. Kein Deploy.
