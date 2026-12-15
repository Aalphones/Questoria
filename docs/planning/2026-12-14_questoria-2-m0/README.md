# Questoria 2.0 – M0 · Architektur, 3D-Spielprobe und Strato-MCP

Freigegeben am 14.12.2026, am 15.12.2026 auf [Masterplan Revision 4](../QUESTORIA_2_MASTERPLAN.md) umgestellt (§ 9 „M0“, § 7, § 5.6, § 12.1). M0 beweist, dass eine steuerbare 3D-Szene mit echtem Spielziel auf Tablet und Desktop trägt, entscheidet genau einen 3D-Renderer und legt Architektur und Autorenzugang fest. Kein Produktivdeploy, keine M1-Funktionen, kein produktiver Schreibzugriff über MCP.

| Nr. | Phase | Komplexität | Stand |
|---|---|---|---|
| 1 | [Spielstand und Karten prüfen](phase-1-bestand.md) | standard | erledigt (Bestand erhoben) |
| 2 | [Architekturentscheidungen festschreiben](phase-2-architektur.md) | heikel | erledigt |
| 3 | [Szenen-Fixture, Assets und Licht-Bake](phase-3-szene.md) | heikel | erledigt |
| 4 | [Spielkern und Babylon-Prototyp](phase-4-babylon.md) | heikel | offen |
| 5 | [Three-Prototyp gegen denselben Kern](phase-5-three.md) | standard | offen |
| 6 | [PHP-MCP mit OAuth und Strato-Probe](phase-6-mcp-strato.md) | heikel | offen |
| 7 | [Geräte- und Clientlauf (Sascha)](phase-7-geraetelauf.md) | – | offen |
| 8 | [Renderer entscheiden und Bericht](phase-8-bericht.md) | standard | offen |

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
| Lightmap trägt nur indirektes diffuses Licht; Sonne und Schatten bleiben in Echtzeit | Gleiches Verhalten in Babylon und Three ohne Ausschlusslisten pro Licht; kein doppelt addiertes Licht; bewegte Figur wirft echte Schatten. |
| Nur CC0-Assets: Figur `RobotExpressive.glb` (three.js-Beispiele), Texturen ambientCG, HDRI Poly Haven, Töne Kenney | Rechtlich unproblematisch, kein Fandom-Material, darf ins Repo. |
| Prototypen unter `tools/m0/scene/` mit eigenem `package.json` und Vite, Port 5180 | Strikt getrennt vom Spielbuild; Ports 4200 und 8000 nutzt Sascha selbst. |
| Messergebnisse schickt die Seite per `POST /__m0/results` an den Vite-Server, der sie als JSON unter `tools/m0/scene/results/` ablegt | Tablet-Messungen landen ohne Abtippen im Repo. |
| ADR-Nummern 026–032 | Höchste vergebene Nummer 025, keine reservierten Nummern in geparkten Plänen (geprüft 15.12.2026). |
| Masterplan liegt unverändert unter `docs/planning/QUESTORIA_2_MASTERPLAN.md` | Stationen brauchen eine Quelle im Repo; Masterplan § 3.3 sieht diesen Ort vor. |

## Kontrakt zwischen den Phasen

**Szenen-Fixture (Phase 3 liefert, Phasen 4 und 5 lesen):**

```
tools/m0/scene/
  package.json            # vite, typescript, @babylonjs/core, @babylonjs/loaders, three, @types/three
  vite.config.ts          # Port 5180, host: true, Seiten babylon.html und three.html, Middleware POST /__m0/results
  fixture/scene.json      # Quelle: Bauteile, Maße, Materialien, Spielobjekte, Iso-Raster
  fixture/build_fixture.py# Blender headless: scene.json -> public/fixture/*
  public/fixture/fixture.glb       # statische Geometrie mit TEXCOORD_1 (UV2), PBR-Materialien eingebettet
  public/fixture/lightmap.png      # indirektes diffuses Licht, eine Atlas-Textur 2048 px für alle statischen Meshes
  public/fixture/meta.json         # Spielmetadaten (Format unten)
  public/assets/robot.glb          # Figur, CC0
  public/assets/sky.hdr            # HDRI 1k, CC0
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
  "sun": {"direction": [-0.4, -1, -0.3], "intensity": 3},
  "lightmap": {"file": "fixture/lightmap.png", "uv_set": 1, "color_space": "linear", "intensity": 0.5},
  "prefabs": {"house_a": "prefab_house_a"},
  "iso": {"cell_m": 3, "cols": 12, "rows": 12, "origin": [-18, 0, -18], "blocked_cells": [[0, 0]], "ghost": {"prefab": "house_a", "footprint_cells": [3, 2]}}
}
```

