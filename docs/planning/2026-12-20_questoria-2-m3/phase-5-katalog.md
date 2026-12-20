# Phase 5 · Autorenkatalog und Auslieferung

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · B/Mcp/{ContentSchemaCatalog,AuthorTools}.php, B/Authoring/{DefinitionSchema,DraftBatch,DraftReader,DraftGraph,DraftValidator,AssetValidator,DraftPreview,Releases}.php, B/Services/ContentReader.php, A/services/content.service.ts, T/schemas/v1/, deploy.cmd. V1 ist heute in Katalog, Manifest, Engine und Upload fest verankert. reward wird bereits als Kartenereignis gelesen.

## Umsetzung

- [ ] Die neue Engine darf lokal bereits v2 spielen. Die produktive Bekanntgabe der Wirtschaftsfunktionen und Aktivierung neuer v2-Basiswelten bis zum vollständigen Basisbildschirm in Phase 14 sperren. Lokale isolierte MCP-Entwürfe einschließlich dynamischer Pflichtbeispiele bleiben möglich. In ContentReader::NOT_EVENTS alle neuen reinen Objektarten ergänzen, bei reward zusätzlich die Form prüfen.
- [ ] ADR-037 für Versionierung und Spielerprojektion. T/schemas/v2/{catalog.json,content.schema.json} aus v1 erweitern. Wahl über explizites world.schema_version=2, sonst 1. DraftBatch prüft den resultierenden Batch einschließlich Weltdokument. Version vom Entwurf bis zum unveränderlichen Manifest beibehalten. Alte Katalogabfragen bewahren. Neue Typen erst nach spielbarer Integration in get_capabilities freigeben. Bis Phase 14 v2 nur lokal in isolierten Entwürfen verwenden.
- [ ] Je Definition stabile ID, lokalisierbarer Name und für sichtbare Objekte icon_asset_id. resource(capacity), item, medal(rarity), blueprint(building_id), building(width,height,max_count,levels[] mit costs,requires,storage_bonus,production und sprite_asset_id), base(columns,rows,hq_building_id,hq_x,hq_y,starting_resources,starting_blueprint_ids), progression(areas,missions,required_path). Stufen ab 1 lückenlos. Kosten, Erträge und Kapazitäten mit benannten Ressourcen. reward als alternative Form package mit resources,items,blueprint_ids,medal_ids,card_ids und optionalem Bild und Ton, exklusiv zum bisherigen config-Event. Objekt-ID für Pakete, episode_id für Missionen. base und progression je einmal mit Welt-ID.
- [ ] Alle Arten über get_schema, list_content, get_content, upsert_content, upsert_mission, apply_changes, validate_draft und get_draft_diff führen. Referenzen inklusive Medien und Beitragsrechten auflösen. Rollen für Icon, Gebäudesprite, Belohnungsbild und Feedbackton anhand T/ASSET_REQUIREMENTS.md in Import, Auftrag, Validierung und Hashliste abgleichen. Je Art minimales und verbundenes Beispiel mit Feldpfad und Abhilfe liefern.
- [ ] ContentReader.world projiziert erlaubte Felder nach economy, episode liefert Ziele und Paketverweise. Neue Nicht-Eventarten und Pakete aus event ausschließen. Preview und Release verwenden dieselbe Projektion. A/models/content.types.ts und getWorldConfig verstehen nur unterstützte Versionspaare. deploy.cmd schützt resources/v1/ und resources/v2/ beim Synchronisieren und überträgt beide Kataloge. CLI-Vorschau, lokale Ressourcen und Hosting abgleichen.

## Abnahmekriterien

- [ ] V1-Karten und v2-Pakete lassen sich eindeutig unterscheiden. Ein v1-Client lehnt das neue Manifest vor dem Spiel ab. Weltkanon und andere Autorenfelder gelangen nicht in Spieldaten.
- [ ] Ein MCP-Rundlauf erhält IDs, Medien, Version und Verweise. Ein fremdes Asset oder unbekannter Typ scheitert mit Feldpfad. Preview verändert keinen echten Spielstand.

## Report-Back
