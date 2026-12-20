// Bausteine für Probewelten: Medien erzeugen und hochladen, eine spielbare Welt anlegen, prüfen, veröffentlichen.
import { randomBytes } from 'node:crypto';
import { deflateSync } from 'node:zlib';

export const describe = (x) => JSON.stringify(x).slice(0, 400);
const fail = (what, result) => { throw new Error(`${what}: ${describe(result)}`); };

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const head = Buffer.alloc(4); head.writeUInt32BE(data.length);
  const tail = Buffer.alloc(4); tail.writeUInt32BE(crc(Buffer.concat([Buffer.from(type), data])));
  return Buffer.concat([head, Buffer.from(type), data, tail]);
}

/** PNG mit Farbverlauf; `seed` färbt, damit jedes Medium andere Bytes hat. Mit `noise` unkomprimierbar groß. */
export function png(width, height, seed = randomBytes(1)[0], noise = false) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
  const rows = noise ? randomBytes((width * 3 + 1) * height) : Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    rows[y * (width * 3 + 1)] = 0;
    if (noise) continue;
    for (let x = 0; x < width; x++) rows.set([(x * 255 / width) & 255, (y * 255 / height) & 255, seed], y * (width * 3 + 1) + 1 + x * 3);
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

/** Lädt Bytes inline (bis 256 KiB) oder per PUT hoch und gibt die Asset-ID zurück. */
export async function upload(client, draftId, role, bytes, { mime = 'image/png', ext = 'png', license = 'CC0-1.0', roles = [role] } = {}) {
  const prepared = await client.call('prepare_asset_upload', { draft_id: draftId, role, mime, bytes: bytes.length });
  if (prepared.isError) fail(`prepare ${role}`, prepared);
  const assetId = `${randomBytes(16).toString('hex')}.${ext}`;
  const args = {
    draft_id: draftId, upload_id: prepared.upload_id, idempotency_key: `asset-${prepared.upload_id}`,
    metadata: { asset_id: assetId, roles, tags: ['schlussprobe'], origin: 'Schlussprobe M2, erzeugt', license },
  };
  if (bytes.length <= prepared.inline_limit) {
    args.content_base64 = bytes.toString('base64');
  } else {
    const put = await fetch(prepared.url, { method: 'PUT', body: bytes });
    if (put.status !== 200) fail(`PUT ${role}`, await put.text());
  }
  const done = await client.call('finalize_asset_upload', args);
  if (done.isError) fail(`finalize ${role}`, done);
  return assetId;
}

/**
 * Legt in einem neuen Entwurf eine Welt mit `areas` Gebieten und `missions` Missionen an
 * (Dialog, Auswahlfrage, Belohnung mit Karte). Gibt draft_id, revision und Medien zurück.
 */
