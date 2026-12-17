# Phase 7 – Katalog und Dateien geschützt ausliefern

## Kontext

[Vertrag und Reihenfolge](README.md) · ADR-029/030, backend/public/index.php, backend/src/Services/ContentService.php, beide content-gate.php, deploy.cmd und deploy.env.example. Konventionen unter docs/conventions/ für die betroffenen Dateien beachten.

## Akzeptanzkriterien

C sieht nur explizit gewährte Welten. Nach Entzug liefern auch bekannte Medienadressen keine neuen Bytes. Fehlender Release-Bezug scheitert. Avatar bleibt mit Sitzung erreichbar. Kein Deploy-Zweig synchronisiert Welten.

## Umsetzung

- [x] Zuerst eigenen Avatar-Transfer mit separatem Ziel einrichten, bestehende sitzungsgeschützte Avatar-URL erhalten. Danach content samt Standardlauf, alte Welt-Synchronisation, data/main_hub.json und data/hub/ nach Referenzinventar ablösen. Noch benötigte Galaxiegrafiken vorher eindeutig zuordnen. Backend- und Frontend-Deploy erhalten.
- [x] Katalog aus aktiven zugänglichen Releases lesen. Gemeinsame Prüfung vor JSON, Manifest, Asset, Teilantwort und Cache-Bestätigung einbauen. Direkte statische Umgehung in beiden Webroot-Konfigurationen schließen. Nur Manifest-Einträge auflösen. Bei fehlender DB keine Dateien ausgeben.
- [x] Lokalen Vorschaukontext separat aktivieren. Zugriff auf ältere gebundene Releases bei weiterhin bestehendem Recht erhalten. Sperre oder Entzug bei jeder Anfrage beachten. Betriebsanleitung, AGENTS.md und Code-Map synchronisieren.
- [x] Ergebnis und offene Grenzen unten festhalten. Phasenstand in README und STATE.md nachführen.

## Report-Back

**Stand** complete, lokal am 16.12.2026.

Das Referenzinventar ergab genau einen Verweis auf map_planetenkarte.webp im alten main_hub.json. Die Galaxie zeichnet ihr Canvas selbst. hubAssetUrl hat keine Aufrufer. Die zwei festen Engine-Ansagen bleiben mit ihrer bisherigen URL im Backend. Der separate Avatartransfer kopiert nur PNGs nach /avatars/. Der Standardlauf umfasst Backend ohne storage/ und Frontend. Kein Zweig synchronisiert data/ oder Welten.

Lokaler HTTP-Abruf mit Konto C und isolierter MySQL-Datenbank ergab vor Freigabe, mit Freigabe und nach Entzug 0 → 1 → 0 Katalogeinträge. Ohne release_id kam 400. Welt, Manifest, Mission und Event lieferten für beide Releases 200. Über Entwicklungsrouter und API-Brücke stimmten die Bild-Hashes jeweils mit dem Manifest überein. Teilabruf ergab 206 mit acht Bytes, ETag 304. Nach Entzug ergaben alle sechs Abrufe 404 mit je 49 Bytes Fehler-JSON. Ohne Vorschau blieb der Katalog leer und das Bild gesperrt. Bei unterbrochener DB-Verbindung kam 500 ohne Bild. Avatar ohne Sitzung 403, mit Sitzung vor und nach Entzug 200 mit 433482 Bytes.

PHP-Syntax, PHP CS Fixer, Generator-Syntax, Frontend-Lint und Build erfolgreich. Webroot-Regel im Build enthalten. 🟡 Bestehende CSS-Budgetwarnungen. Apache-Umschreibung, WinSCP und Hosting ungeprüft. Kein Produktivdeploy.
