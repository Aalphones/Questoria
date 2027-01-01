const assert=require('node:assert/strict'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
(async()=>{
 const root=path.join(__dirname,'../../frontend/src/app');
 const bundle=await esbuild.build({stdin:{contents:`export * from './services/world-actions';export * from './services/savegame-codec';export {EMPTY_SAVEGAME_STATE} from './models/savegame.types';`,resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false,plugins:[{name:'stubs',setup(b){b.onResolve({filter:/^@angular\//},()=>({path:path.join(__dirname,'../m3/ng-stub.ts')}));b.onResolve({filter:/save-journal$/},()=>({path:path.join(__dirname,'../m3/journal-stub.ts')}));}}]});
 const exp={exports:{}};new Function('module','exports',bundle.outputFiles[0].text)(exp,exp.exports);const m=exp.exports;
 const release='11111111111111111111111111111111',episode='22222222222222222222222222222222';
 const rules={buildings:{},missions:{[episode]:{eventCount:2,eventTypes:['dialog','reward'],objectives:[{type:'completed'}],optional:true}}};
 const getRules=id=>id===release?rules:null;
 const base={state:{...m.EMPTY_SAVEGAME_STATE,worldProgress:{...m.EMPTY_SAVEGAME_STATE.worldProgress,releaseId:release}},episodeId:null,nodeId:null,revision:0,updatedAt:''};
 let entry={format:1,account:1,profile:1,world:'dialog-test',base,actions:[],local:{state:base.state,episodeId:null,nodeId:null},packet:null,conflicts:[],touchedAt:''};
 const go=input=>{const out=m.append(entry,[input],getRules,1000);assert(out.result.ok,JSON.stringify(out.result));entry=out.entry;};
 go({type:'run_started',profileId:'profile',episodeId:episode,releaseId:release,eventCount:2,resume:false,expected:null,runId:'probe-dialog',attempt:1});
 // A forward and then previous-line navigation is the old cursor key; there
 // is no new animation state that could restart a reward or speech completion.
 for(const lineIndex of [2,1,7,3]){
  const run=entry.local.state.run;
  go({type:'run_saved',expected:m.tokenOf(run),run:{...run,cursor:{version:1,phase:'playing',round:0,interaction:{lineIndex}}}});
  assert.equal(m.decodeState(m.encodeState(entry.local.state)).run.cursor.interaction.lineIndex,lineIndex);
  assert.deepEqual(m.replay(base,entry.actions,getRules).local,entry.local);
  assert.equal(entry.local.state.run.eventIndex,0);
  assert.deepEqual(entry.local.state.run.pendingRewards??[],[]);
 }
 console.log('PASS dialog lineIndex forward/back persistent codec + real journal replay; unchanged event/reward progression.');
})().catch(err=>{console.error(err);process.exitCode=1;});
