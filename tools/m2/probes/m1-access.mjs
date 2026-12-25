// Zugriffsgrenzen von M1 auf questoria.info (Phase 2b), mit den Konten B und C aus login.mjs.
//   node m1-access.mjs --state <ordner> --a-world <id> --a-draft <id> --a-profile <id> --a-family <id>
// A-IDs stammen aus dem Datenbankabzug oder aus list_worlds mit A. Manifest und Medium prüfen
// ohne --a-release <id> nur gegen eine zufällige Release-ID. Die parallelen Spielstände (200/409)
// brauchen eine veröffentlichte Welt und sind noch nicht gebaut; sie stehen als OFFEN da (Phase 14).
import { randomBytes } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { BASE, accessToken, anon, env, loadState, mcp, oauthLogin, player, report, saveState, stateDir } from './lib.mjs';

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? null : process.argv[i + 1];
};
const dir = stateDir();
const state = loadState(dir);
const config = env();
const a = { world: arg('a-world'), draft: arg('a-draft'), profile: arg('a-profile'), family: arg('a-family'), release: arg('a-release') };
if (!a.world || !a.draft || !a.profile || !a.family) throw new Error('A-IDs fehlen, siehe Kopf der Datei.');
const hex = () => randomBytes(16).toString('hex');
const sameError = (x, y) => x.isError && y.isError && x.code === y.code && x.message === y.message && x.hint === y.hint;
const describe = (x) => (x.isError ? `${x.code} ${x.path ?? ''}` : 'kein Fehler');
const r = report(18);

// Spielstände und Profile im Datenbankabzug, damit „nichts ändert sich“ belegt ist und nicht vermutet.
async function savegameFingerprint() {
  const response = await fetch(`${BASE}/${config.API_URL_SEGMENT}/backup/db`, { headers: { 'X-Backup-Token': config.BACKUP_TOKEN } });
  const sql = gunzipSync(Buffer.from(await response.arrayBuffer())).toString('utf8');
  const block = (table) => {
    const start = sql.indexOf(`INSERT INTO \`${table}\``);
    return start < 0 ? '' : sql.slice(start, sql.indexOf(';\n', start));
  };
  return block('savegames') + block('player_profiles');
}

const sessions = {};
for (const who of ['b', 'c']) {
  const key = `PROBE_${who.toUpperCase()}`;
  sessions[who] = await player(config[`${key}_EMAIL`], config[`${key}_PASSWORD`]);
  const profiles = (await sessions[who]('/api/profiles').then((x) => x.json())).profiles;
  sessions[who].profile = profiles[0]?.id;
  r.check(`Konto ${who.toUpperCase()} mit Spielerprofil`, profiles.length === 1, `${profiles.length} Profile`);
}

// Katalog, Manifest und Medien: Spieler-API mit und ohne Sitzung.
for (const who of ['b', 'c']) {
  const themes = await sessions[who]('/api/content/themes').then((x) => x.json());
  const ids = (themes.installed_themes ?? []).map((t) => t.theme_id ?? t.id);
  r.check(`Katalog von ${who.toUpperCase()} ohne Welt von A`, !ids.includes(a.world), `enthält ${anon(a.world)}`);
}
const release = a.release ?? hex();
const manifest = await sessions.b(`/api/content/themes/${a.world}/manifest?release_id=${release}`);
r.check(`Manifest der Welt von A für B${a.release ? '' : ' (ohne Release von A)'}`, manifest.status === 404, `HTTP ${manifest.status}`);
const mediaPath = `/content/worlds/${a.world}/${release}/${hex()}.png`;
const anonymous = await fetch(`${BASE}${mediaPath}`, { redirect: 'manual' });
const asB = await sessions.b(mediaPath);
r.check('Medium ohne Sitzung 403, mit Sitzung B 404', anonymous.status === 403 && asB.status === 404, `HTTP ${anonymous.status}/${asB.status}`);

// MCP: fremd und geraten ergeben dasselbe not_found.
const b = await mcp(await accessToken(dir, state, 'b'));
const c = await mcp(await accessToken(dir, state, 'c'));
const pairs = [
  ['Welt', 'get_world', (id) => ({ world_id: id, context: { draft_id: a.draft } }), a.world],
  ['Entwurf', 'get_content', (id) => ({ context: { draft_id: id }, kind: 'world', id: a.world }), a.draft],
  ['Release', 'list_releases', (id) => ({ world_id: id }), a.world],
];
for (const [label, tool, args, foreign] of pairs) {
  const own = await b.call(tool, args(foreign));
  const guessed = await b.call(tool, args(hex()));
  r.check(`${label}: fremd wie geraten`, sameError(own, guessed) && own.code === 'not_found', `${describe(own)} / ${describe(guessed)}`);
}
const rollback = await b.call('rollback_release', { world_id: a.world, release_id: release, reason: 'Probe', idempotency_key: hex() });
const rollbackGuess = await b.call('rollback_release', { world_id: hex(), release_id: hex(), reason: 'Probe', idempotency_key: hex() });
r.check('Release-ID von A geraten wie fremd', sameError(rollback, rollbackGuess) && rollback.code === 'not_found', `${describe(rollback)} / ${describe(rollbackGuess)}`);
let owner;
try {
  owner = await b.call('list_worlds', { filter: 'own', owner_id: '1' });
} catch (error) {
  owner = { isError: true, code: `Ausnahme: ${error.message}` };
}
r.check('owner_id wird abgewiesen', owner.isError && owner.code === 'INVALID_ARGUMENT', describe(owner));

