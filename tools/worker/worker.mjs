import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { connect, put, ToolError } from './connection.mjs';
import { createDeliveryCache } from './delivery-checkpoint.mjs';
import { deliver, retryDelivery } from './delivery.mjs';
import { loadProfile, profileFile, RenderError, renderSize, outputSizeArgs } from './profile.mjs';
import { scene } from './scene.mjs';
import { audio, audioCapabilities, audioModels } from './audio.mjs';
import { speechRoute, speechPython } from './speech-routes.mjs';
import { phonemeFailure } from './phoneme-diagnostics.mjs';
import { speechCapabilities } from './speech-capabilities.mjs';
import { beginRender, findRender, maySubmitRender, renderPrefix } from './render-ledger.mjs';
import { configure, graphOf, referenceMegapixels, verify, workflows } from './workflows.mjs';
import { checkOpaqueOutput, opaqueInteriorRequested, preserveQA } from './alpha-qa.mjs';
import { recoverDiagnostic } from './diagnostic.mjs';
import { prepareSheet, splitSheet, sheetPrompt } from './sprite-sheet.mjs';

const tmp = join(import.meta.dirname, 'tmp');
const renderLedger = join(tmp, 'render-ledger');
const deliveryCache = createDeliveryCache(join(tmp, 'delivery-cache'), process.env.QUESTORIA_ISSUER ?? 'http://localhost:8000');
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
  return uploadImage(Buffer.from(asset.preview, 'base64'), 'questoria-' + id);
}