export async function createWorld(client, { title, key, areas = 1, missions = 1 }) {
  const begun = await client.call('begin_draft', { purpose: `Schlussprobe M2: ${title}` });
  if (begun.isError) fail('begin_draft', begun);
  const draftId = begun.draft_id;
  const img = (role, w = 64, h = 64) => upload(client, draftId, role, png(w, h));
  const media = {
    map: await img('map', 256, 144), illustration: await img('illustration'), background: await img('background', 256, 144),
    sprite: await img('sprite'), card: await img('card', 63, 88), cover: await img('cover', 128, 128),
    cardId: `karte_${key}`,
  };
  const maps = [];
  const missionDefs = [];
  for (let a = 0; a < areas; a++) {
    const nodes = [];
    for (let m = a; m < missions; m += areas) {
      nodes.push({ id: `n${m}`, name: `Ort ${m + 1}`, tile_id: 'mitte', x: 20 + 15 * nodes.length, y: 50, illustration: media.illustration, illustration_label: `Ort ${m + 1}`, episode_ref: `@m${m}` });
      missionDefs.push(mission(`@m${m}`, a === 0 ? 'g0' : `@g${a}`, `n${m}`, media, m));
    }
    const routes = nodes.slice(1).map((n, i) => [nodes[i].id, n.id]);
    // Das erste Gebiet steckt in der Welt (Schemapflicht), alle weiteren sind eigene Objekte,
    // die Beiträge mit allowed_kinds `area` ändern dürfen.
    maps.push({ alias: a === 0 ? 'g0' : `@g${a}`, name: `Gebiet ${a + 1}`, tiles: [{ id: 'mitte', row: 0, col: 0, background: media.map }], nodes, routes });
  }
  const world = {
    title, subject: 'Schlussprobe', art_style: 'Plain flat placeholder gradients for an automated acceptance probe.',
    difficulty_levels: [{ id: 'basis', label: 'Basis' }],
    arc_overview: {
      title, tiles: [{ id: 'mitte', row: 0, col: 0, background: media.map }], routes: [],
      stages: maps.map((m, i) => ({ map_id: m.alias, name: m.name, tile_id: 'mitte', x: 30 + 30 * i, y: 50, size: 20, aspect: 1, shape: '50%', illustration: media.illustration })),
    },
    maps: [{ id: 'g0', ...maps[0], alias: undefined }],
  };
  const operations = [
    { op: 'create_world', definition: JSON.parse(JSON.stringify(world)) },
    ...maps.slice(1).map(({ alias, ...area }) => ({ op: 'upsert_area', local_id: alias, definition: area })),
    { op: 'upsert_content', kind: 'cards', definition: { card_format: { width_mm: 63, height_mm: 88, canvas: [630, 880], dpi: 300, sheet: 'A4', grid: [3, 3] }, cards: [{ id: `karte_${key}`, name: 'Probekarte', set: title, rarity: 'haeufig', asset: media.card, flavor: 'Probe.', hint: 'Spiele die erste Mission.' }] } },
    // Neue Objekte bekommen ihre IDs vom Server; Bezüge innerhalb des Aufrufs laufen über @-Aliase.
    ...missionDefs.flatMap(({ episode_id: alias, ...m }) => [
      { op: 'upsert_content', kind: 'multiple_choice', local_id: `@frage_${alias.slice(1)}`, definition: { type: 'multiple_choice', variants: { basis: { question: `Frage zu ${alias.slice(1)}?`, options: [{ label: 'Ja' }, { label: 'Nein' }], correct_index: 0 } } } },
      { op: 'upsert_mission', local_id: alias, definition: m },
    ]),
  ];
  const applied = await client.call('apply_changes', { draft_id: draftId, expected_revision: begun.revision, idempotency_key: `welt-${draftId}`, operations });
  if (applied.isError) fail('apply_changes', applied);
  const ids = applied.local_ids ?? {};
  return {
    draftId, revision: applied.revision, worldId: applied.world_id ?? begun.world_id, title, media, applied,
    areas: maps.map((m) => ids[m.alias] ?? m.alias), missions: missionDefs.map((m) => ids[m.episode_id]),
  };
}

export function mission(id, mapId, nodeId, media, index) {
  return {
    episode_id: id, active_map_id: mapId, node_id: nodeId, background: media.background,
    events: [
      { type: 'dialog', config: { lines: [{ position: 'left', sprite: media.sprite, name: 'Lotse', text: `Mission ${index + 1}.` }] } },
      { type: 'multiple_choice', config: { ref: `@frage_${id.replace(/^@/, '')}` } },
      ...(index === 0 ? [{ type: 'reward', config: { card_id: media.cardId } }] : [{ type: 'reward', config: {} }]),
    ],
  };
}

/** Prüft voll, reicht ein und veröffentlicht (Owner mit release:publish). Gibt Prüfung und Freigabe zurück. */
export async function publish(client, draftId, revision, summary = 'Schlussprobe') {
  const checked = await client.call('validate_draft', { draft_id: draftId, revision, level: 'full' });
  if (checked.isError || checked.blockers?.length) fail('validate_draft', checked);
  const review = await client.call('submit_for_review', { draft_id: draftId, revision, validation_hash: checked.hash, summary });
  if (review.isError) fail('submit_for_review', review);
  const released = await client.call('publish_release', { review_id: review.review_id, approved_revision: revision, idempotency_key: `pub-${review.review_id}` });
  if (released.isError) fail('publish_release', released);
  return { checked, review, released };
}
