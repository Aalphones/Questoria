// Bündelt die echten Spielregeln und liest die Prüflevel aus levels/, damit die Messwerkzeuge in Node damit rechnen.
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('../../frontend/node_modules/esbuild');

const { outputFiles } = esbuild.buildSync({
  stdin: {
    contents: `export * from './events/platformer/physics';
      export * from './events/platformer/level';
      export * from './events/platformer/fixed-step';
      export * from './events/platformer/powers';
      export * from './events/platformer/skills';
      export * from './events/platformer/units';`,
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

/** Drei Level, an denen Bewegung und Kräfte gemessen werden: Dächer, Turm (nur mit Schirm), Hof (nur mit Laterne). */
const SECTION_IDS = ['roofs', 'tower', 'yard'];
const sections = Object.fromEntries(SECTION_IDS.map((id) => {
  const { rows, houses, climbColumns } = require(`./levels/${id}.json`);
  return [id, { level: bundled.exports.parseLevel(rows, climbColumns === undefined ? {} : { climbColumns }), houses }];
}));

/** Ganze Level wie im Content, dazu das Urteil, das Browser und Server fällen müssen. */
const COURSE_IDS = fs
  .readdirSync(path.join(__dirname, 'levels'))
  .map((file) => path.basename(file, '.json'))
  .filter((id) => !SECTION_IDS.includes(id));

module.exports = {
  ...bundled.exports,
  SECTION_IDS,
  sectionOf: (id) => sections[id],
  COURSE_IDS,
  readCourse: (file) => JSON.parse(fs.readFileSync(file, 'utf8')),
  fileOf: (id) => path.join(__dirname, 'levels', `${id}.json`),
};
