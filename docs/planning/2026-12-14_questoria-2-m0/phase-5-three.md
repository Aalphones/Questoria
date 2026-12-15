# 5 · Three-Prototyp gegen denselben Kern

## Kontext

- [README](README.md): „Kontrakt zwischen den Phasen“, „Gemeinsame Messregeln“.
- [Phase 4](phase-4-babylon.md) mit Report-Back; Referenzumsetzung `tools/m0/scene/src/babylon/adapter.ts`, Schnittstelle `src/core/renderer.ts`, Screenshots `results/screens/babylon-*.png`.
- three.js-Doku: `GLTFLoader`, `HDRLoader` bzw. `RGBELoader` (je nach installierter Version) mit `PMREMGenerator`, `MeshStandardMaterial.lightMap` und `Texture.channel`, `WebGLRenderer.info`, `OrthographicCamera`, `AnimationMixer`, `Raycaster`.
- Vault-Fehlerklassen wie Phase 4: `typescript.md`, `vite.md`, `edge-headless.md` (Abschnitte „Fehlerklassen“). 🔴 Headless-Edge nur mit Slot-Profil.

## Abnahme

- `three.html` erfüllt jede Abnahmezeile aus Phase 4 mit demselben Kern, ohne eine Datei unter `src/core/` zu ändern. Muss der Kern doch angepasst werden, ist die Änderung in beiden Adaptern nachgezogen und im Report-Back begründet.
- Dieselbe `replays/standard.json` liefert in Three dieselben Werte für `collected`, `completed` und `elapsed_ms` wie in Babylon (Simulation läuft im Kern, Abweichung wäre ein Kernfehler).
- Screenshots `results/screens/three-*.png` für dieselben drei Fotopositionen und beide Lichtprofile; Report-Back vergleicht sie Bild für Bild mit den Babylon-Aufnahmen (Lichtwirkung, Schattenkante, Materialwirkung, Wasser, Leuchten) und nennt jede sichtbare Abweichung samt Ursache.
- Gleiche Einstellungen wie Babylon: Pixeldichte- und Schattenkartengrößen je Qualitätsstufe, PCF-Schatten, Umgebungsfaktor 0,3 im Profil `baked`, Lightmap linear auf UV-Satz 1.

## Arbeitsschritte

- [ ] `three.html` und `src/three/main.ts` analog zu `babylon.html` und dem Babylon-Einstieg, gleiche HUD- und Messbausteine aus `src/core/`.
- [ ] **`src/three/adapter.ts`:** `WebGLRenderer` (WebGL2) mit `setPixelRatio(min(devicePixelRatio, Obergrenze der Qualitätsstufe))`, `outputColorSpace = SRGBColorSpace`, Tone Mapping ACES wie in Babylon gewählt (Babylon-Report-Back nennt den Wert; beide gleich halten). Umgebung aus `sky.hdr` über `PMREMGenerator`. Profil `baked`: für jedes Material eines Meshes aus `static_mesh_names` `lightMap` = `lightmap.png` mit `channel = 1` und linearem Farbraum, `envMapIntensity = 0.3`; nur Figur und Aufzug werfen Schatten. Profil `dynamic`: keine Lightmap, `envMapIntensity = 1`, alle Meshes werfen und empfangen. `DirectionalLight` aus `meta.sun`, `shadowMap.type = PCFShadowMap`. Figur mit `AnimationMixer`, Überblendung 0,15 s. Kugel-Effekt beim Einsammeln wie in Babylon (kurzer Partikelstoß, z. B. `Points` mit Ausblendung). Iso mit `OrthographicCamera`; Ghost als halbtransparente Kopie von `prefab_house_a`, gesetzte Gebäude als `InstancedMesh` oder Klone. `pickGround` per `Raycaster` gegen die Ebene y = 0. `stats()` aus `renderer.info.render.calls` und `.triangles` (Zähler je Bild zurücksetzen). `dispose()` gibt Geometrien, Materialien, Texturen, `PMREMGenerator`, Renderer und Listener frei.
- [ ] Funktionsprobe wie Phase 4 (Build, Preview, sechs Screenshots mit Slot-Profil, Mobil-Emulation); Messprogramm einmal headless laufen lassen und die Dateien als Funktionsprobe kennzeichnen.
- [ ] `tools/m0/scene/MESSEN.md` um die Three-Seite ergänzen (Reihenfolge am Gerät: Babylon, dann Three, dazwischen Browser neu starten).
- [ ] Prüfweg und Befunde unten im Report-Back, Folgeaufgaben in FINDINGS.md. Commit direkt auf `master`: `feat(m0): Three-Prototyp`.

## Report-Back
