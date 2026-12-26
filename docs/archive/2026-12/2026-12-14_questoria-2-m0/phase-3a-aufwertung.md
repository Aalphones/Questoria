# 3a · Fixture aufwerten: Form, Licht, Stimmung

Eingeschoben am 15.12.2026 nach einer Sichtprüfung des Phase-3-Fixtures: graue Quader, flaches Licht, weiß überstrahlte Leuchten, ein Bodenfoto als Himmel. Entscheidungen von Sascha: Lightmap backt alles außer der direkten Sonne (Weg a), Häuser aus dem CC0-Bausatz „Quaternius Medieval Village MegaKit“ auf die bestehenden Kollider, Last an der Masterplan-Grenze (200.000–300.000 Dreiecke, höchstens 150 Draw Calls im Spielblick). Spielmechanik, Route und Kollider bleiben, wie Phase 3 sie gebaut hat.

## Kontext

- [README](README.md): „Von mir gesetzt“, „Kontrakt zwischen den Phasen“ (Baum, `meta.json`, Feldbedeutungen), „Gemeinsame Messregeln“ (20 MiB).
- [Phase 3](phase-3-szene.md), Abschnitt „Report-Back“: Stand und Prüfweg des Bestands.
- Bestand: `tools/m0/scene/fixture/build_fixture.py` (Funktionen `MeshBuilder`, `build_static` 274, `build_dynamic` 302, `pack_lightmap_uvs` 334, `setup_lighting` 348, `write_png_rgb8` 390, `bake_lightmap` 407, `export_glb` 455, `build_meta` 514, `main` 560), `fixture/scene.json`, `scripts/check-fixture.mjs`, `package.json`, `assets/LICENSES.md`, `tools/m0/scene/README.md`, `concept/ziel.webp`.
- [Masterplan](../../../planning/QUESTORIA_2_MASTERPLAN.md) § 7.5 (Lightmap, Farbräume), § 7.9 (Budgets).
- Bausatz: `C:\Users\sasch\Downloads\Medieval Village MegaKit[Standard].zip` (Ausweichquelle https://quaternius.itch.io/medieval-village-megakit). Im Zip liegen unter `Medieval Village MegaKit[Standard]/glTF/` je Teil `<Name>.gltf` + `<Name>.bin` und die Texturen `T_*.png` (bis 4 MB je Datei), dazu `License_Standard.txt`.
- Vault-Fehlerklassen: `~/.claude/knowledge/werkzeuge/npm.md` (Abklingzeit-Regel beim Installieren neuer Pakete, „node_modules ist da“), `~/.claude/knowledge/sprachen/python.md` („`python -I` bricht eigene Hilfsskripte“ — Blender-Skripte ohne `-I`), `~/.claude/knowledge/topics/windows.md` (Python nie per Heredoc, Pfade mit `[` in PowerShell nur mit `-LiteralPath`).

## Abnahme

- `npm run build:fixture` erzeugt in einem Aufruf `public/fixture/fixture.glb` (mit `EXT_meshopt_compression`), `public/fixture/lightmap.png`, `public/fixture/meta.json` und `public/assets/sky.hdr`; ein zweiter Aufruf mit unverändertem `scene.json` ergibt eine byte-gleiche `meta.json`.
- `npm run check:fixture` endet mit Exit 0 und prüft zusätzlich zum Bestand: statische Dreiecke zwischen 200.000 und 300.000, höchstens 110 statische Primitive, jedes `POSITION`-Attribut als FLOAT (Komponententyp 5126), jedes Material aus `meta.environment.reflective_materials` im GLB vorhanden, `EXT_meshopt_compression` in `extensionsUsed`, Summe unter `public/` höchstens 20 MiB.
- Alle Kollider-IDs aus der `meta.json` von Commit `8f9ccf9` stehen mit identischem `min`/`max` in der neuen `meta.json`; `route`, `collectibles`, `finish`, `checkpoints`, `moving_platform` und `iso.blocked_cells` sind unverändert. Neu dazu kommen nur `wagon_1` und `wagon_2`.
- Gebäude bestehen aus Bausatzteilen: Wände mit Fenstern, Ecken, Bänder zwischen Geschossen; `house_a_2`, `house_a_3` und `house_b_2` tragen Ziegel-Satteldächer mit Giebeln und Schornstein, die Türme spitze Turmdächer, die Arkaden Holzdächer. `house_a_1` und `house_b_1` behalten begehbare Flachdächer auf genau 4 m und 8 m.
- Licht: Sonne mit 25° Höhe und warmer Farbe, Himmel aus Blenders Sky-Modell als `sky.hdr` (Zenit oben, Sonnenseite hell), Lightmap mit Himmel, Leuchten und Rückstrahlung in sRGB, Nebel- und Bloomwerte in `meta.atmosphere`.
- `concept/vergleich-3a.webp` (Spielblick) und `concept/vergleich-3a-iso.webp` (Iso-Blick) existieren; das Report-Back nennt den Abgleich gegen `concept/ziel.webp` in drei bis fünf Punkten.
- `assets/LICENSES.md` nennt den Bausatz (Quaternius, CC0, URL, Abrufdatum 15.12.2026); die Einträge für Poly-Haven-HDRI und `RoofingTiles013A` sind entfernt, beide Dateien gelöscht.

## Kontrakt-Änderungen (gelten ab dieser Phase, README ist nachgezogen)

- `meta.sun`: `{"direction": [-0.58, -0.4226, -0.6957], "intensity": 3, "color": [1.0, 0.78, 0.55]}`.
- `meta.lightmap.color_space`: `"srgb"`. Gespeichert ist `srgb(min(1, Licht / intensity))` in 8 Bit; Licht = Albedo-freier Diffuswert aus Blender (Ausstrahlung = Albedo × Licht).
- `meta.environment`: `{"file": "assets/sky.hdr", "intensity": 1.0, "baked_static_intensity": 0.0, "reflective_materials": ["water", "metal", "kit_glass", "MI_MetalOrnaments"]}`.
- `meta.atmosphere`: `{"fog_density": 0.012, "horizon_color": [r, g, b], "bloom": {"threshold": 0.9, "strength": 0.35, "radius": 0.4}}`; `horizon_color` linear.
- `static_mesh_names`: Namen der Form `<material>__<spalte>_<zeile>` (z. B. `MI_Plaster__1_0`).
- `sky.hdr`: Equirect 1024 × 512, Radiance-HDR, three-Konvention: Spalte u zeigt in glTF-Richtung (cos(2π(u−0,5)), ·, sin(2π(u−0,5))), oberste Zeile = Zenit.

## Arbeitsschritte

### A · Bausatz übernehmen

- [x] Zip in einen neuen, leeren Ordner im Scratchpad der Session entpacken (Download ist nicht vertrauenswürdig; kein Skript aus dem Ordner ausführen).
- [x] `fixture/kit/prepare_kit.py` schreiben (Datei, kein Heredoc), läuft in Blender headless: `blender.exe -b --factory-startup --python-exit-code 1 --python fixture/kit/prepare_kit.py -- --source "<entpackt>/Medieval Village MegaKit[Standard]/glTF"`.
  1. Liest `fixture/scene.json`, sammelt alle Teilnamen aus `prefabs.*.kit` (Fassaden, Ecken, Bänder, Dachplatten, `pieces`), `kit_pieces` und `curbs.part`.
  2. Kopiert je Teil `<Name>.gltf` und die darin genannte `.bin` nach `fixture/kit/parts/`; fehlt ein Teil, bricht das Skript mit dem Namen ab.
  3. Schreibt in jeder kopierten `.gltf` die `images[].uri` von `T_X.png` auf `../textures/T_X.jpg` um (`T_VineLeaf.png` bleibt PNG: `../textures/T_VineLeaf.png`), ein vorhandenes `mimeType` passend auf `image/jpeg` bzw. `image/png`.
  4. Wandelt jede referenzierte Textur mit Blender (`bpy.data.images.load`, `image.scale`, `filepath_raw`, `file_format`, `save`) nach `fixture/kit/textures/`: `*_BaseColor` und `*_Normal` auf 1024 px JPEG Qualität 90, `*_Roughness` und `*_ORM` auf 512 px JPEG 90, `T_VineLeaf` auf 512 px PNG mit Alpha, alles andere auf 512 px JPEG 90. Farbraum beim Laden: BaseColor sRGB, alle übrigen Non-Color.
  5. Kopiert `License_Standard.txt` nach `fixture/kit/LICENSE.txt`.
- [x] `assets/LICENSES.md`: Eintrag „Medieval Village MegaKit, Quaternius, CC0 1.0, https://quaternius.itch.io/medieval-village-megakit, abgerufen 15.12.2026, Standard-Fassung; verkleinerte Auszüge unter `fixture/kit/`“.

### B · `scene.json` erweitern

Konventionen für alle Bausatzteile: Teile sind glTF-Koordinaten (Y oben); Wände sind 2 m breit (lokal x −1…1), 3,12 m hoch, Außenfläche bei lokal z = +0,09, Innenfläche bei −0,31. Ein Teil wird mit `position`, `rot_deg` (Vielfache von 90, Drehung um +Y wie `rotate_y`) und `scale` (lokal, x/y/z) gesetzt.

- [x] Neue Felder oben:
  - `"kit": {"parts_dir": "fixture/kit/parts", "wall_height_m": 3.12, "wall_outer_z": 0.09, "corner_heights_m": {"Corner_Exterior_Wood": 3.0, "Corner_Exterior_Brick": 3.02}}`
  - `"chunks": {"size_m": 12, "origin": [-18, -18], "cols": 3, "rows": 3}`
  - `"sky": {"model": "MULTIPLE_SCATTERING", "size_px": [1024, 512], "samples": 64, "strength": 1.0, "sky_to_sun_ratio": 0.3}` (`strength` ist ein Startwert, siehe Schritt D)
  - `"atmosphere": {"fog_density": 0.012, "horizon_color": [0.5, 0.5, 0.5], "bloom": {"threshold": 0.9, "strength": 0.35, "radius": 0.4}}` (`horizon_color` ist ein Startwert, siehe Schritt D)
  - `environment` ersetzen durch `{"file": "assets/sky.hdr", "intensity": 1.0, "baked_static_intensity": 0.0, "reflective_materials": ["water", "metal", "kit_glass", "MI_MetalOrnaments"]}`
  - `sun` ersetzen durch `{"direction": [-0.58, -0.4226, -0.6957], "intensity": 3, "color": [1.0, 0.78, 0.55]}`
  - `bake` ergänzen um `"lantern_light_w": 100, "lantern_light_radius_m": 0.15`; `intensity` bleibt vorerst 0,5 (Schritt D kalibriert).
  - `bounds.max[1]` auf 20 (Turmdächer reichen bis 18,8 m).
- [x] Materialien: `roof_tiles` entfernen; Emission senken: `lamp_glow` 3, `sign_glow` 2,5, `orb_glow` 4, `beacon_glow` 5.
- [x] Prefab-Feld `kit` (neben `colliders` und `iso_block`, die unverändert bleiben). Für Prefabs mit `kit.facade` entfallen die `parts`-Einträge aus Sandstein, Pflasterdeckel und `roof_tiles`; andere `parts` bleiben. Aufbau:
  - `storeys`: Liste `{"y": <Unterkante>, "height": <m>}`.
  - `facade`: je Seite `"+z"`, `"-z"`, `"+x"`, `"-x"` eine Liste je Geschoss, darin je Segment ein Teilname oder eine Liste von Teilnamen (Wand plus Fenstereinsatz am selben Ort).
  - `corners`: Teilname für alle vier senkrechten Kanten je Geschoss.
  - `band`: Teilname, je Segment an jeder Geschossgrenze oberhalb von 0 (optional).
  - `flat_roof`: `{"part": "Floor_Brick", "y": <Dachhöhe − 0,01>}` (optional) — 2 × 2-m-Platten über die ganze Grundfläche.
  - `pieces`: Liste `{"part", "position", "rot_deg", "scale"}` in Prefab-Koordinaten (optional).
- [x] Abkürzungen unten: `WR` = `["Wall_Plaster_Window_Wide_Round", "Window_Wide_Round1"]`, `TR` = `["Wall_Plaster_Window_Thin_Round", "Window_Thin_Round1"]`, `S` = `"Wall_Plaster_Straight"`, `D` = `"Wall_Plaster_Door_Round"`; mit Präfix `u` dieselben Teile aus `Wall_UnevenBrick_*` (`uWR` = `["Wall_UnevenBrick_Window_Wide_Round", "Window_Wide_Round1"]`, `uTR`, `uS`, `uD` entsprechend). In `scene.json` stehen die ausgeschriebenen Namen.

| Prefab | Geschosse | Fassaden (je Geschoss von unten, Segmente von links nach rechts von außen gesehen) | Ecken / Band | Dach und Teile |
|---|---|---|---|---|
| `house_a` (flach) | `[{y 0, h 4}]` | +z `[D, WR, WR, WR]`; −z `[S, WR, WR, S]`; +x und −x `[S, TR, S]` | `Corner_Exterior_Wood` / – | `flat_roof` `Floor_Brick`, y 3,99 |
| `house_a_gable` (neu) | wie `house_a` | wie `house_a`, alle Teile in `u`-Fassung | `Corner_Exterior_Wood` / – | `Roof_RoundTiles_6x8` (0, 4, 0) rot 90; `Roof_Front_Brick6` (3,91, 4, 0) rot 90 und (−3,91, 4, 0) rot 270; `Prop_Chimney2` (2, 6,5, −1) |
| `house_b` (flach) | `[{y 0, h 4}, {y 4, h 4}]` | +z `[WR, D, WR]`, `[WR, WR, WR]`; −z `[S, WR, S]`, `[TR, WR, TR]`; +x und −x `[S, TR, S]`, `[TR, S, TR]` | `Corner_Exterior_Wood` / `Wall_BottomCover` | `flat_roof` `Floor_Brick`, y 7,99 |
| `house_b_gable` (neu) | wie `house_b` | wie `house_b`, alle Teile in `u`-Fassung | `Corner_Exterior_Wood` / `Wall_BottomCover` | `Roof_RoundTiles_6x6` (0, 8, 0) rot 0; `Roof_Front_Brick6` (0, 8, 2,91) rot 0 und (0, 8, −2,91) rot 180; `Prop_Chimney2` (1, 10,5, 1) |
| `tower` | `[{y 0, h 4}, {y 4, h 4}, {y 8, h 4}]` | jede Seite: `[uS, uS]`, `[uTR, uTR]`, `[uWR, uWR]` | `Corner_Exterior_Brick` / `Wall_BottomCover` | `Roof_Tower_RoundTiles` (0, 12, 0) |
| `arcade` | `[{y 0, h 2.6}]` | +z `[WR, WR, WR, WR, WR]`; −z `[S, S, S, S, S]`; +x und −x `[S, S]` | `Corner_Exterior_Wood` / – | je x ∈ {−4, −2, 0, 2, 4}: `Roof_Wooden_2x1_Center` und `Roof_Wooden_2x1_Center_Mirror` bei (x, 2,6, 0) rot 0; die drei `sign_glow`-Teile bleiben, y auf 2,3…2,5 |
| `crate_s` / `crate_m` / `crate_l` | – | – | – | `pieces`: `Prop_Crate` (0, 0, 0), `scale` [0.926, 0.943, 0.926] / [1.019, 1.038, 1.019] / [1.111, 1.132, 1.111]; `parts` entfallen |
| `wagon` (neu) | – | – | – | `pieces`: `Prop_Wagon` (0, 0, 0); `colliders` `[{"min": [-1, 0, -3.2], "max": [1, 1.5, 0.9]}]`, kein `iso_block` |

  `lamp` und `tree` bleiben unverändert (Quader und Kugel), ebenso `ghost_prefab` (`house_a`).
- [x] Instanzen: `house_a_2` und `house_a_3` auf `house_a_gable`, `house_b_2` auf `house_b_gable`; `house_a_3` und `house_b_2` bekommen `"rot_deg": 180` (Kollider sind symmetrisch, bleiben gleich). Neu: `{"id": "wagon_1", "prefab": "wagon", "position": [-13.5, 0, -5]}`, `{"id": "wagon_2", "prefab": "wagon", "position": [-8, 0, 15.5]}`.
- [x] Blöcke: `bridge_w_rail_a`, `bridge_w_rail_b`, `bridge_e_rail_a`, `bridge_e_rail_b` bekommen `"visual": false` (Kollider bleibt, kein Mesh).
- [x] `kit_pieces` (Weltkoordinaten):
  - Geländer: je x ∈ {−9.4, −6.6, 6.6, 9.4} und z ∈ {6.333, 8.0, 9.667} `{"part": "Prop_MetalFence_Ornament", "position": [x, 0.1, z], "rot_deg": 90, "scale": [0.855, 0.316, 1]}` (12 Einträge).
  - Ranken: `Prop_Vine1` (10, 3.6, −10) rot 0; `Prop_Vine2` (14.5, 3.6, −10) rot 0; `Prop_Vine2` (−4, 3.6, 11) rot 180; `Prop_Vine1` (−14.5, 7.6, 11) rot 180.
- [x] `curbs`: `{"part": "Prop_ExteriorBorder_Straight1", "edges": [{"z": 6, "rot_deg": 180}, {"z": 10, "rot_deg": 0}], "x_from": -17, "x_to": 17, "step": 2, "skip_x": [[-9.5, -6.5], [6.5, 9.5]]}` — ein Bordstein je Mittelpunkt x, ausgelassen, wenn [x−1, x+1] einen `skip_x`-Bereich überlappt; y 0.

### C · `build_fixture.py`: Bausatz platzieren und zerlegen

- [x] `load_kit_parts(scene)`: je benötigtem Teil `bpy.ops.import_scene.gltf(filepath=…/parts/<Name>.gltf)`; die importierten Objekte zu einem Mesh zusammenfassen, das Mesh-Datenblock unter dem Teilnamen merken, die Objekte aus der Szene löschen. UV-Lagen: erste Lage in `UVMap` umbenennen, weitere löschen.
- [x] Materialien vereinheitlichen, nachdem alle Teile geladen sind: Basisname = Name ohne Endung `.\d{3}`; `MI_WoodTrim_Wear` → `MI_WoodTrim`; `MI_WindowGlass` → eigenes Material `kit_glass` (Principled, Grundfarbe 0,05/0,07/0,09, Rauheit 0,15, Metallic 0, undurchsichtig); sonst das erste Material des Basisnamens, umbenannt auf den Basisnamen. Jede Materialstelle aller Teil-Meshes auf das vereinheitlichte Material setzen.
- [x] `place_kit_part(name, position, rot_deg, scale)`: neues Objekt mit einer Kopie des Mesh-Datenblocks, `location = to_blender(position)`, `rotation_euler = (0, 0, radians(rot_deg))` (Drehung um glTF +Y = Blender +Z), `scale = (sx, sz, sy)` (glTF y ist Blender z). Für Instanzen: Prefab-Koordinaten mit `rotate_y` und Instanzposition in Welt umrechnen, `rot_deg` addieren.
- [x] Fassaden aus `kit.facade` erzeugen (Grundfläche = erster Kollider des Prefabs, x0…x1, z0…z1):
  - Seite +z: rot 0, Segment i bei x = x0 + 1 + 2i, z = z1 − 0,09; Seite +x: rot 90, Segment i bei z = z1 − 1 − 2i, x = x1 − 0,09; Seite −z: rot 180, x = x1 − 1 − 2i, z = z0 + 0,09; Seite −x: rot 270, z = z0 + 1 + 2i, x = x0 + 0,09.
  - Segmentzahl n = round(Seitenlänge / 2); weicht die Liste davon ab, Abbruch mit Prefab, Seite und Geschoss. Ist Seitenlänge ≠ 2n (Arkade 3 m), Segmentbreite = Seitenlänge / n, Segmentmitten entsprechend, `scale.x` = Segmentbreite / 2.
  - y = Geschossunterkante, `scale.y` = Geschosshöhe / `kit.wall_height_m`; Fenstereinsätze bekommen denselben Ort und Maßstab.
  - Ecken je Geschoss an allen vier Kolliderecken, um 0,09 m in beide Richtungen nach innen versetzt; Drehung nach den Außenseiten der Ecke: (−x, +z) 0, (+x, +z) 90, (+x, −z) 180, (−x, −z) 270; `scale.y` = Geschosshöhe / `kit.corner_heights_m[Teil]`.
  - Band je Segment an jeder Geschossgrenze y > 0, Ort und Drehung wie das Segment, ohne y-Skalierung.
  - Flachdach: `Floor_Brick` je 2 × 2-m-Feld der Grundfläche, Mitte im Feld, y aus `flat_roof.y`.
- [x] `build_static`: Blöcke mit `"visual": false` überspringen. Statt eines `MeshBuilder` je Material einer je (Material, Kachel); Kachel aus der Mitte des Quaders bzw. der Kugel: Spalte = floor((x − origin[0]) / size_m), Zeile = floor((z − origin[1]) / size_m), beide auf 0…cols−1 bzw. rows−1 begrenzt. Objektname `<material>__<spalte>_<zeile>`.
- [x] Bausatz-Objekte zerlegen: Transformationen anwenden; je Kachel (aus dem Objektursprung) alle Bausatz-Objekte vereinen, nach Material trennen (`bpy.ops.mesh.separate(type='MATERIAL')`, danach `material_slot_remove_unused`), jedes Teilstück `<material>__<spalte>_<zeile>` nennen bzw. mit dem gleichnamigen Quader-Mesh vereinen. Statische Objekte nach Namen sortieren. Mehr als 110 statische Objekte: `chunks.size_m` auf 18 und `cols`/`rows` auf 2 setzen, neu bauen, im Report-Back nennen.
- [x] Ghost `prefab_house_a`: aus den Bausatzteilen von `house_a` am Ursprung (wie oben platziert, vereint, ein Objekt mit mehreren Materialien), Ort y −100 wie bisher.
- [x] `pack_lightmap_uvs` ersetzen: Lage `Lightmap` je statischem Objekt, alle statischen Objekte gemeinsam im Bearbeitungsmodus, `bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)`, danach `bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=0.002)` über alle Objekte gemeinsam.

### D · `build_fixture.py`: Himmel, Sonne, Bake, Export

- [x] `render_sky(scene)` vor dem Geometrieaufbau:
  - Welt mit `ShaderNodeTexSky`: `sky_type` aus `sky.model`, `sun_disc = False`, `sun_elevation = asin(−sun.direction[1])` (25°), `sun_rotation = radians(atan2_deg(s_z, s_x) + 90)` mit s = −sun.direction (glTF-Koordinaten; für die Sonne oben ≈ 140,2°). Hintergrund-Stärke 1.
  - Kamera `type='PANO'`, `panorama_type='EQUIRECTANGULAR'`, Ort (0, 0, 0), `rotation_euler = (radians(90), 0, radians(-90))` — diese Drehung ergibt genau die three-Konvention (Probe 15.12.2026: glTF +X in Bildmitte, +Z bei u = 0,75, Zenit oben). Cycles, `sky.samples`, `size_px`, Ausgabe als `HDR` in eine temporäre Datei (`tempfile`), laden, Pixel per `foreach_get` in numpy.
  - Messen: E_up = Σ über Zeilen mit Elevation > 0 von L · sin(Elevation) · ΔΩ, ΔΩ = (2π/W)(π/H)·cos(Elevation), Mittelwert über RGB. Ziel E = `sky.sky_to_sun_ratio` × `sun.intensity` × sin(25°). Vorschlag k = Ziel / E_up ausgeben.
  - Bild mit `sky.strength` (aus `scene.json`, nicht mit dem Vorschlag) multiplizieren; Zeilen mit Elevation < 0 spaltenweise mit der Zeile direkt über dem Horizont füllen; als `public/assets/sky.hdr` speichern.
  - Horizontfarbe = Mittel der Zeilen mit Elevation 0…5° nach Skalierung; ausgeben. Weicht der Vorschlag k um mehr als 2 % von `sky.strength` oder die Horizontfarbe um mehr als 0,02 von `atmosphere.horizon_color` ab: Warnung mit beiden Werten. Erster Lauf: beide Werte in `scene.json` übernehmen (Horizontfarbe auf 4 Stellen), neu bauen.
  - Selbstprüfung: hellstes Pixel im Band 15–35° Elevation; dessen glTF-Azimut atan2(z, x) darf höchstens 15° vom Azimut von s abweichen, sonst Abbruch mit beiden Winkeln.
- [x] `setup_lighting`: Welt = derselbe Sky-Knoten mit Stärke `sky.strength` (kein Bild), Sonne mit `sun.color`. Für den Bake je Laterne ein Punktlicht (Mitte des `lamp_glow`-Teils, y 3,4), Leistung `bake.lantern_light_w`, `shadow_soft_size` `bake.lantern_light_radius_m`, Farbe = `lamp_glow.emission`; diese Lichter nach dem Bake löschen.
- [x] `bake_lightmap` (Weg a, zwei Durchgänge in Float-Bilder, je wie bisher mit Bildknoten im aktiven Material jeder statischen Masche — bei mehreren Materialien je Objekt in jedem Material):
  1. Sonne `hide_render = True`, Laternenlichter sichtbar: `bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'})`.
  2. Nur Sonne: Hintergrund-Stärke 0, Laternenlichter `hide_render = True`, `Emission Strength` aller Leuchtmaterialien 0: `bake(type='DIFFUSE', pass_filter={'INDIRECT'})`. Danach alles zurücksetzen.
  3. Summe beider Bilder = alles außer direkter Sonne. Maximum, 99,9-Perzentil und abgeschnittenen Anteil ausgeben. Kodierung: v = Summe / `bake.intensity`, auf 0…1 begrenzt, sRGB-Kurve (v ≤ 0,0031308: 12,92·v, sonst 1,055·v^(1/2,4) − 0,055), `write_png_rgb8`. Erster Lauf: `bake.intensity` auf das 99,9-Perzentil, aufgerundet auf 0,05, in `scene.json` setzen und neu bauen.
- [x] `export_glb`: `export_tangents` False, `export_image_format` `'WEBP'`, `export_image_quality` 85; Laternenlichter sind vorher gelöscht.
- [x] Nach dem Export `subprocess.run(['node', 'scripts/compress-fixture.mjs'], cwd=PACKAGE_DIR, check=True)`; Schalter `--skip-compress` für Probeläufe.
- [x] Schalter `--preview`: nach dem Export zwei Cycles-Bilder 1280 × 720 mit 64 Samples bei echtem Licht (Sonne, Himmel, Laternen-Emission) nach `concept/`: Spielblick Kamera (0, 5,5, 9) → Ziel (−2, 3, −12), Brennweite für 60° senkrecht → `vergleich-3a.webp`; Iso-Blick Kamera (22, 20, 22) → Ziel (0, 2, 0), orthografisch, Ausschnitt 40 m → `vergleich-3a-iso.webp`. Speichern als WEBP Qualität 85.
- [x] `build_meta`: `sun` mit `color`, `lightmap.color_space` `"srgb"`, `environment` und `atmosphere` aus `scene.json` (nur die Kontraktfelder, Werte unverändert), Kollider wie bisher (neu: Wagen).

### E · Kompression und Prüfung

- [x] `npm install -D @gltf-transform/functions@^4.5.1 meshoptimizer@^1.1.1` (bei Abklingzeit-Fehler: Fehlerklasse npm.md).
- [x] `scripts/compress-fixture.mjs`: `await MeshoptEncoder.ready`; `new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder': MeshoptEncoder})`; lesen `public/fixture/fixture.glb`; `document.transform(reorder({encoder: MeshoptEncoder}), quantize({pattern: /^(NORMAL|TEXCOORD_\d+)$/}))` — **ohne** `POSITION`, sonst setzt gltf-transform Dequantisierungs-Transformationen in die Knoten, und die Adapter, die Lift, Kugeln und Ghost per Position setzen, brechen; `document.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method: EXTMeshoptCompression.EncoderMethod.QUANTIZE})`; zurückschreiben. Signaturen gegen die `.d.ts` in `node_modules/@gltf-transform/functions` prüfen; heißt die Option von `quantize` anders als `pattern`, die gleichwertige Option nehmen und im Report-Back nennen.
- [x] `check-fixture.mjs`: Decoder registrieren (`MeshoptDecoder` aus `meshoptimizer`, `await MeshoptDecoder.ready`, `registerDependencies({'meshopt.decoder': MeshoptDecoder})`); Prüfungen aus „Abnahme“ ergänzen (Dreiecke statisch, Primitive statisch, `POSITION` FLOAT, Spiegelmaterialien, `EXT_meshopt_compression`); Dreieckszahl und Primitivzahl ausgeben.
- [x] Kollidervergleich einmalig von Hand: `git -C <repo> show 8f9ccf9:tools/m0/scene/public/fixture/meta.json` gegen die neue Datei (Abnahme-Punkt 3), Ergebnis ins Report-Back.
- [x] Liegt die Dreieckszahl unter 200.000: an `house_b_2` die Ecken auf `Corner_Exterior_Brick` stellen. Über 300.000: an den Türmen im obersten Geschoss `Corner_Exterior_Wood` statt `Corner_Exterior_Brick`.

### F · Aufräumen und Doku

- [x] `public/assets/sky.hdr` (Poly Haven) wird durch den Build überschrieben; `fixture/textures/RoofingTiles013A/` löschen; beide LICENSES-Einträge entfernen.
- [x] `tools/m0/scene/README.md`: Bausatz und `prepare_kit.py`, neue Schalter (`--skip-compress`, `--preview`), Kalibrierablauf (`sky.strength`, `horizon_color`, `bake.intensity` aus der Build-Ausgabe übernehmen), neue meta-Felder.
- [x] `docs/code-map.md`: Zeile `tools/m0/scene/` um `fixture/kit/` ergänzen.
- [x] Prüfweg und Befunde im Report-Back, Folgeaufgaben in FINDINGS.md. Commit direkt auf `master`: `feat(m0): Fixture mit Bausatz, Abendlicht und Lightmap ohne Sonne`.

## Report-Back

Erledigt am 16.12.2026. Aus der Standard-Fassung wurden 27 Modelle übernommen. Der Download nennt die Blatttextur `T_VineLeaf_png.png`. Der Import speichert sie mit Alpha als `T_VineLeaf.png`. Die hölzernen Dachhälften sind in lokaler Tiefe um Faktor 1,5 gestreckt, damit sie die 3 m tiefen Arkaden abdecken. Der 12-m-Raster blieb bestehen.

Zwei vollständige Läufe mit Blender 5.2.5 und 256 Samples, einer mit `--preview`, ergaben bytegleiche `meta.json` (SHA-256 verglichen). `npm run check:fixture` endete mit Exit 0. Die 211.108 statischen Dreiecke verteilen sich auf 85 Primitive mit UV2. Das Paket belegt 11,40 von 20 MiB. Das GLB enthält 34 WebP-Bilder, meshopt und FLOAT-Positionen. Die Option `pattern` passt. Die Normalen sind als SHORT mit `KHR_mesh_quantization` deklariert. Wiederholte UV0-Koordinaten außerhalb des Einheitsintervalls lässt die Bibliothek als FLOAT stehen.

Gegen `8f9ccf9` sind alle 50 bisherigen Kollider samt Grenzen, Route, Kugeln, Ziel, Checkpoints, Lift und vollständigem Iso-Raster identisch. Hinzu kamen nur die Kollider `wagon_1` und `wagon_2`. Die Prüfung erreicht das Ziel über 22 Wegpunkte mit acht Kugeln.

Himmelsmaximum bei 50,10° Azimut gegenüber 50,18° für die Sonne. Gemessene Stärke 0,0313342 bei eingestellten 0,0313341. Lineare Horizontfarbe [0,4012 / 0,4475 / 0,4337]. Der Bake nutzt Kopien der statischen Geometrie im gemeinsamen Atlas, getrennt nach Leuchtkörpern und übrigen Flächen, damit die Laternen ihre Punktlichter nicht abschatten. Maximum 9,3574 und 99,9-Perzentil 0,65441 ergeben bei Intensität 0,70 einen abgeschnittenen Anteil von 0,0891 %.

### Vergleich mit `concept/ziel.webp`

- Im Spielblick sind Rundbogenfenster, Holzrahmen und die roten Ziegel deutlich erkennbar. Die steilen Dächer und der spitze Turm wirken höher und schmaler als im Konzept.
- Das warme Streiflicht erzeugt lange Schatten. Pflaster und Fassaden wirken dunkler und gröber als die hellen, weichen Steinflächen der Vorlage.
- Die Iso-Ansicht zeigt den türkisfarbenen Kanal und beide begehbaren Flachdächer. Die vorgegebene Spielkamera blickt über den Kanal hinweg, die Brücken fehlen dort im Vordergrund.
- Kugeln und Laternen bleiben in Cycles sehr hell. Die Vorschau zeigt weder die Spielfigur noch das Postprocessing. Nebel, Bloom und die tatsächlichen Draw Calls werden in den Renderer-Phasen beurteilt.
