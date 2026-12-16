# Questoria 2.0 – M0 · Architektur, 3D-Spielprobe und Strato-MCP

Freigegeben am 14.12.2026, am 15.12.2026 auf [Masterplan Revision 4](../QUESTORIA_2_MASTERPLAN.md) umgestellt (§ 9 „M0“, § 7, § 5.6, § 12.1). M0 beweist, dass eine steuerbare 3D-Szene mit echtem Spielziel auf Tablet und Desktop trägt, entscheidet genau einen 3D-Renderer und legt Architektur und Autorenzugang fest. Kein Produktivdeploy, keine M1-Funktionen, kein produktiver Schreibzugriff über MCP.

| Nr. | Phase | Komplexität | Stand |
|---|---|---|---|
| 1 | [Spielstand und Karten prüfen](phase-1-bestand.md) | standard | erledigt (Bestand erhoben) |
| 2 | [Architekturentscheidungen festschreiben](phase-2-architektur.md) | heikel | erledigt |
| 3 | [Szenen-Fixture, Assets und Licht-Bake](phase-3-szene.md) | heikel | erledigt |
| 3a | [Fixture aufwerten: Form, Licht, Stimmung](phase-3a-aufwertung.md) | heikel | erledigt |
| 4 | [Spielkern und Babylon-Prototyp](phase-4-babylon.md) | heikel | erledigt |
| 5 | [Three-Prototyp gegen denselben Kern](phase-5-three.md) | standard | erledigt |
| 6 | [PHP-MCP mit OAuth und Strato-Probe](phase-6-mcp-strato.md) | heikel | lokal erledigt, Strato offen |
| 7 | [Geräte- und Clientlauf (Sascha)](phase-7-geraetelauf.md) | – | Desktop und Smartphone gemessen, Tablet und Web-Clients offen |
| 8 | [Renderer entscheiden und Bericht](phase-8-bericht.md) | standard | erledigt, Rendererwahl vorläufig |

## Festgelegt am 15.12.2026 (Abweichungen vom Masterplan)

- **Autorensystem: PHP-MCP mit OAuth auf Strato**, nicht der separate Node-Dienst aus § 5.6. Der Masterplan lässt diese Alternative ausdrücklich zu. Rechte, Besitz und Freigaben liegen in genau einer Wahrheit: der vorhandenen MySQL-Datenbank. Bild-, Szenen- und Bake-Worker laufen ab M2 lokal auf Saschas Rechner, nie auf Strato.
- **Kein Bestandsschutz für Altinhalte.** Die Pokémon-Welt, der bisherige Content-Deploy (`deploy.cmd content`) und vorhandene Spielstände müssen nicht weiter funktionieren. Welten kommen künftig über MCP und unabhängig vom Code-Deploy. Engine-Bausteine (Event Engine, Galaxie, Karten, Profile) bleiben als Code erhalten (Masterplan § 0 Nr. 1). Eine neue Testwelt entsteht ab M1 über MCP. Damit entfallen alle Masterplan-Forderungen nach Rückwärtskompatibilität zu altem Content und alten Saves.
- **Git:** direkt auf `master`, keine Branches, keine Arbeitsbäume.

## Von mir gesetzt

