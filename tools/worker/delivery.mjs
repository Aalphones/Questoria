import { createHash, randomUUID } from 'node:crypto';
import { ToolError } from './tool-error.mjs';

const transientCodes = new Set(['RATE_LIMITED','expired_upload','invalid_upload','incomplete_upload','UPLOAD_FAILED','backend_busy','backend_unreachable','tool_failed','lease_expired']);
export function retryDelivery(error) {
  return !(error instanceof ToolError) || transientCodes.has(error.code);
}
// The current lease's idempotency keys and arguments remain identical on uncertain
// responses. A newly claimed lease gets new upload IDs (server requires assets
// finalized during that lease), but reuses the exact locally verified media bytes.
async function uncertainRetry(operation) {
  try { return await operation(); }
  catch (error) {
    if (error instanceof ToolError) throw error;
    return operation();
  }
}
export async function deliver(call, put, job, files) {
  if (!Array.isArray(files)) files = [files];
  const {job_id} = job;
  const ids = [];
  for (const [index,{bytes,role,mime,extension,model,spriteBase}] of files.entries()) {
    const sheet=job.input?.sprite_sheet;
    const tag='sheet-frame-'+String(index+1).padStart(2,'0');
    const tags=sheet?[tag,'sprite-sheet',...(job.input.tags??[]).filter(t=>t!=='sprite-sheet'&&!/^sheet-frame-\d+$/.test(t)).slice(0,30)]:(job.input?.tags??[]);
    const label=sheet?Array.from(job.input.label??'Animation').slice(0,100).join('')+' – '+String(index+1).padStart(2,'0')+'/'+String(files.length).padStart(2,'0'):job.input?.label;
    const upload = await call('prepare_asset_upload', {
      job_id,role,mime,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),
    });
    const metadata = {
      asset_id:randomUUID().replaceAll('-','')+'.'+extension,roles:[role],tags,
      ...(label ? {label}:{}),
      origin:'generated:'+model,license:'own',prompt_ref:job_id,
      ...(spriteBase ? {sprite_base:spriteBase}:{}),
    };
    const args = {job_id,upload_id:upload.upload_id,metadata,idempotency_key:randomUUID()};
    if(bytes.length<=upload.inline_limit) args.content_base64=bytes.toString('base64');
    else await put(upload.url,bytes,mime);
    const asset=await uncertainRetry(()=>call('finalize_asset_upload',args));
    if (typeof asset.asset_id !== 'string' || asset.asset_id !== metadata.asset_id)
      throw new ToolError('finalize_asset_upload',{code:'invalid_response'});
    ids.push(asset.asset_id);
  }
  const args={job_id,asset_ids:ids,result:files[0].result,idempotency_key:randomUUID()};
  const completed=await uncertainRetry(()=>call('complete_job',args));
  if(completed.status!==(job.input?.speech_mode==='phoneme'?'review':'ready')) throw new ToolError('complete_job',{code:'invalid_response'});
  return completed;
}
