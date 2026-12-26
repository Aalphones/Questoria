# 3 · Szenen-Fixture, Assets und Licht-Bake

## Kontext

- [README](README.md): Abschnitte „Von mir gesetzt“, „Kontrakt zwischen den Phasen“ (Ordnerbaum und `meta.json`), „Gemeinsame Messregeln“.
- [Masterplan](../../../planning/QUESTORIA_2_MASTERPLAN.md) § 7.2 (Qualitätsziel), § 7.3 (Koordinaten Y oben, Meter), § 7.5 (Lightmap, Farbräume), § 7.6 (Assetrollen), § 7.9 (Budgets).
- Skill `krea2-bilder` und `data/_authoring/image-prompts/GENERATING.md` für das Konzeptbild.
- Vault-Fehlerklassen: `~/.claude/knowledge/werkzeuge/npm.md` (Abschnitt „Fehlerklassen“: Abklingzeit-Regel, „node_modules ist da“), `~/.claude/knowledge/topics/windows.md` (Python nie per Heredoc mit Backslash-Pfaden, Skripte als Datei schreiben).

## Abnahme

- `tools/m0/scene/public/fixture/` enthält `fixture.glb`, `lightmap.png` und `meta.json`, erzeugt durch einen einzigen Aufruf von `build_fixture.py`; ein zweiter Aufruf mit unverändertem `scene.json` erzeugt dieselben Spielmetadaten (`meta.json` byte-gleich).
- `npm run check:fixture` meldet für jedes Mesh aus `meta.static_mesh_names` ein `TEXCOORD_1`, die vier Clips aus `meta.character.clips` existieren in `robot.glb`, und die Summe aller Dateien unter `public/` liegt bei höchstens 20 MiB.
- Die Szene erfüllt Masterplan § 9 M0: begrenzter Stadtblock, drei begehbare Höhen (0 m, 4 m, 8 m), wiederverwendete Gebäudetypen, PBR-Materialien, Wasser, leuchtende Lampen und Kugeln, ein bewegter Aufzug, zwölf Sammelkugeln, ein Ziel; insgesamt mindestens 30 platzierte Objekte.
- Jeder Pflichtsprung ist mit Sprunghöhe 1,8 m erreichbar: keine Stufe höher als 1,2 m, keine Lücke breiter als 2,5 m.
- `assets/LICENSES.md` nennt für jede Datei Quelle (URL), Autor, Lizenz (CC0) und Abrufdatum.
- `concept/ziel.webp` existiert, oder FINDINGS.md hält fest, dass Comfy nicht erreichbar war.

## Arbeitsschritte

