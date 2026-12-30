import { randomInt, randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { RenderError } from './profile.mjs';
import { beginRender, findRender, maySubmitRender, rememberOutput, renderPrefix } from './render-ledger.mjs';

export const audioProfileFile = join(import.meta.dirname, 'audio-profile.json');
const sfxTemplateFile = new URL('../../data/_authoring/audio-prompts/geraeusch.json', import.meta.url);
const defaults = {
  music: { enabled: true, checkpoint: 'ace_step_1.5_turbo_aio.safetensors' },
  sfx: { enabled: true, checkpoint: 'stable_audio_3_medium.safetensors', clip: 't5gemma_b_b_ul2.safetensors' },
};
export const audioModels = { music: 'ACE-Step1.5', sfx: 'StableAudio3' };
const origins = { music: 'ace-step-1.5', sfx: 'stable-audio-3-medium' };
const maxBytes = 10 * 1024 * 1024;
const memoryError = /out of memory|OutOfMemoryError|Allocation on device/i;
const json = response => response.json();
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const modelFilename = value => typeof value === 'string' && value.length <= 255 && /\.safetensors$/i.test(value) && !value.includes('..') && !/^[\\/]|:|\0/.test(value);

export async function loadAudioProfile(file = audioProfileFile) {
  let own = {};
  try { own = JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, '')); }
  catch (error) { if (error.code !== 'ENOENT') throw new RenderError('audio_profile'); }
  if (!object(own) || Object.keys(own).some(key => !Object.hasOwn(defaults, key))) throw new RenderError('audio_profile');
  const profile = {};
  for (const [type, fallback] of Object.entries(defaults)) {
    const configured = own[type] ?? {};
    if (!object(configured) || Object.keys(configured).some(key => !Object.hasOwn(fallback, key))) throw new RenderError('audio_profile');
    profile[type] = { ...fallback, ...configured };
    if (typeof profile[type].enabled !== 'boolean' || !modelFilename(profile[type].checkpoint)
      || (type === 'sfx' && !modelFilename(profile[type].clip))) throw new RenderError('audio_profile');
  }
  return profile;
}

export function audioInput(type, input) {
  if (!Object.hasOwn(origins, type) || !object(input) || input.role !== type || input.engine !== origins[type]
    || !Array.isArray(input.references) || input.references.length !== 0 || typeof input.prompt !== 'string'
    || !input.prompt.trim() || Buffer.byteLength(input.prompt) > 4000 || input.prompt.includes('\0')) throw new RenderError('audio_profile');
  const seconds = input.duration_seconds;
  if (!Number.isInteger(seconds) || (type === 'music' ? seconds < 60 || seconds > 180 : seconds < 1 || seconds > 2)
    || (type === 'music' && (!Number.isInteger(input.bpm) || input.bpm < 40 || input.bpm > 200))
    || (type === 'sfx' && input.bpm !== undefined)) throw new RenderError('audio_duration');
  return { prompt: input.prompt.trim(), seconds, bpm: input.bpm };
}

const node = (class_type, inputs) => ({ class_type, inputs });
const saver = (info, type, link, prefix) => {
  // Original SFX graph uses SaveAudioMP3; older music templates use SaveAudio (FLAC).
  if (type === 'sfx' && info.SaveAudioMP3) return node('SaveAudioMP3', { audio: link, filename_prefix: prefix, quality: 'V0' });
  if (info.SaveAudioAdvanced) return node('SaveAudioAdvanced', { audio: link, filename_prefix: prefix, format: 'flac' });
  if (info.SaveAudio) return node('SaveAudio', { audio: link, filename_prefix: prefix });
  throw new RenderError('audio_workflow_unavailable');
};

/** API graph follows the official ACE-Step 1.5 checkpoint template, flattening its duration/seed primitive links.
 * SFX is the already tested repo graph. No remote prompt can specify a node, filename, model, or shell command. */
