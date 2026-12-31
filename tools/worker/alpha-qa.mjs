import { constants } from 'node:fs';
import { mkdir, copyFile, writeFile, readdir, stat, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { RenderError } from './profile.mjs';

// Explicit opt-in; a geometry guide can also depict glass or other translucent objects.
const prefixPattern = /^job-[a-f0-9]{32}-image$/;
const maxAge = 7 * 86400000;
const maxEntries = 100;
const maxBytes = 512 * 1024 * 1024;

export async function preserveQA(qaRoot,prefix,raw,target,reason) {
  if (!prefixPattern.test(prefix)) return false;
  await mkdir(qaRoot,{recursive:true,mode:0o700});
  let bytes=0,count=0;
  for (const entry of await readdir(qaRoot,{withFileTypes:true})) {
    if (!entry.isDirectory() || !prefixPattern.test(entry.name)) continue;
    const path=join(qaRoot,entry.name);
    if (Date.now()-(await stat(path)).mtimeMs>maxAge) {
      await rm(path,{recursive:true,force:true});
      continue;
    }
    count++;
    for (const file of await readdir(path,{withFileTypes:true})) {
      if (file.isFile()) bytes+=(await stat(join(path,file.name))).size;
    }
  }
  const dir=join(qaRoot,prefix);
  const existing=await stat(dir).then(info=>info.isDirectory(),()=>false);
  if (!existing && (count>=maxEntries || bytes+(await stat(raw)).size+(target ? (await stat(target)).size : 0)>maxBytes)) return false;
  await mkdir(dir,{recursive:true,mode:0o700});
  for (const [source,name] of [[raw,'raw.png'],...(target ? [[target,'candidate.png']] : [])]) {
    const destination=join(dir,name);
    if (await stat(destination).then(info=>info.isFile(),()=>false)) continue;
    if (bytes+(await stat(source)).size>maxBytes) return false;
    await copyFile(source,destination,constants.COPYFILE_EXCL);
    bytes+=(await stat(destination)).size;
  }
  try {
    await writeFile(join(dir,'reason.txt'),reason+'\n',{mode:0o600,flag:'wx'});
  } catch (error) {
    if (error.code!=='EEXIST') throw error;
  }
  return true;
}

export const opaqueInteriorRequested = input => Array.isArray(input.tags) && input.tags.includes('opaque-interior');

// No new GPU submission. Preserve just the raw image, failed candidate and
// numeric diagnostic, not prompts, references, or a full temporary directory.
export async function checkOpaqueOutput(run, python, tools, options, raw, target, prefix, qaRoot, alternate = null) {
  try {
    await run(python,[join(tools,'cutout.py'),target,'--check-opaque'],options);
    return target;
  } catch (error) {
    if (error.code !== 3) throw error;
    if (!prefixPattern.test(prefix)) throw new RenderError('alpha_qa','invalid job prefix');
    // Avoid forwarding path names, Python stack traces or arbitrary tool output.
    const reason = String(error.stdout ?? '').trim().match(
      /^(?:missing alpha channel|too few solid pixels \(\d{1,3}\.\d% of visible motif\)|no solid pixels \(max alpha \d{1,3}\/255\)|opaque interior: median alpha \d{1,3}\/255, \d{1,3}\.\d% below 230)$/
    )?.[0] ?? 'opaque interior check failed';
    let saved = false;
    try {
      saved = await preserveQA(qaRoot,prefix,raw,target,reason);
    } catch {
      // The exact original also remains in the ComfyUI render ledger/output.
    }
    // One bounded CPU-only alternate from the unchanged raw. Its failure
    // must not replace the first diagnostic or the original saved candidate.
    if (alternate) {
      try {
        const fallback = await alternate();
        if (typeof fallback !== 'string' || fallback === raw || fallback === target) throw new Error('invalid alternate');
        await run(python,[join(tools,'cutout.py'),fallback,'--check-opaque'],options);
        return fallback;
      } catch {
        // Missing/corrupt cache, formatter error or rejected opacity: fail closed.
      }
    }
    throw new RenderError('alpha_qa',reason+(saved ? '; raw and candidate preserved locally' : '; original remains in ComfyUI output'));
  }
}
