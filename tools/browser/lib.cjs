// Browser ohne Fenster für Sicht- und Durchspielproben, kein Test-Setup.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const puppeteer = require('puppeteer-core');

const BROWSERS = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
];
const SLOTS = ['slot1', 'slot2', 'slot3'];
const DIST = path.resolve(__dirname, '../../frontend/dist/frontend/browser');
const TYPES = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

function findBrowser() {
  const found = BROWSERS.find((file) => fs.existsSync(file));
  if (!found) throw new Error('Weder Edge noch Chrome gefunden.');
  return found;
}

/** Erster Profilordner, den kein laufender Browser benutzt. Nie einen neuen anlegen: Windows sperrt sonst das Konto. */
function freeSlot() {
  const command = "Get-CimInstance Win32_Process -Filter 'Name=''msedge.exe'' OR Name=''chrome.exe''' | ForEach-Object CommandLine";
  const running = execFileSync('powershell', ['-NoProfile', '-Command', command], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  const slot = SLOTS.find((name) => !new RegExp(`claude-headless-edge[\\\\/]${name}`).test(running));
  if (!slot) throw new Error('Alle drei Browser-Profile sind belegt; erst einen Lauf beenden.');
  return path.join(process.env.LOCALAPPDATA, 'claude-headless-edge', slot);
}

/**
 * Liefert den gebauten Stand auf einem freien Port aus; unbekannte Pfade bekommen die index.html.
 * `handle(request, response)` bildet bei Bedarf die API nach und gibt true zurück, wenn es geantwortet hat.
 */
async function serve({ dir = DIST, handle } = {}) {
  const index = path.join(dir, 'index.html');
  if (!fs.existsSync(index)) throw new Error(`Kein Build unter ${dir}; erst das Frontend bauen.`);
  const server = http.createServer((request, response) => {
    if (handle?.(request, response)) return;
    const wanted = path.join(dir, decodeURIComponent(new URL(request.url, 'http://local').pathname));
    const isFile = wanted.startsWith(dir + path.sep) && fs.existsSync(wanted) && fs.statSync(wanted).isFile();
    const file = isFile ? wanted : index;
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    fs.createReadStream(file).pipe(response);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

/** Startet den Browser auf einem freien Profil und schließt ihn auch bei Fehlern wieder. */
async function withBrowser(run) {
  const browser = await puppeteer.launch({
    executablePath: findBrowser(),
    userDataDir: freeSlot(),
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  try {
    return await run(browser);
  } finally {
    await browser.close();
  }
}

/** Neue Seite mit leerem Speicher. Der Service Worker ist umgangen, damit nachgebildete Antworten ankommen. */
async function openPage(browser, { width = 1280, height = 800, isMobile = false } = {}) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width, height, isMobile, hasTouch: isMobile });
  await page.setBypassServiceWorker(true);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  return { page, context, errors };
}

module.exports = { openPage, serve, withBrowser };
