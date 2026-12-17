# Phase 8 – Weltkanon und Beitragsrichtlinie

## Kontext

[Kontrakt](README.md) · Masterplan § 1.5 (zusammenhängende Geschichte je Welt), § 4.3 Abschnitt „Story-Kanon und Beitragskontext“, § 4.2 (IDs nie löschen oder neu verwenden), § 5.2 (`deprecate_content`, `set_contribution_policy`) · `data/_authoring/schemas/v1/catalog.json`, `content.schema.json`, `data/_authoring/schemas/README.md`, `data/_authoring/JSON_SCHEMA_REFERENCE.md`, `backend/src/Authoring/DefinitionSchema.php`, `DraftValidator.php`, `DraftGraph.php`, `DraftReader.php`, `backend/src/Mcp/ContentSchemaCatalog.php`, `AuthorTools.php` (`get_world`, `get_draft_diff`), `backend/src/Migrations/sql/014_worlds.sql`. M1 FINDINGS (Schemakatalog als Backend-Ressource).

## Akzeptanzkriterien

- Ein Agent legt `world_bible`, `story_arc` und `story_fact` per `upsert_content` an. `get_capabilities` und `get_schema` nennen die drei Kinds mit Beispiel. Ungültige Bezüge (Arc auf unbekannte Mission) blockieren die Vollprüfung.
- `get_world` liefert dem Owner Kanon, Story-Bögen und den Missionsgraphen (Kanten aus den Freischaltbedingungen). Die Spieler-API liefert keinen dieser Inhalte aus (Probe: Welt-, Episoden- und Event-Route enthalten sie nicht).
- `get_draft_diff` nennt Story-Auswirkungen: neue und geänderte Fakten, Bögen und Kanten im Missionsgraphen.
- `deprecate_content` markiert ein Objekt als ersetzt. Neue Verweise auf ein ersetztes Objekt blockieren die Vollprüfung. Die ID bleibt reserviert und lässt sich nicht neu anlegen.
- `set_contribution_policy` schaltet Beiträge an oder aus und legt erlaubte Kinds fest. `requires_owner_review` ist immer `true` und nicht setzbar.

## Umsetzung

- [ ] Schemas: `world_bible` (`premise`, `tone`, `art_direction`, `facts[{id, text}]`, `open_threads[{id, summary}]`, genau eines je Welt, ID = Welt-ID), `story_arc` (`id`, `title`, `summary`, `area_ids[]`, `mission_ids[]`), `story_fact` (`id`, `text`, `revealed_by_mission?`) in `catalog.json` und `content.schema.json` mit Referenzregeln und je einem Beispiel. `DefinitionSchema` und `DraftValidator` prüfen die Bezüge.
- [ ] Spieler-API: `ContentService` liefert weiterhin nur Welt, Karten, Missionen und Events. Prüfen, dass keine Route Objekte anderer Kinds durchreicht (`event()` sucht über alle Objekte nach `event_id` – auf Kind `event` beschränken).
- [ ] `get_world`: Abschnitt `story` mit `bible`, `arcs` und `graph` (`nodes` = Missionen, `edges` = Freischaltung aus den Bedingungen, die `DraftGraph` schon auswertet), nur für Owner (in Phase 9 zusätzlich für Mitwirkende mit Leserecht).
- [ ] `get_draft_diff`: Feld `story_impact` mit `facts`, `arcs`, `graph_edges` jeweils `added`, `changed`, `removed`.
- [ ] `deprecate_content(draft_id, expected_revision, kind, id, replacement_id?, idempotency_key)` (Scope `draft:write`): setzt im Entwurf `deprecated: {replacement_id}` am Objekt. Validierung: Verweise auf ersetzte Objekte sind Blocker mit Hinweis auf `replacement_id`. `world_objects` behält die ID, ein neues Objekt mit derselben ID wird abgelehnt.
- [ ] Migration `033_contribution_policy.sql`: `worlds.contribution_policy` von `ENUM('disabled')` auf `LONGTEXT NULL CHECK (JSON_VALID(contribution_policy))` umstellen, bestehende Zeilen per `UPDATE` auf `{"enabled":false,"allowed_kinds":[]}` setzen (kein Standardwert in der Spalte, weil ältere MySQL-Fassungen ihn bei `TEXT` ablehnen; `NULL` liest der Code als „aus“). `set_contribution_policy(world_id, expected_policy_revision, enabled, allowed_kinds[])` (Scope `draft:write`, nur Owner, Kinds nur aus den implementierten Kinds, `policy_revision` erhöhen, `audit_log`). Antwort enthält `requires_owner_review: true`.
- [ ] Deploy backend. Proben aus den Akzeptanzkriterien.
- [ ] Doku: `JSON_SCHEMA_REFERENCE.md` (neue Kinds), `LLM_WORLD_BUILDER_PROMPT.md` (Kanon zuerst anlegen), `data/_authoring/schemas/README.md`. Phasenstand in README und `STATE.md`.

## Report-Back
