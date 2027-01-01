// Actual component handlers, guarded persistence and independent LearningTracker.
// DOM and audio services are deterministic stubs; device play is not claimed.
const assert=require('node:assert/strict'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const mock={
  core:`export const ChangeDetectionStrategy={OnPush:0};export const Component=()=>t=>t;export const Directive=()=>t=>t;export const viewChildren=()=>()=>[];export const Service=()=>t=>t;export const DestroyRef=Symbol('destroy');export const ElementRef=Symbol('element');export const signal=v=>{const f=()=>v;f.set=x=>v=x;f.update=g=>v=g(v);return f};export const input={required:()=>signal(undefined)};export const computed=f=>f;export const inject=t=>globalThis.____inject.get(t);export const effect=()=>{};export const afterNextRender=()=>{};export const untracked=f=>f();`,
  content:'export const ContentService=Symbol("content");', sound:'export const GameSound=Symbol("sound");',
  narration:'export const NarrationService=Symbol("narration");',task:'export const TaskCard=Symbol("task");',
  run:'export const EpisodeRun=Symbol("run");',log:'export const LearningLogService=Symbol("log");',
  controls:'export const learningControls=()=>{};',haptic:'export const learningHaptic=()=>()=>{};',question:'export const questionAudioUrlOf=()=>undefined;'
};
(async()=>{
const root=path.resolve(__dirname,'../../frontend/src/app');
const mappings={'content.service':'content','game-sound.service':'sound','narration.service':'narration','task-card':'task','episode-run':'run','learning-log.service':'log','learning-controls':'controls','learning-haptic':'haptic','question-audio':'question'};
const build=await esbuild.build({stdin:{contents:`export * from './features/events/number-line/number-line';export * from './features/events/math-workbench/math-workbench';export * from './features/events/logic-path/logic-path';export * from './features/events/logic-path/logic-path.rules';export * from './features/episode/learning-tracker';export * from './services/learning-attempt';export * from './services/learning-record';export * from './services/learning-adapt';export {DestroyRef,ElementRef,signal} from '@angular/core';export {ContentService} from './services/content.service';export {GameSound} from './services/game-sound.service';export {NarrationService} from './services/narration.service';export {EpisodeRun} from './features/episode/episode-run';export {LearningLogService} from './services/learning-log.service';`,resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false,plugins:[{name:'stubs',setup(b){b.onResolve({filter:/^@angular\/core$/},()=>({path:'core',namespace:'mock'}));for(const [file,key] of Object.entries(mappings))b.onResolve({filter:new RegExp('/'+file.replace('.','\\.')+'$')},()=>({path:key,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:mock[a.path],loader:'js'}));}}]});
const exp={exports:{}};new Function('module','exports',build.outputFiles[0].text)(exp,exp.exports);const m=exp.exports;
const world={world_id:'afad30ecbd076d621f0ff47aed5ae097',release_id:'55cdc93e044f5b88a5d5ff3e21746c19'};
function harness(Component,type,cfg,saved={}){
  const outcomes=[],reports=[],fields={},cleanups=[];let cursor={interaction:saved};const hearing=m.signal({mode:'read',audioFailed:false});
  const doc=new EventTarget();doc.defaultView=new EventTarget();doc.defaultView.requestAnimationFrame=f=>setTimeout(f,0);doc.defaultView.cancelAnimationFrame=clearTimeout;const host={ownerDocument:doc,querySelector:()=>null};
  const run={runId:'probe-run',slot:()=> 'probe-run/0/0/playing',cursor:()=>cursor,eventIndex:()=>0,round:()=>0,attemptDuration:()=>200,gameProfile:()=>undefined,adaptation:()=>undefined,bindFinish:()=>outcome=>outcomes.push(outcome),
    trackInteraction(f){Object.assign(fields,f);for(const [key,value] of Object.entries(saved))f[key]?.set(value);}};
  const narration={spokenLine:()=>null,textFor:t=>t,taskHearingState:hearing,taskHearing:hearing,mode:()=> 'read',markAssisted(){hearing.update(h=>({...h,mode:'assisted'}))},stop(){},speak(){}};
  globalThis.____inject=new Map([[m.DestroyRef,{onDestroy:f=>cleanups.push(f)}],[m.ElementRef,{nativeElement:host}],[m.ContentService,{assetUrl:(_c,id)=>id}],[m.GameSound,{play(){}}],[m.NarrationService,narration],[m.EpisodeRun,run],[m.LearningLogService,{add:r=>reports.push(r)}]]);
  const tracker=new m.LearningTracker();globalThis.____inject.set(m.LearningTracker,tracker);
  const task={type,config:cfg,raw:cfg,episode:{},pools:[]};
  tracker.remember(task,world,'mission');
  const game=new Component();game.config.set(cfg);game.context.set(world);
  const snapshot=()=>Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v()]));
  const persist=()=>{cursor={interaction:JSON.parse(JSON.stringify(snapshot()))};tracker.remember(task,world,'mission');};
  const finish=()=>{game.finish();const outcome=outcomes.at(-1);tracker.reportOutcome(world,'mission',{runId:'probe-run',slot:run.slot(),step:0,round:0,outcome,durationMs:200,occurredAt:new Date().toISOString(),...hearing()});return outcome;};
  return {game,tracker,reports,outcomes,fields,snapshot,persist,finish,setHearing:v=>hearing.set(v),close:()=>cleanups.forEach(f=>f())};
}
const line={question:'Schiebe den Spielstein zur Station 4.',min:0,max:10,target:4,step:1,label_every:1,ui_skin:{preset:'wood'}};
const pre=harness(m.NumberLine,'number_line',line);pre.setHearing({mode:'assisted',audioFailed:true});pre.persist();
const restoredPre=harness(m.NumberLine,'number_line',line,pre.snapshot());restoredPre.game.pickField(4);restoredPre.persist();assert.equal(restoredPre.reports[0].results[0].mode,'assisted');assert(restoredPre.reports[0].results[0].audio_failed);assert.equal(restoredPre.reports[0].results[0].help,'read_aloud');pre.close();restoredPre.close();
let g=harness(m.NumberLine,'number_line',line);
g.game.moveMarker({target:{valueAsNumber:3}});g.persist();assert.equal(g.reports.length,0); // mere slider preview
g.game.pickField(3,{detail:1,isPrimary:true});g.persist();assert.deepEqual(g.reports[0].results.map(r=>[r.given,r.correct,r.evidence]),[['3',false,'answer']]);assert.equal(g.outcomes.length,0); // wrong answer reported before any finish
g.game.pickField(99);g.persist();assert.equal(g.reports.length,1); // off-grid isn't a submission
const reload=harness(m.NumberLine,'number_line',line,g.snapshot());reload.game.pickField(5,{detail:0});reload.persist();assert.deepEqual(reload.reports.flatMap(r=>r.results).map(r=>[r.item,r.given,r.correct,r.evidence]),[[0,'3',false,'answer'],[1,'5',false,'activity']]); // stable retry ids across reload
reload.game.pickField(4);reload.persist();const outcome=reload.finish();assert.deepEqual(outcome.answer,[4]);assert.deepEqual(outcome.learningEvidence,[]);assert.equal(reload.reports.flatMap(r=>r.results).length,3);assert.equal(outcome.correctFirstTry,false);
g.close();reload.close();
const line2={question:'Und jetzt zur Station 14.',min:0,max:20,target:14,step:2,label_every:2,ui_skin:{preset:'wood'}};
g=harness(m.NumberLine,'number_line',line2);let captured=false;const rail={getBoundingClientRect:()=>({left:0,right:220,top:0,bottom:40,width:220,height:40}),setPointerCapture(){captured=true;},hasPointerCapture:()=>captured,releasePointerCapture(){captured=false;}};
const pointer=(x,y,type='pointerdown')=>({type,pointerId:1,isPrimary:true,button:0,pointerType:'touch',clientX:x,clientY:y,currentTarget:rail});
g.game.railDown(pointer(80,10));g.game.railCancel(pointer(80,10,'pointercancel'));g.persist();assert.equal(g.reports.length,0);
g.game.railDown(pointer(150,10));g.game.railUp(pointer(150,10,'pointerup'));g.persist();assert.equal(g.reports[0].results[0].given,'14');assert(g.reports[0].results[0].correct);g.close();
const fill={instrument:'fill',question:'Fülle den Reaktor mit 7 Litern.',min:0,max:10,initial:0,increment:1,target_value:7,unit:'l'};
g=harness(m.MathWorkbench,'measuring_tool',fill);g.game.setAmount(7);g.persist();assert(!g.game.solved());assert.equal(g.reports.length,0); // passing through the right value is exploration
g.game.setAmount(5);g.game.confirm();g.persist();assert.deepEqual(g.reports[0].results.map(r=>[r.given,r.correct,r.evidence]),[['5',false,'answer']]);
g.game.undo();g.game.setAmount(7);g.persist();assert.equal(g.reports.length,1);assert(!g.game.solved());
g.game.hint();g.game.confirm();g.persist();assert(g.game.solved());const corrected=g.reports.flatMap(r=>r.results).at(-1);assert.equal(corrected.given,'7');assert(corrected.correct);assert.equal(corrected.evidence,'activity');assert.equal(corrected.help,'orientation');g.finish();assert.equal(g.reports.flatMap(r=>r.results).length,2);g.close();
const helpFill={...fill,hint:'Sieben Liter: fünf und zwei.'};g=harness(m.MathWorkbench,'measuring_tool',helpFill);g.game.hint();const s=g.snapshot();g.close();
const assisted=harness(m.MathWorkbench,'measuring_tool',helpFill,s);assisted.game.setAmount(7);assisted.game.confirm();assisted.persist();assert.equal(assisted.reports[0].results[0].help,'shown');assert.equal(assisted.reports[0].results[0].evidence,'answer');assert.equal(assisted.reports[0].results[0].correct,true);assisted.close();
g=harness(m.MathWorkbench,'measuring_tool',{...fill,free_play:true});g.game.setAmount(7);g.game.confirm();g.persist();assert.equal(g.reports.length,0);assert.equal(g.finish().kind,'story');g.close();
const partition={question:'Teile sieben Schafe.',groups:[{label:'A',initial:0,capacity:7},{label:'B',initial:0,capacity:7}],inventory:7,partition:{target:7,symmetry:'unordered',distinct:2}};
g=harness(m.MathWorkbench,'quantity_board',partition);g.fields.mathValues.set([2,5]);g.game.confirm();assert.equal(g.game.partitionCount(),1);g.fields.mathValues.set([5,2]);g.game.confirm();assert.equal(g.game.partitionCount(),1);assert.equal(g.game.mistakes(),0);g.fields.mathValues.set([3,4]);g.game.confirm();g.persist();assert(g.game.solved());assert.equal(g.reports[0].results.length,3);assert.deepEqual(g.reports[0].results.map(r=>r.evidence),['answer','activity','activity']);g.close();
// Actual released herd and partition; phase time starts only after narration, no auto evidence.
const actual=require('../quantity/numeria-quantity-scene-fixtures.json').filter(x=>x.source==='live');
const flash={...actual.find(x=>x.config.quantity_flash).config};
flash.quantity_flash={...flash.quantity_flash,duration_ms:300,remember_question:'Merke dir die Lämmer.',recall_question:'Hole dieselbe Menge.'};
g=harness(m.MathWorkbench,'quantity_board',flash);
assert(g.game.flashVisible());assert.equal(g.game.questionText(),'Merke dir die Lämmer.');
g.game.confirm();assert.equal(g.fields.learningAttempts().length,0);
await new Promise(r=>setTimeout(r,330));assert(g.game.flashVisible(),'speech delay may never eat preview');
g.game.flashQuestionFinished();await new Promise(r=>setTimeout(r,330));
assert(!g.game.flashVisible());assert(g.fields.mathFlashSeen());assert.equal(g.game.questionText(),'Hole dieselbe Menge.');
const recalled=harness(m.MathWorkbench,'quantity_board',flash,g.snapshot());assert(!recalled.game.flashVisible());
for(let i=0;i<flash.quantity_flash.count;i++)recalled.game.tokenTap({button:0,detail:0},-1,0);
assert.deepEqual(recalled.game.values(),flash.solution);assert.equal(recalled.fields.learningAttempts().length,0);
recalled.game.confirm();assert(recalled.game.solved());g.close();recalled.close();
const split=actual.find(x=>x.config.partition).config;g=harness(m.MathWorkbench,'quantity_board',split);
g.game.tokenTap({button:0,detail:0},0,0);assert.deepEqual(g.game.values(),[split.inventory-1,1]);
assert.equal(g.fields.learningAttempts().length,0);g.close();
const robot={mode:'robot',question:'Steuere Nox zum Kristall.',board:['S#..','....','.#.G'],commands:['east','south','north','west'],max_commands:7,max_steps:12,solution:['south','east','east','east','south']};
const alt=['south','east','east','south','east'];assert.equal(m.robotHint(robot,alt).kind,'ready');assert.deepEqual(m.robotHint(robot,alt.slice(0,-1)),{kind:'extend',command:'east'});
g=harness(m.LogicPath,'logic_path',robot);alt.forEach(c=>g.game.add(c));g.game.help();assert.equal(g.game.mistakes(),0);assert.equal(g.game.notice(),'Starte deine Befehlskette.');g.close();
assert.equal(m.recordsOf('number_line',line,{kind:'scored',correctFirstTry:false})[0].evidence,'activity');assert.equal(m.recordsOf('number_line',line,{kind:'scored',correctFirstTry:true,answer:[4]})[0].given,'4');
console.log('PASS actual NumberLine field/rail/cancel and reload, every submitted wrong/right answer independent of finish; Math Workbench exploration, confirmed wrong/right, hint reload, free play, distinct partition; actual alternate LogicPath help and no false mistake.');
})().catch(err=>{console.error(err);process.exitCode=1;});
