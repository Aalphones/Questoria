# M0-Spielprobe: Szenen-Fixture

Gemeinsame Testszene „Kanalhof“ für den Renderer-Vergleich von Meilenstein 0 (Plan `docs/planning/2026-12-14_questoria-2-m0/`). Babylon und Three laden dieselben Dateien aus `public/`; der Spielkern liest nur `public/fixture/meta.json`. Dieses Paket ist vom Spielbuild unter `frontend/` getrennt und wird nie ausgeliefert.

## Voraussetzungen

- Blender **5.2.5 LTS** als entpacktes ZIP unter `C:\Users\sasch\develop\.tools\blender\` (nicht im Repo). Der Bau läuft headless mit Cycles; eine NVIDIA-Karte wird per OPTIX genutzt, sonst CUDA, HIP, oneAPI oder die CPU.
- Node 26 und npm; einmal `npm install` in diesem Ordner.

## Befehle

| Befehl | Wirkung |
|---|---|
| `npm run build:fixture` | baut aus `fixture/scene.json` die Dateien `public/fixture/fixture.glb`, `lightmap.png` und `meta.json` (rund 35 s auf einer RTX 3060) |
| `npm run build:fixture -- -- --samples 16` | schneller Probebau mit verrauschter Lightmap |
| `npm run build:fixture -- -- --skip-bake` | baut Geometrie und `meta.json` neu, behält die vorhandene Lightmap (nur gültig, solange sich die Geometrie nicht geändert hat) |
| `npm run check:fixture` | prüft das Ergebnis gegen den Kontrakt (siehe unten), Fehlercode 1 bei jedem Verstoß |
| `npm run dev` | Vite auf Port 5180 (Seiten ab Phase 4) |

`meta.json` hängt nur an `scene.json` und ist bei zwei Bauläufen byte-gleich; `lightmap.png` rauscht von Lauf zu Lauf leicht anders.

## Was `check:fixture` prüft

- jedes Mesh aus `static_mesh_names` hat ein zweites UV-Set (`TEXCOORD_1`); Lift, Kugeln und `prefab_house_a` sind im GLB vorhanden;
- die Clips aus `character.clips` existieren in `robot.glb`; die Höhe der Figur in Bindepose ergibt `character.scale` — weicht der Wert ab, trägt das Skript ihn in `scene.json` ein und verlangt einen neuen Bau (nicht in `meta.json`, damit die Datei aus `scene.json` ableitbar bleibt);
- die Lightmap hat die Größe aus `bake.size_px`;
- die Pflichtroute: jeder Wegpunkt steht auf einer Fläche, ein Anstieg ohne Sprung höchstens 0,3 m, mit Sprung höchstens 1,2 m, Lücken nur mit Sprung und höchstens 2,5 m, kein Hindernis im Weg (Kapselradius eingerechnet); die Route sammelt mindestens `required_collectibles` Kugeln und endet im Ziel;
- jede Kugel ist von der höchsten Fläche darunter mit Sprung erreichbar;
- alle Dateien unter `public/` zusammen höchstens 20 MiB.

## Bedeutung der Felder

- **Koordinaten:** rechtshändig, Y oben, Meter. Blender rechnet intern mit Z oben; der glTF-Export dreht zurück.
- **`spawn.yaw_deg`:** 0 heißt Blick nach −Z, positive Werte drehen gegen den Uhrzeigersinn von oben gesehen.
- **`moving_platform.from` / `to`:** Mittelpunkt des Liftquaders in unterer und oberer Stellung; die Standfläche liegt eine halbe Höhe (`size[1] / 2`) darüber, hier also auf 4 m und 8 m. Der Lift ist nicht in `colliders` enthalten, der Spielkern bewegt ihn selbst.
- **`prefabs.house_a`:** Name des Vorlagenobjekts im GLB. Es steht auf y = −100 unter der Szene; der Adapter blendet es aus und klont es für den Platzierungs-Ghost.
- **`lightmap.intensity`:** Die Lightmap ist linear in 8 Bit gespeichert und durch `intensity` geteilt, damit der Wertebereich ausgenutzt wird. Zur Laufzeit gilt: indirektes Licht = Albedo × Texel × `intensity`.
- **Sammeln:** Annahme für die Prüfung und den Spielkern — die Kapsel der Figur (`radius_m`, `height_m`) überlappt die Kugel mit `collectibles[].radius_m`.
- **`route[].jump`:** der Wegpunkt wird springend erreicht; **`wait_for_lift`:** am Wegpunkt auf den Lift warten — liegt der Punkt auf der unteren Liftstellung, fährt die Figur mit und startet den nächsten Abschnitt auf der oberen.

## Herkunft

Lizenzen und Quellen aller fremden Dateien: `assets/LICENSES.md`. Konzeptbild und Prompt: `concept/`.
