// Tokens und Abnahme-Konten für die Server-Proben.
//   node login.mjs --state <ordner> a-full     A im Browser, alle Rechte der Probe
//   node login.mjs --state <ordner> a-limited  A im Browser, Veröffentlichen danach im Profil ausschalten
//   node login.mjs --state <ordner> b|c        Konto anlegen (falls nötig), Profil, Token
// B und C entstehen über POST /api/setup/user; ihre Zugänge landen in deploy.env.
import { appendFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_SCOPES, BASE, env, loadState, oauthLogin, player, saveState, stateDir } from './lib.mjs';

const dir = stateDir();
const state = loadState(dir);
const who = process.argv.at(-1);
const config = env();

if (who === 'a-full' || who === 'a-limited') {
  state[who] = await oauthLogin({
    clientName: `Questoria Schlussprobe (${who})`,
    // A ist Betreiber (OPERATOR_USER_IDS), nur dort bietet der Server moderation:decide an.
    scopes: [...ALL_SCOPES, 'moderation:decide'],
    onUrl: (url) => console.log(`Im Browser öffnen und als A anmelden:\n${url}`),
  });
  saveState(dir, state);
  console.log(`${who}: Rechte ${state[who].scope}`);
  if (who === 'a-limited') {
    console.log(`Jetzt unter ${BASE}/profile bei dieser Verbindung „Versionen veröffentlichen“ ausschalten.`);
  }
} else if (['b', 'c', 'b-limited'].includes(who)) {
  // b-limited: Konto B ohne Veröffentlichen, Teilen und Community, für die Proben „ohne Recht“.
  const account = who.slice(0, 1);
  const grant = who === 'b-limited'
    ? ['content:read', 'draft:write', 'assets:write', 'preview:read', 'release:submit']
    : ALL_SCOPES;
  const key = `PROBE_${account.toUpperCase()}`;
  let email = config[`${key}_EMAIL`];
  let password = config[`${key}_PASSWORD`];
  if (!email) {
    email = `probe-${who}@questoria.info`;
    password = randomBytes(18).toString('base64url');
    const created = await fetch(`${BASE}/api/setup/user`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Setup-Token': config.SETUP_TOKEN },
      body: JSON.stringify({ email, username: `probe_${who}`, password }),
    });
    if (created.status !== 201) throw new Error(`Konto ${who} nicht angelegt (HTTP ${created.status}).`);
    const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
    appendFileSync(join(root, 'deploy.env'), `\r\n${key}_EMAIL=${email}\r\n${key}_PASSWORD=${password}\r\n`);
    console.log(`Konto ${who} angelegt (Benutzer ${(await created.json()).user.id}), Zugang in deploy.env.`);
  }
  const session = await player(email, password);
  const profiles = await session('/api/profiles').then((r) => r.json());
  if (!(profiles.profiles ?? profiles).length) {
    const made = await session('/api/profiles', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      // Der Validator verlangt den Schlüssel `avatar`, der Wert darf leer sein.
      body: JSON.stringify({ display_name: `Probe ${who.toUpperCase()}`, avatar: null }),
    });
    console.log(`Spielerprofil für ${who}: HTTP ${made.status}`);
  }
  state[who] = await oauthLogin({
    clientName: `Questoria Schlussprobe (${who})`,
    scopes: ALL_SCOPES,
    credentials: { email, password },
    grant,
  });
  saveState(dir, state);
  console.log(`${who}: Rechte ${state[who].scope}`);
} else {
  throw new Error('Aufruf: node login.mjs --state <ordner> a-full|a-limited|b|b-limited|c');
}
