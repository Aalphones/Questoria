// Schema and real narration playback callback contract with deterministic DOM/audio stubs.
// No live gameplay, microphone, production or generated sound.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const Ajv2020=require('../../frontend/node_modules/ajv/dist/2020').default;
const root=path.join(__dirname,'../..');
function validator(version){
  const doc=JSON.parse(fs.readFileSync(path.join(root,'data/_authoring/schemas',version,'content.schema.json'),'utf8'));
  return new Ajv2020({strict:false}).compile({$schema:doc.$schema,$defs:doc.$defs,$ref:'#/$defs/dialog'});
}
const line={position:'left',sprite:'bot.svg',name:'Nox',text:'Finde den Stern!'};
const classic={type:'dialog',config:{lines:[line]}};
const cinema={type:'dialog',config:{presentation:'cinematic',auto_advance:true,subtitles:'brief',background:'archiv.svg',
  lines:[{...line,subtitle:'Der Stern!',motion:'thoughtful',transition:'slide',linger_ms:500}]}};
const v1=validator('v1'),v2=validator('v2');
assert(v1(classic));assert(v2(classic));assert(v2(cinema));assert(!v1(cinema));
for(const [field,value] of [['presentation','hologram'],['auto_advance',1],['subtitles','tiny']]){
  assert(!v2({...cinema,config:{...cinema.config,[field]:value}}));
}
for(const [field,value] of [['subtitle','a'.repeat(281)],['motion','dance'],['transition','teleport'],['linger_ms',-1],['linger_ms',5001],['linger_ms',1.25]]){
  assert(!v2({...cinema,config:{...cinema.config,lines:[{...line,[field]:value}]}}));
}
const fakeModules={
  core:`export const Service=()=>target=>target; export const DestroyRef=Symbol("destroy");
    export function inject(token){return token===DestroyRef?{onDestroy(){}}:globalThis.__dialogInject.get(token)}
    export function signal(initial){let value=initial;const read=()=>value;read.set=v=>value=v;read.update=f=>value=f(value);read.asReadonly=()=>read;return read;}`,
  common:`export const DOCUMENT=Symbol('document');`,
  rxjs:`export function takeUntilDestroyed(){return value=>value;}`,
  auth:`export class AuthService {}`,
  preview:`export class DraftPreviewService {}`,
};
async function main(){
const result=await esbuild.build({
  stdin:{contents:`export * from './features/events/dialog/dialog-playback';
     export * from './features/events/dialog/dialog.types';
     export * from './features/events/dialog/dialog-scene';
     export * from './services/narration.service';
     export { DOCUMENT } from '@angular/common';
     export { AuthService } from './services/auth.service';
     export { DraftPreviewService } from './services/draft-preview.service';`,
     resolveDir:path.join(root,'frontend/src/app'),loader:'ts'},
  bundle:true,write:false,platform:'node',format:'cjs',
  plugins:[{name:'dialog-stubs',setup(build){
    build.onResolve({filter:/^@angular\/(core|common)(\/rxjs-interop)?$/},args=>({
      path:args.path==='@angular/core'?'core':args.path==='@angular/common'?'common':'rxjs',namespace:'mock'}));
    build.onResolve({filter:/(^|\/)auth\.service$/},()=>({path:'auth',namespace:'mock'}));
    build.onResolve({filter:/(^|\/)draft-preview\.service$/},()=>({path:'preview',namespace:'mock'}));
    build.onLoad({filter:/.*/,namespace:'mock'},args=>({contents:fakeModules[args.path],loader:'js'}));
  }}],
});
const bundled={exports:{}};
new Function('module','exports',result.outputFiles[0].text)(bundled,bundled.exports);
const {dialogSceneFrame,dialogActors,dialogActorPose,autoAdvanceDelay,mayAutoAdvance,visibleSubtitle,isDialogConfig,NarrationService,DOCUMENT,AuthService,DraftPreviewService}=bundled.exports;
assert(isDialogConfig(classic.config));assert(isDialogConfig(cinema.config));
assert(!isDialogConfig({...cinema.config,presentation:'hologram'}));
assert(!isDialogConfig({...cinema.config,lines:[{...line,subtitle:'a'.repeat(281)}]}));
assert(mayAutoAdvance(true,'ended',true,false,true));
assert.equal(autoAdvanceDelay(true,'blocked',true,false,true,'Ein langer Satz.'),null);
assert(autoAdvanceDelay(true,'error',true,false,true,'Ein langer Satz.')>=3600);
for(const state of ['idle','waiting','playing','error','blocked']) assert(!mayAutoAdvance(true,state,true,false,true));
assert(!mayAutoAdvance(false,'ended',true,false,true));
assert(!mayAutoAdvance(true,'ended',false,false,true));
assert(!mayAutoAdvance(true,'ended',true,true,true));
assert(!mayAutoAdvance(true,'ended',true,false,false));
assert.equal(visibleSubtitle('hidden','playing',true,false,false,false),'hidden');
assert.equal(visibleSubtitle('brief','playing',true,false,false,false),'brief');
for(const state of ['idle','waiting','error','blocked'])assert.equal(visibleSubtitle('hidden',state,true,false,false,false),'full');
assert.equal(visibleSubtitle('hidden','ended',false,false,false,false),'full');
assert.equal(visibleSubtitle('hidden','playing',true,true,false,false),'full');
assert.equal(visibleSubtitle('hidden','playing',true,false,true,false),'full');
assert.equal(visibleSubtitle('hidden','playing',true,false,false,true),'full');

// Geometry-only snapshots of all 62 actual authored inline dialogs (155
// lines across eight active worlds), anonymized names/text/asset IDs. Exact
// source configs can be supplied locally via DIALOG_ACTUAL for further checks.
const configs=JSON.parse(fs.readFileSync(process.env.DIALOG_ACTUAL||path.join(__dirname,'dialog-released-geometry.json'),'utf8'));
assert.equal(configs.length,62);
assert.equal(configs.reduce((sum,c)=>sum+c.config.lines.length,0),155);
let cases=0,scaled=0,flipped=0,lifted=0;
const stageSizes=[{width:320,height:220},{width:360,height:420},{width:430,height:680},{width:820,height:930},{width:640,height:130},{width:1024,height:540},{width:1600,height:700}];
for(const fixture of configs){
 const c=fixture.config;
 assert(isDialogConfig(c),fixture.label||fixture.mission);
 assert(v2({type:'dialog',config:c}),JSON.stringify(v2.errors));
 const pristine=JSON.stringify(c);
 for(let index=0;index<c.lines.length;index++){
  const line=c.lines[index];
  if(line.sprite_scale!==undefined)scaled++;
  if(line.flip_x)flipped++;
  if(line.offset_y!==undefined)lifted++;
  for(const size of stageSizes)for(const natural of [null,{width:1536,height:1024},{width:1152,height:1536},{width:1920,height:1080}]){
   const f=dialogSceneFrame(size,natural);
   assert(f.width>0&&f.height>0&&f.x>=-1e-6&&f.y>=-1e-6&&f.x+f.width<=size.width+1e-6&&f.y+f.height<=size.height+1e-6);
   if(natural)assert(Math.abs(f.width/f.height-natural.width/natural.height)<1e-7);
   const actors=dialogActors(c,index,f,size.height,true,false);
   const expected=[];
   for(const side of ['left','right']){
    let at=c.lines.slice(0,index+1).findLastIndex(row=>row.position===side);
    if(at<0&&c.presentation==='cinematic')at=c.lines.findIndex(row=>row.position===side);
    if(at>=0)expected.push({side,at});
   }
   assert.equal(actors.length,expected.length);
   for(const {side,at} of expected){
    const a=actors.find(a=>a.id===side),original=c.lines[at];
    assert.equal(a.name,original.name);assert.equal(a.sprite,original.sprite);assert.equal(a.speaking,side===line.position);
    const own=c.lines.slice(0,at+1).filter(l=>l.position===side&&l.name===original.name).reverse();
    assert.equal(a.flipped,own.find(l=>l.flip_x!==undefined)?.flip_x??false);
    assert.deepEqual(a.anchor,{x:.5,y:1});assert(a.width>0&&a.height>0);
    assert(a.x-a.width/2>=-1e-6&&a.x+a.width/2<=100+1e-6&&a.y-a.height>=-1e-6&&a.y<=100+1e-6);
    if(expected.length===2)assert(side==='left'?a.x<50:a.x>50);
    if(original.motion==='still'||!a.speaking)assert.equal(a.motion_id,undefined);
    for(const time of [0,130,260,850,1800,3900]){
      const p=dialogActorPose(a,time,false);
      assert(p.visible&&Number.isFinite(p.position.x)&&Number.isFinite(p.position.y));
      assert(p.position.x-a.width/2>=-1e-6&&p.position.x+a.width/2<=100+1e-6);
      assert.equal(p.motion.transform.includes('scaleX(-1)'),a.flipped);
      const again=dialogActorPose(a,time,false);assert.deepEqual(again,p);
      const quiet=dialogActorPose(a,time,true);assert.equal(quiet.position.x,a.x);assert.equal(quiet.position.y,a.y);
    }
    const explicit=own.find(l=>l.sprite_scale!==undefined)?.sprite_scale;
    if(explicit&&explicit<.5)assert(a.width<45&&a.height<45);
   }
   assert.equal(actors.at(-1).speaking,true);
   cases++;
  }
 }
 assert.equal(JSON.stringify(c),pristine);
}
assert.equal(scaled,13);assert.equal(flipped,11);assert.equal(lifted,11);
const template=fs.readFileSync(path.join(root,'frontend/src/app/features/events/dialog/dialog.html'),'utf8');
const component=fs.readFileSync(path.join(root,'frontend/src/app/features/events/dialog/dialog.ts'),'utf8');
const stageTemplate=fs.readFileSync(path.join(root,'frontend/src/app/features/events/dialog/dialog-stage.html'),'utf8');
const stageStyles=fs.readFileSync(path.join(root,'frontend/src/app/features/events/dialog/dialog-stage.scss'),'utf8');
const styles=fs.readFileSync(path.join(root,'frontend/src/app/features/events/dialog/dialog.scss'),'utf8');
assert(template.includes('qst-dialog-stage')&&stageTemplate.includes('qst-scene-layer')&&!template.includes('qst-image-slot')&&!template.includes('dialog__figure'));
assert(component.includes('trackInteraction({ lineIndex: this.lineIndex })'));
assert(component.includes("this.finishStep({kind:'story'})"));
assert(styles.includes('grid-template-rows:minmax(0,1fr) auto auto')&&stageStyles.includes('object-fit:contain')&&stageStyles.includes('filter:blur'));
console.log('PASS '+cases+' deterministic actual-authoring/viewport dialog combinations (62/155), legacy side reveal, scales/lift/flip, shared stage anchors, visible full text and unchanged cursor/finish wiring.');

const audios=[],utterances=[];
let blockNext=false;
class AudioFake extends EventTarget{
  constructor(url){super();this.url=url;audios.push(this);}
  play(){if(blockNext){blockNext=false;return Promise.reject(new DOMException('blocked','NotAllowedError'));} return Promise.resolve();}
  pause(){this.paused=true;}
  currentTime=0;
  removeAttribute(){}
  load(){}
}
class UtteranceFake extends EventTarget{constructor(text){super();this.text=text;utterances.push(this);}}
const synth={speaking:false,paused:false,getVoices:()=>[],speak(){this.speaking=true;},pause(){this.paused=true;},resume(){this.paused=false;},cancel(){this.speaking=false;}};
const doc=new EventTarget();
doc.defaultView={Audio:AudioFake,SpeechSynthesisUtterance:UtteranceFake,speechSynthesis:synth,
  localStorage:{getItem:()=>null,setItem:()=>{}}};
let reported=0;
globalThis.__dialogInject=new Map([
  [DOCUMENT,doc],
  [AuthService,{sessionChanged$:{pipe(){return this;},subscribe(){}}}],
  [DraftPreviewService,{assetOf:url=>url,report(){reported++;}}],
]);
const events=[];
const narration=new NarrationService();
function fire(target,event){target.dispatchEvent(new Event(event));}
async function run(){
  assert(narration.canSpeak('','recording.mp3'));assert(narration.canSpeak('Text'));assert(!narration.canSpeak(''));
  narration.setMode('read');assert(!narration.autoSpeaks());assert(narration.canSpeak('Text','recording.mp3'));
  const originalSynthesis=doc.defaultView.speechSynthesis;delete doc.defaultView.speechSynthesis;
  assert(!narration.canSpeak('Text'));assert(narration.canSpeak('','recording.mp3'));doc.defaultView.speechSynthesis=originalSynthesis;
  narration.setMode('read');narration.startTask();narration.markHeard();assert.deepEqual(narration.taskHearing(),{mode:'heard',audioFailed:false});narration.markAssisted();assert.equal(narration.taskHearing().mode,'assisted');narration.startTask();assert.equal(narration.taskHearing().mode,'read');
  narration.speak('A','a.mp3',event=>events.push('A:'+event));
  const a=audios.at(-1);fire(a,'playing');fire(a,'ended');fire(a,'ended');
  assert.deepEqual(events,['A:started','A:ended']);assert.equal(narration.spokenLine(),null);
  narration.speak('B','b.mp3',event=>events.push('B:'+event));const b=audios.at(-1);
  narration.speak('C','c.mp3',event=>events.push('C:'+event));const c=audios.at(-1);
  fire(b,'ended');fire(c,'playing');narration.stop();fire(c,'ended');
  assert.deepEqual(events,['A:started','A:ended','C:started']); // superseded/stopped are not completion
  narration.speak('D','d.mp3',event=>events.push('D:'+event));const d=audios.at(-1);
  fire(d,'error');const fallback=utterances.at(-1);assert.equal(fallback.text,'D');fire(fallback,'start');fire(fallback,'end');assert.deepEqual(events.slice(-2),['D:started','D:ended']);assert.equal(reported,1);
  blockNext=true;narration.speak('E','e.mp3',event=>events.push('E:'+event));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(events.at(-1),'E:blocked');assert(narration.autoplayBlocked());
  narration.unlock();const e=audios.at(-1);
  fire(e,'playing');narration.pause();narration.setPaused('episode',true);narration.resume();assert(e.paused);narration.setPaused('episode',false);fire(e,'playing');fire(e,'ended');
  assert.deepEqual(events.slice(-3),['E:blocked','E:started','E:ended']);
  assert(!narration.autoplayBlocked());
  narration.speak('F',undefined,event=>events.push('F:'+event));const f=utterances.at(-1);
  fire(f,'start');fire(f,'end');assert.deepEqual(events.slice(-2),['F:started','F:ended']);
  narration.speak('G',undefined,event=>events.push('G:'+event));const g=utterances.at(-1);
  fire(g,'error');assert.equal(events.at(-1),'G:error');
  // Real recording-only code path: no browser TTS, no late replay after cancellation, no false success.
  narration.spokenEverything.set(true);
  narration.startTask();const synthCount=utterances.length;
  narration.speakRecording('SCH','sch.mp3',.78,event=>events.push('SCH:'+event));const sch=audios.at(-1);
  assert.equal(sch.playbackRate,.78);fire(sch,'playing');fire(sch,'error');
  assert.equal(events.at(-1),'SCH:error');assert.equal(utterances.length,synthCount);assert(narration.taskHearing().audioFailed);
  narration.startTask();narration.speakRecording('M','m.mp3',1,event=>events.push('M:'+event));const m=audios.at(-1);
  narration.speakRecording('Mama','mama.mp3',1,event=>events.push('Mama:'+event));const mama=audios.at(-1);
  fire(m,'ended');fire(mama,'playing');fire(mama,'ended');assert.deepEqual(events.slice(-2),['Mama:started','Mama:ended']);
  narration.startTask();blockNext=true;narration.speakRecording('a','a.mp3',1,event=>events.push('a:'+event));
  await new Promise(resolve=>setImmediate(resolve));assert.equal(events.at(-1),'a:error');assert(!narration.autoplayBlocked());
  narration.unlock();assert.equal(utterances.length,synthCount);assert(narration.taskHearing().audioFailed);
  narration.spokenEverything.set(false);
  narration.toggleSound();narration.speak('H','h.mp3',event=>events.push('H:'+event));
  assert.equal(events.at(-1),'H:error');assert.equal(narration.spokenLine(),null);
  console.log('Cinematic Dialog: JSON-Schema alt/neu, Fallback/Auto-Policy, echter Ende/Fehler/Stop/Retry Audio/TTS Callback bestanden.');
}
await run();
}
main().then(()=>{const result=require('node:child_process').spawnSync(process.execPath,[path.join(__dirname,'dialog-scene-save.cjs')],{stdio:'inherit'});if(result.status!==0)process.exitCode=result.status??1;}).catch(error=>{console.error(error);process.exitCode=1;});
