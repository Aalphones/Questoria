const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const esbuild=require('../../frontend/node_modules/esbuild');
(async()=>{
 const root=path.join(__dirname,'../../frontend/src/app');
 const bundle=await esbuild.build({stdin:{contents:`export * from './services/world-actions';export * from './services/savegame-codec';export {EMPTY_SAVEGAME_STATE} from './models/savegame.types';export {NEW_CLIMB} from './features/events/platformer/climb-progress';export * from './features/events/platformer/dynamic-replay';`,resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false,plugins:[{name:'stubs',setup(b){b.onResolve({filter:/^@angular\//},()=>({path:path.join(__dirname,'../m3/ng-stub.ts')}));b.onResolve({filter:/save-journal$/},()=>({path:path.join(__dirname,'../m3/journal-stub.ts')}));}}]});
 const exp={exports:{}};new Function('module','exports',bundle.outputFiles[0].text)(exp,exp.exports);const m=exp.exports;
 const release='55cdc93e044f5b88a5d5ff3e21746c19',episode='375e0c0904801d61fbbfaec7350462d9';
 const rules={buildings:{},missions:{[episode]:{eventCount:2,eventTypes:['platformer','platformer'],objectives:[{type:'completed'}],optional:true}}};
 const getRules=id=>id===release?rules:null;
 const base={state:{...m.EMPTY_SAVEGAME_STATE,worldProgress:{...m.EMPTY_SAVEGAME_STATE.worldProgress,releaseId:release}},episodeId:null,nodeId:null,revision:0,updatedAt:''};
 let entry={format:1,account:1,profile:1,world:'lab',base,actions:[],local:{state:base.state,episodeId:null,nodeId:null},packet:null,conflicts:[],touchedAt:''};
 const go=input=>{const out=m.append(entry,[input],getRules,1000);assert(out.result.ok,JSON.stringify(out.result));entry=out.entry;};
 go({type:'run_started',profileId:'profile',episodeId:episode,releaseId:release,eventCount:2,resume:false,expected:null,runId:'probe-platformer-physics-save',attempt:1});
 const save=JSON.parse(fs.readFileSync(path.join(__dirname,'physics-pilot-replay.json'),'utf8'));
 const decoded=m.decodePlatformerReplay(save.platformerPhysics);assert(decoded.pushes.length>0);
 const run=entry.local.state.run;
 go({type:'run_saved',expected:m.tokenOf(run),run:{...run,cursor:{version:1,phase:'playing',round:0,interaction:{climb:save}}}});
 const wire=m.encodeState(entry.local.state);
 assert.deepEqual(m.decodeState(wire).run.cursor.interaction.climb,save);
 assert.deepEqual(m.replay(base,entry.actions,getRules).local,entry.local);
 assert.equal(entry.local.state.run.eventIndex,0);assert.deepEqual(entry.local.state.run.pendingRewards??[],[]);
 const withClimb=climb=>({...wire,run:{...wire.run,cursor:{...wire.run.cursor,interaction:{climb}}}});
 const bad=raw=>withClimb({...save,platformerPhysics:raw});
 for(const r of [{...decoded,unknown:true},{...decoded,ticks:54001},{...decoded,pushes:[decoded.pushes[0],decoded.pushes[0]]},{...decoded,pushes:[[1,'ball',1,35,0,0]]},{...decoded,pushes:[[0,'ball',1,999,0,0]]}]){
  assert.throws(()=>m.decodeState(bad(JSON.stringify(r))));
 }
 assert.throws(()=>m.decodeState(bad('x'.repeat(96001))));
 const {platformerPhysics:drop,...legacy}=save;
 assert.deepEqual(m.decodeState(withClimb(legacy)).run.cursor.interaction.climb,legacy);
 assert.deepEqual(m.decodeState(withClimb(m.NEW_CLIMB)).run.cursor.interaction.climb,m.NEW_CLIMB);
 console.log('PASS actual saved pilot checkpoint + collectible, journal & wire roundtrip, bounded replay rejection, legacy unchanged; no reward/event advance.');
})().catch(err=>{console.error(err);process.exitCode=1;});
