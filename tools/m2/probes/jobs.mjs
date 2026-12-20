// Aufträge und Gebäudegenerator auf questoria.info (Phasen 5 und 12).
//   node jobs.mjs --state <ordner> prepare   Bild-, Sprach- und Gebäudeauftrag für die letzte Probewelt von A anlegen
//   (dann den Desktop-Worker gegen https://questoria.info laufen lassen, Konto A)
//   node jobs.mjs --state <ordner> check     Ergebnisse, Cache-Treffer und Grenzen prüfen
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { accessToken, loadState, mcp, report, saveState, stateDir } from './lib.mjs';
import { describe, png, upload } from './world.mjs';

const dir = stateDir();
const state = loadState(dir);
const mode = process.argv.at(-1);
const a = await mcp(await accessToken(dir, state, 'a-full'));
const b = await mcp(await accessToken(dir, state, 'b'));
const key = (label) => `${label}-${randomBytes(8).toString('hex')}`;
const world = state.lastRun?.world ?? (() => { throw new Error('Zuerst acceptance.mjs laufen lassen.'); })();

if (mode === 'prepare') {
  const r = report(6);
  const list = await a.call('list_releases', { world_id: world });
  const live = list.items.find((x) => x.active).release_id;
  const draft = await a.call('begin_draft', { purpose: 'Schlussprobe: Aufträge und Gebäude', world_id: world, base_release: live });
  const tex = [];
  for (const seed of [11, 22, 33]) tex.push(await upload(a, draft.draft_id, 'texture', png(256, 256, seed)));
  const preset = (floors) => ({ generator_id: 'building_modular_v1', generator_version: 1, params: {
    floors, bays_x: 2, bays_z: 1, bay_width_m: 3, floor_height_m: 3, roof: 'gable', window_style: 'arched',
    materials: { wall: tex[0], roof: tex[1], trim: tex[2] },
  } });
  const tooBig = await a.call('upsert_content', { draft_id: draft.draft_id, expected_revision: draft.revision, idempotency_key: key('big'), kind: 'generator_preset', definition: preset(999) });
  r.check('Zu große Eingabe (999 Stockwerke) vor dem Rechnen abgelehnt', tooBig.isError && tooBig.path?.includes('floors'), describe(tooBig));
  const applied = await a.call('upsert_content', { draft_id: draft.draft_id, expected_revision: draft.revision, idempotency_key: key('preset'), kind: 'generator_preset', definition: preset(2) });
  r.check('Gebäude-Preset mit eigenen Texturen angelegt', !applied.isError, describe(applied));
  const revision = applied.revision;
  const scene = applied.objects?.[0]?.id;
  const first = await a.call('compile_scene', { draft_id: draft.draft_id, revision, scene_id: scene, quality_target: 'preview', idempotency_key: key('scene') });
  const twice = await a.call('compile_scene', { draft_id: draft.draft_id, revision, scene_id: scene, quality_target: 'preview', idempotency_key: key('scene') });
  r.check('Gleicher Bau ein zweites Mal ergibt keinen zweiten Auftrag', !first.isError && (twice.build_id === first.build_id || twice.job_id === first.job_id), `${describe(first).slice(0, 120)} / ${describe(twice).slice(0, 120)}`);
  const image = await a.call('request_asset_generation', { draft_id: draft.draft_id, type: 'image', role: 'background', prompt: 'A small harbour at dusk with moored boats.', idempotency_key: key('img') });
  const speech = await a.call('request_asset_generation', { draft_id: draft.draft_id, type: 'speech', role: 'voice', prompt: 'Willkommen im Hafen. Hier beginnt die Reise.', voice: 'Sophie', idempotency_key: key('voice') });
  r.check('Bild- und Sprachauftrag angelegt', !image.isError && !speech.isError, `${describe(image).slice(0, 100)} / ${describe(speech).slice(0, 100)}`);
  const foreign = await b.call('get_job_status', { job_id: image.job_id });
  const stolen = await b.call('claim_job', { types: ['image', 'speech', 'scene_compile'], idempotency_key: key('b') });
  r.check('B sieht und holt keine Aufträge von A', foreign.code === 'not_found' && stolen.job_id === null, `${foreign.code}, ${describe(stolen).slice(0, 80)}`);
  const bare = await a.call('begin_draft', { purpose: 'Schlussprobe: ohne Stilsatz' });
  const nostyle = await a.call('request_asset_generation', { draft_id: bare.draft_id, type: 'image', role: 'background', prompt: 'x', idempotency_key: key('ns') });
  r.check('Auftrag ohne Stilsatz ergibt STYLE_REQUIRED', nostyle.code === 'STYLE_REQUIRED', describe(nostyle));
  state.jobs = { draft: draft.draft_id, revision, scene, build: first.build_id, sceneJob: first.job_id, image: image.job_id, speech: speech.job_id, tex };
  saveState(dir, state);
  r.done();
} else if (mode === 'check') {
  const r = report(5);
  const j = state.jobs;
  for (const [label, id] of [['Bild', j.image], ['Sprache', j.speech]]) {
    const s = await a.call('get_job_status', { job_id: id });
    r.check(`${label}auftrag ready mit asset_ids`, s.status === 'ready' && (s.asset_ids ?? []).length > 0, describe(s));
  }
  const build = await a.call('get_scene_build', { build_id: j.build });
  r.check('Gebäude ready mit Ausgabe-Hash und Manifest', build.status === 'ready' && build.output_hash && build.output_asset_id, describe(build));
  const again = await a.call('compile_scene', { draft_id: j.draft, revision: j.revision, scene_id: j.scene, quality_target: 'preview', idempotency_key: key('scene') });
  r.check('Gleiche Eingaben ergeben einen Cache-Treffer', again.cache_hit === true && again.build_id === j.build, describe(again));
  // get_asset liefert Bytes nur für Texturen in aktiver Leihe; die Kopie des Workers liegt unter out/.
  const local = join(dirname(fileURLToPath(import.meta.url)), '../../worker/out', `${j.build}.glb`);
  const hash = existsSync(local) ? createHash('sha256').update(readFileSync(local)).digest('hex') : null;
  r.check('GLB des Workers passt zum Ausgabe-Hash', hash !== null && hash === build.output_hash, `${hash?.slice(0, 8)} / ${String(build.output_hash).slice(0, 8)}`);
  r.done();
}
await a.close();
await b.close();
