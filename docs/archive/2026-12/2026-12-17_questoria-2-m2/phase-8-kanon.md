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

- [x] Schemas: `world_bible` (`premise`, `tone`, `art_direction`, `facts[{id, text}]`, `open_threads[{id, summary}]`, genau eines je Welt, ID = Welt-ID), `story_arc` (`id`, `title`, `summary`, `area_ids[]`, `mission_ids[]`), `story_fact` (`id`, `text`, `revealed_by_mission?`) in `catalog.json` und `content.schema.json` mit Referenzregeln und je einem Beispiel. `DefinitionSchema` und `DraftValidator` prüfen die Bezüge.
- [x] Spieler-API: `ContentService` liefert weiterhin nur Welt, Karten, Missionen und Events. Prüfen, dass keine Route Objekte anderer Kinds durchreicht (`event()` sucht über alle Objekte nach `event_id` – auf Kind `event` beschränken).
- [x] `get_world`: Abschnitt `story` mit `bible`, `arcs` und `graph` (`nodes` = Missionen, `edges` = Freischaltung aus den Bedingungen, die `DraftGraph` schon auswertet), nur für Owner (in Phase 9 zusätzlich für Mitwirkende mit Leserecht).
- [x] `get_draft_diff`: Feld `story_impact` mit `facts`, `arcs`, `graph_edges` jeweils `added`, `changed`, `removed`.
- [x] `deprecate_content(draft_id, expected_revision, kind, id, replacement_id?, idempotency_key)` (Scope `draft:write`): setzt im Entwurf `deprecated: {replacement_id}` am Objekt. Validierung: Verweise auf ersetzte Objekte sind Blocker mit Hinweis auf `replacement_id`. `world_objects` behält die ID, ein neues Objekt mit derselben ID wird abgelehnt.
- [x] Migration `033_contribution_policy.sql`: `worlds.contribution_policy` von `ENUM('disabled')` auf `LONGTEXT NULL CHECK (JSON_VALID(contribution_policy))` umstellen, bestehende Zeilen per `UPDATE` auf `{"enabled":false,"allowed_kinds":[]}` setzen (kein Standardwert in der Spalte, weil ältere MySQL-Fassungen ihn bei `TEXT` ablehnen; `NULL` liest der Code als „aus“). `set_contribution_policy(world_id, expected_policy_revision, enabled, allowed_kinds[])` (Scope `draft:write`, nur Owner, Kinds nur aus den implementierten Kinds, `policy_revision` erhöhen, `audit_log`). Antwort enthält `requires_owner_review: true`.
- [x] Deploy backend. Proben aus den Akzeptanzkriterien. (gesammelt in Phase 14, siehe README → Betrieb) — 20.12.2026, `tools/m2/probes/acceptance.mjs` Punkte 44–46.
- [x] Doku: `JSON_SCHEMA_REFERENCE.md` (neue Kinds), `LLM_WORLD_BUILDER_PROMPT.md` (Kanon zuerst anlegen), `data/_authoring/schemas/README.md`. Phasenstand in README und `STATE.md`.

## Report-Back

**Stand:** lokal umgesetzt, Lint grün, nicht deployt. Migration 033 vor dem Deploy sichern (`deploy.cmd backup`).

**Was gebaut ist**