export async function configureAudio(type, input, profile, info, prefix, seed = randomInt(2 ** 47)) {
  const { prompt, seconds, bpm } = audioInput(type, input);
  let graph, save;
  if (type === 'music') {
    // Render an additional 18 seconds to keep ACE's outro outside the loop; only use the first seconds + 3.
    const duration = Math.min(seconds + 18, info.TextEncodeAceStepAudio1_5?.input?.required?.duration?.[1]?.max ?? Infinity,
      info['TextEncodeAceStepAudio1.5']?.input?.required?.duration?.[1]?.max ?? Infinity,
      info['EmptyAceStep1.5LatentAudio']?.input?.required?.seconds?.[1]?.max ?? Infinity);
    if (duration < seconds + 3) throw new RenderError('audio_duration');
    save = '106';
    graph = {
      '97': node('CheckpointLoaderSimple', { ckpt_name: profile.checkpoint }),
      '94': node('TextEncodeAceStepAudio1.5', {
        clip: ['97', 1], tags: prompt + ', original instrumental, continuous repeating texture, no vocals, no outro or fade-out', lyrics: '[instrumental]',
        seed, bpm, duration, timesignature: '4', language: 'en', keyscale: 'C major',
        generate_audio_codes: true, cfg_scale: 2, temperature: .85, top_p: .9, top_k: 0, min_p: 0,
      }),
      '78': node('ModelSamplingAuraFlow', { model: ['97', 0], shift: 3 }),
      '98': node('EmptyAceStep1.5LatentAudio', { seconds: duration, batch_size: 1 }),
      '47': node('ConditioningZeroOut', { conditioning: ['94', 0] }),
      '3': node('KSampler', {
        model: ['78', 0], positive: ['94', 0], negative: ['47', 0], latent_image: ['98', 0],
        seed, steps: 8, cfg: 1, sampler_name: 'euler', scheduler: 'simple', denoise: 1,
      }),
      '18': node('VAEDecodeAudio', { samples: ['3', 0], vae: ['97', 2] }),
      [save]: saver(info, type, ['18', 0], prefix),
    };
  } else {
    graph = JSON.parse(await readFile(sfxTemplateFile, 'utf8'));
    save = '8';
    graph['1'].inputs.ckpt_name = profile.checkpoint;
    graph['2'].inputs.clip_name = profile.clip;
    graph['3'].inputs.text = prompt + '. Length: ' + seconds + ' seconds';
    graph['5'].inputs.seconds = seconds;
    graph['6'].inputs.seed = seed;
    graph[save] = saver(info, type, ['7', 0], prefix);
  }
  verifyAudioGraph(graph, info, save);
  return { graph, save };
}

/** A node must actually exist, all its input names and model/enum selections must be supported. */
export function verifyAudioGraph(graph, info, save) {
  const fail = () => { throw new RenderError('audio_workflow_unavailable'); };
  if (!object(info) || !info[graph[save]?.class_type]?.output_node) fail();
  for (const { class_type, inputs } of Object.values(graph)) {
    const description = info[class_type];
    if (!object(description) || !object(description.input)) fail();
    const required = description.input.required ?? {};
    const allowed = { ...required, ...description.input.optional };
    if (Object.keys(required).some(key => !Object.hasOwn(inputs, key))
      || Object.keys(inputs).some(key => !Object.hasOwn(allowed, key))) fail();
    for (const [key, value] of Object.entries(inputs)) {
      const spec = allowed[key];
      if (!Array.isArray(spec)) fail();
      if (Array.isArray(value)) {
        const [source, index] = value;
        if (!Object.hasOwn(graph, source) || !Number.isInteger(index) || index < 0
          || index >= (info[graph[source].class_type]?.output?.length ?? 0)) fail();
        const outputType = info[graph[source].class_type].output[index];
        if (typeof spec[0] === 'string' && spec[0] !== '*' && typeof outputType === 'string' && spec[0] !== outputType) fail();
        continue;
      }
      const choices = Array.isArray(spec[0]) ? spec[0] : spec[0] === 'COMBO' ? spec[1]?.options : undefined;
      if (['ckpt_name', 'clip_name'].includes(key) && !Array.isArray(choices)) fail();
      if (Array.isArray(choices) && !choices.includes(value)) fail();
      if (typeof value === 'number' && ((typeof spec[1]?.min === 'number' && value < spec[1].min)
        || (typeof spec[1]?.max === 'number' && value > spec[1].max))) fail();
      if (key === 'batch_size' && value !== 1) fail();
    }
  }
}

