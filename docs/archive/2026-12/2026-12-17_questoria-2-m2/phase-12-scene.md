# Phase 12 – Gebäudegenerator als Scene-Compiler-Probe

**Stand:** complete, lokal umgesetzt am 18.12.2026. Gesamtdeploy vor Phase 13, Serverprobe und Screenshot in Phase 14.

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

- [x] Schema `data/_authoring/schemas/v1/generators/building_modular_v1.json`: `floors` 1–6, `bays_x` 1–4, `bays_z` 1–3, `bay_width_m` 2–5, `floor_height_m` 2.5–4, `roof` `flat|gable`, `window_style` `none|square|arched`, `materials` `{wall, roof, trim}` als Asset-IDs (Rolle `texture`). Kind `generator_preset` (`id`, `generator_id`, `generator_version`, `params`) in `catalog.json` und `content.schema.json`.
- [x] `backend/src/Scene/Generators.php`: statischer Katalog (ID, Version, Schema-Pfad, Budgetformel `estimate(params)` → Dreiecke = Fassadenflächen × Fenster × Faktor, Grenze 50.000), `validate(params)` gegen das Schema.
- [x] Migration `037_scene_builds.sql`: `scene_builds (build_id CHAR(32) PK, job_id CHAR(32) NULL, user_id, world_id, draft_id, draft_revision, preset_id, generator_id, generator_version, input_hash CHAR(64), status ENUM('pending','ready','failed'), output_asset_id NULL, manifest LONGTEXT NULL, created_at, UNIQUE(world_id, input_hash))`.
- [x] Werkzeuge: `list_scene_generators(category?, cursor?)` und `get_generator_schema(generator_id, version)` (Scope `content:read`). `compile_scene(draft_id, revision, scene_id, quality_target, idempotency_key)` (Scope `assets:write`, `scene_id` = ID eines `generator_preset` im Entwurf; `quality_target` nur `preview` in M2): Parameter prüfen, Material-Assets müssen eigene `ready`-Texturen sein, `input_hash` = SHA-256 über Generator-ID, Version, kanonisches JSON der Parameter und Hashes der Material-Assets. Vorhandener `ready`-Build mit gleichem Hash → zurückgeben. Sonst Build plus Auftrag `scene_compile` (Phase 5) anlegen. `get_scene_build(build_id)` (Scope `content:read`): Status, Hashes, Manifest, `stale` (Entwurfsrevision ≠ Build-Revision).
- [x] `complete_job` für `scene_compile`: setzt `scene_builds.status = ready`, `output_asset_id` und `manifest` (vom Worker als `result` geliefert: Bounds, Dreiecke, Anker, Compiler-Version, Eingabe-Hash).
- [x] Worker `tools/worker/generators/building-modular.mjs` mit `@gltf-transform/core`: reine Funktion `build(params, textures) → Uint8Array`, keine Zufallswerte, Zahlen auf 4 Nachkommastellen gerundet, feste Reihenfolge von Knoten, Materialien und Accessoren. Knoten `collider` (Box, `extras.collider = true`, ohne Material), leere Knoten `anchor_door`, `anchor_roof_top`. Texturen aus den Material-Assets (Download über `get_asset` mit Vorschau). Aufruf in einem `worker_thread` mit 60-s-Abbruch. Danach Upload als Asset (Rolle `model`, `origin` = `generated:building_modular_v1@<version>`, `license` = `own`) und `complete_job`. Kopie unter `tools/worker/out/<build_id>.glb` (in `.gitignore`).
- [x] Byte-Gleichheit prüfen: denselben Build zweimal lokal erzeugen und SHA-256 vergleichen; weicht er ab, Ursache (Zeitstempel im Asset-Block, Reihenfolge) beheben, bevor die Phase abgeschlossen wird.
- [x] M0-Viewer: `tools/m0/scene/src/babylon/adapter.ts` liest den URL-Parameter `?building=<datei>` und lädt `public/generated/<datei>` statt `prefabs.house_a` als Platzierungs-Ghost. `tools/m0/scene/README.md` ergänzen. Der Viewer bleibt isoliert und wird nicht ins Spiel eingebaut.
- [x] Deploy backend. Proben aus den Akzeptanzkriterien, Screenshot der isometrischen Ansicht mit dem Gebäude. — 20.12.2026, siehe Report-Back.
- [x] Doku: `JSON_SCHEMA_REFERENCE.md` (`generator_preset`), `data/_authoring/README.md` (Generatoren), `tools/worker/README.md`. Phasenstand in README und `STATE.md`.

## Report-Back

Lokal mit MySQL 8.4.9 und Migrationen 001–037, PHP-Registry und zwei separaten Worker-Threads geprüft. Drei eigene Texturen über den Upload registriert, Preset gespeichert, kompiliert und GLB als Modell abgeliefert. Beide Läufe ergaben 64.388 Bytes, 678 Dreiecke und SHA-256 `33fd8da808d1d7afc8b48c19a58cdcf96f067de0aaf23a3ee702aca514342e93`. Neuer Aufrufschlüssel bei gleicher Eingabe ergab `cache_hit: true`, zweimal Build `b08f5c7720a1bf8b40236035a3592233` und genau einen Auftrag. Nach der Änderung auf Revision 2 blieb der Build auf Revision 1 mit `stale: true`.

Sechs Geschosse mit 4 × 3 Feldern und Bogenfenstern ergaben `BUDGET_EXCEEDED`, sieben Geschosse `invalid_definition`. Die Zahl der Aufträge blieb bei eins. Auch ein laufender Build wird wiederverwendet. Texturabruf mit falscher Auftrags-ID abgewiesen, erneute Freigabe mit `fail_job` und Fehlschlag nach Ablauf der dritten Leihe geprüft.

Babylon NullEngine hat Wand, Dach, Rahmen und Glas geladen und als Ghost geklont. Typechecks, Lint und beide Builds erfolgreich. Browserdarstellung, echter 60-Sekunden-Abbruch und Serverbetrieb bleiben für Phase 14. Bei großen Texturen den Speicherbedarf der Base64-Antwort beobachten.

**20.12.2026 · Serverprobe.** `tools/m2/probes/jobs.mjs`: Preset mit 999 Stockwerken vor dem Rechnen abgelehnt (Pfad `floors`), Preset angelegt, zweites `compile_scene` ohne zweiten Auftrag (Cache-Treffer), Gebäude über den Desktop-Worker `ready` mit `output_hash`, GLB-Hash gleich der lokalen Worker-Kopie. Im M0-Viewer erscheint das Gebäude als Ghost auf dem Bauplatz (2 Stockwerke, Satteldach, Rundbogenfenster); der Screenshot liegt außerhalb des Repos im Scratchpad der Station. `get_asset` liefert Bytes nur bei aktiver Auftragsleihe, deshalb der Hashvergleich lokal.
