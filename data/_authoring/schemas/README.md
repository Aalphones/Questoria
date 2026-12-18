# Versionierte Content-Schemata

[Version 1](v1/content.schema.json) enthält JSON Schema Draft 2020-12 für Welt, Galaxieeintrag, Etappenübersicht, Ortskarte, Mission, Sammelkarten und die neun Eventtypen der Engine. Wähle die gewünschte Definition per `$ref` auf `#/$defs/<type>`. Über MCP liefert `get_schema(type, version)` das Schema mit diesem Einstiegspunkt, die Beispiele und die Referenzregeln. `get_capabilities` nennt die verfügbaren Typen und Versionen.

Drei weitere Typen halten den Weltkanon fest und gehören nicht zum Spiel: `world_bible` (genau eines je Welt, die ID ist die Welt-ID), `story_arc` und `story_fact`. Sie verweisen auf Gebiete und Missionen der Welt und werden Spielern nie ausgeliefert. Beim Ablösen eines Objekts mit `deprecate_content` trägt es zusätzlich `deprecated: {replacement_id}` außerhalb des Typschemas; die Werkzeuge setzen und prüfen das Feld, `upsert_content` lehnt es ab.

Die Beispiele bilden die Welt „Kompassstation“. `world`, `galaxy_entry`, `mission`, `cards` und die sechs ausgelagerten Events gehören zusammen; `world_bible`, `story_arc` und `story_fact` beschreiben dieselbe Welt. `world` enthält die Etappenübersicht und Ortskarte. `mission` zeigt alle drei Inline-Typen und referenziert die sechs Event-Dateien. Diese enthalten feste Varianten, Pools und Zahlenvorlagen. Die Lernstufe `fallback` fehlt absichtlich in den Dateien und verwendet beim Spielen die erste Variante. Beim Aufbau einer eigenen Welt jede angebotene Stufe ausdrücklich belegen.

`example_media` im [Katalog](v1/catalog.json) ordnet die logischen Mediennamen im Beispiel den vorhandenen lokalen Platzhalterbildern unter `tools/m0/fixtures/themes/miniwelt/` zu. Die Zuordnung ist ausschließlich Bestandteil des Beispiels. Die Medienregistrierung und die Umstellung auf Asset-IDs folgen mit dem Entwurfs- und Release-Vertrag.

Das Schema prüft Struktur, Pflichtfelder, Typwerte und geschlossene Objekte. Der Katalog nennt unter `reference_rules` die zusätzlichen Regeln mit JSON-Pointer-Mustern, wobei `*` einen Array-Index oder einen Varianten-Schlüssel bezeichnet. Bei Event-Dateien gelten Regeln für Konfigurationsfelder relativ zur aufgelösten Variante. Die vollständige Entwurfsprüfung folgt in Phase 4. Sie prüft unter anderem Weltbezüge, erlaubte Medienrollen, Wertebeziehungen und die Auflösbarkeit von Zahlenvorlagen.

Bei Änderungen an unterstützten Typen die Typmenge mit `EVENT_COMPONENTS` abgleichen, ein auflösbares Beispiel ergänzen und Schema-Referenz und Bauprompt gemeinsam aktualisieren.