/** Only announce capabilities verified on this local backend and with FFmpeg tools. */
export async function audioCapabilities(comfy, run, profileFile = audioProfileFile) {
  const available = {}, issues = {};
  let profile, info;
  try { profile = await loadAudioProfile(profileFile); }
  catch { return { available, issues: { music: 'audio_profile', sfx: 'audio_profile' } }; }
  if (!profile.music.enabled && !profile.sfx.enabled) return { available, issues };
  try {
    const encoders = await run('ffmpeg', ['-hide_banner', '-encoders'], { timeout: 5000, windowsHide: true });
    const filters = await run('ffmpeg', ['-hide_banner', '-filters'], { timeout: 5000, windowsHide: true });
    if (!String(encoders.stdout).includes('libmp3lame') || !['loudnorm', 'acrossfade', 'silenceremove', 'silencedetect'].every(name => String(filters.stdout).includes(name))) {
      throw new RenderError('audio_workflow_unavailable');
    }
    await run('ffprobe', ['-version'], { timeout: 5000, windowsHide: true });
    info = await comfy('object_info').then(json);
  } catch { return { available, issues: Object.fromEntries(Object.keys(defaults).filter(type => profile[type].enabled).map(type => [type, 'audio_workflow_unavailable'])) }; }
  for (const type of Object.keys(defaults)) {
    if (!profile[type].enabled) continue;
    try {
      // Verify both ends of the advertised duration range, plus checkpoint/CLIP names and output saver.
      for (const seconds of type === 'music' ? [60, 180] : [1, 2]) {
        await configureAudio(type, { role: type, engine: origins[type], prompt: 'capability check only',
          references: [], duration_seconds: seconds, ...(type === 'music' ? { bpm: 100 } : {}) },
        profile[type], info, 'Questoria/audio/check', 1);
      }
      available[type] = { profile: profile[type], info };
    } catch { issues[type] = 'audio_workflow_unavailable'; }
  }
  return { available, issues };
}

const parseOutput = (entry, save, prefix) => {
  const results = entry?.outputs?.[save]?.audio ?? entry?.outputs?.[save]?.audios ?? [];
  if (!Array.isArray(results)) return null;
  const output = results.find(item => item?.type === 'output' && item.subfolder?.replaceAll('\\', '/') === 'Questoria/audio'
    && typeof item.filename === 'string' && item.filename.startsWith(prefix)
    && /^[a-zA-Z0-9_-]+\.(flac|mp3|wav)$/i.test(item.filename));
  return output ?? null;
};

/** Poll only our returned prompt id, never interrupt another user's ComfyUI job or free shared GPU memory. */
export async function renderAudio(comfy, graph, save, prefix, wait = sleep, timeoutMs = 10.5 * 60_000, ledger, allowSubmit = true) {
  let queue;
  try { queue = await comfy('queue').then(json); }
  catch { throw new RenderError('backend_unreachable'); }
  if (!Array.isArray(queue.queue_running) || !Array.isArray(queue.queue_pending)
    || queue.queue_running.length + queue.queue_pending.length > 0) throw new RenderError('backend_busy');
  const deadline = Date.now() + timeoutMs;
  if (ledger && !await beginRender(ledger, prefix, allowSubmit)) {
    return findRender(comfy, ledger, prefix, save, 'Questoria/audio', 'audio', deadline, wait);
  }
  let result;
  try {
    result = await comfy('prompt', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: graph, client_id: randomUUID() }),
    }).then(json);
  } catch {
    if (ledger) return findRender(comfy, ledger, prefix, save, 'Questoria/audio', 'audio', deadline, wait);
    throw new RenderError('audio_submit_uncertain');
  }
  if (typeof result.prompt_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(result.prompt_id)) {
    if (ledger) return findRender(comfy, ledger, prefix, save, 'Questoria/audio', 'audio', deadline, wait);
    throw new RenderError('audio_submit_uncertain');
  }
  while (Date.now() < deadline) {
    let history;
    try { history = await comfy('history/' + encodeURIComponent(result.prompt_id)).then(json); }
    catch { await wait(2000); continue; }
    const entry = history[result.prompt_id];
    if (entry?.status?.status_str === 'error') {
      const oom = entry.status.messages?.some(([kind, detail]) => kind === 'execution_error'
        && memoryError.test(String(detail?.exception_type) + ' ' + String(detail?.exception_message)));
      throw new RenderError(oom ? 'out_of_memory' : 'generation_failed');
    }
    const output = parseOutput(entry, save, prefix);
    if (entry?.status?.completed && output) return ledger ? rememberOutput(ledger, prefix, output) : output;
    if (entry?.status?.completed) throw new RenderError('audio_format');
    await wait(2000);
  }
  // The backend may still be busy with our job. No retry/cancellation to avoid duplicate render/GPU disruption.
  throw new RenderError('audio_timeout');
}

