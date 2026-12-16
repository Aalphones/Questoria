# Phase 1 – Spielbare Inhalte beschreiben

## Kontext

[Vertrag und Reihenfolge](README.md) · frontend/src/app/features/episode/event-type-map.ts, backend/src/Mcp/Registry.php, data/_authoring/JSON_SCHEMA_REFERENCE.md und ADR-004/007/026. Konventionen unter docs/conventions/ für die betroffenen Dateien beachten.

## Akzeptanzkriterien

Katalog und Komponenten haben identische Typmengen. Für jede zulässige Form gibt es ein auflösbares Beispiel. Unbekannte Typen und unzulässige Varianten scheitern am betroffenen Feld.

## Umsetzung

- [ ] Unter data/_authoring/schemas/ versionierte JSON-Schemas mit gültigem Beispiel je Typ anlegen. Welt mit englischem art_style, Galaxieeintrag, Etappen- und Ortskarte mit Prozentkoordinaten, Mission mit Eventliste, Figuren, Belohnungen und Medienbezügen aus den aktuellen Loadern ableiten.
- [ ] Für dialog, multiple_choice, text_input, image_search, reward, word_match, sorting, number_line und pokemon_catch die Komponente und ihre Modelle gegen EVENT_COMPONENTS abgleichen. Inline- und Dateiform, Pflichtfelder, Varianten je difficulty_level und Fallback exakt wie im Loader abbilden. Keine frei ausführbaren Inhalte oder Fortschrittsfelder zulassen.
- [ ] Backend-Katalog für Schema, Beispiel und Referenzregeln pro kind/version bereitstellen. Die statische M0-Liste daraus ablösen. Schema-Referenz und Bauprompt im selben Commit anpassen.
- [ ] Ergebnis und offene Grenzen unten festhalten. Phasenstand in README und STATE.md nachführen.

## Report-Back
