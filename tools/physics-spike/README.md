# Physik-Solver-Spike (nur Vergleichswerkzeug)
Keine Abhängigkeit des produktiven Frontends. Voraussetzungen Node 24, das bereits per npm ci eingerichtete frontend (esbuild für Bundlevergleich).
```sh
cd tools/physics-spike
npm ci --ignore-scripts --no-audit --no-fund
node probe.mjs
node awake.mjs
node rapier-extra.mjs
node bundle.mjs
```
Siehe ../../docs/planning/2027-01-01_physics-core.md; echte Headless-Laufzeiten sind umgebungsabhängig, nicht automatisch ein Mobil-/Browserwert. Der erwartete fehlende WASM-Loader des normalen Rapier-Builds wird bewusst protokolliert. Keine Spiele/Spielstände/Rewards angefasst. Vergleichskandidaten bleiben aus dem Frontend-Lock ausgeschlossen.
