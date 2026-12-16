# Phase 7 – Katalog und Dateien geschützt ausliefern

## Kontext

[Vertrag und Reihenfolge](README.md) · ADR-029/030, backend/public/index.php, backend/src/Services/ContentService.php, beide content-gate.php, deploy.cmd und deploy.env.example. Konventionen unter docs/conventions/ für die betroffenen Dateien beachten.

## Akzeptanzkriterien

C sieht nur explizit gewährte Welten. Nach Entzug liefern auch bekannte Medienadressen keine neuen Bytes. Fehlender Release-Bezug scheitert. Avatar bleibt mit Sitzung erreichbar. Kein Deploy-Zweig synchronisiert Welten.

## Umsetzung

- [ ] Zuerst eigenen Avatar-Transfer mit separatem Ziel einrichten, bestehende sitzungsgeschützte Avatar-URL erhalten. Danach content samt Standardlauf, alte Welt-Synchronisation, data/main_hub.json und data/hub/ nach Referenzinventar ablösen. Noch benötigte Galaxiegrafiken vorher eindeutig zuordnen. Backend- und Frontend-Deploy erhalten.
- [ ] Katalog aus aktiven zugänglichen Releases lesen. Gemeinsame Prüfung vor JSON, Manifest, Asset, Teilantwort und Cache-Bestätigung einbauen. Direkte statische Umgehung in beiden Webroot-Konfigurationen schließen. Nur Manifest-Einträge auflösen. Bei fehlender DB keine Dateien ausgeben.
- [ ] Lokalen Vorschaukontext separat aktivieren. Zugriff auf ältere gebundene Releases bei weiterhin bestehendem Recht erhalten. Sperre oder Entzug bei jeder Anfrage beachten. Betriebsanleitung, AGENTS.md und Code-Map synchronisieren.
- [ ] Ergebnis und offene Grenzen unten festhalten. Phasenstand in README und STATE.md nachführen.

## Report-Back