| Entscheidung | Grund |
|---|---|
| Kein lokaler stdio-MCP; der lokale Fall läuft über HTTP gegen das lokale PHP-Backend | Claude Code und Codex sprechen HTTP-MCP; ein zweiter Transport wäre doppelter Code im PHP-Kern. Prüfpunkt in Phase 6. |
| Beide Prototypen teilen einen renderer-unabhängigen Spielkern (Steuerung, Kollision, Ziele, Replay, Messung) | Nur so ist der Vergleich „identisches Fixture, identische Steuerung“ ehrlich und der zweite Prototyp halb so teuer. |
| Isometrische Ansicht in beiden Prototypen statt PixiJS-Versuch | Masterplan § 9 M0: isometrische Ansicht derselben 3D-Szene; PixiJS nur bei Scheitern. |
| Blender (ZIP, aktuelle LTS) als Kandidat für Geometrie-Export und Licht-Bake, abgelegt unter `C:\Users\sasch\develop\.tools\blender\` | Kostenlos, im Masterplan als Kandidat genannt, ohne Installation lauffähig. Auf der Maschine bisher nicht vorhanden (geprüft 15.12.2026). |
| Lightmap trägt alles außer der direkten Sonne (Himmel, Leuchten, Rückstrahlung; Saschas Entscheidung 15.12.2026, „Weg a“); Sonne und Schatten bleiben in Echtzeit | Der Himmel wird unter Brücken und in Ecken verdeckt, Laternen werfen Lichtschein; die bewegte Figur wirft echte Schatten. Statische Materialien mit Lightmap bekommen deshalb keine diffuse Umgebung mehr (sonst zählt der Himmel doppelt). |
| Nur CC0-Assets: Figur `RobotExpressive.glb` (three.js-Beispiele), Texturen ambientCG, Bausatz Quaternius Medieval Village (ab Phase 3a), Töne Kenney; der Himmel wird aus Blenders Sky-Modell erzeugt | Rechtlich unproblematisch, kein Fandom-Material, darf ins Repo. |
| Lightmap in sRGB statt linear (ab 3a) | 8 Bit linear zeigt in dunklen Ecken Stufen; sRGB verteilt die Werte dorthin, beide Renderer dekodieren es nativ. |
| Statische Geometrie je Material und 12-m-Kachel zerlegt, höchstens 110 Primitive (ab 3a) | Kamera-Culling greift, Draw Calls bleiben unter 150 im Spielblick. |
| Geschosshöhe 4 m: Bausatzwände (3,12 m) werden in der Höhe gestreckt | Die Kollider und die Route aus Phase 3 bleiben unverändert. |
| Satteldächer ohne eigenen Kollider | Sie liegen nicht auf der Route; die Figur steht dort auf der Traufhöhe des Körperkolliders. |
| Laternen werfen nur im Bake Punktlicht | Zur Laufzeit kostet jedes Punktlicht Leistung; im Bake ist es kostenlos. |
| Texturen als WebP im GLB, Geometrie mit `EXT_meshopt_compression`, Positionen nicht quantisiert | Hält die 20 MiB; quantisierte Positionen würden Knoten-Transformationen einführen, die die Adapter beim Setzen von Positionen brechen. |
| Three rendert immer über `EffectComposer` (RenderPass → Bloom nur in `standard` → OutputPass) | Nur so mischt three den Nebel wie Babylon linear vor dem Tone Mapping; direkt auf den Bildschirm mischt three ihn danach. |
| Babylon bekommt die Lightmap über ein Hilfslicht mit `lightmapMode = LIGHTMAP_SPECULAR` | Babylon-PBR addiert `lightmapTexture` sonst ohne Albedo auf die Endfarbe (Quelle `pbrBlockFinalColorComposition`); über das Hilfslicht landet sie im diffusen Anteil und wird mit der Albedo multipliziert wie in three. |
| Prototypen unter `tools/m0/scene/` mit eigenem `package.json` und Vite, Port 5180 | Strikt getrennt vom Spielbuild; Ports 4200 und 8000 nutzt Sascha selbst. |
| Messergebnisse schickt die Seite per `POST /__m0/results` an den Vite-Server, der sie als JSON unter `tools/m0/scene/results/` ablegt | Tablet-Messungen landen ohne Abtippen im Repo. |
| ADR-Nummern 026–032 | Höchste vergebene Nummer 025, keine reservierten Nummern in geparkten Plänen (geprüft 15.12.2026). |
| Masterplan liegt unverändert unter `docs/planning/QUESTORIA_2_MASTERPLAN.md` | Stationen brauchen eine Quelle im Repo; Masterplan § 3.3 sieht diesen Ort vor. |

## Kontrakt zwischen den Phasen

**Szenen-Fixture (Phasen 3 und 3a liefern, Phasen 4 und 5 lesen):**

```
tools/m0/scene/
  package.json            # vite, typescript, @babylonjs/core, @babylonjs/loaders, three, @types/three
  vite.config.ts          # Port 5180, host: true, Seiten babylon.html und three.html, Middleware POST /__m0/results
  fixture/scene.json      # Quelle: Bauteile, Maße, Materialien, Bausatz-Fassaden, Licht, Spielobjekte, Iso-Raster
  fixture/build_fixture.py# Blender headless: scene.json -> public/fixture/*, public/assets/sky.hdr, ruft compress-fixture.mjs
  fixture/kit/            # Bausatz-Auszug (CC0): prepare_kit.py, parts/*.gltf+bin, textures/, LICENSE.txt
  scripts/compress-fixture.mjs     # meshopt-Kompression des GLB (Positionen bleiben FLOAT)
  public/fixture/fixture.glb       # statische Geometrie mit TEXCOORD_1 (UV2), je Material und Kachel, WebP-Texturen, EXT_meshopt_compression
  public/fixture/lightmap.png      # alles Licht außer direkter Sonne, sRGB, eine Atlas-Textur 2048 px für alle statischen Meshes
  public/fixture/meta.json         # Spielmetadaten (Format unten)
  public/assets/robot.glb          # Figur, CC0
  public/assets/sky.hdr            # aus Blenders Sky-Modell erzeugt, Equirect 1024 × 512, three-Konvention
  public/assets/audio/*.ogg        # collect, jump, land, finish
  assets/LICENSES.md               # Herkunft und Lizenz jeder Datei
  concept/ziel.webp                # Konzeptbild für den Soll-Ist-Vergleich
  replays/standard.json            # aufgezeichneter Lauf (Phase 4)
  results/                         # Messergebnisse (Phasen 4, 5, 7)
  src/core/                        # renderer-unabhängiger Spielkern (Phase 4)
  src/babylon/  src/three/         # Adapter (Phasen 4 und 5)
```

`meta.json` (Koordinaten rechtshändig, Y oben, Meter):

```json
{
  "version": 1,
  "scene_id": "kanalhof",
  "spawn": {"position": [0, 0, 0], "yaw_deg": 0},
  "colliders": [{"id": "house_a_body", "min": [0, 0, 0], "max": [1, 1, 1]}],
  "static_mesh_names": ["house_a_body"],
  "collectibles": [{"id": "orb_01", "position": [0, 1, 0], "radius_m": 0.6}],
  "required_collectibles": 8,
  "finish": {"id": "beacon", "min": [0, 0, 0], "max": [1, 1, 1]},
  "kill_y": -5,
  "checkpoints": [{"id": "cp_ground", "position": [0, 0, 0]}],
  "route": [{"position": [0, 0, 0], "jump": false, "wait_for_lift": false}],
  "moving_platform": {"id": "lift", "mesh_name": "lift", "size": [3, 0.4, 3], "from": [0, 0, 0], "to": [0, 4, 0], "period_s": 8},
  "character": {"asset": "assets/robot.glb", "height_m": 1.65, "radius_m": 0.3, "scale": 1, "clips": {"idle": "Idle", "run": "Running", "jump": "Jump", "land": "Idle"}},
  "sun": {"direction": [-0.58, -0.4226, -0.6957], "intensity": 3, "color": [1.0, 0.78, 0.55]},
  "lightmap": {"file": "fixture/lightmap.png", "uv_set": 1, "color_space": "srgb", "intensity": 0.5},
  "environment": {"file": "assets/sky.hdr", "intensity": 1.0, "baked_static_intensity": 0.0, "reflective_materials": ["water", "metal", "kit_glass", "MI_MetalOrnaments"]},
  "atmosphere": {"fog_density": 0.012, "horizon_color": [0.6, 0.5, 0.4], "bloom": {"threshold": 0.9, "strength": 0.35, "radius": 0.4}},
  "prefabs": {"house_a": "prefab_house_a"},
  "iso": {"cell_m": 3, "cols": 12, "rows": 12, "origin": [-18, 0, -18], "blocked_cells": [[0, 0]], "ghost": {"prefab": "house_a", "footprint_cells": [3, 2]}}
}
```

Die Zahlen sind Formatbeispiele; die echten Werte erzeugt `build_fixture.py` aus `scene.json`. Feldbedeutungen (Phase 3, verbindlich für Phasen 4 und 5; Langfassung in `tools/m0/scene/README.md`):

- `lightmap`: die PNG hält `srgb(min(1, Licht / intensity))` in 8 Bit; gebackenes Licht zur Laufzeit = Albedo × linear(Texel) × `intensity`. Babylon: Textur mit `gammaSpace = true`, `level = intensity`, eingespeist über ein Hilfslicht mit `lightmapMode = Light.LIGHTMAP_SPECULAR` (kein Faktor). three: `colorSpace = SRGBColorSpace`, `lightMapIntensity = intensity × π` (three teilt die Lightmap über `BRDF_Lambert` durch π). Die Lightmap enthält Himmel, Leuchten und Rückstrahlung, nicht die direkte Sonne.
- `environment`: `sky.hdr` ist Hintergrund und Umgebungslicht. Im Profil `baked` bekommen statische Materialien `baked_static_intensity` (0), Materialien aus `reflective_materials` und alle dynamischen Objekte `intensity` (1,0); im Profil `dynamic` alle Materialien `intensity`. Babylon `environmentIntensity` bzw. three `envMapIntensity` je Material.
- `atmosphere`: Nebel Exp2 mit `fog_density` und `horizon_color` (linear) in beiden Profilen und beiden Ansichten außer Iso; Bloom nur in der Qualitätsstufe `standard` mit `threshold`, `strength`, `radius`.
- `sun.color`: linear, multipliziert die Sonnenstärke.
- `sky.hdr`: Spalte u zeigt in glTF-Richtung (cos(2π(u−0,5)), ·, sin(2π(u−0,5))), oberste Zeile = Zenit — die Abbildung von three (`equirectUv`); Babylon prüft die Drehung selbst (`?shot=sun`).
- `moving_platform.from`/`to`: Mittelpunkt des Liftquaders, Standfläche liegt `size[1] / 2` darüber (hier 4 m und 8 m). Der Lift steht nicht in `colliders`.
- `prefabs.house_a`: Vorlagenobjekt im GLB auf y = −100, vom Adapter auszublenden und für den Ghost zu klonen.
- `spawn.yaw_deg`: 0 = Blick nach −Z, positiv dreht gegen den Uhrzeigersinn von oben gesehen.
- `character.scale`: Faktor auf `robot.glb`, damit die Figur `height_m` hoch ist (gemessen: 0,37).
- Sammeln: Kapsel der Figur (`radius_m`, `height_m`) überlappt die Kugel mit `collectibles[].radius_m`.

**Adapter-Schnittstelle (Phase 4 legt fest in `src/core/renderer.ts`, Phase 5 implementiert unverändert):** `init(canvas, meta, opts)`, `load(onProgress)`, `setLighting('baked' | 'dynamic')`, `setView('game' | 'iso')`, `setQuality('tablet' | 'standard')`, `syncFrame(state)`, `pickGround(clientX, clientY)`, `stats()` mit `drawCalls` und `triangles`, `render()`, `dispose()`. Der Kern ruft nur diese Methoden; kein Kernmodul importiert Babylon oder Three.

**Messdatei (`results/<renderer>-<geraet>-<zeit>.json`):** `renderer`, `renderer_version`, `device` (User-Agent, `devicePixelRatio`, Canvasgröße, GPU-Kennung), `lighting`, `view`, `quality`, `load_ms` (`cold`, `warm`), `frame_ms` (`p50`, `p95`, `p99`, `max`), `spikes_over_100ms`, `draw_calls`, `triangles`, `heap_mb` (Start, Ende, `null` wenn der Browser es nicht liefert), `scene_switches` (Anzahl, Heap je Durchgang), `duration_s`, `run` (`replay` oder `free`), `completed`, `collected`, `elapsed_ms`, `retries`, `notes`.

## Gemeinsame Messregeln

Messwerte nur von echten Geräten als Tablet-Beleg; Emulation und Headless-Läufe sind gekennzeichnet und zählen nur als Funktionsprobe. Ziel 60 FPS, auf dem Tablet mindestens stabile 30 FPS, p95 der Bilddauer höchstens 33,3 ms in drei Minuten ohne Ladephase. Erstes Paket aus Fixture, Figur, Texturen, HDRI und Tönen höchstens 20 MiB. Touchflächen mindestens 48 CSS-Pixel. Kein Messwert wird erfunden: fehlt ein Gerät, bleibt das Feld offen.

## Gesamtabnahme

- [x] Sieben ADRs (026–032) beschreiben Produktmodell, Autorenebene, Besitz und Beiträge, geschützte Auslieferung, Release-Schnitt, Spielstandrevisionen und den gewählten Renderer; AGENTS.md, PROJECT.md und Glossar widersprechen ihnen nicht mehr.
- [ ] Dasselbe Fixture ist in Babylon und Three steuerbar und abschließbar (30–60 Sekunden, Sammeln, Sprung, Ziel, Retry, Ton, Effekte), in beiden Lichtprofilen und in der isometrischen Ansicht mit Platzierungs-Ghost.
- [ ] Messprotokoll mit Screenshots, Replay, Gerät, Bilddauer, Ladezeit, Speicher und Szenenwechseln für Desktop und Tablet liegt vor. Desktop und Smartphone stehen im [Messbericht](REPORT.md). Tabletfreigabe und freies Spiel bleiben offen.
- [x] Der lokale Questoria-MCP-Endpunkt liefert nach OAuth-Anmeldung `get_capabilities`; ohne Anmeldung und mit reiner Spielersitzung scheitert der Zugriff. Strato-Probe (Upload-Grenzen, Staging außerhalb des Webroots, atomarer Release-Zeiger, geschützter Abruf) ist durchgeführt oder als offen benannt.
- [x] Genau ein produktiver 3D-Renderer ist vorläufig gewählt und begründet. Bake-Werkzeug und 2,5D-Rückfall sind entschieden. [ADR-032](../../decisions/032-renderer-licht-und-25d.md)

## Wackelstellen

- ✅ Blender-Lightmap im glTF geprüft. In Phase 3a haben alle 85 statischen Primitive ein zweites UV-Set.
- ✅ `RobotExpressive.glb`: geprüft in Phase 3 — Lizenz CC0 laut README im three.js-Ordner; die Clips `Idle`, `Running`, `Jump` stehen in der Datei (insgesamt 14 Clips, darunter auch `Walking` und `WalkJump`).
- ✅ Phase 3a mit Cycles-Vergleichsbildern und `check:fixture` geprüft. Die 12-m-Kacheln ergeben 211.108 statische Dreiecke und 85 Primitive.
- 🟡 Babylon-Feinheiten (Phase 4): Drehung der `HDRCubeTexture` gegen die three-Konvention und der Farbraum von `scene.fogColor` sind nicht im Quelltext belegt; Phase 4 prüft per `?shot=sun` und Screenshot.
- 🟡 Für die Strato-Probe fehlt ein bestätigter eigener Zielordner mit eigener Datenbank. Die lokale Abnahme ist abgeschlossen.

## Summary

Babylon.js ist bis zum Zieltablet-Lauf vorläufig gewählt. Blender/Cycles bleibt für die Lightmap, die isometrische Ansicht verwendet dieselbe 3D-Szene. Die lokalen MCP-Clients übertragen Bilder über beide Probewege. [Messbericht](REPORT.md)

## Files touched

Phase 8 dokumentiert die Ergebnisse im Plan, in ADR-032 und ADR-027, im Agenten-Hub, in der Projektbeschreibung, in der Code-Übersicht und in STATE.md. Die Geräteprotokolle und das Auswertungsskript liegen unter `tools/m0/scene/`.

## Commits

M0-Grundlagen: `8fcce40`, `a858e92`, `29d58e0`, `46dc1b1`. Prototypen und lokaler MCP: `6525b94`, `81c1a5d`, `a14cdef`. Phase 8: `docs(m0): Renderer entscheiden und Bericht` auf `master`.

## Deviations from plan

Smartphone statt Zieltablet im Gerätelauf. Ohne freie Läufe bleiben subjektive Abnahme, Touch und thermisches Verhalten offen. Ohne freigegebenes isoliertes Strato-Ziel bleiben Fernmessungen und Aufräumen offen. Deshalb bleibt M0 im Planungsordner.

## Follow-ups

- M0-Abnahme: Auf einem echten Zieltablet beide Renderer im Profil `tablet` vergleichen und freies Spiel, Touch-Platzierung, Beleuchtung und Lichthöfe nach [Messanleitung](../../../tools/m0/scene/MESSEN.md) dokumentieren. Danach Rendererfreigabe entscheiden.
- Strato: Nach Freigabe eines isolierten Zielordners mit eigener Datenbank Fernprobe, Web-Clients und Abrufdauer mit und ohne MySQL-Prüfung nachholen. Eine kurzlebige Zugriffsfreigabe nur bei gemessenem Bedarf in ADR-029 prüfen. Aufräumen im Testbereich braucht ein Go für das benannte Ziel.
- Bibliothek: Den offenen Three-Befund zur Umgebungslichtstärke in [FINDINGS.md](FINDINGS.md) bei der Session-Retrospektive übernehmen.
- M1: Neue Testwelt über MCP bauen (Entscheidung vom 15.12.2026). Eigener Plan und eigener Auftrag.

- M1: Galaxie auf den Weltkatalog aus der Datenbank umstellen; danach `data/main_hub.json`, `data/hub/` und das Deploy-Ziel `content` entfernen (Entscheidung 15.12.2026, siehe ADR-030). Welt-Ablage in Drive und `data/themes/` sind am 15.12.2026 schon gelöscht; die Avatare bleiben in Drive (öffentliches Repo) und brauchen in M1 einen Auslieferungsweg ohne `deploy.cmd content`. Authoring-Toolkit und die Skills `krea2-bilder`, `flux2-bilder`, `vertonung` verweisen noch auf `data/themes/` als Ablage und müssen auf den MCP-Weg umgestellt werden.
- M2: Auftrags-Queue für Bild, Sprache und Musik bauen (Web-Agent stellt ein, Desktop-Agent holt ab und erzeugt lokal; festgelegt 15.12.2026, siehe ADR-027). Vorher das Musik-Werkzeug entscheiden: lokales Modell, Bezahl-API mit Budget oder lizenzfreie Bibliothek.
