const esbuild = require('../../frontend/node_modules/esbuild');
const path = require('node:path');
const stub = path.join(__dirname, '../m3/ng-stub.ts');
const journal = path.join(__dirname, '../m3/journal-stub.ts');
esbuild.build({
  entryPoints: [path.join(__dirname, 'run.ts')],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
  logLevel: 'warning',
  plugins: [{
    name: 'ersatz',
    setup(build) {
      build.onResolve({ filter: /^@angular\// }, () => ({ path: stub }));
      build.onResolve({ filter: /(save-journal|savegame-codec)$/ }, () => ({ path: journal }));
    },
  }],
}).then((result) => {
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(require, module, module.exports);
}).catch(() => process.exit(1));
