import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { RenderError } from './profile.mjs';

// Only an opaque Questoria job ID and the output descriptor are stored, never prompts.
// A durable exclusive marker precedes the submission. A process crash in that tiny
// window is intentionally uncertain rather than a second expensive GPU submission.
export function renderPrefix(jobId, type) {
  if (!/^[a-f0-9]{32}$/i.test(jobId) || !['image','music','sfx'].includes(type)) throw new RenderError('render_uncertain');
  return 'job-' + jobId.toLowerCase() + '-' + type;
}
export function maySubmitRender(job) {
  return (job.attempts ?? 1) <= 1 || ['generation_backend_busy','generation_backend_unreachable'].includes(job.error);
}
export async function beginRender(dir, prefix, allowSubmit = true) {
  if (!allowSubmit) return false;
  await mkdir(dir, { recursive: true });
  try {
    await writeFile(join(dir, prefix + '.submitted'), '1\n', { flag: 'wx', mode: 0o600 });
    return true;
  } catch (e) {
    if (e.code === 'EEXIST') return false;
    throw e;
  }
}
export async function knownOutput(dir, prefix) {
  try { return JSON.parse(await readFile(join(dir, prefix + '.output.json'), 'utf8')); }
  catch { return null; }
}
export async function rememberOutput(dir, prefix, output) {
  await writeFile(join(dir, prefix + '.output.json'), JSON.stringify(output), { mode: 0o600 });
  return output;
}
export function matchingOutput(entry, save, prefix, subfolder, kind) {
  const values = entry?.outputs?.[save]?.[kind] ?? (kind === 'audio' ? entry?.outputs?.[save]?.audios : null) ?? [];
  if (!Array.isArray(values)) return null;
  return values.find(item => item?.type === 'output' && item.subfolder?.replaceAll('\\', '/') === subfolder
    && typeof item.filename === 'string' && item.filename.startsWith(prefix + '_')
    && /^[a-zA-Z0-9_-]+\.(flac|mp3|wav|png|webp|jpe?g)$/i.test(item.filename)) ?? null;
}
export async function findRender(comfy, dir, prefix, save, subfolder, kind, deadline, wait = sleep) {
  const valid = output => matchingOutput({outputs:{[save]:{[kind]:[output]}}}, save, prefix, subfolder, kind);
  const saved = valid(await knownOutput(dir, prefix));
  if (saved) return saved;
  // Never claim a different user's output, even when jobs are submitted concurrently.
  while (Date.now() < deadline) {
    let history;
    try { history = await comfy('history?max_items=200').then(r=>r.json()); }
    catch { await wait(2000); continue; }
    for (const entry of Object.values(history ?? {})) {
      if (!JSON.stringify(entry.prompt ?? '').includes(subfolder + '/' + prefix)) continue;
      const output = matchingOutput(entry, save, prefix, subfolder, kind);
      if (output && entry.status?.completed) return rememberOutput(dir, prefix, output);
      if (entry.status?.status_str === 'error') {
        const oom = /out of memory|OutOfMemoryError|Allocation on device/i.test(JSON.stringify(entry.status.messages ?? []));
        throw new RenderError(oom ? 'out_of_memory' : 'generation_failed');
      }
    }
    await wait(2000);
  }
  throw new RenderError('render_uncertain');
}
