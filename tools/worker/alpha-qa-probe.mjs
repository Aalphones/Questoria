import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm, mkdir, utimes, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkOpaqueOutput,opaqueInteriorRequested } from './alpha-qa.mjs';

assert.equal(opaqueInteriorRequested({tags:['vector-guide']}),false);
assert.equal(opaqueInteriorRequested({tags:['glass']}),false);
assert.equal(opaqueInteriorRequested({tags:['opaque-interior']}),true);
assert.equal(opaqueInteriorRequested({}),false);
const dir=await mkdtemp(join(tmpdir(),'alpha-qa-'));
try {
  const raw=join(dir,'raw.png'),target=join(dir,'candidate.png'),root=join(dir,'qa');
  await writeFile(raw,'original raw bytes');
  await writeFile(target,'candidate bytes');
  const prefix='job-'+ 'a'.repeat(32)+'-image';
  await checkOpaqueOutput(async()=>{},'python','tools',{},raw,target,prefix,root);
  const fail=async()=>{throw Object.assign(new Error('reject'),{code:3,stdout:'no solid pixels (max alpha 191/255)\n'});};
  await assert.rejects(()=>checkOpaqueOutput(fail,'python','tools',{},raw,target,prefix,root),
    err=>err.code==='alpha_qa'&&err.message.includes('raw and candidate preserved locally'));
  assert.equal(await readFile(join(root,prefix,'raw.png'),'utf8'),'original raw bytes');
  assert.equal(await readFile(join(root,prefix,'candidate.png'),'utf8'),'candidate bytes');
  assert.equal(await readFile(join(root,prefix,'reason.txt'),'utf8'),'no solid pixels (max alpha 191/255)\n');
  await writeFile(raw,'later retry bytes');
  await assert.rejects(()=>checkOpaqueOutput(fail,'python','tools',{},raw,target,prefix,root));
  assert.equal(await readFile(join(root,prefix,'raw.png'),'utf8'),'original raw bytes');
  const stale=join(root,'job-'+ 'b'.repeat(32)+'-image');
  await mkdir(stale);
  await utimes(stale,new Date(0),new Date(0));
  await assert.rejects(()=>checkOpaqueOutput(fail,'python','tools',{},raw,target,prefix,root));
  await assert.rejects(()=>stat(stale),err=>err.code==='ENOENT');
  await assert.rejects(()=>checkOpaqueOutput(fail,'python','tools',{},raw,target,'../bad',root),err=>err.code==='alpha_qa');
} finally { await rm(dir,{recursive:true,force:true}); }
console.log('Opt-in alpha QA and raw retention checks passed.');
