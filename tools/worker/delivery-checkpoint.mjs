import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const MAX_BYTES = 512 * 1024 * 1024;
const MAX_ENTRIES = 100;
const MAX_AGE = 7 * 86400000;
const VERSION = 1;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const canonical = value => Array.isArray(value) ? value.map(canonical) :
  value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const opaque = /^[a-f0-9]{64}$/;
function identity(job, scope) {
  if (!/^[a-f0-9]{32}$/i.test(job.job_id) || !job.input || typeof scope !== 'string') throw new Error('Invalid delivery identity');
  return sha(JSON.stringify(canonical([VERSION, scope, job.job_id, job.world_id, job.draft_id, job.draft_revision, job.type, job.input])));
}
function validMedia(entry) {
  return entry && typeof entry.role === 'string' && /^[a-z_]{1,32}$/.test(entry.role) &&
    /^[a-z0-9]{1,8}$/.test(entry.extension) && /^[a-z]+\/[a-z0-9+.-]+$/.test(entry.mime) &&
    typeof entry.model === 'string' && /^[a-zA-Z0-9_.@-]{1,80}$/.test(entry.model) &&
    Number.isSafeInteger(entry.size) && entry.size > 0 && opaque.test(entry.sha256);
}
export function createDeliveryCache(root, scope, {now = Date.now, maxBytes = MAX_BYTES, maxEntries = MAX_ENTRIES, maxAge = MAX_AGE} = {}) {
  const keyOf = job => identity(job, scope);
  const location = job => join(root, keyOf(job));
  async function prune() {
    await mkdir(root, {recursive:true, mode:0o700});
    let size = 0, count = 0;
    for (const entry of await readdir(root, {withFileTypes:true})) {
      if (!entry.isDirectory() || !/^[a-f0-9]{64}(?:\.new-[a-f0-9-]+)?$/.test(entry.name)) continue;
      const path = join(root, entry.name);
      const info = await stat(path);
      if (now() - info.mtimeMs > maxAge) { await rm(path,{recursive:true,force:true}); continue; }
      count++;
      for (const file of await readdir(path,{withFileTypes:true})) {
        if (file.isFile()) size += (await stat(join(path,file.name))).size;
      }
    }
    return {size,count};
  }
  async function load(job) {
    const dir = location(job);
    try {
      const manifest = JSON.parse(await readFile(join(dir,'manifest.json'),'utf8'));
      if (manifest.version !== VERSION || manifest.key !== keyOf(job) || !Array.isArray(manifest.media) ||
          manifest.media.length < 1 || manifest.media.length > 20 || now() - manifest.created > maxAge ||
          !manifest.media.every(validMedia)) throw new Error('Invalid checkpoint');
      const media = [];
      for (const [index,entry] of manifest.media.entries()) {
        const path = join(dir,index+'.bin');
        if ((await stat(path)).size !== entry.size || entry.size > maxBytes) throw new Error('Invalid size');
        const bytes = await readFile(path);
        if (sha(bytes) !== entry.sha256) throw new Error('Invalid SHA');
        const {size,sha256,...metadata} = entry;
        media.push({...metadata,bytes});
      }
      return media;
    } catch (error) {
      // A damaged checkpoint must never silently trigger another expensive render.
      if (error.code === 'ENOENT') {
        try { await stat(dir); } catch (missing) { if (missing.code === 'ENOENT') return null; throw missing; }
      }
      throw Object.assign(new Error('Delivery checkpoint unusable'),{code:'delivery_checkpoint_invalid'});
    }
  }
  async function save(job, files) {
    if (!Array.isArray(files)) files = [files];
    if (files.length < 1 || files.length > 20) throw new Error('Invalid media count');
    const key = keyOf(job);
    const media = files.map(({bytes, role, extension, mime, model, result, spriteBase}) => {
      if (!Buffer.isBuffer(bytes)) throw new Error('Invalid media bytes');
      const record = {role,extension,mime,model,result,spriteBase,size:bytes.length,sha256:sha(bytes)};
      if (!validMedia(record)) throw new Error('Invalid media metadata');
      return record;
    });
    const manifest = JSON.stringify({version:VERSION,key,created:now(),media});
    const {size,count} = await prune();
    if (count >= maxEntries || size + Buffer.byteLength(manifest) + media.reduce((n,f)=>n+f.size,0) > maxBytes)
      throw Object.assign(new Error('Delivery cache quota'),{code:'delivery_cache_full'});
    const dir = join(root,key+'.new-'+randomUUID());
    await mkdir(dir,{mode:0o700});
    try {
      for (const [index,file] of files.entries()) await writeFile(join(dir,index+'.bin'),file.bytes,{mode:0o600,flag:'wx',flush:true});
      await writeFile(join(dir,'manifest.json'),manifest,{mode:0o600,flag:'wx',flush:true});
      await rename(dir,location(job));
    } finally { await rm(dir,{recursive:true,force:true}); }
    return files;
  }
  return {load,save,prune,remove:job=>rm(location(job),{recursive:true,force:true})};
}
