# Phase 1 – Spielbare Inhalte beschreiben

## Kontext

[Vertrag und Reihenfolge](README.md) · frontend/src/app/features/episode/event-type-map.ts, backend/src/Mcp/Registry.php, data/_authoring/JSON_SCHEMA_REFERENCE.md und ADR-004/007/026. Konventionen unter docs/conventions/ für die betroffenen Dateien beachten.

## Akzeptanzkriterien

Katalog und Komponenten haben identische Typmengen. Für jede zulässige Form gibt es ein auflösbares Beispiel. Unbekannte Typen und unzulässige Varianten scheitern am betroffenen Feld.

## Umsetzung

- [x] Unter data/_authoring/schemas/ versionierte JSON-Schemas mit gültigem Beispiel je Typ anlegen. Welt mit englischem art_style, Galaxieeintrag, Etappen- und Ortskarte mit Prozentkoordinaten, Mission mit Eventliste, Figuren, Belohnungen und Medienbezügen aus den aktuellen Loadern ableiten.
- [x] Für dialog, multiple_choice, text_input, image_search, reward, word_match, sorting, number_line und pokemon_catch die Komponente und ihre Modelle gegen EVENT_COMPONENTS abgleichen. Inline- und Dateiform, Pflichtfelder, Varianten je difficulty_level und Fallback exakt wie im Loader abbilden. Keine frei ausführbaren Inhalte oder Fortschrittsfelder zulassen.
- [x] Backend-Katalog für Schema, Beispiel und Referenzregeln pro kind/version bereitstellen. Die statische M0-Liste daraus ablösen. Schema-Referenz und Bauprompt im selben Commit anpassen.
- [x] Ergebnis und offene Grenzen unten festhalten. Phasenstand in README und STATE.md nachführen.

## Report-Back

- **Typen und Formen:** Die Typmenge aus dem Missionsschema entspricht den neun Einträgen in `EVENT_COMPONENTS`. Ajv 2020 hat 16 Beispiele geprüft. Die echte Variantenauflösung und die Komponentenprüfungen akzeptierten 27 Fälle, einschließlich fester Variante, Pool, Zahlenvorlage und fehlender Lernstufe mit Ersatzvariante.
- **Referenzen:** Welt, Galaxieeintrag, Knoten, Mission, Event-Dateien und Sammelkarte wurden gegeneinander abgeglichen. Der Katalog ordnet Beispielmedien vorhandenen lokalen Platzhalterdateien zu.
- **Fehlerpfade:** Der Schemaabgleich hat den unbekannten Typ unter `/events/0/type`, die Schrittweite 0 unter `/variants/basis/step`, eine Nicht-Objekt-Variante, eine gemischte Pool-/Generator-Variante sowie ein Fortschrittsfeld abgewiesen. Der MCP-Registry-Aufruf lieferte 15 Schematypen, wies unbekannte Typen und Versionen an `/arguments/type` bzw. `/arguments/version` ab und verweigerte den Zugriff ohne Lesescope.
- **Grenzen:** Regeln über mehrere Felder oder Objekte stehen für Phase 4 im Katalog. Die Medienbeispiele verwenden die Benennung der aktuellen Loader. Das spätere Release-Paket liefert registrierte Assets. PHP-Syntax, Frontend-Typecheck, Frontend-Lint und Angular-Build waren erfolgreich. Der Build meldete acht CSS-Budgetwarnungen in unveränderten Dateien. In der lokalen PHP-Installation fehlt der PHP-CS-Fixer.
