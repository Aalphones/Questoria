// Bündelt die echten Spielregeln und die Abschnitte des Probestücks, damit die Messwerkzeuge in Node damit rechnen.
const path = require('node:path');
const esbuild = require('../../frontend/node_modules/esbuild');

const { outputFiles } = esbuild.buildSync({
  stdin: {
    contents: `export * from './events/platformer/physics';
      export * from './events/platformer/level';
      export * from './events/platformer/fixed-step';
      export * from './events/platformer/powers';
      export * from './events/platformer/skills';
      export * from './events/platformer/units';
      export * from './probe/levels';`,
    resolveDir: path.join(__dirname, '../../frontend/src/app/features'),
    loader: 'ts',
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
});
const bundled = { exports: {} };
new Function('module', 'exports', outputFiles[0].text)(bundled, bundled.exports);

module.exports = bundled.exports;