Die Zahlen sind Formatbeispiele; die echten Werte erzeugt `build_fixture.py` aus `scene.json`. Feldbedeutungen (Phase 3, verbindlich für Phasen 4 und 5; Langfassung in `tools/m0/scene/README.md`):

- `lightmap.intensity`: die Lightmap ist linear in 8 Bit gespeichert und durch diesen Faktor geteilt; indirektes Licht zur Laufzeit = Albedo × Texel × `intensity`.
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

- [ ] Sieben ADRs (026–032) beschreiben Produktmodell, Autorenebene, Besitz und Beiträge, geschützte Auslieferung, Release-Schnitt, Spielstandrevisionen und den gewählten Renderer; AGENTS.md, PROJECT.md und Glossar widersprechen ihnen nicht mehr.
- [ ] Dasselbe Fixture ist in Babylon und Three steuerbar und abschließbar (30–60 Sekunden, Sammeln, Sprung, Ziel, Retry, Ton, Effekte), in beiden Lichtprofilen und in der isometrischen Ansicht mit Platzierungs-Ghost.
- [ ] Messprotokoll mit Screenshots, Replay, Gerät, Bilddauer, Ladezeit, Speicher und Szenenwechseln für Desktop und Tablet liegt vor; ohne echtes Tablet bleibt die Tabletfreigabe offen.
- [ ] Der lokale Questoria-MCP-Endpunkt liefert nach OAuth-Anmeldung `get_capabilities`; ohne Anmeldung und mit reiner Spielersitzung scheitert der Zugriff. Strato-Probe (Upload-Grenzen, Staging außerhalb des Webroots, atomarer Release-Zeiger, geschützter Abruf) ist durchgeführt oder als offen benannt.
- [ ] Genau ein produktiver 3D-Renderer ist gewählt und begründet; Bake-Werkzeug und 2,5D-Rückfall sind entschieden.

## Wackelstellen

- ✅ Blender-Lightmap im glTF: geprüft in Phase 3 — `npm run check:fixture` findet `TEXCOORD_1` in allen zehn statischen Meshes von `fixture.glb`.
- ✅ `RobotExpressive.glb`: geprüft in Phase 3 — Lizenz CC0 laut README im three.js-Ordner; die Clips `Idle`, `Running`, `Jump` stehen in der Datei (insgesamt 14 Clips, darunter auch `Walking` und `WalkJump`).
- 🟡 Strato-Testbereich: ob ein isoliertes Ziel existiert, ist ungeklärt. Phase 6 schließt lokal ab und benennt die Fernprobe als offen, falls nicht.

## Summary

## Files touched

## Commits

## Deviations from plan

## Follow-ups

- M1: Galaxie auf den Weltkatalog aus der Datenbank umstellen; danach `data/main_hub.json`, `data/hub/` und das Deploy-Ziel `content` entfernen (Entscheidung 15.12.2026, siehe ADR-030). Welt-Ablage in Drive und `data/themes/` sind am 15.12.2026 schon gelöscht; die Avatare bleiben in Drive (öffentliches Repo) und brauchen in M1 einen Auslieferungsweg ohne `deploy.cmd content`. Authoring-Toolkit und die Skills `krea2-bilder`, `flux2-bilder`, `vertonung` verweisen noch auf `data/themes/` als Ablage und müssen auf den MCP-Weg umgestellt werden.
- M2: Auftrags-Queue für Bild, Sprache und Musik bauen (Web-Agent stellt ein, Desktop-Agent holt ab und erzeugt lokal; festgelegt 15.12.2026, siehe ADR-027). Vorher das Musik-Werkzeug entscheiden: lokales Modell, Bezahl-API mit Budget oder lizenzfreie Bibliothek.
