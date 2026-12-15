# 5 · Three-Prototyp gegen denselben Kern

## Kontext

- [README](README.md): „Kontrakt zwischen den Phasen“, „Gemeinsame Messregeln“.
- [Phase 4](phase-4-babylon.md) mit Report-Back; Referenzumsetzung `tools/m0/scene/src/babylon/adapter.ts`, Schnittstelle `src/core/renderer.ts`, Screenshots `results/screens/babylon-*.png`.
- three.js-Doku: `GLTFLoader` mit `setMeshoptDecoder`, `HDRLoader` bzw. `RGBELoader` (je nach installierter Version) mit `PMREMGenerator`, `MeshStandardMaterial.lightMap` und `Texture.channel`, `FogExp2`, `EffectComposer`, `RenderPass`, `UnrealBloomPass`, `OutputPass`, `WebGLRenderer.info`, `OrthographicCamera`, `AnimationMixer`, `Raycaster`.
- three-Quelle (belegt 15.12.2026, three 0.187.0): `fog_fragment` steht im Shader nach `tonemapping_fragment` und `colorspace_fragment`; beim Zeichnen direkt auf den Bildschirm mischt three den Nebel also nach dem Tone Mapping. In ein Render-Target zeichnet three linear ohne Tone Mapping — deshalb läuft das Bild immer über `EffectComposer`, und `OutputPass` macht Tone Mapping und sRGB am Ende, wie Babylon. Die Lightmap verrechnet three als Bestrahlungsstärke und teilt über `BRDF_Lambert` durch π (FINDINGS, Eintrag → Phase 5).
- Vault-Fehlerklassen wie Phase 4: `typescript.md`, `vite.md`, `edge-headless.md` (Abschnitte „Fehlerklassen“). 🔴 Headless-Edge nur mit Slot-Profil.

## Abnahme

- `three.html` erfüllt jede Abnahmezeile aus Phase 4 mit demselben Kern, ohne eine Datei unter `src/core/` zu ändern. Muss der Kern doch angepasst werden, ist die Änderung in beiden Adaptern nachgezogen und im Report-Back begründet.
- Dieselbe `replays/standard.json` liefert in Three dieselben Werte für `collected`, `completed` und `elapsed_ms` wie in Babylon (Simulation läuft im Kern, Abweichung wäre ein Kernfehler).
- Screenshots `results/screens/three-*.png` für dieselben drei Fotopositionen und beide Lichtprofile; Report-Back vergleicht sie Bild für Bild mit den Babylon-Aufnahmen (Lichtwirkung, Schattenkante, Materialwirkung, Wasser, Leuchten) und nennt jede sichtbare Abweichung samt Ursache.
- Gleiche Einstellungen wie Babylon: Pixeldichte- und Schattenkartengrößen je Qualitätsstufe, PCF-Schatten, Umgebung je Material nach README-Feld `environment`, Lightmap in sRGB auf UV-Satz 1, Nebel und Bloom aus `meta.atmosphere`, Bloom nur in `standard`.
- `?shot=sun` zeigt die hellste Himmelsstelle innerhalb der mittleren 30 % der Bildbreite (`results/screens/three-sun.png`), ohne den Himmel zu drehen.

## Arbeitsschritte

- [ ] `three.html` und `src/three/main.ts` analog zu `babylon.html` und dem Babylon-Einstieg, gleiche HUD- und Messbausteine aus `src/core/`.
- [ ] **`src/three/adapter.ts`:** `WebGLRenderer` (WebGL2) mit `setPixelRatio(min(devicePixelRatio, Obergrenze der Qualitätsstufe))`, `outputColorSpace = SRGBColorSpace`, `toneMapping = ACESFilmicToneMapping` wie in Babylon (Babylon-Report-Back nennt den Wert; beide gleich halten). Bild immer über `EffectComposer` mit HalfFloat-Render-Target (`samples` 4 in `standard`, 0 in `tablet`): `RenderPass` → `UnrealBloomPass(Auflösung, strength, radius, threshold)` aus `meta.atmosphere.bloom` nur in `standard` → `OutputPass`. `GLTFLoader.setMeshoptDecoder(MeshoptDecoder)` aus `three/addons/libs/meshopt_decoder.module.js`. Himmel: `sky.hdr` per HDR-Loader, `mapping = EquirectangularReflectionMapping`, `scene.background` = diese Textur (ohne Drehung), `scene.environment` = `PMREMGenerator.fromEquirectangular(...)`. Nebel außer in Iso: `scene.fog = new FogExp2(farbe, meta.atmosphere.fog_density)`, Farbe per `color.setRGB(r, g, b, LinearSRGBColorSpace)` aus `horizon_color`. Lightmap: `TextureLoader`, `flipY = false` (glTF-UV), `colorSpace = SRGBColorSpace`, `channel = 1`. Profil `baked`: für jedes Material eines Meshes aus `static_mesh_names` `lightMap` setzen, `lightMapIntensity = meta.lightmap.intensity × Math.PI`, `envMapIntensity` je Material nach README-Feld `environment` (statisch 0, `reflective_materials` und dynamische Objekte 1); nur Figur und Aufzug werfen Schatten. Profil `dynamic`: `lightMap = null`, `envMapIntensity` überall `meta.environment.intensity`, alle Meshes werfen und empfangen. `DirectionalLight` aus `meta.sun` (Farbe `sun.color`, Stärke `sun.intensity`), `shadowMap.type = PCFShadowMap`. `?shot=sun` aus `src/core/camera.ts` unverändert nutzen. Figur mit `AnimationMixer`, Überblendung 0,15 s. Kugel-Effekt beim Einsammeln wie in Babylon (kurzer Partikelstoß, z. B. `Points` mit Ausblendung). Iso mit `OrthographicCamera`; Ghost als halbtransparente Kopie von `prefab_house_a`, gesetzte Gebäude als `InstancedMesh` oder Klone. `pickGround` per `Raycaster` gegen die Ebene y = 0. `stats()` aus `renderer.info.render.calls` und `.triangles` (Zähler je Bild zurücksetzen). `dispose()` gibt Geometrien, Materialien, Texturen, `PMREMGenerator`, Renderer und Listener frei.
- [ ] Funktionsprobe wie Phase 4 (Build, Preview, sechs Screenshots plus `three-sun.png` mit Slot-Profil, Mobil-Emulation); Messprogramm einmal headless laufen lassen und die Dateien als Funktionsprobe kennzeichnen.
- [ ] `tools/m0/scene/MESSEN.md` um die Three-Seite ergänzen (Reihenfolge am Gerät: Babylon, dann Three, dazwischen Browser neu starten).
- [ ] Prüfweg und Befunde unten im Report-Back, Folgeaufgaben in FINDINGS.md. Commit direkt auf `master`: `feat(m0): Three-Prototyp`.

## Report-Back
