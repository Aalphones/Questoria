// Schlussprobe M2 auf questoria.info: Sicherheitsliste, Community-Abnahme und Serverproben der Phasen 1–11.
//   node login.mjs --state <ordner> a-full    (Browser, alle Rechte inklusive moderation:decide)
//   node login.mjs --state <ordner> b | b-limited | c
//   node acceptance.mjs --state <ordner>
// Jeder Lauf legt neue Probewelten an. Ausgabe je Punkt `[n/m] <Punkt>: ok|FEHLER <Befund>|OFFEN <Grund>`.
import { randomBytes } from 'node:crypto';
import { request } from 'node:https';
import { BASE, accessToken, env, loadState, mcp, oauthLogin, player, report, saveState, stateDir } from './lib.mjs';
import { createWorld, describe, png, publish, upload } from './world.mjs';

const TOTAL = 65;
const dir = stateDir();
const state = loadState(dir);
const config = env();
const r = report(TOTAL);
const hex = () => randomBytes(16).toString('hex');
const key = (label) => `${label}-${hex()}`;
const err = (x, ...codes) => x.isError && (codes.length === 0 || codes.includes(x.code));

/** Führt einen Prüfpunkt aus; eine Ausnahme wird als FEHLER gemeldet statt den Lauf abzubrechen. */
async function check(label, fn) {
  try {
    const [ok, finding] = await fn();
    r.check(label, ok, finding);
    return ok;
  } catch (error) {
    r.check(label, false, `Ausnahme: ${String(error.message).slice(0, 300)}`);
    return false;
  }
}

const a = await mcp(await accessToken(dir, state, 'a-full'));
const b = await mcp(await accessToken(dir, state, 'b'));
const bl = await mcp(await accessToken(dir, state, 'b-limited'));
const c = await mcp(await accessToken(dir, state, 'c'));
const play = {};
for (const who of ['b', 'c']) {
  const prefix = `PROBE_${who.toUpperCase()}`;
  play[who] = await player(config[`${prefix}_EMAIL`], config[`${prefix}_PASSWORD`]);
  play[who].profile = (await play[who]('/api/profiles').then((x) => x.json())).profiles[0].id;
}
const json = async (response) => ({ status: response.status, body: await response.json().catch(() => null) });
const catalog = async (who, scope = 'all') => (await play[who](`/api/content/themes?scope=${scope}`).then((x) => x.json())).installed_themes ?? [];
const inCatalog = async (who, world, scope) => (await catalog(who, scope)).some((t) => (t.theme_id ?? t.id) === world);
const media = (world, release, asset, who) => (who ? play[who] : (p) => fetch(`${BASE}${p}`, { redirect: 'manual' }))(`/content/worlds/${world}/${release}/${asset}`);
const active = async (client, world) => {
  const list = await client.call('list_releases', { world_id: world });
  return (list.releases ?? list.items ?? []).find((x) => x.active)?.release_id;
};

// ── Aufbau: Welt W von A, veröffentlicht als R1 ────────────────────────────────────────────
const W = await createWorld(a, { title: `Schlussprobe A ${new Date().toISOString().slice(0, 16)}`, key: 'a', areas: 2, missions: 3 });
const P1 = await publish(a, W.draftId, W.revision, 'Erste Fassung');
const world = W.worldId ?? P1.released.world_id;
const R1 = P1.released.release_id;
state.lastRun = { world, R1 };
saveState(dir, state);
console.log(`Welt ${world.slice(0, 4)}…, Release ${R1.slice(0, 4)}…`);