- Drei neue Kinds in Katalog und Schema. `world_bible` ist wie `cards` ein Einzelstück je Welt (ID = Welt-ID), `story_arc` und `story_fact` bekommen wie Gebiete eine eigene ID und lassen `@`-Verweise in `area_ids`, `mission_ids` und `revealed_by_mission` zu. Bezüge prüft `StoryCanon::check` in `DraftGraph` (schnelle und volle Prüfung): unbekanntes Gebiet oder unbekannte Mission, doppelte ID in einer Liste, doppelte Fakt- oder Faden-ID im Kanon.
- `get_world` liefert dem Owner `story` mit `bible`, `arcs`, `facts` und `graph`. Die Kanten folgen der Freischaltung der Engine (`progress.rules.ts`): innerhalb einer Karte wartet jede Mission auf die vorherige in Knotenreihenfolge, die erste Mission einer Etappe auf die letzte der vorigen Etappe mit Missionen. Nicht-Owner bekommen den Abschnitt nicht mehr und auch keine `policy_revision` mehr (die stand vorher in der Antwort für jeden, der die Welt überblicken durfte).
- `get_draft_diff` hat `story_impact` (`facts` mit Quelle `story_fact` oder `world_bible`, `arcs`, `graph_edges`; `graph_edges.changed` ist immer leer, eine Kante hat keine Eigenschaften).
- `deprecate_content`: Marker `deprecated: {replacement_id}` steckt in der Definition des Objekts (`replacement_id` darf `null` sein), per `JSON_SET` geschrieben. Die Typschemata bleiben geschlossen; `DraftValidator` prüft die Form des Markers und entfernt ihn vor der Schemaprüfung, `upsert_content` lehnt ihn ab. Ein Upsert auf ein abgelöstes Objekt behält den Marker. Der Ersatz muss dieselbe Art haben, existieren und selbst nicht abgelöst sein, sonst `invalid_replacement`. Nicht ablösbar: `world`, `galaxy_entry`, `arc_overview`, `cards`, `world_bible`.
- Ablösung in der Prüfung: Ein nicht abgelöstes Objekt, das auf ein abgelöstes verweist (Mission, Gebiet, Event, Bogen, Fakt, Erfolg), blockiert mit `deprecated_reference` und dem Hinweis auf `replacement_id`. Abgelöste Missionen und Gebiete brauchen keine Erreichbarkeit mehr. Die Startkarten im Weltobjekt zählen für diese Prüfung nicht (`create_world` ist einmalig, ihre Verweise lassen sich dort nicht ändern); ihre Verweise auf Missionen werden über die ersetzenden Gebiete umgestellt.
- ID-Reservierung: Es gibt keine Löschoperation, `world_objects` behält jede ID, und eine Neuanlage mit selbst gewählter ID wird mit `not_found` abgelehnt, weil Neuanlagen nur ohne ID oder über `local_id` laufen. Einen eigenen Schutz braucht es dafür nicht.
- `Drafts` hat jetzt einen gemeinsamen Rahmen `revise` (Sperre, Idempotenz, Revisionsprüfung, Antwort), auf dem `apply` und `deprecate` laufen. Die Prüfsumme der Wiederholung ist unverändert, bereits gespeicherte Antworten bleiben gültig.
- Migration 033, `ContributionPolicy`: `set_contribution_policy` verlangt `draft:write`, Besitz, passende `expected_policy_revision` (derselbe Zähler wie bei der Sichtbarkeit), erlaubt nur Arten aus dem Schemakatalog ohne Doppelte, lehnt „an“ ohne Arten ab (`no_allowed_kinds`), schreibt `audit_log` und antwortet mit `requires_owner_review: true`. Dieser Wert ist kein Eingabefeld.
- Spieler-API: `ContentReader::event()` überspringt alle Nicht-Event-Arten, Mission und Event werden ohne Ablösemarker ausgeliefert. Welt-, Episoden- und Event-Route greifen auf Kanon, Bögen und Fakten nie zu.

**Belege (lokal)**

- `php-cs-fixer` ohne Befund, PHP-Syntax aller berührten Dateien ok.
- Prüfskript ohne Datenbank (Schema der drei Beispiele, Capabilities, Bezüge, Ablösemarker, Graph, Diff, Batch-Auflösung von `@`-Verweisen): alle Prüfungen grün.
- Prüfskript gegen eine Wegwerf-MySQL 8.4 auf Port 3399, nicht gegen `backend/.env`: alle 33 Migrationen laufen, Entwurf mit Kanon, Graph, Diff, Ablösen (Idempotenz, `key_reused`, Revisionskonflikt, fremder Account), Verweisblocker mit Hinweis, Upsert behält Marker, Richtlinie (Konflikt, ungültige Arten, Scope, Audit, `NULL` als „aus“, CHECK weist Text ab), Spieler-Pfad. Migration 033 zusätzlich gegen vorhandene Zeilen (`disabled` → JSON) geprüft. Eine Prüfung schlug an, weil MySQL die Schlüsselreihenfolge im gespeicherten JSON ändert; der Inhalt der wiederholten Antwort ist gleich.

**Bewusste Entscheidungen**

- `allowed_kinds` nimmt jede Art des Schemakatalogs, auch `world` oder `world_bible`. Welche Arten ein Beitrag wirklich ändern darf, setzt Phase 9 bei der Prüfung durch; hier ist es nur die Liste des Owners.
- Auf dem Server nicht erprobt: MariaDB (Strato) mit `JSON_SET`/`JSON_OBJECT` und `CHECK (JSON_VALID(...))` aus Migration 033. Die frühere Migration 032 nutzt dieselbe CHECK-Form.

**Offen für Phase 14 (Proben auf questoria.info)**

- Alle fünf Akzeptanzkriterien mit echten Medien: Kanon per MCP anlegen, `get_world` als Owner und als Fremder (ohne `story`), `get_draft_diff`, `deprecate_content` samt Blocker, `set_contribution_policy`. Probe der Spieler-Routen mit einer Welt, die einen Kanon enthält.
- Migration 033 läuft beim ersten API-Aufruf nach dem Deploy; Sicherung vorher.

**20.12.2026 · Serverprobe.** `tools/m2/probes/acceptance.mjs`: Kanon anlegen, `story` nur für den Owner sichtbar (44), `deprecate_content` mit Verweisblocker (45), Beitragsrichtlinie setzen (46). MariaDB hat `JSON_SET`/`JSON_OBJECT` in `Drafts::deprecate` ohne Fehler ausgeführt.
