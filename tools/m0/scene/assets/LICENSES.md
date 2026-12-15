# Herkunft und Lizenz der Spielprobe-Dateien

Alle fremden Dateien stehen unter CC0 1.0 (gemeinfrei, keine Namensnennung nötig); die Urheber sind trotzdem genannt. Abgerufen am 15.12.2026. Selbst erzeugte Dateien stehen am Ende.

## Figur, Himmel, Töne (`public/assets/`)

| Datei | Quelle | Urheber | Lizenz |
|---|---|---|---|
| `robot.glb` | three.js, Commit `b924f0cad4058dc4dde71445c796980c3cd5b5ed`, `examples/models/gltf/RobotExpressive/RobotExpressive.glb` — https://github.com/mrdoob/three.js/tree/b924f0cad4058dc4dde71445c796980c3cd5b5ed/examples/models/gltf/RobotExpressive | Tomás Laulhé (Quaternius), Anpassungen Don McCurdy | CC0 1.0 laut `README.md` im selben Ordner |
| `sky.hdr` | Poly Haven „Venice Sunset“, 1k-HDR — https://polyhaven.com/a/venice_sunset, Datei https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/venice_sunset_1k.hdr | Greg Zaal | CC0 1.0 |
| `audio/collect.ogg` | Kenney „Digital Audio“, Datei `powerUp2.ogg` — https://kenney.nl/assets/digital-audio | Kenney Vleugels | CC0 1.0 laut `License.txt` im Paket |
| `audio/jump.ogg` | Kenney „Digital Audio“, Datei `phaseJump1.ogg` — https://kenney.nl/assets/digital-audio | Kenney Vleugels | CC0 1.0 laut `License.txt` im Paket |
| `audio/land.ogg` | Kenney „Impact Sounds“, Datei `footstep_concrete_000.ogg` — https://kenney.nl/assets/impact-sounds | Kenney Vleugels | CC0 1.0 laut `License.txt` im Paket |
| `audio/finish.ogg` | Kenney „Music Jingles“, Datei `Pizzicato jingles/jingles_PIZZI00.ogg` — https://kenney.nl/assets/music-jingles | Kenney Vleugels | CC0 1.0 laut `License.txt` im Paket |

## Materialtexturen (`fixture/textures/`, eingebettet in `public/fixture/fixture.glb`)

Alle aus ambientCG, Fassung 1K-JPG, Seite je Material `https://ambientcg.com/a/<Name>`; Lizenz CC0 1.0 laut Angabe auf der jeweiligen Materialseite. Urheber: ambientCG.

| Ordner | Material im Fixture | Karten |
|---|---|---|
| `PavingStones150` | `paving` (Pflaster, Dächer, Treppe) | Color, NormalGL, Roughness |
| `Bricks084` | `sandstone` (Fassaden, Mauern) | Color, NormalGL, Roughness |
| `RoofingTiles013A` | `roof_tiles` (Turm- und Arkadendächer) | Color, NormalGL, Roughness |
| `Planks037A` | `wood` (Brücken, Kisten, Stämme) | Color, NormalGL, Roughness |
| `Metal009` | `metal` (Geländer, Laternen, Lift) | Color, Metalness, NormalGL, Roughness |

## Selbst erzeugt

| Datei | Entstehung |
|---|---|
| Wasser-Normalenkarte `water_ripples` (nur in `fixture.glb`) | von `fixture/build_fixture.py` rechnerisch erzeugt, keine fremde Vorlage |
| `public/fixture/fixture.glb`, `lightmap.png`, `meta.json` | von `fixture/build_fixture.py` aus `fixture/scene.json` gebaut |
| `concept/ziel.webp` | lokal mit Krea 2 Turbo in ComfyUI erzeugt, Prompt in `concept/README.md` |
