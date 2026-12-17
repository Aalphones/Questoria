# Phase 12 – Gebäudegenerator als Scene-Compiler-Probe

## Kontext

[Kontrakt](README.md) · ADR-032, ADR-033 · Masterplan § 7.3 und § 7.4 (Scene Compiler: Agenten liefern Rezepte, die Plattform liefert Geometrie), § 4.4 (Generatoren in Discovery), § 5.5 („Prozedurale 3D-Assets“), M2-Arbeitspaket „Minimaler Scene-Compiler-Proof“ · Phase 5 (`jobs`, Worker `tools/worker/`), Phase 4 (`AssetValidator` für GLB, Upload) · M0-Viewer: `tools/m0/scene/README.md` (Befehle, Prüfregeln, `prefabs.house_a` als Platzierungs-Ghost in der isometrischen Ansicht), `tools/m0/scene/src/babylon/adapter.ts`, `src/core/iso.ts`, `package.json` (nutzt schon `@gltf-transform/core` 4.5).

Neue Generatoren entstehen nur als geprüfter Plattformcode, nie aus MCP-Eingaben. MCP liefert nur Parameter und Material-Assets.

## Akzeptanzkriterien

- `list_scene_generators` nennt `building_modular_v1` mit Version, Parametergrenzen und Budget. `get_generator_schema` liefert Schema und Beispiel.
- Ein Agent legt ein `generator_preset` mit eigenen Material-Assets (Wand, Dach, Fensterrahmen) an und ruft `compile_scene` auf. Der Worker erzeugt ein GLB mit Kollisionsbox und Ankerpunkten `door` und `roof_top`, lädt es als Asset hoch, `get_scene_build` liefert Eingabe- und Ausgabe-Hash, Bounds, Dreiecke und Anker.
- Ein zweiter `compile_scene` mit gleichen Eingaben liefert sofort denselben Build (Cache-Treffer, kein neuer Auftrag). Zweimaliges Erzeugen mit denselben Eingaben ergibt byte-gleiche GLBs.
- Parameter außerhalb der Grenzen oder ein geschätztes Budget über 50.000 Dreiecke werden von PHP vor dem Anlegen eines Auftrags mit `BUDGET_EXCEEDED` bzw. Prüfbefund abgelehnt. Eine Erzeugung über 60 s bricht der Worker ab und meldet `fail_job`.
- Ändert sich der Entwurf, verweist `get_scene_build` auf die alte Revision und meldet `stale: true`.
- Das erzeugte GLB lädt im M0-Viewer als Platzierungs-Ghost der isometrischen Ansicht. Keine Mission erklärt das Gebäude als spielbar.

## Umsetzung

- [ ] Schema `data/_authoring/schemas/v1/generators/building_modular_v1.json`: `floors` 1–6, `bays_x` 1–4, `bays_z` 1–3, `bay_width_m` 2–5, `floor_height_m` 2.5–4, `roof` `flat|gable`, `window_style` `none|square|arched`, `materials` `{wall, roof, trim}` als Asset-IDs (Rolle `texture`). Kind `generator_preset` (`id`, `generator_id`, `generator_version`, `params`) in `catalog.json` und `content.schema.json`.
- [ ] `backend/src/Scene/Generators.php`: statischer Katalog (ID, Version, Schema-Pfad, Budgetformel `estimate(params)` → Dreiecke = Fassadenflächen × Fenster × Faktor, Grenze 50.000), `validate(params)` gegen das Schema.
- [ ] Migration `037_scene_builds.sql`: `scene_builds (build_id CHAR(32) PK, job_id CHAR(32) NULL, user_id, world_id, draft_id, draft_revision, preset_id, generator_id, generator_version, input_hash CHAR(64), status ENUM('pending','ready','failed'), output_asset_id NULL, manifest LONGTEXT NULL, created_at, UNIQUE(world_id, input_hash))`.
- [ ] Werkzeuge: `list_scene_generators(category?, cursor?)` und `get_generator_schema(generator_id, version)` (Scope `content:read`). `compile_scene(draft_id, revision, scene_id, quality_target, idempotency_key)` (Scope `assets:write`, `scene_id` = ID eines `generator_preset` im Entwurf; `quality_target` nur `preview` in M2): Parameter prüfen, Material-Assets müssen eigene `ready`-Texturen sein, `input_hash` = SHA-256 über Generator-ID, Version, kanonisches JSON der Parameter und Hashes der Material-Assets. Vorhandener `ready`-Build mit gleichem Hash → zurückgeben. Sonst Build plus Auftrag `scene_compile` (Phase 5) anlegen. `get_scene_build(build_id)` (Scope `content:read`): Status, Hashes, Manifest, `stale` (Entwurfsrevision ≠ Build-Revision).
- [ ] `complete_job` für `scene_compile`: setzt `scene_builds.status = ready`, `output_asset_id` und `manifest` (vom Worker als `result` geliefert: Bounds, Dreiecke, Anker, Compiler-Version, Eingabe-Hash).
- [ ] Worker `tools/worker/generators/building-modular.mjs` mit `@gltf-transform/core`: reine Funktion `build(params, textures) → Uint8Array`, keine Zufallswerte, Zahlen auf 4 Nachkommastellen gerundet, feste Reihenfolge von Knoten, Materialien und Accessoren. Knoten `collider` (Box, `extras.collider = true`, ohne Material), leere Knoten `anchor_door`, `anchor_roof_top`. Texturen aus den Material-Assets (Download über `get_asset` mit Vorschau). Aufruf in einem `worker_thread` mit 60-s-Abbruch. Danach Upload als Asset (Rolle `model`, `origin` = `generated:building_modular_v1@<version>`, `license` = `own`) und `complete_job`. Kopie unter `tools/worker/out/<build_id>.glb` (in `.gitignore`).
- [ ] Byte-Gleichheit prüfen: denselben Build zweimal lokal erzeugen und SHA-256 vergleichen; weicht er ab, Ursache (Zeitstempel im Asset-Block, Reihenfolge) beheben, bevor die Phase abgeschlossen wird.
- [ ] M0-Viewer: `tools/m0/scene/src/babylon/adapter.ts` liest den URL-Parameter `?building=<datei>` und lädt `public/generated/<datei>` statt `prefabs.house_a` als Platzierungs-Ghost. `tools/m0/scene/README.md` ergänzen. Der Viewer bleibt isoliert und wird nicht ins Spiel eingebaut.
- [ ] Deploy backend. Proben aus den Akzeptanzkriterien, Screenshot der isometrischen Ansicht mit dem Gebäude.
- [ ] Doku: `JSON_SCHEMA_REFERENCE.md` (`generator_preset`), `data/_authoring/README.md` (Generatoren), `tools/worker/README.md`. Phasenstand in README und `STATE.md`.

## Report-Back
