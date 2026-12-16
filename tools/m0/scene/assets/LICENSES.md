# Herkunft und Lizenz der Spielprobe-Dateien

Alle fremden Dateien stehen unter CC0 1.0 (gemeinfrei, keine Namensnennung nötig); die Urheber sind trotzdem genannt. Abgerufen am 15.12.2026. Selbst erzeugte Dateien stehen am Ende.

## Figur und Töne (`public/assets/`)

| Datei | Quelle | Urheber | Lizenz |
|---|---|---|---|
| `robot.glb` | three.js, Commit `b924f0cad4058dc4dde71445c796980c3cd5b5ed`, `examples/models/gltf/RobotExpressive/RobotExpressive.glb` — https://github.com/mrdoob/three.js/tree/b924f0cad4058dc4dde71445c796980c3cd5b5ed/examples/models/gltf/RobotExpressive | Tomás Laulhé (Quaternius), Anpassungen Don McCurdy | CC0 1.0 laut `README.md` im selben Ordner |
| `audio/collect.ogg` | Kenney „Digital Audio“, Datei `powerUp2.ogg` — https://kenney.nl/assets/digital-audio | Kenney Vleugels | CC0 1.0 laut `License.txt` im Paket |
| `audio/jump.ogg` | Kenney „Digital Audio“, Datei `phaseJump1.ogg` — https://kenney.nl/assets/digital-audio | Kenney Vleugels | CC0 1.0 laut `License.txt` im Paket |
| `audio/land.ogg` | Kenney „Impact Sounds“, Datei `footstep_concrete_000.ogg` — https://kenney.nl/assets/impact-sounds | Kenney Vleugels | CC0 1.0 laut `License.txt` im Paket |
| `audio/finish.ogg` | Kenney „Music Jingles“, Datei `Pizzicato jingles/jingles_PIZZI00.ogg` — https://kenney.nl/assets/music-jingles | Kenney Vleugels | CC0 1.0 laut `License.txt` im Paket |

## Medieval Village MegaKit

Quaternius, [Medieval Village MegaKit](https://quaternius.itch.io/medieval-village-megakit), Standard-Fassung, CC0 1.0, abgerufen am 15.12.2026. Verkleinerte Auszüge unter `fixture/kit/`, Lizenztext in `fixture/kit/LICENSE.txt`. Die Teile und Texturen sind im GLB eingebettet.

## Materialtexturen (`fixture/textures/`, eingebettet in `public/fixture/fixture.glb`)

Alle aus ambientCG, Fassung 1K-JPG, Seite je Material `https://ambientcg.com/a/<Name>`; Lizenz CC0 1.0 laut Angabe auf der jeweiligen Materialseite. Urheber: ambientCG.

| Ordner | Material im Fixture | Karten |
|---|---|---|
| `PavingStones150` | `paving` (Pflaster, Treppe) | Color, NormalGL, Roughness |
| `Bricks084` | `sandstone` (Mauern) | Color, NormalGL, Roughness |
| `Planks037A` | `wood` (Brücken, Stämme) | Color, NormalGL, Roughness |
| `Metal009` | `metal` (Laternen, Lift) | Color, Metalness, NormalGL, Roughness |

## Selbst erzeugt

| Datei | Entstehung |
|---|---|
| `public/assets/sky.hdr`, `concept/vergleich-3a.webp`, `concept/vergleich-3a-iso.webp` | Cycles-Renderings mit Blenders Sky-Modell und dem oben genannten Bausatz |
| Wasser-Normalenkarte `water_ripples` (nur in `fixture.glb`) | von `fixture/build_fixture.py` rechnerisch erzeugt, keine fremde Vorlage |
| `public/fixture/fixture.glb`, `lightmap.png`, `meta.json` | von `fixture/build_fixture.py` aus `fixture/scene.json` gebaut |
| `concept/ziel.webp` | lokal mit Krea 2 Turbo in ComfyUI erzeugt, Prompt in `concept/README.md` |
