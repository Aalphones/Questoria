import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm, writeFile, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createDeliveryCache } from './delivery-checkpoint.mjs';
import { deliver, retryDelivery } from './delivery.mjs';
import { ToolError,checkedBatch,checkedToolData } from './tool-error.mjs';

const root=await mkdtemp(join(tmpdir(),'worker-delivery-probe-'));
try {
  const job={job_id:'a'.repeat(32),world_id:'world',draft_id:null,type:'image',input:{role:'sprite',prompt:'private prompt',tags:['private']}};
  const media={bytes:Buffer.from('rendered media bytes'),role:'sprite',mime:'image/webp',extension:'webp',model:'Krea2',spriteBase:{x:1,y:2}};
  let renderCount=0;
  let cache=createDeliveryCache(root,'https://questoria.info');
  async function produce(claim) {
    return await cache.load(claim) ?? await cache.save(claim, (++renderCount,media));
  }
  let files=await produce(job);
  assert.equal(renderCount,1);
  let prepareCalls=0, finalizeCalls=0, completeCalls=0;
  let previousFinalize,previousComplete;
  let deliveryFails=true;
  const call=async(name,args)=>{
    if(name==='prepare_asset_upload') {prepareCalls++; return {upload_id:'upload-'+prepareCalls,inline_limit:1000};}
    if(name==='finalize_asset_upload') {
      finalizeCalls++;
      assert.equal(Buffer.from(args.content_base64,'base64').toString(),media.bytes.toString());
      if(deliveryFails) throw new ToolError(name,{code:'RATE_LIMITED',path:'/metadata/roles'});
      if(!previousFinalize) {previousFinalize=structuredClone(args);throw Error('response lost');}
      assert.deepEqual(args,previousFinalize);
      return {asset_id:args.metadata.asset_id};
    }
    if(name==='complete_job') {
      completeCalls++;
      if(!previousComplete) {previousComplete=structuredClone(args);throw Error('response lost');}
      assert.deepEqual(args,previousComplete);
      return {status:'ready'};
    }
    throw Error('unexpected tool');
  };
  await assert.rejects(deliver(call,()=>assert.fail(),job,files),e=>retryDelivery(e));
  // Process restart and a later claim with changed attempts/lease metadata.
  cache=createDeliveryCache(root,'https://questoria.info');
  const reclaimed={...job,attempts:2,lease_until:'later',input:{tags:['private'],prompt:'private prompt',role:'sprite'}};
  files=await produce(reclaimed);
  assert.equal(renderCount,1);
  assert.deepEqual(files[0].bytes,media.bytes);
  assert.deepEqual(files[0].spriteBase,media.spriteBase);
  assert.equal(await cache.load({...job,input:{...job.input,prompt:'changed'}}),null);
  assert.equal(await cache.load({...job,world_id:'another'}),null);
  assert.equal(await createDeliveryCache(root,'http://localhost:8000').load(job),null);
  deliveryFails=false;
  await deliver(call,()=>assert.fail(),reclaimed,files);
  assert.equal(prepareCalls,2); assert.equal(finalizeCalls,3); assert.equal(completeCalls,2);
  await cache.remove(reclaimed); assert.equal(await cache.load(job),null);
  // A batch preserves every verified byte and role; data from one file cannot leak into another.
  await cache.save(job,[media,{...media,bytes:Buffer.from('second'),role:'background'}]);
  assert.equal((await cache.load(job))[1].bytes.toString(),'second');
  const [entry]=await readdir(root);
  await writeFile(join(root,entry,'0.bin'),Buffer.alloc(media.bytes.length));
  await assert.rejects(cache.load(job),e=>e.code==='delivery_checkpoint_invalid');
  assert.equal(renderCount,1);
  // Terminal/unclaimed checkpoints expire, and the quota does not evict an active asset.
  await assert.rejects(createDeliveryCache(root,'https://questoria.info',{maxEntries:1}).save({...job,job_id:'b'.repeat(32)},media),e=>e.code==='delivery_cache_full');
  await utimes(join(root,entry),new Date(0),new Date(0));
  await cache.prune(); assert.equal((await readdir(root)).length,0);
  const hostile={code:'invalid_upload',path:'/C:/Users/private',hint:'https://example.com/token=secret'};
  const e=new ToolError('finalize_asset_upload',hostile);
  assert.equal(e.path,''); assert(!e.describe().includes('secret')); assert(e.describe().includes('Upload neu vorbereiten'));
  assert.throws(()=>checkedToolData('prepare_asset_upload',{structuredContent:{ok:false,...hostile}}),ToolError);
  assert.throws(()=>checkedBatch('finalize_asset_upload',{items:[{ok:true},{ok:false,code:'invalid_image_size',path:'/files/1/metadata/width',hint:'private'}]}),e=>e.path==='/files/1/metadata/width'&&e.tool==='finalize_asset_upload');
  assert.equal(retryDelivery(new ToolError('finalize_asset_upload',{code:'invalid_image_size'})),false);
  console.log('Delivery checkpoint, retry, batch, identity, SHA, expiry, quota and sanitized diagnostics: OK');
} finally { await rm(root,{recursive:true,force:true}); }
// Candidate delivery is intentionally NOT ready; normal completion cannot be used to approve it.
const candidateJob={job_id:'e'.repeat(32),type:'speech',input:{speech_mode:'phoneme',role:'phoneme_candidate',tags:[]}};
const preview={bytes:Buffer.from('test only'),role:'phoneme_candidate',extension:'wav',mime:'audio/wav',model:'qwen3-phoneme'};
const candidateCall=status=>async(name,args)=>{
 if(name==='prepare_asset_upload'){assert.equal(args.role,'phoneme_candidate');return {upload_id:'candidate',inline_limit:1000};}
 if(name==='finalize_asset_upload'){assert.deepEqual(args.metadata.roles,['phoneme_candidate']);assert.equal(args.metadata.origin,'generated:qwen3-phoneme');return {asset_id:args.metadata.asset_id};}
 if(name==='complete_job')return {status};throw Error('unexpected');
};
assert.equal((await deliver(candidateCall('review'),()=>assert.fail(),candidateJob,preview)).status,'review');
await assert.rejects(deliver(candidateCall('ready'),()=>assert.fail(),candidateJob,preview),e=>e.code==='invalid_response');
console.log('PASS candidate delivery requires review, not ready.');
