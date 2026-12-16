# Phase 2 – Accounts und Weltbesitz trennen

## Kontext

[Vertrag und Reihenfolge](README.md) · ADR-027/028, backend/src/Migrations/sql/002 bis 013, backend/src/Auth/McpAuth.php und backend/src/OAuth/. Konventionen unter docs/conventions/ für die betroffenen Dateien beachten.

## Akzeptanzkriterien

Ohne bestätigte lokale Datenbank läuft keine Einrichtung. Fremde IDs und unbekannte Objekte sind ununterscheidbar. Ein play-Grant verleiht weder Entwurfszugriff noch Rechte an Profilen oder Quelldateien.

## Umsetzung

- [ ] Ab der nächsten freien Migration users und player_profiles erhalten. Welten, Grants, Entwürfe, Objekte, Assets, Releases und Wiederholungsschlüssel mit Fremdschlüsseln anlegen. Zusammengesetzte Weltbezüge verhindern fremde Basisreleases und aktive Zeiger. Slug pro Owner, Objekt-ID pro Welt und Art eindeutig.
- [ ] In backend/src/Authoring/ einen Zugriffsdienst für MCP, CLI und Spielerwege bauen. Account aus verifiziertem Kontext, Objekt und Aktion vor jeder Auskunft prüfen. Private Entwürfe nur für ihren Owner. Sichtbarkeit, Sperre, Beitragsrichtlinie samt Revision, Basis und Ersteller speichern. Beiträge deaktiviert lassen, keine Job- oder Beitragsoperation anbieten.
- [ ] Nur lokal reproduzierbar A und B mit gleichem Wunschslug und C als Spieler mit je eigenem Profil vorbereiten. Welten in Phase 5 über MCP erzeugen. Grants nur als lokale Fixture setzen. Einrichtung und Trennung von Produktionsdaten dokumentieren.
- [ ] Ergebnis und offene Grenzen unten festhalten. Phasenstand in README und STATE.md nachführen.

## Report-Back
