# Versionierte Content-Schemata

## Version 2 lokal

[Schema](v2/content.schema.json) und [Katalog](v2/catalog.json) ergänzen die Kompassstation. Für die verbundene Welt jeweils das zweite Beispiel von world, mission, resource, item, medal, blueprint, base und progression nehmen. Beide Gebäude, beide Pakete und das Kartenset hinzufügen. Das erste Gebäude ist die Zentrale, das zweite die Werkstatt. Die ersten beiden reward-Beispiele sind die Pakete `nachschub` und `startpaket`. Weitere Beispiele zeigen Kartenereignisse.

Die zweite Mission nennt den Datenpool `signale`, das zweite Beispiel von `data_pool`. Den Pool im selben Batch mit anlegen und in `data_pool_ids` über seinen Alias `@signale` nennen. Die Karte `kompass` in seinen Metadaten ist eine eingebettete ID und behält ihren Namen. Das erste Beispiel zeigt den kleinsten gültigen Pool. [Feldvertrag](../JSON_SCHEMA_REFERENCE.md#datenpools-und-dynamische-felder).

Im zweiten Missionsbeispiel auch `events[].config.sources[].pool` mit `@signale` angeben, wenn der Batch die ID vergibt. `generate` und `compose` sind ausschließlich Schritte innerhalb einer Mission.

In `apply_changes` jede Neuanlage mit `local_id` versehen, etwa `@holz`. Die eigene `id`, `theme_id` oder `episode_id` weglassen und die Verweise auf neue Objekte auf den jeweiligen Alias umstellen. Die Welt erhält `@station`, Basis und Fortschritt haben als feste ID dieselbe Welt-ID. Eingebettete IDs wie `dock`, `start` und `kompass` behalten ihren Namen. Für die Pakete die Aliase `@nachschub` und `@startpaket` verwenden. Nach dem Batch die dauerhaft vergebenen IDs aus `local_ids` übernehmen.

Platzhalter durch Medien der eigenen Welt ersetzen. `example_media` nennt lokale Bildvorlagen, `example_roles` die Rollen der zusätzlichen Platzhalter. Für `lob.mp3` eine eigene Sprachaufnahme und für `stadt.mp3` eigene Musik wählen oder das optionale Feld weglassen. Im Diff offene Verweise korrigieren, anschließend dieselbe Revision vollständig validieren und lokal exportieren.

[Migration](v2/migration.json) hebt die Kompassstation aus Version 1 auf eine Basiswelt: `upgrade_world`, Ressource, Zentrale, Sägewerk, Bauplan, Basis und Fortschritt mit Übergang und Pflichtweg. `erste_runde` durch die vorhandene Missions-ID ersetzen, den Batch mit `begin_draft(world_id, base_release)` und `expected_revision` 0 anwenden. `expected` nennt den Endbestand für neue und bestehende Profile.

[Referenzmissionen](v2/referenzmissionen.json) zeigt drei vollständige dynamische Missionen mit Welt, Karte und Pools. Beschreibung der Quellen, Mechaniken, Darstellung, Interaktion, Vergabe und der Medienrollen: [Drei Referenzmissionen](../README.md#drei-referenzmissionen).

Zwei vollständige Basiswelten mit Beitrag, Negativfall und Folgerelease, Salden und Berichten stehen in [examples/m3](../examples/m3/README.md).

[Mechaniken](v2/mechanics.json) beschreibt die dreizehn Eventtypen, `data_pool`, `mission` und `base`: Zweck, Zusammenspiel, Besonderheiten, Standardwerte und je zwei Beispiele als `operations` für `apply_changes` (`reward` und `reveal` haben ein drittes für Vergabeauswahl und Bildstapel). Felder, Grenzen und Ausgaben stehen dort nicht, `get_schema` leitet sie bei jeder Abfrage aus Schema und Prüfcode ab. Ein neuer Eventtyp braucht hier einen Eintrag, dessen Beispiele die Vollprüfung ohne Blocker und ohne `limited_coverage` bestehen. Ob Entwicklung und Auslieferung denselben Vertrag haben, zeigt `schema_hashes` in `get_capabilities`.

## Version 1

[Version 1](v1/content.schema.json) enthält JSON Schema Draft 2020-12 für Welt, Galaxieeintrag, Etappenübersicht, Ortskarte, Mission, Sammelkarten und die neun Eventtypen der Engine. Wähle die gewünschte Definition per `$ref` auf `#/$defs/<type>`. Über MCP liefert `get_schema(type, version)` das Schema mit diesem Einstiegspunkt, die Beispiele und die Referenzregeln. `get_capabilities` nennt die verfügbaren Typen und Versionen.

Drei weitere Typen halten den Weltkanon fest und gehören nicht zum Spiel: `world_bible` (genau eines je Welt, die ID ist die Welt-ID), `story_arc` und `story_fact`. Sie verweisen auf Gebiete und Missionen der Welt und werden Spielern nie ausgeliefert. Beim Ablösen eines Objekts mit `deprecate_content` trägt es zusätzlich `deprecated: {replacement_id}` außerhalb des Typschemas; die Werkzeuge setzen und prüfen das Feld, `upsert_content` lehnt es ab.

Die Beispiele bilden die Welt „Kompassstation“. `world`, `galaxy_entry`, `mission`, `cards` und die sechs ausgelagerten Events gehören zusammen; `world_bible`, `story_arc` und `story_fact` beschreiben dieselbe Welt. `world` enthält die Etappenübersicht und Ortskarte. `mission` zeigt alle drei Inline-Typen und referenziert die sechs Event-Dateien. Diese enthalten feste Varianten, Pools und Zahlenvorlagen. Die Lernstufe `fallback` fehlt absichtlich in den Dateien und verwendet beim Spielen die erste Variante. Beim Aufbau einer eigenen Welt jede angebotene Stufe ausdrücklich belegen.

`example_media` im [Katalog](v1/catalog.json) ordnet die logischen Mediennamen im Beispiel den vorhandenen lokalen Platzhalterbildern unter `tools/m0/fixtures/themes/miniwelt/` zu. Die Zuordnung ist ausschließlich Bestandteil des Beispiels. Vor der Entwurfsprüfung die Platzhalter durch Asset-IDs der Welt ersetzen.

Das Schema prüft Struktur, Pflichtfelder, Typwerte und geschlossene Objekte. Der Katalog nennt unter `reference_rules` die zusätzlichen Regeln mit JSON-Pointer-Mustern, wobei `*` einen Array-Index oder einen Varianten-Schlüssel bezeichnet. Bei Event-Dateien gelten Regeln für Konfigurationsfelder relativ zur aufgelösten Variante. Die vollständige Entwurfsprüfung prüft unter anderem Weltbezüge, erlaubte Medienrollen, Wertebeziehungen und die Auflösbarkeit von Zahlenvorlagen.

Bei Änderungen an unterstützten Typen die Typmenge mit `EVENT_COMPONENTS` abgleichen, ein auflösbares Beispiel ergänzen und Schema-Referenz und Bauprompt gemeinsam aktualisieren.
