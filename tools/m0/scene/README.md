# M0-Spielprobe im Kanalhof

Für den spielbaren Babylon-Prototyp siehe [Bedienung und Messablauf](MESSEN.md). Der Einstieg in `src/babylon/main.ts` verbindet die Renderer-Fabrik mit `start` aus `src/core/app.ts`. Die gemeinsame Schnittstelle in `src/core/renderer.ts` verwendet Meter, rechtshändige Koordinaten und Winkel im Bogenmaß. `Frame.camera.width` aktiviert die orthografische Projektion. Die Fotopositionen stehen über `?shot=1`, `?shot=2`, `?shot=3` und `?shot=sun` bereit. Mit `&lighting=dynamic` wechselt das Lichtprofil. Die Sonnenprobe zeigt den Himmel ohne verdeckende Geometrie.

Gemeinsame Testszene „Kanalhof“ für den Renderer-Vergleich von Meilenstein 0 (Plan `docs/archive/2026-12/2026-12-14_questoria-2-m0/`). Babylon und Three laden dieselben Dateien aus `public/`; der Spielkern liest nur `public/fixture/meta.json`. Dieses Paket ist vom Spielbuild unter `frontend/` getrennt und wird nie ausgeliefert.

## Gebäudevorschau

Die gewünschte GLB-Kopie aus `tools/worker/out/` unter `tools/m0/scene/public/generated/haus.glb` ablegen. Im Viewer-Verzeichnis in PowerShell `.\node_modules\.bin\vite.cmd --host 127.0.0.1 --port 5180 --strictPort` starten. [Babylon mit Gebäude](http://127.0.0.1:5180/babylon.html?building=haus.glb) öffnen und unter **Messen → Ansicht → iso** auf die Karte zeigen. Der Ghost zeigt die Gebäudeteile ohne Kollisionsbox, grün auf freier Fläche und rot auf gesperrten Feldern. Das Belegungsraster bleibt das des M0-Beispiels. Ohne Parameter erscheint das ursprüngliche Haus.

Nur lokale Dateinamen aus Buchstaben, Ziffern, Bindestrich und Unterstrich mit Endung `.glb` verwenden. Der Vite-Server liefert den Ordner ohne Login aus. Private Modelle vor einem LAN-Start oder Viewer-Build wieder aus `public/generated/` entfernen.

## Voraussetzungen

- Blender **5.2.5 LTS** als entpacktes ZIP unter `C:\Users\sasch\develop\.tools\blender\` (nicht im Repo). Der Bau läuft headless mit Cycles; eine NVIDIA-Karte wird per OPTIX genutzt, sonst CUDA, HIP, oneAPI oder die CPU.
- Node 26 und npm; einmal `npm install` in diesem Ordner.

## Befehle

| Befehl | Wirkung |
|---|---|
| `node scripts/record.mjs` | fährt die Route mit dem Spielkern ab und schreibt nur Eingabeänderungen nach `replays/standard.json` |
| `npx tsc --noEmit` | prüft Kern, Adapter und Vite-Konfiguration |
| `npm run build` und `npm run preview` | stellt den gebauten Prototyp auf Port 5180 für den Gerätevergleich bereit |
| `npm run build:fixture` | baut aus `fixture/scene.json` die Dateien `public/fixture/fixture.glb`, `lightmap.png` und `meta.json` sowie `public/assets/sky.hdr` |
| `npm run build:fixture -- -- --samples 16` | schneller Probebau mit verrauschter Lightmap |
| `npm run build:fixture -- -- --skip-bake` | baut Geometrie und `meta.json` neu, behält die vorhandene Lightmap (nur gültig, solange sich die Geometrie nicht geändert hat) |
| `npm run build:fixture -- -- --skip-compress` | unkomprimierter Probelauf, erfüllt die Paketprüfung nicht |
| `npm run build:fixture -- -- --preview` | rendert zusätzlich Spiel- und Iso-Blick als `concept/vergleich-3a*.webp` mit Cycles |
| `npm run check:fixture` | prüft das Ergebnis gegen den Kontrakt (siehe unten), Fehlercode 1 bei jedem Verstoß |
| `npm run dev` | Vite auf Port 5180 (Seiten ab Phase 4) |

`meta.json` hängt nur an `scene.json` und ist bei zwei Bauläufen byte-gleich; `lightmap.png` rauscht von Lauf zu Lauf leicht anders.

## Bausatz und Kalibrierung

Der benötigte CC0-Auszug aus dem Quaternius Medieval Village MegaKit liegt in `fixture/kit/`. Für den normalen Bau reicht dieser Auszug. Neue Teile zuerst in `scene.json` eintragen. Zum Aktualisieren das Standard-Zip in einen leeren Ordner entpacken und in PowerShell aus diesem Paket `C:/Users/sasch/develop/.tools/blender/blender.exe -b --factory-startup --python-exit-code 1 --python fixture/kit/prepare_kit.py -- --source` mit dem in Anführungszeichen gesetzten absoluten Pfad zum entpackten Ordner `Medieval Village MegaKit[Standard]/glTF` ausführen. Das Skript kopiert Modelle, Puffer und Lizenz und verkleinert die Texturen. Die Ranken behalten ihren Alphakanal.

Nach einer Lichtänderung zuerst den Vorschlag für `sky.strength` aus der Build-Ausgabe in `fixture/scene.json` übernehmen. Er setzt die Himmelsbestrahlung einer horizontalen Fläche ins Verhältnis zur direkten Sonne. Erneut bauen, `atmosphere.horizon_color` auf vier Stellen übernehmen und `bake.intensity` auf das nächste Vielfache von 0,05 oberhalb des gemessenen 99,9-Perzentils setzen. Mit voller Samplezahl neu bauen und prüfen. Die Vorschau zeigt Cycles mit echter Beleuchtung. Nebel und Bloom kommen im Renderer hinzu.

## Was `check:fixture` prüft

- 200.000 bis 300.000 statische Dreiecke, maximal 110 statische Primitive, FLOAT-Positionen auch für bewegte Objekte, meshopt-Kompression und alle Spiegelmaterialien im GLB,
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
- **`lightmap`** enthält auf UV1 Himmel, Leuchten und Rückstrahlung einschließlich der indirekten Sonne. Die 8-Bit-PNG speichert sRGB(min(1, Licht / intensity)). Beim Lesen einmal linearisieren und mit Albedo und `intensity` multiplizieren. Three benötigt dafür `lightMapIntensity = intensity × π`, Babylon eine sRGB-Textur am Hilfslicht mit `LIGHTMAP_SPECULAR` und `level = intensity`.
- **`sun`** liefert Richtung, Stärke und lineare Farbe der direkten Echtzeitsonne. **`environment.file`** ist der equirektanguläre Himmel mit Zenit oben, +X in der Mitte und +Z bei u = 0,75. Im Profil `baked` gilt für statische Flächen `baked_static_intensity` (0), für `reflective_materials` und bewegliche Objekte `intensity` (1). Im Profil `dynamic` gilt überall 1.
- **`atmosphere`** steuert Exp2-Nebel außerhalb der Iso-Ansicht mit linearer Horizontfarbe. Bloom nutzt Schwelle, Stärke und Radius nur in der Qualitätsstufe `standard`.
- **Sammeln:** Annahme für die Prüfung und den Spielkern — die Kapsel der Figur (`radius_m`, `height_m`) überlappt die Kugel mit `collectibles[].radius_m`.
- **`route[].jump`:** der Wegpunkt wird springend erreicht; **`wait_for_lift`:** am Wegpunkt auf den Lift warten — liegt der Punkt auf der unteren Liftstellung, fährt die Figur mit und startet den nächsten Abschnitt auf der oberen.

## Herkunft

Lizenzen und Quellen aller fremden Dateien: `assets/LICENSES.md`. Konzeptbild und Prompt: `concept/`.
