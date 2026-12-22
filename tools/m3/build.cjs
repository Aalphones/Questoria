// Bündelt probe.ts mit den Browser-Regeln für Node. Angular selbst wird durch Stummel ersetzt (ng-stub.ts, journal-stub.ts).
const path = require('node:path');
const esbuild = require('../../frontend/node_modules/esbuild');

const stub = path.join(__dirname, 'ng-stub.ts');
const stubs = /(save-journal|savegame-codec)$/;
esbuild
  .build({
    entryPoints: [path.join(__dirname, 'probe.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: path.join(process.argv[2] || __dirname, 'probe.mjs'),
    logLevel: 'warning',
    plugins: [
      {
        name: 'ersatz',
        setup(build) {
          build.onResolve({ filter: /^@angular\// }, () => ({ path: stub }));
          build.onResolve({ filter: stubs }, () => ({ path: path.join(__dirname, 'journal-stub.ts') }));
        },
      },
    ],
  })
  .catch(() => process.exit(1));
