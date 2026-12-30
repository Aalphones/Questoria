import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { connect, put, ToolError } from './connection.mjs';
import { loadProfile, profileFile, RenderError, renderSize } from './profile.mjs';
import { scene } from './scene.mjs';
import { audio, audioCapabilities, audioModels } from './audio.mjs';
import { configure, graphOf, referenceMegapixels, verify, workflows } from './workflows.mjs';

const tmp = join(import.meta.dirname, 'tmp');
const memoryError = /out of memory|OutOfMemoryError|Allocation on device/i;
const toolkit = resolve(import.meta.dirname, '../../data/_authoring');
const run = promisify(execFile);
const options = {
  timeout: 12 * 60_000, windowsHide: true, maxBuffer: 8 * 1024 * 1024,
  env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
};

async function comfy(path, init) {
  const response = await fetch('http://127.0.0.1:8188/' + path, {
    ...init, redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('ComfyUI ' + response.status);
  return response;
}

// Laufende und wartende Comfy-Aufträge, undefined ohne ComfyUI.
const comfyQueue = () => comfy('queue').then(response => response.json())
  .then(queue => queue.queue_running.length + queue.queue_pending.length, () => undefined);

async function outOfMemory(prefix, output) {
  if (memoryError.test(output)) return true;
  const history = await comfy('history?max_items=50').then(response => response.json(), () => ({}));
  return Object.values(history).filter(entry => JSON.stringify(entry.prompt).includes(prefix))
    .some(entry => entry.status?.messages?.some(([kind, detail]) => kind === 'execution_error'
      && memoryError.test(detail.exception_type + ' ' + detail.exception_message)));
}

// Nur der Flux-Ablauf hat einen Bildeingang, er nimmt genau eine Vorlage.
async function reference(call, { job_id, input }) {
  const id = input.references[0];
  const asset = await call('get_asset', { asset_id: id, job_id });
  const form = new FormData();
  form.set('image', new Blob([Buffer.from(asset.preview, 'base64')]), 'questoria-' + id);
  form.set('overwrite', 'true');
  const response = await fetch('http://127.0.0.1:8188/upload/image', {
    method: 'POST', body: form, redirect: 'error', signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error('ComfyUI ' + response.status);
  return (await response.json()).name;
}

async function render(file, prefix) {
  try {
    await run('comfy', ['run', '--workflow', file, '--host', '127.0.0.1', '--port', '8188',
      '--timeout', '720', '--wait', '--no-notify'], options);
  } catch (error) {
    const output = String(error.stdout) + String(error.stderr);
    if (!await outOfMemory(prefix, output)) {
      // Abgelehnte Abläufe stehen nicht im Comfy-Verlauf, die Ursache gibt es nur hier.
      console.error('[1/1] ComfyUI: ' + output.trim().slice(-1500));
      throw error;
    }
    await comfy('free', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ unload_models: true, free_memory: true }),
    }).catch(() => console.error('[1/1] ComfyUI konnte den Grafikspeicher nicht freigeben'));
    throw new RenderError('out_of_memory');
  }
}

async function image(call, job, dir, profile, report) {
  const { input } = job;
  const { role, extension, cutout } = workflows[input.role];
  const graph = graphOf(input);
  const source = input.references.length ? await reference(call, job) : undefined;
  const workflow = await (await comfy('userdata/workflows%2F' + encodeURIComponent(graph.name) + '.json')).json();
  const prefix = randomUUID();
  const file = join(dir, 'workflow.json');
  const size = renderSize(profile, input.role);
  const configured = configure(workflow, input, 'Questoria/' + prefix, size, source);
  verify(configured, profile.max_pixels);
  const model = configured.definitions.subgraphs.flatMap(group => group.nodes)
    .find(node => node.type === 'UnetLoaderGGUF')?.widgets_values[0];
  console.log(`[1/3] Rendern ${size.width}×${size.height} = ${size.width * size.height} von höchstens `
    + `${profile.max_pixels} Pixeln, Batch 1, Modell ${model}`
    + (source ? `, Referenz ${referenceMegapixels(size)} MP` : ''));
  await writeFile(file, JSON.stringify(configured));
  const started = Date.now();
  await report({ stage: 'render', job_id: job.job_id, width: size.width, height: size.height, model: graph.name.split(' ')[0] });
  await render(file, prefix);
  await report({ stage: 'postprocess', job_id: job.job_id, duration_ms: Date.now() - started });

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
  const origin = graph.name.split(' ')[0];
  // Ein Stadt-Sprite braucht seinen Bodenanker, ein Figuren-Sprite das feste Format.
  if (input.footprint) return citySprite(dir, raw, python, tools, input.footprint, origin);
  const transparent = join(dir, 'transparent.png');
  if (cutout) await run(python, [join(tools, 'cutout.py'), raw, '--out', transparent], options);
  const target = join(dir, 'image.' + extension);
  await run(python, [join(tools, 'format_assets.py'), cutout ? transparent : raw, '--kind', role, '--out', target], options);
  return { bytes: await readFile(target), role, extension, mime: 'image/' + extension, model: origin };
}

async function citySprite(dir, raw, python, tools, footprint, model) {
  const settings = join(dir, 'city.json');
  await writeFile(settings, JSON.stringify({ raw: footprint }));
  try {
    await run(python, [join(tools, 'city_sprite.py'), raw, '--out', dir, '--settings', settings], options);
  } catch (error) {
    const rejected = /Fehler raw: (.*)/.exec(String(error.stderr));
    if (rejected) throw new RenderError('sprite_preflight', rejected[1].trim());
    throw error;
  }
  return {
    bytes: await readFile(join(dir, 'raw.webp')), role: 'sprite', extension: 'webp', mime: 'image/webp', model,
    spriteBase: JSON.parse(await readFile(join(dir, 'raw.json'), 'utf8')),
  };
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

async function deliver(call, job, { bytes, role, mime, extension, model, result, spriteBase }) {
  const { job_id } = job;
  const upload = await call('prepare_asset_upload', {
    job_id, role, mime, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
  });
  const metadata = {
    asset_id: randomUUID().replaceAll('-', '') + '.' + extension, roles: [role], tags: [],
    origin: 'generated:' + model, license: 'own', prompt_ref: job_id,
  };
  if (spriteBase) metadata.sprite_base = spriteBase;
  const args = { job_id, upload_id: upload.upload_id, metadata, idempotency_key: randomUUID() };
  if (bytes.length <= upload.inline_limit) args.content_base64 = bytes.toString('base64');
  else await put(upload.url, bytes, mime);
  const asset = await call('finalize_asset_upload', args);
  await call('complete_job', { job_id, asset_ids: [asset.asset_id], result, idempotency_key: randomUUID() });
}

async function processNext(call, type, profile, report, capability) {
  const job = await call('claim_job', { types: [type], without_references: ['speech', 'music', 'sfx'].includes(type), idempotency_key: randomUUID() });
  if (!job.job_id) return;
  let dir;
  let step = 'generation';
  // Bestehende Leihen werden dadurch NICHT verlängert; nur echte Prozessaktivität wird gemeldet.
  const heartbeat = setInterval(() => { void report({ stage: 'heartbeat' }); }, 30000);
  try {
    await report({ stage: 'busy', job_id: job.job_id });
    if (type === 'speech' || type === 'scene_compile') {
      await report({ stage: 'render', job_id: job.job_id,
        model: type === 'scene_compile' ? 'scene' : job.input.engine === 'kokoro' ? 'Kokoro' : 'Orpheus' });
    }
    console.log('[1/3] ' + type + ' erzeugen für ' + job.job_id);
    dir = await mkdtemp(join(tmp, 'job-'));
    const media = type === 'scene_compile' ? await scene(call, job)
      : type === 'image' ? await image(call, job, dir, profile, report)
        : type === 'speech' ? await speech(job.input, dir) : await audio(comfy, run, { ...job, type }, dir, capability, report);
    step = 'delivery';
    console.log('[2/3] Medium hochladen und Auftrag abschließen');
    await report({ stage: 'upload', job_id: job.job_id });
    await deliver(call, job, media);
    console.log('[3/3] Fertig ' + job.job_id);
  } catch (error) {
    const code = error instanceof ToolError ? error.message : error.code;
    // Speichermangel und Profilverstöße bleiben beim nächsten Versuch gleich, also kein neuer Versuch.
    // An audio render may already exist after a network/upload error. Never automatically regenerate it.
    const retryable = ['music', 'sfx'].includes(type)
      ? ['backend_busy', 'backend_unreachable'].includes(code)
      : !(error instanceof ToolError || error instanceof RenderError)
        || ['RATE_LIMITED', 'expired_upload', 'incomplete_upload'].includes(code);
    let reason = step + '_' + (/^[a-zA-Z0-9_]+$/.test(code ?? '') ? code : 'failed');
    // Wer den Auftrag stellt, muss lesen können, was am Motiv nicht passt.
    if (code === 'sprite_preflight') reason = (reason + ': ' + error.message).slice(0, 500);
    console.error('[3/3] ' + job.job_id + ' gescheitert (' + reason + ')');
    const known = ['out_of_memory', 'render_profile', 'sprite_preflight', 'audio_profile', 'audio_workflow_unavailable', 'audio_duration', 'audio_format', 'audio_timeout', 'audio_submit_uncertain', 'backend_busy', 'backend_unreachable'];
    await report({ stage: 'error', job_id: job.job_id,
      code: known.includes(code) ? code : step === 'delivery' ? 'delivery_failed' : 'generation_failed' });
    await call('fail_job', { job_id: job.job_id, reason, retryable });
  } finally {
    clearInterval(heartbeat);
    if (dir) await rm(dir, { recursive: true, force: true });
  }
}

let announced;
function announce(line) {
  if (line !== announced) console.log('[1/1] ' + line);
  announced = line;
}

// Vor jedem Auftrag neu gelesen: Änderungen am Profil gelten ohne Neustart.
async function activeProfile(report) {
  let profile;
  try {
    profile = await loadProfile();
  } catch (error) {
    announce(`Renderprofil ungültig (${error.message}), keine Aufträge bis zur Korrektur: ${profileFile}`);
    await report({ stage: 'error', code: 'render_profile' });
    return;
  }
  if (profile.paused) {
    announce('Pausiert, keine neuen Aufträge. Weiter mit paused: false in ' + profileFile);
    await report({ stage: 'paused', max_pixels: profile.max_pixels, batch: 1 });
    return;
  }
  const sizes = Object.keys(profile.sizes).map(role => {
    const { width, height } = renderSize(profile, role);
    return `${role} ${width}×${height}`;
  });
  announce(`Renderprofil: höchstens ${profile.max_pixels} Pixel, Batch 1; ${sizes.join(', ')}. Ändern in ${profileFile}`);
  return profile;
}

async function main() {
  const call = await connect();
  // Bei älterem Server oder abgelaufenen Rechten bleibt das Rendern kompatibel.
  // Nur feste Daten werden gesendet, nie console/stdout, Fehlermeldungen, Prompts oder Verzeichnisse.
  let retryTelemetryAfter = 0;
  let availableAudio = {};
  let audioStates = {};
  let audioNotice;
  const report = async (event) => {
    if (Date.now() < retryTelemetryAfter) return;
    try {
      await call('report_worker', {
        version: '1.1.0',
        platform: ['win32', 'linux', 'darwin'].includes(process.platform) ? process.platform : 'other',
        types: ['scene_compile', 'speech', 'image', ...Object.keys(availableAudio)],
        models: ['Krea2', 'Flux2', 'Kokoro', 'Orpheus', 'scene', ...Object.keys(availableAudio).map(type => audioModels[type])],
        reference_images: true, alpha: true,
        ...audioStates,
        ...event,
      });
    } catch {
      retryTelemetryAfter = Date.now() + 300000;
    }
  };
  await mkdir(tmp, { recursive: true });
  for (;;) {
    // Read-only probe, no test render. Missing models/nodes/tools never cause an audio claim.
    const capabilities = await audioCapabilities(comfy, run);
    availableAudio = capabilities.available;
    audioStates = Object.fromEntries(['music', 'sfx'].map(type => ['audio_' + type, availableAudio[type] ? 'available' : capabilities.issues[type] ?? 'disabled']));
    const notice = 'Audio: ' + (Object.keys(availableAudio).join(', ') || 'nicht verfügbar')
      + (Object.keys(capabilities.issues).length ? '; ' + Object.entries(capabilities.issues).map(([type, code]) => type + ': ' + code).join(', ') : '');
    if (notice !== audioNotice) { console.log('[1/1] ' + notice); audioNotice = notice; }
    for (const type of ['scene_compile', 'speech', 'image', ...Object.keys(availableAudio)]) {
      const profile = await activeProfile(report);
      if (!profile) break;
      // Sprache und Bilder nutzen die Grafikkarte, also nichts neben einem laufenden Comfy-Auftrag.
      const waiting = type === 'scene_compile' ? 0 : await comfyQueue();
      if (waiting > 0 || (['image', 'music', 'sfx'].includes(type) && waiting === undefined)) {
        await report({ stage: waiting > 0 ? 'busy' : 'error', backend: waiting > 0 ? 'comfyui' : 'unavailable',
          code: waiting > 0 ? 'backend_busy' : 'backend_unreachable', max_pixels: profile.max_pixels, batch: 1 });
        continue;
      }
      await report({ stage: 'idle', max_pixels: profile.max_pixels, batch: 1,
        ...(type !== 'scene_compile' ? { backend: waiting === undefined ? 'unavailable' : 'comfyui' } : {}) });
      try {
        await processNext(call, type, profile, report, availableAudio[type]);
      } catch {
        console.error('[1/1] MCP für ' + type + ' nicht erreichbar oder Zugriff abgelehnt. Anmeldung prüfen.');
        await report({ stage: 'error', code: 'access_denied' });
      }
    }
    await sleep(30000);
  }
}

main().catch(() => {
  console.error('[1/1] Start fehlgeschlagen. Aussteller, Rücksprungport, Anmeldung und Rechte prüfen.');
  process.exitCode = 1;
});