async function probeFile(run, path) {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_name,codec_type',
    '-of', 'json', path], { timeout: 15000, windowsHide: true, maxBuffer: 1024 * 1024 });
  const result = JSON.parse(stdout);
  const duration = Number(result.format?.duration);
  if (!Number.isFinite(duration) || duration <= 0 || !result.streams?.some(stream => stream.codec_type === 'audio')) throw new RenderError('audio_format');
  return { duration, codec: result.streams.find(stream => stream.codec_type === 'audio').codec_name };
}

export async function audio(comfy, run, job, dir, capability, report, ledger) {
  const type = job.type;
  if (!capability) throw new RenderError('audio_workflow_unavailable');
  const { seconds } = audioInput(type, job.input);
  const prefix = ledger ? renderPrefix(job.job_id, type) : randomUUID();
  const { graph, save } = await configureAudio(type, job.input, capability.profile, capability.info, 'Questoria/audio/' + prefix);
  const started = Date.now();
  await report({ stage: 'render', job_id: job.job_id, model: audioModels[type] });
  const output = await renderAudio(comfy, graph, save, prefix, sleep, 10.5 * 60_000, ledger, maySubmitRender(job));
  await report({ stage: 'postprocess', job_id: job.job_id, model: audioModels[type], duration_ms: Date.now() - started });
  const response = await comfy('view?' + new URLSearchParams({ filename: output.filename, subfolder: output.subfolder, type: 'output' }));
  const declaredBytes = Number(response.headers.get('content-length'));
  if (declaredBytes > 80 * 1024 * 1024) throw new RenderError('audio_format');
  const data = new Uint8Array(await response.arrayBuffer());
  if (!data.length || data.length > 80 * 1024 * 1024) throw new RenderError('audio_format');
  const raw = join(dir, 'raw.' + output.filename.split('.').at(-1).toLowerCase());
  await writeFile(raw, data);
  const measured = await probeFile(run, raw);
  if (type === 'music' && measured.duration < seconds + 3 - .15) throw new RenderError('audio_duration');
  if (type === 'music') {
    // An outro or long silence inside the selected window is not a usable loop.
    const analysis = await run('ffmpeg', ['-hide_banner','-nostats','-i',raw,'-t',String(seconds+3),
      '-af','atrim=duration=' + (seconds + 3) + ',silencedetect=noise=-45dB:d=2.5','-f','null','-'], {timeout: 30000, windowsHide:true,maxBuffer:1024*1024});
    if (/silence_start:/.test(String(analysis.stderr))) throw new RenderError('audio_silent_segment');
  }
  const target = join(dir, 'audio.mp3');
  const filter = type === 'music'
    ? ['-filter_complex', '[0:a]atrim=start=3:end=' + (seconds + 3) + ',asetpts=PTS-STARTPTS[body];[1:a]atrim=start=0:end=3,asetpts=PTS-STARTPTS[head];[body][head]acrossfade=d=3:c1=tri:c2=tri,loudnorm=I=-18:TP=-1.5:LRA=11[out]', '-map', '[out]']
    : ['-af', 'silenceremove=start_periods=1:start_threshold=-50dB,loudnorm=I=-18:TP=-1.5:LRA=11'];
  await run('ffmpeg', ['-y', '-v', 'error', '-i', raw, ...(type === 'music' ? ['-i', raw] : []), ...filter, '-vn', '-map_metadata', '-1', '-t', String(seconds),
    '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '128k', target], { timeout: 75000, windowsHide: true, maxBuffer: 1024 * 1024 });
  const final = await probeFile(run, target);
  // MP3 frames include a short encoder delay/padding; reject long, empty, or truncated results.
  if (final.codec !== 'mp3' || final.duration > seconds + .12 || (type === 'music' && final.duration < seconds - .15)) throw new RenderError('audio_duration');
  const bytes = await readFile(target);
  if (!bytes.length || bytes.length > maxBytes) throw new RenderError('audio_format');
  return { bytes, role: type, extension: 'mp3', mime: 'audio/mpeg', model: origins[type] };
}