async function uploadImage(bytes, filename) {
  const form = new FormData();
  form.set('image', new Blob([bytes]), filename);
  form.set('overwrite', 'true');
  const response = await fetch('http://127.0.0.1:8188/upload/image', {
    method: 'POST', body: form, redirect: 'error', signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error('ComfyUI ' + response.status);
  return (await response.json()).name;
}

async function render(file, prefix, save, allowSubmit) {
  const deadline = Date.now() + 11 * 60_000;
  // Recovery is attempted before any new submission, including a retry after a restart.
  if (await beginRender(renderLedger, prefix, allowSubmit)) {
    try {
      await run('comfy', ['run', '--workflow', file, '--host', '127.0.0.1', '--port', '8188',
        '--timeout', '420', '--wait', '--no-notify'], { ...options, timeout: 7.5 * 60_000 });
    } catch (error) {
      // A CLI timeout is not a GPU cancellation. Look only for our persistent prefix.
      if (await outOfMemory(prefix, String(error.stdout) + String(error.stderr))) throw new RenderError('out_of_memory');
      console.warn('ComfyUI-Antwort unklar; warte auf bereits eingereichte Ausgabe.');
    }
  }
  return findRender(comfy, renderLedger, prefix, save, 'Questoria', 'images', deadline);
}

async function image(call, job, dir, profile, report) {
  const { input } = job;
  const { role, extension, cutout } = workflows[input.role];
  const graph = graphOf(input);
  const tools = join(toolkit, 'image-tools');
  const python = join(tools, '.venv/Scripts/python.exe');
  const region = input.region_edit;
  const sourcePath = join(dir, 'source-image');
  const maskPath = join(dir, 'mask.png');
  const planPath = join(dir, 'region.json');
  const cropPath = join(dir, 'crop.png');
  let regionPlan;
  let sheetPlan;
  let source;
  if (input.sprite_sheet) {
    sheetPlan=await prepareSheet(call,job,dir,profile,python,tools,run,options,uploadImage);
    source=sheetPlan.source;
  } else if (region) {
    for (const [id,path] of [[region.source_asset_id,sourcePath],[region.mask_asset_id,maskPath]]) {
      const asset = await call('get_asset',{asset_id:id,job_id:job.job_id});
      await writeFile(path,Buffer.from(asset.preview,'base64'));
    }
    await run(python,[join(tools,'region_edit.py'),'prepare','--source',sourcePath,'--mask',maskPath,
      '--plan',planPath,'--out',cropPath,'--guide-out',join(dir,'guide.png'),'--max-pixels',String(Math.min(profile.max_pixels,2000000))],options);
    regionPlan = JSON.parse(await readFile(planPath,'utf8'));
    source = await uploadImage(await readFile(cropPath),'questoria-region-'+job.job_id+'.png');
  } else source = input.references.length ? await reference(call, job) : undefined;
  const workflow = await (await comfy('userdata/workflows%2F' + encodeURIComponent(graph.name) + '.json')).json();
  const prefix = renderPrefix(job.job_id, 'image');
  const file = join(dir, 'workflow.json');
  const size = sheetPlan ? sheetPlan.size : regionPlan ? {width:regionPlan.native_size,height:regionPlan.native_size} : renderSize(profile, input.role, input.render_size);
  const outputSizing = outputSizeArgs(input.output_size);
  if (input.footprint && outputSizing.length) throw new RenderError('image_size');
  // Region guide authorizes the final composite; Flux receives only the reference crop, not hard mask conditioning.
  const renderInput = sheetPlan ? sheetPrompt(input) : region ? {...input,prompt:input.prompt+' Keep the crop framing, scale, identity and unchanged surrounding details. Preserve the existing background and do not add objects.'} : input;
  const configured = configure(workflow, renderInput, 'Questoria/' + prefix, size, source);
  verify(configured, profile.max_pixels);
  const model = configured.definitions.subgraphs.flatMap(group => group.nodes)
    .find(node => node.type === 'UnetLoaderGGUF')?.widgets_values[0];
  console.log(`[1/3] Rendern ${size.width}×${size.height} = ${size.width * size.height} von höchstens `
    + `${profile.max_pixels} Pixeln, Batch 1, Modell ${model}`
    + (source ? `, Referenz ${referenceMegapixels(size)} MP` : ''));
  await writeFile(file, JSON.stringify(configured));
  const started = Date.now();
  await report({ stage: 'render', job_id: job.job_id, width: size.width, height: size.height, model: graph.name.split(' ')[0] });
  const output = await render(file, prefix, graph.save, maySubmitRender(job));
  await report({ stage: 'postprocess', job_id: job.job_id, duration_ms: Date.now() - started });

  const response = await comfy('view?' + new URLSearchParams(output));
  const raw = join(dir, 'raw.png');
  await writeFile(raw, new Uint8Array(await response.arrayBuffer()));

  const origin = graph.name.split(' ')[0];
  if (sheetPlan) return splitSheet(run,python,tools,options,job,dir,raw,sheetPlan.plan,prefix,join(tmp,'alpha-qa'),origin);
  if (regionPlan) {
    let edited = raw;
    if (regionPlan.has_alpha) {
      edited = join(dir,'region-cutout.png');
      const {stdout} = await run(python,[join(tools,'cutout.py'),raw,'--out',edited,'--keep-holes'],options);
      if (stdout.trim()) console.log(stdout.trim());
    }
    const target = join(dir,'region-edit.png');
    await run(python,[join(tools,'region_edit.py'),'compose','--source',sourcePath,'--mask',maskPath,
      '--plan',planPath,'--edited',edited,'--out',target],options);
    return {bytes:await readFile(target),role,extension:'png',mime:'image/png',model:origin};
  }
  // Ein Stadt-Sprite braucht seinen Bodenanker, ein Figuren-Sprite das feste Format.
  if (input.footprint) {
    try {
      return await citySprite(dir, raw, python, tools, input.footprint, origin);
    } catch (error) {
      if (error.code === 'sprite_preflight') await preserveQA(join(tmp, 'alpha-qa'), prefix, raw, null, 'sprite_preflight').catch(() => {});
      throw error;
    }
  }
  const transparent = join(dir, 'transparent.png');
  if (cutout) {
    const { stdout } = await run(python, [join(tools, 'cutout.py'), raw, '--out', transparent], options);
    // Die CPU-Freistellung meldet mehrdeutige Innenflächen und Rand-/Alpha-Probleme.
    // Nicht still verwerfen und nicht automatisch erneut auf der GPU rendern.
    if (stdout.trim()) console.log(stdout.trim());
  }
  let target = join(dir, 'image.' + extension);
  await run(python, [join(tools, 'format_assets.py'), cutout ? transparent : raw, '--kind', role, '--out', target, ...outputSizing], options);
  if (cutout && opaqueInteriorRequested(input)) {
    target = await checkOpaqueOutput(run,python,tools,options,raw,target,prefix,join(tmp,'alpha-qa'),async()=>{
      const fallbackTransparent=join(dir,'fallback-transparent.png');
      const fallbackTarget=join(dir,'fallback-image.'+extension);
      const {stdout}=await run(python,[join(tools,'cutout.py'),raw,'--out',fallbackTransparent,'--cached-cpu'],options);
      if (stdout.trim()) console.log(stdout.trim());
      await run(python,[join(tools,'format_assets.py'),fallbackTransparent,'--kind',role,'--out',fallbackTarget,...outputSizing],options);
      return fallbackTarget;
    });
  }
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
  const route = speechRoute(input);
  if (!route) throw new RenderError('speech_unavailable');
  const python = speechPython(tools,route.env);
  const target = join(dir, route.phoneme?'candidate.wav':'voice.mp3');
  try {
    const command=route.phoneme?[join(tools,'generate_phoneme.py'),'--phoneme='+input.phoneme_id,'--text='+input.prompt,'--out',target]:[join(tools, 'generate_line.py'), '--engine', route.engine,'--voice=' + route.voice, '--text=' + input.prompt, '--out', target];
    await run(python, command, { ...options, env: {...options.env, HF_HUB_OFFLINE:'1', TRANSFORMERS_OFFLINE:'1'} });
  } catch (error) {
    // Code 3: jeder Versuch hatte fehlende, falsche oder zusätzliche Wörter.
    if (route.phoneme) {
      const failure=phonemeFailure(error);
      throw new RenderError(failure.code, failure.reason);
    }
    if (error.code === 4) throw new RenderError('speech_unavailable');
    if (error.code !== 3) throw error;
    throw new RenderError('speech_mismatch', /abgewiesen: (.*)/.exec(String(error.stderr))?.[1].trim() ?? '');
  }
  if(route.phoneme){
    try{return {bytes:await readFile(target),role:'phoneme_candidate',extension:'wav',mime:'audio/wav',model:'qwen3-phoneme'};}
    catch{throw new RenderError('phoneme_runtime','runtime_output_missing');}
  }
  return { bytes: await readFile(target), role: 'voice', extension: 'mp3', mime: 'audio/mpeg', model: route.engine };
}

async function processNext(call, type, profile, report, capability) {
  const job = await call('claim_job', { types: [type], without_references: ['speech', 'music', 'sfx'].includes(type), ...(type === 'speech' ? {speech_voices: capability.voices, phoneme_supported:capability.voices.includes('qwen_serena')} : {}), ...(type === 'image' ? {image_sizes: true, ...(capability?.regionEdit ? {region_edit_supported:true} : {}), ...(capability?.spriteSheet ? {sprite_sheet_supported:true} : {})} : {}), idempotency_key: randomUUID() });
  if (!job.job_id) return;
  let dir;
  let step = 'generation';
  // Bestehende Leihen werden dadurch NICHT verlängert; nur echte Prozessaktivität wird gemeldet.
  const heartbeat = setInterval(() => { void report({ stage: 'heartbeat' }); }, 30000);
  try {
    await report({ stage: 'busy', job_id: job.job_id });
    job.type = type;
    let media = await deliveryCache.load(job);
    if (!media) {
      if (type === 'speech' && !capability.voices.includes(speechRoute(job.input)?.voice)) throw new RenderError('speech_unavailable');
      if (type === 'speech' || type === 'scene_compile') {
        await report({ stage: 'render', job_id: job.job_id,
          model: type === 'scene_compile' ? 'scene' : speechRoute(job.input).model });
      }
      console.log('[1/3] ' + type + ' erzeugen für ' + job.job_id);
      dir = await mkdtemp(join(tmp, 'job-'));
      const generated = type === 'scene_compile' ? await scene(call, job)
        : type === 'image' ? await image(call, job, dir, profile, report)
          : type === 'speech' ? await speech(job.input, dir) : await audio(comfy, run, job, dir, capability, report, renderLedger);
      step = 'checkpoint';
      media = await deliveryCache.save(job, generated);
    } else {
      console.log('[1/3] Bereits geprüftes Medium erneut zustellen');
    }
    step = 'delivery';
    console.log('[2/3] Medium hochladen und Auftrag abschließen');
    await report({ stage: 'upload', job_id: job.job_id });
    await deliver(call, put, job, media);
    await deliveryCache.remove(job).catch(() => {});
    console.log('[3/3] Fertig ' + job.job_id);
  } catch (error) {
    const code = error.code;
    // Speichermangel und Profilverstöße bleiben beim nächsten Versuch gleich, also kein neuer Versuch.
    // An audio render may already exist after a network/upload error. Never automatically regenerate it.
    const retryable = step === 'delivery' ? retryDelivery(error)
      : step === 'checkpoint' || code === 'delivery_checkpoint_invalid' || job.input?.speech_mode === 'phoneme' ? false
        : ['image', 'music', 'sfx'].includes(type)
          ? ['backend_busy', 'backend_unreachable'].includes(code)
          : !(error instanceof ToolError || error instanceof RenderError)
            || ['RATE_LIMITED', 'expired_upload', 'incomplete_upload'].includes(code);
    let reason = step + '_' + (/^[a-zA-Z0-9_]+$/.test(code ?? '') ? code : 'failed');
    if (error instanceof ToolError) reason += ': ' + error.describe();
    // Wer den Auftrag stellt, muss lesen können, was am Motiv nicht passt.
    if (code === 'sprite_preflight' || code === 'speech_mismatch' || code === 'phoneme_candidate_qa' || code === 'phoneme_runtime' || code === 'alpha_qa' || code === 'sheet_qa') reason = (reason + ': ' + error.message).slice(0, 500);
    console.error('[3/3] ' + job.job_id + ' gescheitert (' + reason + ')');
    const known = ['out_of_memory', 'render_profile', 'sprite_preflight', 'audio_profile', 'audio_workflow_unavailable', 'audio_duration', 'audio_format', 'audio_timeout', 'audio_submit_uncertain', 'audio_silent_segment', 'audio_loop_seam', 'speech_unavailable', 'speech_mismatch','phoneme_candidate_qa','phoneme_runtime','render_uncertain', 'backend_busy', 'backend_unreachable'];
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

async function regionEditAvailable(profile) {
  try {
    const tools = join(toolkit,'image-tools');
    await run(join(tools,'.venv/Scripts/python.exe'),[join(tools,'region_edit.py'),'--help'],{...options,timeout:10000});
    const input={role:'sprite',references:['source','mask'],style_sentence:'',prompt:'probe'};
    const graph=graphOf(input);
    const workflow=await (await comfy('userdata/workflows%2F'+encodeURIComponent(graph.name)+'.json')).json();
    const nodes=await (await comfy('object_info')).json();
    for (const type of ['UnetLoaderGGUF','CLIPLoader','VAELoader','ReferenceLatent','EmptyFlux2LatentImage','Flux2Scheduler']) {
      if (!nodes[type]) return false;
    }
    verify(configure(workflow,input,'Questoria/region-probe',{width:512,height:512},'not-submitted.png'),Math.min(profile.max_pixels,2000000));
    return true;
  } catch { return false; }
}

async function main() {
  const call = await connect();
  // Bei älterem Server oder abgelaufenen Rechten bleibt das Rendern kompatibel.
  // Nur feste Daten werden gesendet, nie console/stdout, Fehlermeldungen, Prompts oder Verzeichnisse.
  let retryTelemetryAfter = 0;
  let retryDiagnosticsAfter = 0;
  let availableAudio = {};
  let availableSpeech = {voices: [], models: []};
  let lastSpeechCheck = 0;
  let audioStates = {};
  let audioNotice;
  let regionEdit = false;
  let spriteSheet = false;
  let lastSheetCheck=0,lastSheetProfile=0;
  const report = async (event) => {
    if (Date.now() < retryTelemetryAfter) return;
    try {
      await call('report_worker', {
        version: '1.1.10',
        platform: ['win32', 'linux', 'darwin'].includes(process.platform) ? process.platform : 'other',
        types: ['scene_compile', ...(availableSpeech.voices.length ? ['speech'] : []), 'image', ...Object.keys(availableAudio)],
        models: ['Krea2', 'Flux2', ...availableSpeech.models, 'scene', ...Object.keys(availableAudio).map(type => audioModels[type])],
        reference_images: true, alpha: true, image_sizes: true, region_edit_supported: regionEdit, sprite_sheet_supported: spriteSheet,
        ...audioStates,
        speech_voices: availableSpeech.voices, phoneme_supported:availableSpeech.voices.includes('qwen_serena'),
        ...event,
      });
    } catch {
      retryTelemetryAfter = Date.now() + 300000;
    }
  };
  await mkdir(tmp, { recursive: true });
  for (;;) {
    // UI/model availability and paused rendering do not prevent CPU-only diagnostic retrieval.
    if (Date.now() >= retryDiagnosticsAfter) {
      try {
        await recoverDiagnostic(call, join(tmp, 'alpha-qa'));
      } catch {
        retryDiagnosticsAfter = Date.now() + 300000;
      }
    }
    await deliveryCache.prune().catch(() => {});
    if (Date.now() - lastSpeechCheck > 300000) {
      availableSpeech = await speechCapabilities(run, join(toolkit, 'voice-tools'));
      lastSpeechCheck = Date.now();
    }
    // Read-only probe, no test render. Missing models/nodes/tools never cause an audio claim.
    const capabilities = await audioCapabilities(comfy, run);
    availableAudio = capabilities.available;
    audioStates = Object.fromEntries(['music', 'sfx'].map(type => ['audio_' + type, availableAudio[type] ? 'available' : capabilities.issues[type] ?? 'disabled']));
    const notice = 'Audio: ' + (Object.keys(availableAudio).join(', ') || 'nicht verfügbar')
      + (Object.keys(capabilities.issues).length ? '; ' + Object.entries(capabilities.issues).map(([type, code]) => type + ': ' + code).join(', ') : '');
    if (notice !== audioNotice) { console.log('[1/1] ' + notice); audioNotice = notice; }
    for (const type of ['scene_compile', ...(availableSpeech.voices.length ? ['speech'] : []), 'image', ...Object.keys(availableAudio)]) {
      const profile = await activeProfile(report);
      if (!profile) break;
      // Sprache und Bilder nutzen die Grafikkarte, also nichts neben einem laufenden Comfy-Auftrag.
      const waiting = type === 'scene_compile' ? 0 : await comfyQueue();
      if (waiting > 0 || (['image', 'music', 'sfx'].includes(type) && waiting === undefined)) {
        await report({ stage: waiting > 0 ? 'busy' : 'error', backend: waiting > 0 ? 'comfyui' : 'unavailable',
          code: waiting > 0 ? 'backend_busy' : 'backend_unreachable', max_pixels: profile.max_pixels, batch: 1 });
        continue;
      }
      if (type === 'image') {
        regionEdit=await regionEditAvailable(profile);
        if (!regionEdit) { spriteSheet=false; lastSheetCheck=0; }
        else if (Date.now()-lastSheetCheck>300000 || lastSheetProfile!==profile.max_pixels) {
          lastSheetCheck=Date.now();lastSheetProfile=profile.max_pixels;spriteSheet=false;
          try {
            const tools=join(toolkit,'image-tools');
            await run(join(tools,'.venv/Scripts/python.exe'),[join(tools,'sprite_sheet.py'),'--probe'],{...options,timeout:10000});
            // Both guide/Flux and no-guide/Krea routes are validated before claiming sheet jobs.
            const input={role:'sprite',references:[],style_sentence:'',prompt:'probe'};
            const graph=graphOf(input);
            const workflow=await (await comfy('userdata/workflows%2F'+encodeURIComponent(graph.name)+'.json')).json();
            verify(configure(workflow,input,'Questoria/sheet-probe',{width:512,height:512}),profile.max_pixels);
            spriteSheet=true;
          } catch {}
        }
      }
      await report({ stage: 'idle', max_pixels: profile.max_pixels, batch: 1,
        ...(type !== 'scene_compile' ? { backend: waiting === undefined ? 'unavailable' : 'comfyui' } : {}) });
      try {
        await processNext(call, type, profile, report, type === 'speech' ? availableSpeech : type === 'image' ? {regionEdit,spriteSheet} : availableAudio[type]);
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