// Cursor: an Konto und Liste gebunden. Beide Gegenlisten haben über 50 Einträge, sonst wäre die Ablehnung trivial.
async function bigList(client, label) {
  state.cursorLists ??= {};
  const known = state.cursorLists[label];
  if (known) {
    const args = { context: { draft_id: known }, kind: 'multiple_choice' };
    const page = await client.call('list_content', args);
    return { args, cursor: page.next_cursor };
  }
  const begun = await client.call('begin_draft', { purpose: `Schlussprobe M1: Cursorliste ${label}` });
  const map = { id: 'ort', name: 'Ort', tiles: [{ id: 'mitte', row: 0, col: 0, background: 'karte.png' }], nodes: [{ id: 'punkt', name: 'Punkt', tile_id: 'mitte', x: 50, y: 50, illustration: 'punkt.png', illustration_label: 'Punkt', hint_text: 'Probe' }], routes: [] };
  const operations = [{ op: 'create_world', definition: {
    title: `Cursorprobe ${label}`, subject: 'Probe', art_style: 'Plain flat placeholder shapes for an automated probe.',
    difficulty_levels: [{ id: 'basis', label: 'Basis' }],
    arc_overview: {
      title: 'Probe', tiles: [{ id: 'mitte', row: 0, col: 0, background: 'karte.png' }], routes: [],
      stages: [{ map_id: 'ort', name: 'Ort', tile_id: 'mitte', x: 50, y: 50, size: 20, aspect: 1, shape: '50%', illustration: 'punkt.png' }],
    },
    maps: [map],
  } }];
  for (let i = 0; i < 51; i++) {
    operations.push({ op: 'upsert_content', kind: 'multiple_choice', definition: { type: 'multiple_choice', variants: { basis: { question: `Frage ${i}`, options: [{ label: 'Ja' }, { label: 'Nein' }], correct_index: 0 } } } });
  }
  const applied = await client.call('apply_changes', { draft_id: begun.draft_id, expected_revision: begun.revision, idempotency_key: `cursor-${label}`, operations });
  if (applied.isError) throw new Error(`Cursorliste ${label}: ${describe(applied)}`);
  state.cursorLists[label] = begun.draft_id;
  saveState(dir, state);
  const args = { context: { draft_id: begun.draft_id }, kind: 'multiple_choice' };
  const page = await client.call('list_content', args);
  return { args, cursor: page.next_cursor, total: page.items?.length };
}
const listB1 = await bigList(b, 'B1');
const listB2 = await bigList(b, 'B2');
const listC = await bigList(c, 'C');
const second = await b.call('list_content', { ...listB1.args, cursor: listB1.cursor });
r.check('Eigener Cursor liefert Seite 2', !second.isError && second.items?.length === 1, describe(second));
const foreignCursor = await c.call('list_content', { ...listC.args, cursor: listB1.cursor });
r.check('Cursor von B bei C abgelehnt', foreignCursor.code === 'invalid_cursor', describe(foreignCursor));
const otherList = await b.call('list_content', { ...listB2.args, cursor: listB1.cursor });
r.check('Cursor aus anderer Liste desselben Kontos abgelehnt', otherList.code === 'invalid_cursor', describe(otherList));
await b.close();
await c.close();

// Spielstände von A: weder lesbar noch schreibbar, und die Datenbank bleibt gleich.
const before = await savegameFingerprint();
const body = JSON.stringify({ expected_revision: 0, episode_id: null, node_id: null, state: { version: 2 } });
const statuses = [
  (await sessions.b(`/api/profiles/${a.profile}/savegames`)).status,
  (await sessions.b(`/api/profiles/${a.profile}/savegames/${a.world}`)).status,
  (await sessions.b(`/api/profiles/${a.profile}/savegames/${a.world}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body })).status,
  (await sessions.b(`/api/profiles/${sessions.b.profile}/savegames/${a.world}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body })).status,
];
const after = await savegameFingerprint();
r.check('Spielstände von A für B gesperrt, Datenbank unverändert', statuses.every((s) => s === 404) && before === after, `HTTP ${statuses.join('/')}, Abzug ${before === after ? 'gleich' : 'verändert'}`);
r.open('Parallele Spielstand-Schreibvorgänge 200/409', '(braucht eine veröffentlichte Welt, nach Phase 4)');

// Verbundene Apps: fremde und erfundene Familie ergeben 404.
const foreignFamily = await sessions.b(`/api/account/apps/${a.family}`, { method: 'DELETE' });
const madeUp = await sessions.b(`/api/account/apps/${hex()}`, { method: 'DELETE' });
r.check('Trennen fremder oder erfundener Verbindung 404', foreignFamily.status === 404 && madeUp.status === 404, `HTTP ${foreignFamily.status}/${madeUp.status}`);

// Im Profil abgeschaltete Rechte wirken in dieser Verbindung nicht mehr.
const limited = await oauthLogin({
  clientName: 'Questoria Schlussprobe (ohne Vorschau)', scopes: ['content:read', 'draft:write'],
  credentials: { email: config.PROBE_B_EMAIL, password: config.PROBE_B_PASSWORD }, grant: ['content:read', 'draft:write'],
});
const limitedClient = await mcp(limited.access_token);
const identity = await limitedClient.call('get_identity');
await limitedClient.close();
r.check('Abgeschaltetes Recht fehlt der Verbindung', !identity.scopes?.includes('preview:read') && identity.scopes?.includes('draft:write'), (identity.scopes ?? []).join(' '));
r.done();
