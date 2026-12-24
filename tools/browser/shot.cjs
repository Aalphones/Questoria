// Bildschirmfoto einer Seite.
// Aufruf: node tools/browser/shot.cjs <route|url> <ziel.png> [--size 390x844] [--mobile]
// Eine Route wie probe kommt aus dem gebauten Frontend (ohne führenden Schrägstrich, Git Bash macht daraus sonst einen
// Windows-Pfad), eine http-Adresse wird direkt geöffnet.
const { parseArgs } = require('node:util');
const { openPage, serve, withBrowser } = require('./lib.cjs');

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { size: { type: 'string', default: '1280x800' }, mobile: { type: 'boolean', default: false } },
  });
  const [target, file] = positionals;
  if (!target || !file) throw new Error('Aufruf: node tools/browser/shot.cjs <route|url> <ziel.png> [--size 390x844] [--mobile]');
  if (/^[A-Za-z]:/.test(target)) throw new Error('Route ohne führenden Schrägstrich angeben, z. B. probe.');
  const [width, height] = values.size.split('x').map(Number);

  const server = target.startsWith('http') ? null : await serve();
  try {
    await withBrowser(async (browser) => {
      const { page, errors } = await openPage(browser, { width, height, isMobile: values.mobile });
      await page.goto(server ? `${server.url}/${target.replace(/^\/+/, '')}` : target, { waitUntil: 'networkidle0' });
      await page.screenshot({ path: file });
      console.log(`${file} · ${page.url()} · ${errors.length} Fehler in der Konsole`);
      for (const error of errors.slice(0, 5)) console.log(`  ${error.slice(0, 200)}`);
    });
  } finally {
    server?.close();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
