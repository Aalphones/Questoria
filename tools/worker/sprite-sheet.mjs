import { readFile,writeFile,stat } from 'node:fs/promises';
import { join } from 'node:path';
import { RenderError,renderSize } from './profile.mjs';
import { opaqueInteriorRequested,preserveQA } from './alpha-qa.mjs';

export const frameFilename=(i)=>'frame-'+String(i+1).padStart(2,'0')+'.png';
export function sheetPrompt(input) {
  const {columns,rows,gutter,guide}=input.sprite_sheet;
  const referenceInstruction=guide==='character'?'Use the reference solely for character identity, design and materials, not its pose or framing. Render all the requested distinct poses.':guide==='sheet'||guide==='cells'?'Preserve the supplied pose sketch placement.':'';
  const {width,height}=input.render_size;
  return {...input,prompt:input.prompt+
    `\nOne exact ${columns} by ${rows} grid, ${width}×${height} pixels. Each cell ${width/columns}×${height/rows}, ${gutter}px empty white gutter inside all four edges. One complete coherent character per cell in the specified row-major pose order, identical camera, scale and cell center. ${referenceInstruction} All figures fully inside their cell; no crossing or touching gutters. White isolated background, no visible grid lines, captions, shadows or other objects.`};
}

function diagnostic(error) {
  return String(error.stdout??'').split(/\r?\n/).findLast(line=>/^SHEET_QA [a-z_]+ cell=\d{1,2}$/.test(line))??'SHEET_QA processing_failed cell=0';
}

export async function prepareSheet(call,job,dir,profile,python,tools,run,options,uploadImage) {
  const input=job.input, spec=input.sprite_sheet;
  const size=renderSize(profile,input.role,input.render_size);
  // A lower local render budget may not silently change the fixed cell geometry.
  if (size.width!==input.render_size.width || size.height!==input.render_size.height) {
    throw new RenderError('sheet_qa','SHEET_QA render_profile_size cell=0');
  }
  const plan=join(dir,'sheet-plan.json');
  await writeFile(plan,JSON.stringify({sprite_sheet:spec,render_size:input.render_size,output_size:input.output_size}));
  let source;
  if (spec.guide==='character') {
    const data=await call('get_asset',{asset_id:input.references[0],job_id:job.job_id});
    source=await uploadImage(Buffer.from(data.preview,'base64'),'questoria-sheet-'+job.job_id+'.png');
  } else if (spec.guide!=='none') {
    const paths=[];
    for (const [i,id] of input.references.entries()) {
      // Existing leased-job asset authorization; internal file names never come from asset IDs.
      const data=await call('get_asset',{asset_id:id,job_id:job.job_id});
      const path=join(dir,'guide-'+i+'.png');
      await writeFile(path,Buffer.from(data.preview,'base64'));
      paths.push(path);
    }
    const grid=join(dir,'sheet-guide.png');
    try {
      await run(python,[join(tools,'sprite_sheet.py'),'guide','--config',plan,'--out',grid,...paths],options);
    } catch (error) { throw new RenderError('sheet_qa',diagnostic(error)); }
    source=await uploadImage(await readFile(grid),'questoria-sheet-'+job.job_id+'.png');
  }
  return {size,plan,source};
}

export async function splitSheet(run,python,tools,options,job,dir,raw,plan,prefix,qaRoot,model) {
  try {
    await run(python,[join(tools,'sprite_sheet.py'),'split','--config',plan,'--source',raw,'--out',dir,
      ...(opaqueInteriorRequested(job.input)?['--opaque']:[])],options);
    const count=job.input.sprite_sheet.columns*job.input.sprite_sheet.rows;
    const files=[];
    for (let i=0;i<count;i++) files.push({
      bytes:await readFile(join(dir,frameFilename(i))),role:'sprite',extension:'png',mime:'image/png',model
    });
    return files;
  } catch (error) {
    const reason=diagnostic(error);
    const candidate=join(dir,'candidate.png');
    let saved=false;
    try {
      // When the initial raw geometry fails, there is no isolated candidate yet.
      const found=await stat(candidate).then(s=>s.isFile(),()=>false);
      saved=await preserveQA(qaRoot,prefix,raw,found?candidate:raw,reason);
    } catch {}
    throw new RenderError('sheet_qa',reason+(saved?'; raw and candidate preserved locally':'; original remains in ComfyUI output'));
  }
}