- [x] **Blender bereitstellen:** aktuelle LTS als ZIP von `https://www.blender.org/download/lts/` nach `C:\Users\sasch\develop\.tools\blender\` entpacken; Version in `tools/m0/scene/README.md` notieren. Nicht ins Repo.
- [x] **Paket anlegen:** `tools/m0/scene/package.json` (privat, `type: module`) mit `vite`, `typescript`, `@babylonjs/core`, `@babylonjs/loaders`, `three`, `@types/three`, `@gltf-transform/core`, `@gltf-transform/extensions`; Skripte `dev` (`vite --host --port 5180 --strictPort`), `build`, `preview` (`vite preview --host --port 5180 --strictPort`), `check:fixture` (`node scripts/check-fixture.mjs`), `build:fixture` (ruft Blender headless: `C:/Users/sasch/develop/.tools/blender/blender.exe --background --python fixture/build_fixture.py`). `node_modules` und `dist` in `tools/m0/scene/.gitignore`.
- [x] **CC0-Assets holen** nach `public/assets/` und in `assets/LICENSES.md` eintragen:
  - Figur: `RobotExpressive.glb` aus `https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf/RobotExpressive` als `robot.glb`; die README im selben Ordner lesen und die dort genannte Lizenz übernehmen. Ist sie nicht CC0, stoppen und FINDINGS.md-Eintrag schreiben.
  - Texturen von ambientCG in 1K-JPG (Color, NormalGL, Roughness, bei Metall Metalness): Pflaster für den Platz, Putz oder Sandstein für Fassaden, Dachziegel, Holz für Kisten, gebürstetes Metall für Lampen und Aufzug. Ablage unter `fixture/textures/<asset-id>/` (Eingang für Blender, wird ins GLB eingebettet, nicht unter `public/`).
  - HDRI von Poly Haven, 1k `.hdr`, Abendstimmung im Freien, als `public/assets/sky.hdr`.
  - Töne von Kenney (CC0) als OGG: `collect.ogg`, `jump.ogg`, `land.ogg`, `finish.ogg` unter `public/assets/audio/`.
- [x] **`fixture/scene.json` schreiben** — Szene „Kanalhof“, 36 × 36 m, Ursprung in der Platzmitte:
  - Platz auf 0 m mit Pflaster; ein Kanal 4 m breit entlang der x-Achse, Wasseroberfläche bei −0,5 m, Kanalboden bei −1,5 m; zwei begehbare Brücken.
  - Vier Gebäudetypen, mehrfach platziert (zusammen 10 Instanzen): `house_a` 8 × 6 m, Flachdach begehbar auf 4 m; `house_b` 6 × 6 m, Flachdach begehbar auf 8 m; `tower` 4 × 4 × 12 m, nicht begehbar; `arcade` 10 × 3 × 3 m mit leuchtenden Schildern.
  - Weg nach oben: Treppe aus Blöcken (0,5 m Stufen) vom Platz auf ein `house_a`-Dach (4 m); Kisten 1,0–1,2 m auf diesem Dach; Aufzug 3 × 3 m pendelt alle 8 s zwischen 4 m und 8 m und erreicht das `house_b`-Dach; Ziel-Leuchtfeuer auf diesem Dach.
  - 8 Laternen mit leuchtendem Kopf, 8 Kisten, 4 einfache Bäume (Stamm plus Kugelkrone), damit mindestens 30 Objekte stehen.
  - 12 Sammelkugeln (leuchtend): 4 am Boden, 2 auf den Brücken, 4 auf 4 m, 2 nur mit einem Kistensprung erreichbar; `required_collectibles: 8`.
  - Checkpoints: Platz, Dach 4 m. `kill_y: -1.0` (Sturz in den Kanal setzt zum letzten Checkpoint zurück).
  - Iso-Raster: 12 × 12 Zellen à 3 m über den ganzen Hof; belegte Zellen ergeben sich aus den Grundflächen der Gebäude, des Kanals und der Treppe.
  - Pflichtroute `route`: geordnete Wegpunkte `{"position": [x, y, z], "jump": true|false, "wait_for_lift": true|false}` vom Start über mindestens 8 Kugeln bis ins Ziel. Sie dient dem Erreichbarkeitscheck und in Phase 4 dem Autopiloten; `build_fixture.py` übernimmt sie unverändert nach `meta.json`.
- [x] **`fixture/build_fixture.py`** (als Datei schreiben, nicht per Heredoc), läuft in Blender headless:
  1. Leere Szene; Geometrie aus `scene.json` als Quader und Ebenen erzeugen; UV0 per Würfelprojektion mit einer Texturwiederholung je 2 m.
  2. Je Material ein Principled-BSDF mit den ambientCG-Texturen; Lampenköpfe, Schilder und Kugeln mit Emission; Wasser als glattes, leicht metallisches Material mit Normal-Map.
  3. Statische Objekte je Material zu einem Mesh zusammenführen (Name = Materialname) und in `static_mesh_names` aufnehmen; Aufzug, Kugeln und ein ausgeblendetes Vorlagenobjekt `prefab_house_a` bleiben eigene Objekte.
  4. UV1 `Lightmap` per Lightmap Pack für alle statischen Meshes in einem gemeinsamen Atlas.
  5. Licht: Welt-HDRI `sky.hdr` plus Sonne aus `meta.sun`. Cycles-Bake Typ `DIFFUSE`, nur indirekt (`use_pass_direct = False`, `use_pass_indirect = True`, `use_pass_color = False`), 2048 × 2048, Rand 4 px, mindestens 256 Samples; als lineares 8-Bit-PNG nach `public/fixture/lightmap.png`.
  6. glTF-Export nach `public/fixture/fixture.glb` (eingebettete Texturen, alle UV-Sets, nur sichtbare Objekte plus `prefab_house_a`).
  7. `public/fixture/meta.json` nach dem README-Format schreiben; Kollisionsquader direkt aus den Maßen in `scene.json`, nicht aus den Meshes. Zusätzlich die Felder `lightmap: {"file": "fixture/lightmap.png", "uv_set": 1, "color_space": "linear"}`, `prefabs: {"house_a": "prefab_house_a"}` und unter `iso` statt `objects` die Felder `blocked_cells` und `ghost: {"prefab": "house_a", "footprint_cells": [3, 2]}`.
- [x] **`scripts/check-fixture.mjs`** mit `@gltf-transform/core`: prüft `TEXCOORD_1` je statischem Mesh, die Clipnamen in `robot.glb` (fehlt ein Name aus `meta.character.clips`, gibt das Skript die vorhandenen Clipnamen aus und endet mit Fehlercode), die Höhe der Figur (Bounding Box) gegen `height_m` (gibt den nötigen Skalierungsfaktor aus und schreibt ihn als `character.scale` in `meta.json`), die Erreichbarkeitsregeln (Stufen ≤ 1,2 m, Lücken ≤ 2,5 m entlang der Pflichtroute aus `scene.json`) und die 20-MiB-Grenze unter `public/`.
- [x] **Konzeptbild:** mit Skill `krea2-bilder`, 1920 × 1080, Motiv „Kanalhof“ aus erhöhter Third-Person-Perspektive, Stilsatz wörtlich: „Stylized semi-realistic PBR game environment at golden hour, warm cream stone facades with terracotta roofs, teal canal water, glowing street lamps and floating energy orbs, soft atmospheric fog, clean readable shapes.“ Ablage `concept/ziel.webp`, Prompt in `concept/README.md`.
- [x] `tools/m0/scene/README.md`: Zweck, Blender-Version, `npm install`, `npm run build:fixture`, `npm run check:fixture`. Zeile in `docs/code-map.md` für `tools/m0/scene/` ergänzen.
- [x] Prüfweg und Befunde unten im Report-Back, Folgeaufgaben in FINDINGS.md. Commit direkt auf `master`: `feat(m0): Szenen-Fixture mit Licht-Bake`.

## Report-Back

Erledigt am 15.12.2026.

**Ergebnis:** Kanalhof 36 × 36 m mit 40 platzierten Objekten (30 Prefab-Instanzen, 10 Bauteile), drei Ebenen (0, 4, 8 m), Kanal mit Wasser, zwei Brücken, Treppe, Lift, 12 Kugeln, Leuchtfeuer. `public/` wiegt 15,5 MiB (GLB 8,6, Lightmap 5,0, HDRI 1,4, Figur 0,4, Töne 0,04).

**Prüfweg:**

- Blender 5.2.5 LTS (ZIP, Prüfsumme gegen `download.blender.org` verglichen) unter `C:\Users\sasch\develop\.tools\blender\`. Die LTS-Seite von blender.org war für Skripte gesperrt; LTS-Stand aus den Veröffentlichungsdaten auf `download.blender.org` abgeleitet (5.2.4 und 5.2.5 erschienen nach 5.3.0).
- `npm run build:fixture` zweimal mit 256 Samples (je rund 35 s, OPTIX auf RTX 3060): `meta.json` byte-gleich, `lightmap.png` rauscht leicht unterschiedlich. Ein dritter Lauf mit `--skip-bake` über npm lieferte ebenfalls dieselbe `meta.json`.
- `npm run check:fixture`: Exit 0 — `TEXCOORD_1` in allen 10 statischen Meshes, Lift, Prefab und Kugeln im GLB, Clips `Idle`, `Running`, `Jump` vorhanden, Route mit 22 Wegpunkten erreichbar und sammelt 8 Kugeln, alle 12 Kugeln erreichbar (die zwei Kistenkugeln nur von den Kisten aus), 15,50 von 20 MiB.
- Lightmap als verkleinerte Vorschau angesehen: Hausgrundrisse dunkel, warme Flecken unter den Laternen, Himmelstönung in offenen Flächen.
- Konzeptbild angesehen: Kanal, zwei Brücken, Treppe, Turm, Leuchtfeuer, Kugel und Figur im Stilsatz.

**Abweichungen vom Plan:**

- `check-fixture.mjs` schreibt einen abweichenden Maßstab der Figur in `scene.json`, nicht in `meta.json`, und verlangt einen neuen Bau; sonst wäre `meta.json` nicht mehr aus `scene.json` ableitbar. Der Maßstab steht jetzt auf 0,37.
- Texturwiederholung je Material (`tile_m`) statt pauschal 2 m: Pflaster und Sandstein haben 2:1-Texturen und wiederholen sich je 4 × 2 m bzw. 3 × 1,5 m.
- `meta.json` hat zusätzlich `scene_id` und `lightmap.intensity` (Kontrakt in der README nachgezogen).
- `prefab_house_a` ist nicht ausgeblendet exportiert (glTF kennt kein „ausgeblendet“), sondern steht auf y = −100; der Adapter blendet es aus.
- Fassadentextur Sandstein ist `Bricks084` (warmer Naturstein); `PaintedPlaster017` war grau und passte nicht zum Stilsatz.
- Der Text des Konzeptbilds muss in den zweiten Textknoten des Krea2-Ablaufs; der Skill `krea2-bilder` nennt das jetzt.
