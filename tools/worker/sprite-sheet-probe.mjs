import assert from 'node:assert/strict';
import { mkdtemp,mkdir,readFile,writeFile,rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { prepareSheet,splitSheet,sheetPrompt,frameFilename } from './sprite-sheet.mjs';
import { deliver } from './delivery.mjs';

const root=await mkdtemp(join(tmpdir(),'sheet-probe-'));
const input={role:'sprite',prompt:'Eight different walk poses',references:[],tags:['opaque-interior'],label:'Walk',
  sprite_sheet:{columns:4,rows:2,gutter:16,alignment:'baseline',guide:'none'},
  render_size:{width:1536,height:1280},output_size:{width:256,height:384}};
const job={job_id:'a'.repeat(32),input};
const profile={max_pixels:2000000};
try {
  assert.match(sheetPrompt(input).prompt,/4 by 2 grid/);
  const none=await prepareSheet(async()=>{throw new Error('unexpected get')},job,root,profile,'python','tools',async()=>{throw new Error('unexpected guide')},{},async()=>{throw new Error('unexpected upload')});
  assert.deepEqual(none.size,{width:1536,height:1280});
  assert.equal(none.source,undefined);
  await assert.rejects(()=>prepareSheet(null,job,root,{max_pixels:1500000},'python','tools',null,{},null),err=>err.code==='sheet_qa');
  const character={...job,input:{...input,sprite_sheet:{...input.sprite_sheet,guide:'character'},references:['identity']}};
  const identity=await prepareSheet(async(name,args)=>{
    assert.equal(args.asset_id,'identity');return {preview:Buffer.from('original identity').toString('base64')};
  },character,root,profile,'python','tools',async()=>{throw new Error('not a grid guide');},{},async bytes=>{
    assert.equal(bytes.toString(),'original identity');return 'identity.png';
  });
  assert.equal(identity.source,'identity.png');
  assert.match(sheetPrompt(character.input).prompt,/not its pose or framing/);
  const getIds=[];
  const withGuide={...job,input:{...input,sprite_sheet:{...input.sprite_sheet,guide:'cells'},references:Array.from({length:8},(_,i)=>'id-'+i)}};
  const guided=await prepareSheet(async(name,args)=>{
    assert.equal(name,'get_asset');getIds.push(args.asset_id);
    return {preview:Buffer.from(args.asset_id).toString('base64')};
  },withGuide,root,profile,'python','tools',async(command,args)=>{
    assert.equal(args[1],'guide');
    const paths=args.slice(6);
    assert.equal(paths.length,8);
    await writeFile(join(root,'sheet-guide.png'),'assembled guide');
  },{},async(bytes,name)=>{
    assert.equal(bytes.toString(),'assembled guide');
    assert.match(name,/questoria-sheet-/);
    return 'uploaded.png';
  });
  assert.equal(guided.source,'uploaded.png');
  assert.deepEqual(getIds,withGuide.input.references);
  const raw=join(root,'raw.png');await writeFile(raw,'original sheet');
  const prefix='job-'+job.job_id+'-image',qa=join(root,'qa');
  const files=await splitSheet(async(command,args)=>{
    assert.ok(args.includes('--opaque'));
    for (let i=0;i<8;i++) await writeFile(join(root,frameFilename(i)),'frame-'+i);
  },'python','tools',{},job,root,raw,none.plan,prefix,qa,'Flux2');
  assert.deepEqual(files.map(f=>f.bytes.toString()),Array.from({length:8},(_,i)=>'frame-'+i));
  const uploads=[];
  let completed;
  await deliver(async(name,args)=>{
    if (name==='prepare_asset_upload') return {upload_id:'upload',inline_limit:1000};
    if (name==='finalize_asset_upload') {uploads.push(args);return {asset_id:args.metadata.asset_id};}
    if (name==='complete_job') {completed=args;return {status:'ready'};}
    throw new Error('Unexpected '+name);
  },async()=>{throw new Error('Unexpected put')},job,files);
  assert.deepEqual(uploads.map(x=>x.metadata.tags[0]),Array.from({length:8},(_,i)=>'sheet-frame-'+String(i+1).padStart(2,'0')));
  assert.deepEqual(completed.asset_ids,uploads.map(x=>x.metadata.asset_id));
  assert.equal(uploads[0].metadata.label,'Walk – 01/08');
  await assert.rejects(()=>splitSheet(async()=>{
    await writeFile(join(root,'candidate.png'),'failed cropped sheet');
    throw Object.assign(new Error('failed'),{code:3,stdout:'SHEET_QA gutter_overlap cell=4\n'});
  },'python','tools',{},job,root,raw,none.plan,prefix,qa,'Flux2'),e=>e.code==='sheet_qa'&&e.message.includes('gutter_overlap cell=4'));
  assert.equal(await readFile(join(qa,prefix,'raw.png'),'utf8'),'original sheet');
  assert.equal(await readFile(join(qa,prefix,'candidate.png'),'utf8'),'failed cropped sheet');
} finally { await rm(root,{recursive:true,force:true}); }
console.log('Sheet guide route, profile, ordered delivery, raw recovery: OK');
