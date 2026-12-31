#!/usr/bin/env bash
# Technische Regelprobe, kein Browser-Spieltest und keine Produktionszugriffe.
set -euo pipefail
cd "$(dirname "$0")/../.."
probe_dir="$(mktemp -d)"
trap 'rm -rf "$probe_dir"' EXIT
printf '[1/4] Browser-Regeln bündeln\n'
node - "$probe_dir/runtime.mjs" <<'JS'
const es = require('./frontend/node_modules/esbuild');
const path = require('node:path');
es.build({entryPoints:['tools/learning/runtime-probe.ts'],bundle:true,format:'esm',platform:'node',outfile:process.argv[2],plugins:[{name:'ersatz',setup(b){b.onResolve({filter:/^@angular\//},()=>({path:path.resolve('tools/m3/ng-stub.ts')}));b.onResolve({filter:/save-journal$/},()=>({path:path.resolve('tools/m3/journal-stub.ts')}))}}]}).catch(()=>process.exit(1));
JS
printf '[2/4] Laufbindung, Ziehung und Lernherkunft\n'
node "$probe_dir/runtime.mjs"
printf '[3/4] Autoren-Graph und PHP-Poolprüfung (SQLite, keine produktiven Daten)\n'
"${PHP_BIN:-php}" tools/learning/pools-probe.php
printf '[4/4] Profilgetrennte fachliche Evidenz und Spielregeln (SQLite)\n'
"${PHP_BIN:-php}" tools/learning/evidence-reader-probe.php
