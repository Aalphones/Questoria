const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const esbuild=require('../../frontend/node_modules/esbuild');
const root=path.resolve(__dirname,'../../frontend/src/app');
const modules={
 core:`export const Component=()=>t=>t,DestroyRef=Symbol('destroy'),Injector=Symbol('injector'),ElementRef=Symbol('element'),ChangeDetectionStrategy={OnPush:0};export const inject=t=>globalThis.qstInject.get(t);export const runInInjectionContext=(_i,f)=>f();export const signal=v=>{const f=()=>v;f.set=n=>v=n;f.update=g=>v=g(v);return f};export const input=Object.assign(v=>signal(v),{required:()=>signal(undefined)}),computed=f=>f,linkedSignal=f=>f;export const effect=f=>globalThis.effects.push(f);export const afterNextRender=f=>globalThis.afterRender.push(f);export const viewChild={required:()=>()=>({nativeElement:globalThis.board})},viewChildren=()=>()=>[];`,
 content:'export const ContentService=Symbol("content");',sound:'export const GameSound=Symbol("sound");',narration:'export const NarrationService=Symbol("narration");',task:'export const TaskCard=Symbol("task");',run:'export const EpisodeRun=Symbol("run");',pause:'export const StagePause=Symbol("pause");',controls:'export const learningControls=()=>{};',haptic:'export const learningHaptic=()=>()=>{};',question:'export const questionAudioUrlOf=()=>undefined;',image:'export const ImageSlot=Symbol("image");'
};
(async()=>{
const r=await esbuild.build({stdin:{contents:`export * from './features/events/memory/memory';export * from './features/events/memory/memory.types';export {DestroyRef,signal,Injector} from '@angular/core';export {ContentService} from './services/content.service';export {GameSound} from './services/game-sound.service';export {NarrationService} from './services/narration.service';export {EpisodeRun} from './features/episode/episode-run';export {StagePause} from './features/episode/stage-pause';`,resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false,plugins:[{name:'stubs',setup(b){b.onResolve({filter:/^@angular\/core$/},()=>({path:'core',namespace:'mock'}));for(const [file,key] of Object.entries({'content.service':'content','game-sound.service':'sound','narration.service':'narration','task-card':'task','episode-run':'run','stage-pause':'pause','learning-controls':'controls','learning-haptic':'haptic','question-audio':'question','image-slot':'image'}))b.onResolve({filter:new RegExp('(^|/)'+file.replace('.','\\.')+'$')},()=>({path:key,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:modules[a.path],loader:'js'}));}}]});
const exp={exports:{}};new Function('module','exports',r.outputFiles[0].text)(exp,exp.exports);const m=exp.exports;
const config=JSON.parse(fs.readFileSync(path.join(__dirname,'pilot.json'),'utf8'));
const legacy=JSON.parse(fs.readFileSync(path.join(__dirname,'legacy-release.json'),'utf8')).config;
const log=[],outcomes=[],cleanups=[],tracked=[];const pause=m.signal(false);
globalThis.document=Object.assign(new EventTarget(),{hidden:false});
function make(cfg,saved={}){
 globalThis.effects=[];globalThis.afterRender=[];
 globalThis.qstInject=new Map([[m.Injector,{}],[m.DestroyRef,{onDestroy:f=>cleanups.push(f)}],[m.ContentService,{assetUrl:(_c,id)=>id}],[m.NarrationService,{textFor:t=>t,soundOn:()=>true,markAssisted(){},speak(){},stop(){}}],[m.GameSound,{play:id=>log.push(id),playFile:()=>()=>{}}],[m.StagePause,{isOpen:pause}],[m.EpisodeRun,{eventSeed:()=>13,bindFinish:()=>o=>outcomes.push(o),trackInteraction(fields){tracked.push(fields);for(const [key,value] of Object.entries(saved)){if(fields[key])fields[key].set(value);}}}]]);
 const g=new m.Memory();g.config.set(cfg);g.context.set({});g.ngOnInit();return g;
}
const pauseProbe=make(config);
assert.deepEqual(Object.keys(tracked.at(-1)),['memoryGroups']);
const card=(g,id)=>g.cards().find(c=>c.id===id);
pauseProbe.turn(card(pauseProbe,0));pauseProbe.turn(card(pauseProbe,3));
assert.equal(pauseProbe.openCards().length,2);assert.equal(pauseProbe.comparing(),false);
const partial=tracked.at(-1).memoryGroups();
const resumed=make(config,{memoryGroups:partial});assert.equal(resumed.openCards().length,2);
resumed.turn(card(resumed,3));assert.equal(resumed.openCards().length,2);
resumed.turn(card(resumed,6));assert(resumed.comparing());assert.equal(resumed.groupState().mistakes,1);
let cleanup=()=>{};function tick(){cleanup();for(const f of globalThis.effects)f(fn=>cleanup=fn);}
pause.set(true);tick();await new Promise(r=>setTimeout(r,1280));
assert.equal(resumed.openCards().length,3);pause.set(false);tick();await new Promise(r=>setTimeout(r,1280));
assert.equal(resumed.openCards().length,0);
for(let group=0;group<4;group++){for(let j=2;j>=0;j--)resumed.turn(card(resumed,group*3+j));assert.equal(resumed.pairCount(),group+1);}
assert(resumed.solved());resumed.finish();assert.deepEqual(outcomes.at(-1),{kind:'story'});
const original=make(legacy);assert.deepEqual(Object.keys(tracked.at(-1)),['matched','seen','mistakes']);
for(let i=0;i<6;i++)original.turn(card(original,i));
assert(original.solved());original.finish();assert.deepEqual(outcomes.at(-1),{kind:'scored',answer:[1,2,3],correctFirstTry:true,retries:0});
cleanup();cleanups.forEach(f=>f());
const template=fs.readFileSync(path.join(root,'features/events/memory/memory.html'),'utf8'),css=fs.readFileSync(path.join(root,'features/events/memory/memory.scss'),'utf8');
assert(template.includes("card.form==='fingers'")&&template.includes('fingerImage(five)')&&template.includes('representation(card)'));
assert(css.includes('prefers-reduced-motion')&&css.includes('--memory-number-size'));
console.log('PASS actual existing Memory component: partial restore, duplicate selection ignored, full mismatch reveal frozen on pause then closes, 4 real triples and story-only outcome; old exact pair keys and scored outcome preserved.');
})().catch(err=>{console.error(err);process.exitCode=1;});
