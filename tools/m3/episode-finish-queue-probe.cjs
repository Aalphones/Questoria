// Actual EpisodeRun handlers with deferred journal writes. No app/playtest access.
const assert=require('node:assert/strict'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const root=path.resolve(__dirname,'../../frontend/src/app');
(async()=>{
const mocks={core:`export const Service=()=>t=>t,Injectable=()=>t=>t;export class NgZone{};export class InjectionToken{constructor(name){this.name=name}};export const DestroyRef=Symbol('destroy');export const inject=t=>globalThis.qstInject.get(t);export const signal=v=>{const f=()=>v;f.set=n=>v=n;f.asReadonly=()=>f;return f};export const computed=f=>f,linkedSignal=o=>signal(o.computation()),untracked=f=>f();export const effect=()=>{};`,narration:`export const NarrationService=Symbol('narration')`,store:`export const RunStoreService=Symbol('store')`,events:`export const isScored=()=>false;`};
const r=await esbuild.build({stdin:{contents:`export * from './features/episode/episode-run';export {DestroyRef} from '@angular/core';export {NarrationService} from './services/narration.service';export {RunStoreService} from './services/run-store.service';`,resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false,plugins:[{name:'mock',setup(b){b.onResolve({filter:/^@angular\//},()=>({path:'core',namespace:'mock'}));b.onResolve({filter:/event-type-map$/},()=>({path:'events',namespace:'mock'}));b.onResolve({filter:/save-journal$/},()=>({path:path.join(__dirname,'journal-stub.ts')}));b.onResolve({filter:/(^|\/)narration\.service$/},()=>({path:'narration',namespace:'mock'}));b.onResolve({filter:/(^|\/)run-store\.service$/},()=>({path:'store',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:mocks[a.path],loader:'js'}));}}]});
const exp={exports:{}};new Function('module','exports',r.outputFiles[0].text)(exp,exp.exports);const m=exp.exports;
const tick=async()=>{await Promise.resolve();await Promise.resolve();await Promise.resolve();};
const base={themeId:'w',episodeId:'puzzle',runId:'run',releaseId:'r',eventIndex:0,eventCount:1,step:0,stepRevision:0,scoredCount:0,correctFirstTryCount:0,results:[],cursor:{phase:'playing',round:0},seed:3};
const pending=[],called=[];let owner={destroyed:false,onDestroy(){}};
const store={save(next){called.push(next);return new Promise((resolve,reject)=>pending.push({resolve,reject,next}));},worldProgress:()=>null,notifyPending:()=>{}};
globalThis.qstInject=new Map([[m.DestroyRef,owner],[m.RunStoreService,store],[m.NarrationService,{startTask(){},taskHearing:()=>({mode:'read',audioFailed:false})}]]);
const setup=()=>{pending.length=called.length=0;owner.destroyed=false;const run=new m.EpisodeRun();run.current.set(base);return run;};
const settle=async(ok=true)=>{await tick();const p=pending.shift();assert(p,'expected actual journal write');p.resolve(ok?{ok:true,save:{state:{run:{...p.next,step:p.next.step+1,stepRevision:p.next.stepRevision+1}}}}:{ok:false,error:'storage'});await tick();};
// First input save outstanding, a newer checkpoint arrives, then solver finishes,
// later autosave cannot displace the final outcome or overwrite outcome data.
let run=setup();run.persistInteraction({pieces:[1]});await tick();run.persistInteraction({pieces:[1,2,3,4]});const finish=run.bindFinish();finish({kind:'story'});run.persistInteraction({pieces:[]});finish({kind:'story'});
await settle();await settle();await settle();assert.equal(run.eventIndex(),1);assert.equal(called.length,3);assert.deepEqual(called[1].cursor.interaction,{pieces:[1,2,3,4]});assert.equal(called[2].eventIndex,1);finish({kind:'story'});assert.equal(called.length,3);
// Retry keeps partial semantics; queued finish is not discarded when saving
// fails before or after final callback. Actual promise rejection also recovers.
run=setup();run.persistInteraction({pieces:[1,2,3,4]});await tick();run.bindFinish()({kind:'story'});await settle(false);assert(run.saveFailed());run.retrySave('w');await settle();await settle();assert.equal(run.eventIndex(),1);assert.equal(called.length,3);
run=setup();run.persistInteraction({pieces:[1,2,3,4]});await tick();pending.shift().reject(new Error('storage'));await tick();assert(run.saveFailed());run.bindFinish()({kind:'story'});run.retrySave('w');await settle();await settle();assert.equal(run.eventIndex(),1);
// A simulation's atomic commit uses a different path but must also drain a
// final result without re-opening the write lock while the final save runs.
run=setup();const atomic=run.commitInteraction({pieces:[1,2,3,4]});await tick();run.bindFinish()({kind:'story'});await settle();assert(await atomic);await tick();assert.equal(called.length,2);assert(run.saving);await settle();assert.equal(run.eventIndex(),1);
// A direct final save failure keeps the completed outcome itself for retry.
run=setup();run.bindFinish()({kind:'story'});await settle(false);assert(run.saveFailed());run.retrySave('w');await settle();assert.equal(run.eventIndex(),1);assert.equal(called.length,2);
// A stale component/slot must not finish the newly configured run.
run=setup();const stale=run.bindFinish();run.configure();run.current.set({...base,runId:'new'});stale({kind:'story'});await tick();assert.equal(called.length,0);assert.equal(run.eventIndex(),0);
// The immediately preceding input is not lost when the view effect has not run yet.
run=setup();let live=[1];const reader=Object.assign(()=>live,{set:x=>{live=x}});
run.trackInteraction({pieces:reader});live=[1,2,3];run.checkpointActiveInteraction();await settle();
assert.deepEqual(run.cursor().interaction,{pieces:[1,2,3]});assert.equal(run.runId,'run');assert.equal(run.eventIndex(),0);
live=[1,2,3,4];run.checkpointActiveInteraction();await tick();run.bindFinish()({kind:'story'});
live=[];run.checkpointActiveInteraction();await settle();await settle();
assert.equal(run.eventIndex(),1);assert.deepEqual(called[1].cursor.interaction,{pieces:[1,2,3,4]});
run.configure();run.current.set({...base,runId:'new'});run.checkpointActiveInteraction();await tick();assert.equal(called.length,3);
console.log('PASS latest tracked input checkpoint before component teardown, same run identity and final precedence.');
console.log('PASS actual EpisodeRun delayed autosave + final solve, pending checkpoint priority, exactly-once completion, partial retry and rejected storage recovery, stale callback guard.');
})().catch(error=>{console.error(error);process.exitCode=1;});
