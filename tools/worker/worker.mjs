import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { connect, put, ToolError } from './connection.mjs';
import { scene } from './scene.mjs';
import { configure, hasImageInput, workflows } from './workflows.mjs';

const tmp = join(import.meta.dirname, 'tmp');
const toolkit = resolve(import.meta.dirname, '../../data/_authoring');
const run = promisify(execFile);
const options = {
  timeout: 12 * 60_000, windowsHide: true, maxBuffer: 8 * 1024 * 1024,
  env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
};

async function comfy(path) {
  const response = await fetch('http://127.0.0.1:8188/' + path, {
    redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('ComfyUI ' + response.status);
  return response;
}

// Nur der Flux-Ablauf hat einen Bildeingang, er nimmt genau eine Vorlage.
async function reference(call, { job_id, draft_id, input }) {
  const id = input.references[0];
  const asset = await call('get_asset', { asset_id: id, context: { draft_id }, job_id });
  const form = new FormData();
  form.set('image', new Blob([Buffer.from(asset.preview, 'base64')]), 'questoria-' + id);
  form.set('overwrite', 'true');
  const response = await fetch('http://127.0.0.1:8188/upload/image', {
    method: 'POST', body: form, redirect: 'error', signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error('ComfyUI ' + response.status);
  return (await response.json()).name;
}

async function image(call, job, dir) {
  const { input } = job;
  const { graph, role, extension, cutout } = workflows[input.role];
  let source;
  if (input.references.length) {
    if (hasImageInput(input.role)) source = await reference(call, job);
    else console.log('[1/3] ' + input.role + ' entsteht mit Krea ohne Referenzbild, der Stilsatz trägt den Stil');
  }
  const workflow = await (await comfy('userdata/workflows%2F' + encodeURIComponent(graph.name) + '.json')).json();
  const prefix = randomUUID();
  const file = join(dir, 'workflow.json');
  await writeFile(file, JSON.stringify(configure(workflow, input, 'Questoria/' + prefix, source)));
  await run('comfy', ['run', '--workflow', file, '--host', '127.0.0.1', '--port', '8188',
    '--timeout', '720', '--wait', '--no-notify'], options);

  // Nur die Ausgabe dieses Laufs übernehmen, auch bei parallelen Comfy-Aufträgen.
  const history = await (await comfy('history?max_items=50')).json();
  const output = Object.values(history).flatMap(entry => entry.outputs?.[graph.save]?.images ?? [])
    .find(item => item.type === 'output' && item.subfolder === 'Questoria' && item.filename.startsWith(prefix));
  if (!output) throw new Error('Comfy-Ausgabe fehlt');
  const response = await comfy('view?' + new URLSearchParams(output));
  const raw = join(dir, 'raw.png');
  await writeFile(raw, new Uint8Array(await response.arrayBuffer()));

  const tools = join(toolkit, 'image-tools');
  const python = join(tools, '.venv/Scripts/python.exe');
  const transparent = join(dir, 'transparent.png');
  if (cutout) await run(python, [join(tools, 'cutout.py'), raw, '--out', transparent], options);
  const target = join(dir, 'image.' + extension);
  await run(python, [join(tools, 'format_assets.py'), cutout ? transparent : raw, '--kind', role, '--out', target], options);
  return { bytes: await readFile(target), role, extension, mime: 'image/' + extension, model: graph.name.split(' ')[0] };
}

async function speech(input, dir) {
  const tools = join(toolkit, 'voice-tools');
  const useTorchKokoro = input.engine === 'kokoro' && input.voice !== 'martin';
  const python = join(tools, useTorchKokoro ? '.venv-kokoro' : '.venv-orpheus', 'Scripts/python.exe');
  const target = join(dir, 'voice.mp3');
  await run(python, [join(tools, 'generate_line.py'), '--engine', input.engine,
    '--voice=' + input.voice, '--text=' + input.prompt, '--out', target], options);
  return { bytes: await readFile(target), role: 'voice', extension: 'mp3', mime: 'audio/mpeg', model: input.engine };
}

async function deliver(call, job, { bytes, role, mime, extension, model, result }) {
  const { draft_id, job_id } = job;
  const upload = await call('prepare_asset_upload', {
    draft_id, role, mime, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
  });
  const metadata = {
    asset_id: randomUUID().replaceAll('-', '') + '.' + extension, roles: [role], tags: [],
    origin: 'generated:' + model, license: 'own', prompt_ref: job_id,
  };
  const args = { draft_id, upload_id: upload.upload_id, metadata, idempotency_key: randomUUID() };
  if (bytes.length <= upload.inline_limit) args.content_base64 = bytes.toString('base64');
  else await put(upload.url, bytes, mime);
  const asset = await call('finalize_asset_upload', args);
  await call('complete_job', { job_id, asset_ids: [asset.asset_id], result, idempotency_key: randomUUID() });
}

async function processNext(call, type) {
  const job = await call('claim_job', { types: [type], without_references: type === 'speech', idempotency_key: randomUUID() });
  if (!job.job_id) return;
  let dir;
  let step = 'generation';
  try {
    console.log('[1/3] ' + type + ' erzeugen für ' + job.job_id);
    dir = await mkdtemp(join(tmp, 'job-'));
    const media = type === 'scene_compile' ? await scene(call, job)
      : type === 'image' ? await image(call, job, dir) : await speech(job.input, dir);
    step = 'delivery';
    console.log('[2/3] Medium hochladen und Auftrag abschließen');
    await deliver(call, job, media);
    console.log('[3/3] Fertig ' + job.job_id);
  } catch (error) {
    const code = error instanceof ToolError ? error.message : error.code;
    const retryable = !(error instanceof ToolError) || ['RATE_LIMITED', 'expired_upload', 'incomplete_upload'].includes(code);
    const reason = step + '_' + (/^[a-zA-Z0-9_]+$/.test(code ?? '') ? code : 'failed');
    console.error('[3/3] ' + job.job_id + ' gescheitert (' + reason + ')');
    await call('fail_job', { job_id: job.job_id, reason, retryable });
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true });
  }
}

async function main() {
  const call = await connect();
  await mkdir(tmp, { recursive: true });
  for (;;) {
    for (const type of ['scene_compile', 'speech', 'image']) {
      if (type === 'image' && !await comfy('system_stats').then(() => true, () => false)) continue;
      try {
        await processNext(call, type);
      } catch {
        console.error('[1/1] MCP für ' + type + ' nicht erreichbar oder Zugriff abgelehnt. Anmeldung prüfen.');
      }
    }
    await sleep(30000);
  }
}

main().catch(() => {
  console.error('[1/1] Start fehlgeschlagen. Aussteller, Rücksprungport, Anmeldung und Rechte prüfen.');
  process.exitCode = 1;
});
