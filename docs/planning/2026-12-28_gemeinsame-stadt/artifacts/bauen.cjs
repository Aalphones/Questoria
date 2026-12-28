// Baut den Entwurf zu einer einzigen HTML-Datei mit eingebetteten Bildern und Schriften.
// Aufruf: node bauen.cjs <Bildordner> <Zieldatei>
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const [images, target] = process.argv.slice(2);
if (!images || !target) throw new Error('Aufruf: node bauen.cjs <Bildordner> <Zieldatei>');

const types = { webp: 'image/webp', woff2: 'font/woff2' };
const page = readFileSync(join(__dirname, 'stadt.html'), 'utf8').replace(
  /\{\{([\w-]+\.(webp|woff2))\}\}/g,
  (_, file, extension) => `data:${types[extension]};base64,${readFileSync(join(images, file)).toString('base64')}`,
);
writeFileSync(target, page);
console.log(`${target} · ${Math.round(page.length / 1024)} KB`);