// ── Phase 4: Medien ────────────────────────────────────────────────────────────────────────
const D = await a.call('begin_draft', { purpose: 'Schlussprobe: Medien', world_id: world, base_release: R1 });
await check('Phase 4: PNG inline wird ready-Asset mit Hash, Größe, Maßen, Herkunft, Lizenz', async () => {
  const id = await upload(a, D.draft_id, 'illustration', png(32, 32));
  const found = await a.call('get_asset', { asset_id: id, context: { draft_id: D.draft_id } });
  const m = found.metadata ?? found.asset?.metadata ?? {};
  return [!found.isError && (found.sha256 ?? found.asset?.sha256) && m.size && m.width, describe(found)];
});
await check('Phase 4: großes Bild per PUT (über 256 KiB) wird angenommen', async () => {
  const big = png(600, 600, 0, true);
  const id = await upload(a, D.draft_id, 'background', big);
  return [big.length > 262144 && Boolean(id), `${big.length} Bytes`];
});
const prepared = async (role, bytes, mime) => a.call('prepare_asset_upload', { draft_id: D.draft_id, role, mime, bytes });
const finalizeInline = async (role, mime, bytes, ext, extra = {}) => {
  const p = await prepared(role, bytes.length, mime);
  return a.call('finalize_asset_upload', {
    draft_id: D.draft_id, upload_id: p.upload_id, idempotency_key: key('bad'), content_base64: bytes.toString('base64'),
    metadata: { asset_id: `${hex()}.${ext}`, roles: [role], tags: [], origin: 'Probe', license: 'CC0-1.0', ...extra },
  });
};
await check('Phase 4/Sicherheit: falsche Dateiart unter richtiger Endung abgelehnt', async () => {
  const x = await finalizeInline('illustration', 'image/png', Buffer.from('GIF89a' + 'x'.repeat(100)), 'png');
  return [x.isError, describe(x)];
});
await check('Phase 4/Sicherheit: Bild über 4096 px abgelehnt', async () => {
  const x = await finalizeInline('illustration', 'image/png', png(4097, 2), 'png');
  return [x.isError, describe(x)];
});
const svg = (body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="10" height="10">${body}</svg>`);
for (const [label, body] of [
  ['<script>', '<script>alert(1)</script>'],
  ['Eventhandler', '<rect width="5" height="5" onload="alert(1)"/>'],
  ['externes href', '<rect width="5" height="5" xlink:href="https://example.com/x.svg#a"/>'],
  ['externer url()', '<rect width="5" height="5" fill="url(https://example.com/x)"/>'],
  ['foreignObject', '<foreignObject><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject>'],
]) {
  await check(`Phase 4/Sicherheit: SVG mit ${label} abgelehnt`, async () => {
    const x = await finalizeInline('illustration', 'image/svg+xml', svg(body), 'svg');
    // Der Befund muss aus der SVG-Prüfung kommen, nicht aus der Dateierkennung.
    return [x.isError && /svg/.test(x.code), describe(x)];
  });
}
await check('Phase 4: sauberes SVG angenommen', async () => {
  const x = await finalizeInline('illustration', 'image/svg+xml', svg('<rect width="5" height="5" fill="#f00"/>'), 'svg');
  return [!x.isError, describe(x)];
});
await check('Phase 4: GLB mit externer uri abgelehnt', async () => {
  const doc = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, buffers: [{ uri: 'https://example.com/b.bin', byteLength: 4 }] }).padEnd(80, ' '));
  const head = Buffer.alloc(12); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + doc.length, 8);
  const chunkHead = Buffer.alloc(8); chunkHead.writeUInt32LE(doc.length, 0); chunkHead.write('JSON', 4);
  const x = await finalizeInline('model', 'model/gltf-binary', Buffer.concat([head, chunkHead, doc]), 'glb');
  return [x.isError, describe(x)];
});
await check('Phase 4/Sicherheit: Pfadtraversal in der Asset-ID abgelehnt', async () => {
  const p = await prepared('illustration', 100, 'image/png');
  const x = await a.call('finalize_asset_upload', {
    draft_id: D.draft_id, upload_id: p.upload_id, idempotency_key: key('trav'), content_base64: png(4, 4).toString('base64'),
    metadata: { asset_id: '../../../.env.png', roles: ['illustration'], tags: [], origin: 'Probe', license: 'CC0-1.0' },
  });
  return [err(x, 'invalid_id', 'INVALID_ARGUMENT'), describe(x)];
});
await check('Phase 4/Sicherheit: Pfadtraversal und geratener Upload-Schlüssel abgelehnt', async () => {
  const traversal = await fetch(`${BASE}/upload/..%2f..%2fbackend%2f.env`, { method: 'PUT', body: 'x' });
  const guessed = await fetch(`${BASE}/upload/${hex()}${hex()}`, { method: 'PUT', body: 'x' });
  return [traversal.status >= 400 && guessed.status === 401, `HTTP ${traversal.status}/${guessed.status}`];
});
// Ein Abbruch vor dem Ende des Körpers erreicht PHP nicht; die Adresse bleibt dann bis zum Ablauf gültig,
// nimmt aber nur genau die angemeldete Größe an.
await check('Phase 4/Sicherheit: abgebrochener Upload hinterlässt kein Asset', async () => {
  const bytes = png(300, 300, 9);
  const p = await prepared('illustration', bytes.length * 4, 'image/png');
  const status = await new Promise((done) => {
    const req = request(p.url, { method: 'PUT', headers: { 'Content-Length': bytes.length * 4 } }, (res) => done(res.statusCode));
    req.on('error', () => done('abgebrochen'));
    req.write(bytes);
    setTimeout(() => req.destroy(), 1500);
  });
  const fin = await a.call('finalize_asset_upload', {
    draft_id: D.draft_id, upload_id: p.upload_id, idempotency_key: key('cut'),
    metadata: { asset_id: `${hex()}.png`, roles: ['illustration'], tags: [], origin: 'Probe', license: 'CC0-1.0' },
  });
  const again = await fetch(p.url, { method: 'PUT', body: bytes });
  return [fin.isError && fin.code === 'invalid_upload' && again.status !== 200, `PUT ${status}, finalize ${fin.code}, kurzer zweiter PUT ${again.status}`];
});
await check('Phase 4: zweiter PUT auf dieselbe Adresse abgelehnt', async () => {
  const bytes = png(8, 8);
  const p = await prepared('illustration', bytes.length, 'image/png');
  const first = await fetch(p.url, { method: 'PUT', body: bytes });
  const second = await fetch(p.url, { method: 'PUT', body: bytes });
  return [first.status === 200 && second.status === 401, `HTTP ${first.status}/${second.status}`];
});
await check('Phase 4: Datei über der angemeldeten Größe abgelehnt', async () => {
  const p = await prepared('illustration', 10, 'image/png');
  const put = await fetch(p.url, { method: 'PUT', body: png(16, 16) });
  return [put.status === 413, `HTTP ${put.status}`];
});
await check('Phase 4/Sicherheit: import_asset lehnt fremden Host, http und private Adresse ab', async () => {
  const meta = () => ({ asset_id: `${hex()}.png`, roles: ['illustration'], tags: [], origin: 'Probe', license: 'CC0-1.0' });
  const urls = ['https://example.com/x.png', 'http://upload.wikimedia.org/wikipedia/commons/4/47/PNG_transparency_demonstration_1.png', 'https://127.0.0.1/x.png', 'https://169.254.169.254/latest/meta-data'];
  const results = [];
  for (const source_url of urls) results.push(await a.call('import_asset', { draft_id: D.draft_id, source_url, role: 'illustration', metadata: meta(), idempotency_key: key('imp') }));
  return [results.every((x) => x.isError), results.map((x) => x.code).join(', ')];
});
await check('Phase 4: import_asset holt eine Datei vom erlaubten Host', async () => {
  const x = await a.call('import_asset', {
    draft_id: D.draft_id, source_url: 'https://upload.wikimedia.org/wikipedia/commons/4/47/PNG_transparency_demonstration_1.png', role: 'illustration',
    metadata: { asset_id: `${hex()}.png`, roles: ['illustration'], tags: ['wikimedia'], origin: 'Wikimedia Commons, PNG transparency demonstration', license: 'CC-BY-SA-3.0' },
    idempotency_key: key('imp-ok'),
  });
  return [!x.isError && x.asset_id, describe(x)];
});
await check('Phase 4: gleiche Bytes bei anderem Konto verraten nichts', async () => {
  const same = png(20, 20, 42);
  await upload(a, D.draft_id, 'illustration', same);
  const bd = await b.call('begin_draft', { purpose: 'Schlussprobe: Hashprobe' });
  await b.call('create_world', { draft_id: bd.draft_id, expected_revision: 0, idempotency_key: key('w'), definition: { title: 'Hashprobe', subject: 'Probe', art_style: 'Plain flat placeholder shapes for an automated probe.', difficulty_levels: [{ id: 'basis', label: 'Basis' }], arc_overview: { title: 'P', tiles: [], routes: [], stages: [] }, maps: [] } });
  const p = await b.call('prepare_asset_upload', { draft_id: bd.draft_id, role: 'illustration', mime: 'image/png', bytes: same.length });
  const x = await b.call('finalize_asset_upload', {
    draft_id: bd.draft_id, upload_id: p.upload_id, idempotency_key: key('h'), content_base64: same.toString('base64'),
    metadata: { asset_id: `${hex()}.png`, roles: ['illustration'], tags: [], origin: 'Probe', license: 'CC0-1.0' },
  });
  const text = JSON.stringify(x);
  return [!x.isError && !/duplicate|existing|already/i.test(text), describe(x)];
});

// ── Sicherheitsliste ───────────────────────────────────────────────────────────────────────
await check('Sicherheit: Live-Stand nach den abgelehnten Medien unverändert', async () => [await active(a, world) === R1, `aktiv ${await active(a, world)}`]);
await check('Sicherheit: ungültiges Token abgewiesen', async () => {
  const x = await fetch(`${BASE}/mcp`, { method: 'POST', headers: { Authorization: `Bearer ${hex()}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' });
  return [x.status === 401, `HTTP ${x.status}`];
});
const oldToken = state['b-first-token'];
if (oldToken && oldToken.expires_at < Date.now()) {
  await check('Sicherheit: abgelaufenes Token abgewiesen', async () => {
    const x = await fetch(`${BASE}/mcp`, { method: 'POST', headers: { Authorization: `Bearer ${oldToken.access_token}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' });
    return [x.status === 401, `HTTP ${x.status}`];
  });
} else {
  if (!oldToken) { state['b-first-token'] = { access_token: state.b.access_token, expires_at: state.b.expires_at }; saveState(dir, state); }
  r.open('Sicherheit: abgelaufenes Token abgewiesen', 'Token aus diesem Lauf ist noch gültig; im nächsten Lauf nach Ablauf geprüft');
}
await check('Phase 1/Sicherheit: verbundene App sichtbar, getrennt, Token sofort abgewiesen', async () => {
  const fresh = await oauthLogin({ clientName: 'Schlussprobe Trennen', scopes: ['content:read'], credentials: { email: config.PROBE_B_EMAIL, password: config.PROBE_B_PASSWORD }, grant: ['content:read'] });
  const probe = await mcp(fresh.access_token);
  const before = await probe.call('get_identity');
  const apps = (await play.b('/api/account/apps').then((x) => x.json())).apps ?? [];
  const app = apps.find((x) => x.client_name === 'Schlussprobe Trennen');
  const removed = await play.b(`/api/account/apps/${app?.family}`, { method: 'DELETE' });
  const after = await fetch(`${BASE}/mcp`, { method: 'POST', headers: { Authorization: `Bearer ${fresh.access_token}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' });
  await probe.close().catch(() => {});
  const fields = app && Array.isArray(app.scopes) && 'last_used_at' in app && 'connected_at' in app;
  return [!before.isError && fields && removed.status === 204 && after.status === 401, `App ${app ? 'gefunden' : 'fehlt'}, DELETE ${removed.status}, danach ${after.status}`];
});
await check('Sicherheit: Token nach Widerruf über /oauth/revoke abgewiesen', async () => {
  const fresh = await oauthLogin({ clientName: 'Schlussprobe Widerruf', scopes: ['content:read'], credentials: { email: config.PROBE_B_EMAIL, password: config.PROBE_B_PASSWORD }, grant: ['content:read'] });
  const revoked = await fetch(`${BASE}/oauth/revoke`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: fresh.access_token, client_id: fresh.client_id }) });
  const after = await fetch(`${BASE}/mcp`, { method: 'POST', headers: { Authorization: `Bearer ${fresh.access_token}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' });
  return [revoked.status === 200 && after.status === 401, `revoke ${revoked.status}, danach ${after.status}`];
});

// Veröffentlichen ohne Recht: B ohne release:publish an eigener Welt, B mit Recht an fremder Einreichung.
const BL = await createWorld(bl, { title: 'Schlussprobe B ohne Veröffentlichen', key: 'bl' });
await check('Sicherheit: Veröffentlichung ohne Recht abgewiesen, Welt bleibt unveröffentlicht', async () => {
  const v = await bl.call('validate_draft', { draft_id: BL.draftId, revision: BL.revision, level: 'full' });
  const s = await bl.call('submit_for_review', { draft_id: BL.draftId, revision: BL.revision, validation_hash: v.hash, summary: 'Probe' });
  let x;
  try { x = await bl.call('publish_release', { review_id: s.review_id, approved_revision: BL.revision, idempotency_key: key('p') }); } catch (e) { x = { isError: true, code: e.message }; }
  const releases = await bl.call('list_releases', { world_id: BL.worldId });
  return [!s.isError && x.isError && (releases.releases ?? releases.items ?? []).length === 0, `submit ${describe(s).slice(0, 80)}, publish ${x.code}`];
});
const AD = await a.call('begin_draft', { purpose: 'Schlussprobe: zweite Fassung', world_id: world, base_release: R1 });
await check('Sicherheit: fremde Einreichung lässt sich nicht veröffentlichen', async () => {
  const v = await a.call('validate_draft', { draft_id: AD.draft_id, revision: AD.revision, level: 'full' });
  const s = await a.call('submit_for_review', { draft_id: AD.draft_id, revision: AD.revision, validation_hash: v.hash, summary: 'Probe fremd' });
  const x = await b.call('publish_release', { review_id: s.review_id, approved_revision: AD.revision, idempotency_key: key('p') });
  return [x.isError && x.code === 'not_found' && await active(a, world) === R1, describe(x)];
});
await check('Sicherheit: gleichzeitige Entwurfsänderung, genau eine gewinnt', async () => {
  const area = await a.call('get_content', { context: { draft_id: AD.draft_id }, kind: 'area', id: W.areas[1] });
  if (area.isError) return [false, `get_content ${describe(area)}`];
  const def = area.definition;
  const op = (name) => a.call('upsert_area', { draft_id: AD.draft_id, expected_revision: AD.revision, idempotency_key: key('par'), definition: { ...def, name } });
  const [x, y] = await Promise.all([op('Parallel X'), op('Parallel Y')]);
  const codes = [x, y].map((z) => (z.isError ? z.code : 'ok'));
  AD.revision = [x, y].find((z) => !z.isError)?.revision ?? AD.revision;
  return [codes.filter((z) => z === 'ok').length === 1 && codes.some((z) => /REVISION|CONFLICT/i.test(z)), codes.join(', ')];
});
await check('Sicherheit: fehlerhafte Aktivierung (falsche Revision) ändert den Live-Stand nicht', async () => {
  const rev = AD.revision;
  const v = await a.call('validate_draft', { draft_id: AD.draft_id, revision: rev, level: 'full' });
  const s = await a.call('submit_for_review', { draft_id: AD.draft_id, revision: rev, validation_hash: v.hash, summary: 'Zweite Fassung' });
  const wrong = await a.call('publish_release', { review_id: s.review_id, approved_revision: rev - 1, idempotency_key: key('p') });
  state.review2 = { review: s.review_id, revision: rev };
  return [wrong.isError && await active(a, world) === R1, describe(wrong)];
});

// Zugriff: ohne Sitzung, ohne Weltzugriff, dritter Account, Teilen und Widerruf.
const asset = W.media.illustration;
await check('Sicherheit: Asset ohne Sitzung (403) und ohne Weltzugriff (404) bei bekannter Adresse', async () => {
  const none = await media(world, R1, asset);
  const asC = await media(world, R1, asset, 'c');
  return [none.status === 403 && asC.status === 404, `HTTP ${none.status}/${asC.status}`];
});
await check('Sicherheit: dritter Account ohne Einblick in private Welt und Metadaten', async () => {
  const calls = [
    await c.call('get_world', { world_id: world, context: { release_id: R1 } }),
    await c.call('list_releases', { world_id: world }),
    await c.call('get_world_access', { world_id: world }),
    await c.call('search_assets', { world_id: world }),
  ];
  const manifest = await play.c(`/api/content/themes/${world}/manifest?release_id=${R1}`);
  return [calls.every((x) => x.code === 'not_found') && manifest.status === 404 && !(await inCatalog('c', world)), `${calls.map((x) => x.code).join(', ')}, Manifest ${manifest.status}`];
});
await check('Phase 6: Teilen öffnet Katalog, Manifest und Medium für C', async () => {
  const shared = await a.call('share_world', { world_id: world, username: 'probe_c', idempotency_key: key('s') });
  const list = await a.call('list_world_shares', { world_id: world });
  const m = await play.c(`/api/content/themes/${world}/manifest?release_id=${R1}`);
  const asset200 = await media(world, R1, asset, 'c');
  return [!shared.isError && JSON.stringify(list).includes('probe_c') && m.status === 200 && asset200.status === 200 && await inCatalog('c', world, 'shared'), `share ${describe(shared).slice(0, 60)}, Manifest ${m.status}, Medium ${asset200.status}`];
});
await check('Phase 6: Teilen mit unbekanntem Namen und mit sich selbst abgelehnt', async () => {
  const x = await a.call('share_world', { world_id: world, username: `niemand_${hex().slice(0, 6)}`, idempotency_key: key('s') });
  const y = await a.call('share_world', { world_id: world, username: 'aalphones', idempotency_key: key('s') });
  return [x.code === 'not_found' && y.code === 'self_share', `${x.code}, ${y.code}`];
});
await check('Sicherheit: Teilen durch nicht berechtigten Agenten abgewiesen', async () => {
  const own = await bl.call('share_world', { world_id: BL.worldId, username: 'probe_c', idempotency_key: key('s') }).catch((e) => ({ isError: true, code: e.message }));
  const foreign = await b.call('share_world', { world_id: world, username: 'probe_b', idempotency_key: key('s') });
  return [own.isError && foreign.code === 'not_found', `${own.code}, ${foreign.code}`];
});
// Laufendes Level: C beginnt auf R1, dann wird R2 veröffentlicht.
const firstEpisode = (await play.c(`/api/content/themes/${world}/manifest?release_id=${R1}`).then((x) => x.json()));
const episodeId = W.missions[0];
const save = (who, profile, expected) => play[who](`/api/profiles/${profile}/savegames/${world}`, {
  method: 'PUT', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ expected_revision: expected, episode_id: null, node_id: null, state: { version: 2, probe: 'Schlussprobe', release_id: R1 } }),
});
await check('Phase 2b: zwei parallele Spielstände mit derselben Revision ergeben 200 und 409', async () => {
  const [x, y] = await Promise.all([save('c', play.c.profile, 0), save('c', play.c.profile, 0)]);
  return [[x.status, y.status].sort().join() === '200,409', `HTTP ${x.status}/${y.status}`];
});
await check('Sicherheit: fremde Profil-ID im Spielstand abgewiesen', async () => {
  const x = await save('c', play.b.profile, 0);
  const y = await play.c(`/api/profiles/${play.b.profile}/savegames/${world}`);
  return [x.status === 404 && y.status === 404, `HTTP ${x.status}/${y.status}`];
});
await check('Sicherheit: Spielrecht ohne Entwurfs- und Asset-Rechte', async () => {
  const calls = [
    await c.call('begin_draft', { purpose: 'fremd', world_id: world, base_release: R1 }),
    await c.call('get_content', { context: { draft_id: AD.draft_id }, kind: 'area', id: W.areas[1] }),
    await c.call('prepare_asset_upload', { draft_id: AD.draft_id, role: 'illustration', mime: 'image/png', bytes: 10 }),
    await c.call('apply_changes', { draft_id: AD.draft_id, expected_revision: 1, idempotency_key: key('x'), operations: [] }),
  ];
  return [calls.every((x) => x.isError && x.code !== 'ok'), calls.map((x) => x.code).join(', ')];
});
await check('Sicherheit: B als Mitwirkender ohne Entwurfsrechte an fremder Welt', async () => {
  const x = await b.call('get_content', { context: { draft_id: AD.draft_id }, kind: 'area', id: W.areas[1] });
  const y = await b.call('upsert_area', { draft_id: AD.draft_id, expected_revision: 1, idempotency_key: key('x'), definition: { id: W.areas[1], name: 'B' } });
  return [x.code === 'not_found' && y.code === 'not_found', `${x.code}, ${y.code}`];
});
let R2;
await check('Sicherheit: laufendes Level endet auf seinem Release', async () => {
  const before = episodeId ? await play.c(`/api/content/themes/${world}/episodes/${episodeId}?release_id=${R1}`) : { status: 'keine Mission' };
  const pub = await a.call('publish_release', { review_id: state.review2.review, approved_revision: state.review2.revision, idempotency_key: key('p') });
  R2 = pub.release_id;
  const after = episodeId ? await play.c(`/api/content/themes/${world}/episodes/${episodeId}?release_id=${R1}`) : { status: 'keine Mission' };
  return [!pub.isError && before.status === 200 && after.status === 200 && await active(a, world) === R2, `publish ${describe(pub).slice(0, 80)}, R1 vorher ${before.status}, nachher ${after.status}`];
});
await check('Sicherheit: Rollback auf R1 und Reaktivierung von R2', async () => {
  const back = await a.call('rollback_release', { world_id: world, release_id: R1, reason: 'Schlussprobe zurück', idempotency_key: key('rb') });
  const mid = await active(a, world);
  const fwd = await a.call('rollback_release', { world_id: world, release_id: R2, reason: 'Schlussprobe vor', idempotency_key: key('rb') });
  return [!back.isError && mid === R1 && !fwd.isError && await active(a, world) === R2, `${describe(back).slice(0, 60)} / ${describe(fwd).slice(0, 60)}`];
});
await check('Phase 6: Widerruf der Freigabe sperrt neue Anfragen von C', async () => {
  const x = await a.call('revoke_world_share', { world_id: world, username: 'probe_c' });
  const m = await play.c(`/api/content/themes/${world}/manifest?release_id=${R2}`);
  const asset404 = await media(world, R2, asset, 'c');
  return [!x.isError && m.status === 404 && asset404.status === 404 && !(await inCatalog('c', world)), `Manifest ${m.status}, Medium ${asset404.status}`];
});

// ── Phase 6: Community und Galaxie ─────────────────────────────────────────────────────────
await check('Phase 6: Community-Sichtbarkeit verlangt passenden Titel und Policy-Revision', async () => {
  const acc = await a.call('get_world_access', { world_id: world });
  const wrong = await a.call('set_world_visibility', { world_id: world, expected_policy_revision: acc.policy_revision, visibility: 'community', confirm_title: 'falsch' });
  const ok = await a.call('set_world_visibility', { world_id: world, expected_policy_revision: acc.policy_revision, visibility: 'community', confirm_title: W.title ?? (await a.call('get_world', { world_id: world, context: { release_id: R2 } })).world?.title });
  const seen = await inCatalog('b', world, 'community') && await inCatalog('c', world, 'community');
  return [wrong.isError && !ok.isError && seen, `${wrong.code}, ${describe(ok).slice(0, 80)}, Katalog ${seen}`];
});
await check('Phase 6: Galaxie-Platz bleibt nach Sichtbarkeitswechsel gleich', async () => {
  const slot = (await catalog('b', 'community')).find((t) => (t.theme_id ?? t.id) === world)?.galaxy_slot;
  const own = (await catalog('b', 'own')).map((t) => [t.theme_id ?? t.id, t.galaxy_slot]);
  return [Number.isInteger(slot) && own.every(([, s]) => s !== slot), `Platz ${slot}`];
});
await check('Phase 6: Katalogsuche filtert nach Titel', async () => {
  const q = encodeURIComponent('Schlussprobe A');
  const found = await play.b(`/api/content/themes?scope=community&q=${q}`).then((x) => x.json());
  const none = await play.b(`/api/content/themes?scope=community&q=${hex()}`).then((x) => x.json());
  return [(found.installed_themes ?? []).some((t) => (t.theme_id ?? t.id) === world) && (none.installed_themes ?? []).length === 0, `${(found.installed_themes ?? []).length}/${(none.installed_themes ?? []).length}`];
});

// ── Phase 8: Kanon ─────────────────────────────────────────────────────────────────────────
const K = await a.call('begin_draft', { purpose: 'Schlussprobe: Kanon', world_id: world, base_release: R2 });
let kanonRev = K.revision;
await check('Phase 8: Kanon anlegen, story nur für den Owner', async () => {
  const missions = (await a.call('list_content', { context: { draft_id: K.draft_id }, kind: 'mission' })).items ?? [];
  const m0 = missions[0]?.id ?? missions[0]?.object_id;
  const x = await a.call('apply_changes', { draft_id: K.draft_id, expected_revision: kanonRev, idempotency_key: key('k'), operations: [
    { op: 'upsert_content', kind: 'world_bible', definition: { premise: 'Eine Probe prüft die Welt.', tone: 'Sachlich.', art_direction: 'Flache Verläufe.', facts: [{ id: 'probe_laeuft', text: 'Die Probe läuft.' }], open_threads: [] } },
    { op: 'upsert_content', kind: 'story_arc', local_id: '@bogen', definition: { title: 'Probebogen', summary: 'Alles einmal.', area_ids: ['g0'], mission_ids: [m0] } },
    { op: 'upsert_content', kind: 'story_fact', local_id: '@fakt', definition: { text: 'Mission 1 zeigt den Weg.', revealed_by_mission: m0 } },
  ] });
  kanonRev = x.revision ?? kanonRev;
  const owner = await a.call('get_world', { world_id: world, context: { draft_id: K.draft_id } });
  const diff = await a.call('get_draft_diff', { draft_id: K.draft_id, revision: kanonRev });
  const playerView = await b.call('get_world', { world_id: world, context: { release_id: R2 } });
  state.kanon = { fact: x.local_ids?.['@fakt'], arc: x.local_ids?.['@bogen'], m0 };
  return [!x.isError && owner.story?.bible && diff.story_impact && !playerView.story, `${describe(x).slice(0, 80)}, owner.story ${Boolean(owner.story)}, B.story ${Boolean(playerView.story)}, impact ${Boolean(diff.story_impact)}`];
});
await check('Phase 8: deprecate_content mit Verweisblocker', async () => {
  const x = await a.call('deprecate_content', { draft_id: K.draft_id, expected_revision: kanonRev, idempotency_key: key('d'), kind: 'mission', id: state.kanon.m0 });
  kanonRev = x.revision ?? kanonRev;
  const v = await a.call('validate_draft', { draft_id: K.draft_id, revision: kanonRev, level: 'full' });
  return [!x.isError && (v.blockers ?? []).length > 0, `${describe(x).slice(0, 80)}, Blocker ${(v.blockers ?? []).map((z) => z.code).join(',')}`];
});
await a.call('apply_changes', { draft_id: K.draft_id, expected_revision: kanonRev, idempotency_key: key('close'), operations: [] }).catch(() => {});
await check('Phase 8: Beitragsrichtlinie setzen', async () => {
  const acc = await a.call('get_world_access', { world_id: world });
  const x = await a.call('set_contribution_policy', { world_id: world, expected_policy_revision: acc.policy_revision, enabled: true, allowed_kinds: ['area', 'mission', 'multiple_choice'] });
  return [!x.isError && x.requires_owner_review === true, describe(x)];
});

// ── Phasen 9/10: Beiträge ──────────────────────────────────────────────────────────────────
async function contribution(client, label, license = 'CC0-1.0') {
  const begun = await client.call('begin_contribution', { world_id: world, base_release: R2, purpose: label });
  if (begun.isError) throw new Error(`begin_contribution: ${describe(begun)}`);
  const bg = await upload(client, begun.draft_id, 'background', png(256, 144, 99), { license });
  const area = await client.call('get_content', { context: { draft_id: begun.draft_id }, kind: 'area', id: W.areas[1] });
  const def = area.definition ?? area.object?.definition;
  const sprite = W.media.sprite;
  def.nodes.push({ id: `b${hex().slice(0, 6)}`, name: label, tile_id: 'mitte', x: 85, y: 60, illustration: W.media.illustration, illustration_label: label, episode_ref: '@neu' });
  def.routes.push([def.nodes.at(-2).id, def.nodes.at(-1).id]);
  const cards = await client.call('get_content', { context: { draft_id: begun.draft_id }, kind: 'cards', id: world });
  const cardId = (cards.definition ?? cards.object?.definition)?.cards?.[0]?.id;
  const applied = await client.call('apply_changes', { draft_id: begun.draft_id, expected_revision: begun.revision, idempotency_key: key('c'), operations: [
    { op: 'upsert_content', kind: 'multiple_choice', local_id: '@frage', definition: { type: 'multiple_choice', variants: { basis: { question: `${label}?`, options: [{ label: 'Ja' }, { label: 'Nein' }], correct_index: 0 } } } },
    { op: 'upsert_mission', local_id: '@neu', definition: { active_map_id: W.areas[1], node_id: def.nodes.at(-1).id, background: bg, events: [
      { type: 'dialog', config: { lines: [{ position: 'left', sprite, name: 'B', text: label }] } },
      { type: 'multiple_choice', config: { ref: '@frage' } },
      { type: 'reward', config: cardId ? { card_id: cardId } : {} },
    ] } },
    { op: 'upsert_area', definition: def },
  ] });
  if (applied.isError) throw new Error(`Beitrag ändern: ${describe(applied)}`);
  return { ...begun, revision: applied.revision, bg, license, mission: applied.local_ids?.['@neu'] };
}
async function submit(client, k, summary = 'Neue Mission mit Belohnung') {
  const v = await client.call('validate_draft', { draft_id: k.draft_id, revision: k.revision, level: 'full' });
  const s = await client.call('submit_contribution', { contribution_id: k.contribution_id, revision: k.revision, validation_hash: v.hash, summary, story_impact: 'Eine neue Mission schließt an Gebiet 2 an.', asset_rights: [{ asset_id: k.bg, license: k.license, grants_world_use: true }] });
  return { v, s };
}
const K1 = await contribution(b, 'Beitrag eins');
await check('Phase 9: Beitrag mit Mission, Belohnung und eigenem Asset eingereicht', async () => {
  const { v, s } = await submit(b, K1);
  return [!v.isError && !(v.blockers ?? []).length && !s.isError, `${describe(v.blockers)} ${describe(s).slice(0, 100)}`];
});
await check('Phase 9: geratene Beitrags-ID und owner_id abgewiesen', async () => {
  const x = await b.call('get_contribution', { contribution_id: hex() });
  const y = await c.call('get_contribution', { contribution_id: K1.contribution_id });
  return [x.code === 'not_found' && y.code === 'not_found', `${x.code}, ${y.code}`];
});
await check('Community: B genehmigt nicht selbst', async () => {
  const g = await b.call('get_contribution', { contribution_id: K1.contribution_id });
  const x = await b.call('review_contribution', { contribution_id: K1.contribution_id, expected_revision: g.submission?.revision ?? K1.revision, diff_hash: g.submission?.diff_hash ?? '', decision: 'approve', reason: 'selbst' });
  return [x.isError, x.code];
});
await check('Community: A fordert Änderungen an, B reicht neue Revision ein', async () => {
  const g = await a.call('get_contribution', { contribution_id: K1.contribution_id });
  const x = await a.call('review_contribution', { contribution_id: K1.contribution_id, expected_revision: g.submission.revision, diff_hash: g.submission.diff_hash, decision: 'request_changes', reason: 'Bitte Frage umformulieren.' });
  const q = await b.call('list_content', { context: { draft_id: K1.draft_id }, kind: 'multiple_choice' });
  const mine = (q.items ?? []).at(-1);
  const full = await b.call('get_content', { context: { draft_id: K1.draft_id }, kind: 'multiple_choice', id: mine.id ?? mine.object_id });
  const def = full.definition ?? full.object?.definition;
  def.variants.basis.question = 'Beitrag eins, überarbeitet?';
  const changed = await b.call('upsert_content', { draft_id: K1.draft_id, expected_revision: K1.revision, idempotency_key: key('u'), kind: 'multiple_choice', definition: def });
  K1.old = g.submission;
  K1.revision = changed.revision;
  const { s } = await submit(b, K1, 'Überarbeitet');
  return [!x.isError && !changed.isError && !s.isError, `${x.code ?? 'ok'}, ${changed.code ?? 'ok'}, ${s.code ?? 'ok'}`];
});
await check('Community: Zustimmung nur zu genau der eingereichten Revision', async () => {
  const stale = await a.call('review_contribution', { contribution_id: K1.contribution_id, expected_revision: K1.old.revision, diff_hash: K1.old.diff_hash, decision: 'approve', reason: 'alt' });
  const g = await a.call('get_contribution', { contribution_id: K1.contribution_id });
  const ok = await a.call('review_contribution', { contribution_id: K1.contribution_id, expected_revision: g.submission.revision, diff_hash: g.submission.diff_hash, decision: 'approve', reason: 'Passt.' });
  K1.approved = g.submission.revision;
  return [stale.isError && !ok.isError, `${stale.code}, ${ok.code ?? 'ok'}`];
});
const K2 = await contribution(b, 'Beitrag zwei');
await check('Community: A lehnt einen Beitrag ab', async () => {
  await submit(b, K2);
  const g = await a.call('get_contribution', { contribution_id: K2.contribution_id });
  const x = await a.call('review_contribution', { contribution_id: K2.contribution_id, expected_revision: g.submission.revision, diff_hash: g.submission.diff_hash, decision: 'reject', reason: 'Passt nicht.' });
  const after = await b.call('get_contribution', { contribution_id: K2.contribution_id });
  return [!x.isError && after.status === 'rejected', `${x.code ?? 'ok'}, Status ${after.status}`];
});
const K3 = await contribution(b, 'Beitrag drei', 'Alle Rechte vorbehalten');
await check('Community: Lizenzfehler sperrt die Übernahme', async () => {
  await submit(b, K3);
  const g = await a.call('get_contribution', { contribution_id: K3.contribution_id });
  await a.call('review_contribution', { contribution_id: K3.contribution_id, expected_revision: g.submission.revision, diff_hash: g.submission.diff_hash, decision: 'approve', reason: 'Lizenzprobe' });
  const x = await a.call('merge_contribution', { contribution_id: K3.contribution_id, approved_revision: g.submission.revision, expected_target_revision: 0, idempotency_key: key('m') });
  return [x.code === 'RIGHTS_REVIEW_REQUIRED', describe(x)];
});
await check('Community: Konflikt nach paralleler Owner-Änderung', async () => {
  const O = await a.call('begin_draft', { purpose: 'Schlussprobe: parallele Änderung', world_id: world, base_release: R2 });
  const area = await a.call('get_content', { context: { draft_id: O.draft_id }, kind: 'area', id: W.areas[1] });
  const def = { ...(area.definition ?? area.object?.definition), name: 'Vom Owner umbenannt' };
  const changed = await a.call('upsert_area', { draft_id: O.draft_id, expected_revision: O.revision, idempotency_key: key('o'), definition: def });
  const x = await a.call('merge_contribution', { contribution_id: K1.contribution_id, approved_revision: K1.approved, expected_target_revision: changed.revision, target_draft_id: O.draft_id, idempotency_key: key('m') });
  return [x.code === 'MERGE_CONFLICT' && (x.conflicts ?? []).length > 0, describe(x)];
});
let mergedDraft;
await check('Community: Übernahme ohne Publish lässt C auf dem alten Release', async () => {
  const x = await a.call('merge_contribution', { contribution_id: K1.contribution_id, approved_revision: K1.approved, expected_target_revision: 0, idempotency_key: key('m') });
  mergedDraft = x;
  const live = await active(a, world);
  const m = await play.c(`/api/content/themes/${world}/manifest?release_id=${R2}`).then((y) => y.text());
  return [!x.isError && live === R2 && !m.includes(K1.mission ?? '§'), `${describe(x).slice(0, 120)}, aktiv ${live === R2 ? 'R2' : live}`];
});
// C beginnt vor dem nächsten Release einen Beitrag auf R2; nach dem Publish hebt er ihn auf R3.
const K4 = await contribution(c, 'Beitrag von C');
const cSaveBefore = await play.c(`/api/profiles/${play.c.profile}/savegames/${world}`).then((x) => x.json()).catch(() => null);
let R3;
await check('Community: Publish mit Credits, B im Manifest', async () => {
  const draftId = mergedDraft.draft_id ?? mergedDraft.target_draft_id;
  const rev = mergedDraft.revision ?? mergedDraft.target_revision;
  const { released, review } = await publish(a, draftId, rev, 'Beitrag von B übernommen');
  R3 = released.release_id;
  const manifest = review.manifest ?? {};
  const text = JSON.stringify(manifest);
  return [Boolean(R3) && (manifest.contributions ?? []).length > 0 && text.includes('probe_b') && (manifest.asset_credits ?? []).length > 0, text.slice(0, 200)];
});
R3 ??= R2; // Ohne neuen Release laufen die folgenden Punkte gegen den aktiven weiter.
await check('Community: C spielt die neue Mission ohne Fortschrittsverlust', async () => {
  const ep = K1.mission ? await play.c(`/api/content/themes/${world}/episodes/${K1.mission}?release_id=${R3}`) : { status: 'keine Missions-ID' };
  const after = await play.c(`/api/profiles/${play.c.profile}/savegames/${world}`).then((x) => x.json());
  return [ep.status === 200 && after.savegame?.revision === cSaveBefore?.savegame?.revision && after.savegame?.revision >= 1, `Episode ${ep.status}, Spielstand ${cSaveBefore?.savegame?.revision}→${after.savegame?.revision}`];
});
await check('Phase 10: Rebase eines alten Beitrags auf den neuen Release', async () => {
  const x = await c.call('rebase_contribution', { contribution_id: K4.contribution_id, expected_revision: K4.revision, new_base_release: R3 });
  // K4 ändert dasselbe Gebiet wie der übernommene Beitrag von B: erwartet ist der gemeldete Konflikt.
  return [x.code === 'MERGE_CONFLICT' && (x.conflicts ?? []).length > 0, describe(x)];
});

// ── Phase 7: Vorschau ──────────────────────────────────────────────────────────────────────
await check('Phase 7: Vorschau für den Owner, fremde Sitzung und geratenes Token 404', async () => {
  const BW = await createWorld(b, { title: 'Schlussprobe B eigene Welt', key: 'b' });
  const p = await b.call('preview_draft', { draft_id: BW.draftId, revision: BW.revision });
  const token = p.url?.split('/').pop();
  const own = await play.b(`/api/draft-preview/${token}`);
  const foreign = await play.c(`/api/draft-preview/${token}`);
  const guessed = await play.b(`/api/draft-preview/${hex()}${hex()}`);
  const rep = await b.call('get_preview_report', { preview_id: p.preview_id });
  const pub = await publish(b, BW.draftId, BW.revision, 'Eigene Welt von B');
  state.bWorld = pub.released.world_id;
  return [own.status === 200 && foreign.status === 404 && guessed.status === 404 && !rep.isError && !!pub.released.release_id, `owner ${own.status}, C ${foreign.status}, geraten ${guessed.status}, B veröffentlicht`];
});
await check('Community: erratene Beitragsvorschau', async () => {
  const x = await b.call('preview_draft', { contribution_id: K1.contribution_id, revision: K1.approved });
  return [x.isError, x.code];
});

// ── Phase 11: Melden und Sperren ───────────────────────────────────────────────────────────
await check('Phase 11/Sicherheit: Meldung, Sperre mit direkter Asset-Adresse, Entsperren', async () => {
  const rep = await b.call('report_world', { world_id: world, release_id: R3, category: 'other', reason: 'Schlussprobe: Sperrprobe' });
  const viaPanel = await play.c('/api/reports', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ world_id: world, release_id: R3, category: 'broken', reason: 'Schlussprobe: Weltpanel' }) });
  const list = await a.call('list_reports', { status: 'open' });
  const block = await a.call('decide_report', { report_id: rep.report_id, action: 'block_world', reason: 'Schlussprobe' });
  const assetC = await media(world, R3, asset, 'c');
  const manifestC = await play.c(`/api/content/themes/${world}/manifest?release_id=${R3}`);
  const listed = await inCatalog('c', world, 'community');
  const contrib = await b.call('begin_contribution', { world_id: world, base_release: R3, purpose: 'gesperrt' });
  const unblock = await a.call('decide_report', { report_id: rep.report_id, action: 'unblock_world', reason: 'Schlussprobe Ende' });
  const back = await media(world, R3, asset, 'c');
  return [!rep.isError && viaPanel.status === 201 && JSON.stringify(list).includes(rep.report_id) && !block.isError && assetC.status === 404 && manifestC.status === 404 && !listed && contrib.isError && !unblock.isError && back.status === 200,
    `Meldung ${rep.code ?? 'ok'}, Panel ${viaPanel.status}, Sperre ${block.code ?? 'ok'}, Medium ${assetC.status}, Manifest ${manifestC.status}, Katalog ${listed}, Beitrag ${contrib.code}, entsperrt ${back.status}`];
});
await check('Phase 11: Tageslimit für Meldungen greift', async () => {
  const quota = (await b.call('get_identity')).quotas;
  const codes = [];
  for (let i = quota.used_reports_today; i <= quota.quota_reports_per_day; i++) {
    const x = await b.call('report_world', { world_id: world, release_id: R3, category: 'spam', reason: `Schlussprobe: Limit ${i}` });
    codes.push(x.isError ? x.code : 'ok');
  }
  return [codes.at(-1) === 'RATE_LIMITED' && codes.slice(0, -1).every((x) => x === 'ok'), `${quota.quota_reports_per_day} je Tag: ${codes.join(',')}`];
});
await check('Phase 11: Nicht-Betreiber bekommt keine Moderationswerkzeuge', async () => {
  const { tools } = await b.client.listTools();
  const x = await b.call('decide_report', { report_id: hex(), action: 'dismiss', reason: 'x' }).catch((e) => ({ isError: true, code: e.message.slice(0, 40) }));
  return [!tools.some((t) => t.name === 'decide_report') && x.isError, x.code];
});

// ── Phase 5: Aufträge (Protokoll; der Desktop-Worker läuft separat) ────────────────────────
await check('Phase 5: Bildauftrag anlegen, abholen, abliefern, ready mit asset_ids', async () => {
  const J = await a.call('begin_draft', { purpose: 'Schlussprobe: Auftrag', world_id: world, base_release: R3 });
  const job = await a.call('request_asset_generation', { draft_id: J.draft_id, type: 'image', role: 'background', prompt: 'A quiet probe landscape.', idempotency_key: key('j') });
  const again = await a.call('request_asset_generation', { draft_id: J.draft_id, type: 'image', role: 'background', prompt: 'A quiet probe landscape.', idempotency_key: 'fix-' + job.job_id });
  const foreign = await b.call('get_job_status', { job_id: job.job_id });
  // Abgeholt wird der älteste offene Auftrag; Reste früherer Läufe werden als gescheitert gemeldet.
  let claimed;
  for (let i = 0; i < 6; i++) {
    claimed = await a.call('claim_job', { types: ['image'], idempotency_key: key('cl'), without_references: true });
    if (!claimed.job_id || claimed.job_id === job.job_id) break;
    await a.call('fail_job', { job_id: claimed.job_id, reason: 'Schlussprobe: Rest eines früheren Laufs', retryable: false });
  }
  if (claimed.job_id !== job.job_id) return [false, `abgeholt ${claimed.job_id ?? 'nichts'} statt ${job.job_id}`];
  const p = await a.call('prepare_asset_upload', { draft_id: J.draft_id, role: 'background', mime: 'image/png', bytes: png(64, 36).length });
  const id = `${hex()}.png`;
  const fin = await a.call('finalize_asset_upload', { draft_id: J.draft_id, upload_id: p.upload_id, idempotency_key: key('f'), content_base64: png(64, 36).toString('base64'), metadata: { asset_id: id, roles: ['background'], tags: ['auftrag'], origin: 'Schlussprobe Auftrag', license: 'own', prompt_ref: job.job_id } });
  const done = await a.call('complete_job', { job_id: job.job_id, asset_ids: [id], idempotency_key: key('cj') });
  const status = await a.call('get_job_status', { job_id: job.job_id });
  return [!job.isError && !again.isError && foreign.code === 'not_found' && !fin.isError && !done.isError && status.status === 'ready' && (status.asset_ids ?? []).includes(id), `${status.status}, fremd ${foreign.code}`];
});
await check('Phase 5: Abholen nur im eigenen Konto', async () => {
  const x = await c.call('claim_job', { types: ['image', 'speech'], idempotency_key: key('cl') });
  return [!x.isError && x.job_id === null, describe(x)];
});

await a.close(); await b.close(); await bl.close(); await c.close();
r.done();
