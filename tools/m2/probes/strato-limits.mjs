// Misst die Upload-Grenzen von Strato an der echten Upload-Route (Phase 4) und prüft die Neukodierung mit GD.
//   node strato-limits.mjs --state <ordner>     braucht das Token „b“ aus login.mjs mit assets:write
import { randomBytes } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { accessToken, loadState, mcp, report, saveState, stateDir } from './lib.mjs';

const dir = stateDir();
const state = loadState(dir);
const b = await mcp(await accessToken(dir, state, 'b'));
const r = report(7);
const MiB = 1048576;
const describe = (x) => JSON.stringify(x).slice(0, 300);

// Eigener Probe-Entwurf von B mit einer minimalen Welt, wiederverwendet über den Zustand.
async function draft() {
  if (state.limitsDraft) {
    const known = await b.call('get_world', { draft_id: state.limitsDraft });
    if (!known.isError) return state.limitsDraft;
  }
  const begun = await b.call('begin_draft', { purpose: 'Schlussprobe M2: Strato-Grenzen' });
  const created = await b.call('apply_changes', {
    draft_id: begun.draft_id, expected_revision: begun.revision, idempotency_key: 'strato-limits',
    operations: [{ op: 'create_world', definition: {
      title: 'Grenzprobe', subject: 'Probe', art_style: 'Plain flat placeholder shapes for an automated probe.',
      difficulty_levels: [{ id: 'basis', label: 'Basis' }],
      arc_overview: {
        title: 'Probe', tiles: [{ id: 'mitte', row: 0, col: 0, background: 'karte.png' }], routes: [],
        stages: [{ map_id: 'ort', name: 'Ort', tile_id: 'mitte', x: 50, y: 50, size: 20, aspect: 1, shape: '50%', illustration: 'punkt.png' }],
      },
      maps: [{ id: 'ort', name: 'Ort', tiles: [{ id: 'mitte', row: 0, col: 0, background: 'karte.png' }], nodes: [{ id: 'punkt', name: 'Punkt', tile_id: 'mitte', x: 50, y: 50, illustration: 'punkt.png', illustration_label: 'Punkt', hint_text: 'Probe' }], routes: [] }],
    } }],
  });
  if (created.isError) throw new Error(`Probe-Welt: ${describe(created)}`);
  state.limitsDraft = begun.draft_id;
  saveState(dir, state);
  return begun.draft_id;
}
const draftId = await draft();

const caps = await b.call('get_capabilities', { category: 'limits' });
console.log(`Grenzen laut get_capabilities: ${describe(caps)}`);

for (const size of [5, 10, 20]) {
  const prepared = await b.call('prepare_asset_upload', { draft_id: draftId, role: 'model', mime: 'model/gltf-binary', bytes: size * MiB });
  if (prepared.isError) {
    r.check(`PUT ${size} MiB`, false, describe(prepared));
    continue;
  }
  const started = Date.now();
  const response = await fetch(prepared.url, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: randomBytes(size * MiB) });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const body = await response.text();
  r.check(`PUT ${size} MiB in ${seconds} s`, response.status === 200, `HTTP ${response.status} ${body.slice(0, 200)}`);
}

const over = await b.call('prepare_asset_upload', { draft_id: draftId, role: 'model', mime: 'model/gltf-binary', bytes: 20 * MiB + 1 });
r.check('20 MiB + 1 Byte vor dem Upload abgelehnt', over.isError && over.code === 'ASSET_LIMIT_EXCEEDED', describe(over));

// Kleines PNG inline: Speichert der Server WebP, kann GD auf Strato WebP schreiben.
function png(width, height) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const head = Buffer.alloc(4); head.writeUInt32BE(data.length);
    const tail = Buffer.alloc(4); tail.writeUInt32BE(crc(Buffer.concat([Buffer.from(type), data])));
    return Buffer.concat([head, Buffer.from(type), data, tail]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rows.set([x * 4, y * 4, 128], y * (width * 3 + 1) + 1 + x * 3);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
const image = png(64, 64);
const preparedPng = await b.call('prepare_asset_upload', { draft_id: draftId, role: 'illustration', mime: 'image/png', bytes: image.length });
const finalized = preparedPng.isError ? preparedPng : await b.call('finalize_asset_upload', {
  draft_id: draftId, upload_id: preparedPng.upload_id, idempotency_key: `gd-${preparedPng.upload_id}`,
  content_base64: image.toString('base64'),
  metadata: { asset_id: `${randomBytes(16).toString('hex')}.png`, roles: ['illustration'], tags: ['probe'], origin: 'Schlussprobe, erzeugt', license: 'CC0-1.0' },
});
r.check(`PNG inline angenommen, gespeichert als ${finalized.metadata?.mime}`, !finalized.isError && finalized.metadata?.mime, describe(finalized));
r.check('GD schreibt WebP', finalized.metadata?.mime === 'image/webp', `gespeichert als ${finalized.metadata?.mime}`);

const after = await b.call('get_capabilities', { category: 'limits' });
r.check('Kontingent zählt das neue Medium', !after.isError, describe(after));
await b.close();
r.done();
