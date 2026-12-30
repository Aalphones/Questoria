// Bündelt die echten Stadtregeln samt Journal-Abgleich und Spielstand-Leser, damit die Probe in Node damit rechnet.
// Angular und das Browser-Journal ersetzen die Stummel aus tools/m3.
const path = require('node:path');
const esbuild = require('../../frontend/node_modules/esbuild');

const stubs = path.join(__dirname, '../m3');

async function loadRules() {
  const { outputFiles } = await esbuild.build({
    stdin: {
      contents: `export * from './services/city.rules';
        export * from './services/city-paint.rules';
        export * from './services/city-collection.rules';
        export * from './services/city-catalog.rules';
        export * from './services/strategy-core/housing';
        export * from './services/city-work.rules';
        export * from './services/city-share.rules';
        export * from './services/economy.rules';
        export * from './services/catalog.rules';
        export * from './services/base-view.rules';
        export * from './features/city/city-note/city-note.views';
        export * from './services/world-actions';
        export * from './services/save-reconcile';
        export * from './services/savegame-codec';
        export { EMPTY_SAVEGAME_STATE } from './models/savegame.types';`,
      resolveDir: path.join(__dirname, '../../frontend/src/app'),
      loader: 'ts',
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    logLevel: 'warning',
    plugins: [
      {
        name: 'ersatz',
        setup(build) {
          build.onResolve({ filter: /^@angular\// }, () => ({ path: path.join(stubs, 'ng-stub.ts') }));
          build.onResolve({ filter: /save-journal$/ }, () => ({ path: path.join(stubs, 'journal-stub.ts') }));
        },
      },
    ],
  });
  const bundled = { exports: {} };
  new Function('module', 'exports', outputFiles[0].text)(bundled, bundled.exports);
  return bundled.exports;
}

module.exports = { loadRules };
