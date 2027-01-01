const assert=require('node:assert/strict'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
(async()=>{
 const root=path.join(__dirname,'../../frontend/src/app');
 const bundle=await esbuild.build({stdin:{contents:`export * from './services/world-actions';export * from './services/savegame-codec';export {recordOutcome} from './services/mission-result';export {EMPTY_SAVEGAME_STATE} from './models/savegame.types';`,resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false,plugins:[{name:'stubs',setup(b){b.onResolve({filter:/^@angular\//},()=>({path:path.join(__dirname,'../m3/ng-stub.ts')}));b.onResolve({filter:/save-journal$/},()=>({path:path.join(__dirname,'../m3/journal-stub.ts')}));}}]});
 const exp={exports:{}};new Function('module','exports',bundle.outputFiles[0].text)(exp,exp.exports);const m=exp.exports;
 const release='4b48952b43b5f1582cb0af0a6cc6f6e8',episode='af881e48f4cf2a4c588aee99d80100dc';
 const rules={buildings:{},missions:{[episode]:{eventCount:2,eventTypes:['storybook','reward'],objectives:[{type:'completed'}],optional:true}}};
 const getRules=id=>id===release?rules:null;
 const base={state:{...m.EMPTY_SAVEGAME_STATE,worldProgress:{...m.EMPTY_SAVEGAME_STATE.worldProgress,releaseId:release}},episodeId:null,nodeId:null,revision:0,updatedAt:''};
 let entry={format:1,account:1,profile:1,world:'lab',base,actions:[],local:{state:base.state,episodeId:null,nodeId:null},packet:null,conflicts:[],touchedAt:''};
 const go=input=>{const out=m.append(entry,[input],getRules,1000);assert(out.result.ok,JSON.stringify(out.result));entry=out.entry;};
 go({type:'run_started',profileId:'profile',episodeId:episode,releaseId:release,eventCount:2,resume:false,expected:null,runId:'probe-storybook-resume',attempt:1});
 const persist=interaction=>{const run=entry.local.state.run;go({type:'run_saved',expected:m.tokenOf(run),run:{...run,cursor:{version:1,phase:'playing',round:0,interaction}}});let wire=m.encodeState(entry.local.state);assert.deepEqual(m.decodeState(JSON.parse(JSON.stringify(wire))).run.cursor.interaction,interaction);return wire;};
 // Actual scene 1 has no stage, but tracks stageResume = 0 on every interaction.
 persist({pageIndex:0,segmentIndex:1,stageResume:0});
 // Actual scene 2 stage cursor, pause, and snapshot after a cue.
 persist({pageIndex:1,segmentIndex:0,stageResume:2000});
 const wire=persist({pageIndex:1,segmentIndex:1,stageResume:8456});
 assert.deepEqual(m.replay(base,entry.actions,getRules).local,entry.local);
 assert.equal(entry.local.state.run.eventIndex,0);assert.deepEqual(entry.local.state.run.pendingRewards??[],[]);
 const withInteraction=interaction=>({...wire,run:{...wire.run,cursor:{...wire.run.cursor,interaction}}});
 assert.deepEqual(m.decodeState(withInteraction({pageIndex:1,segmentIndex:0})).run.cursor.interaction,{pageIndex:1,segmentIndex:0});
 for(const interaction of [{stageResume:0},{pageIndex:0,stageResume:0},{pageIndex:1,segmentIndex:0,stageResume:-1},{pageIndex:1,segmentIndex:0,stageResume:120001},{pageIndex:1,segmentIndex:0,stageResume:1.5},{pageIndex:1,segmentIndex:0,stageResume:'1000'},{pageIndex:60,segmentIndex:0,stageResume:0},{pageIndex:1,segmentIndex:32,stageResume:0},{pageIndex:1,segmentIndex:0,stageResume:0,matched:[1]}])assert.throws(()=>m.decodeState(withInteraction(interaction)));
 // The film ends one unscored story step. A retried stale completion cannot
 // advance the reward step or duplicate any result/learning count.
 const beforeFinish=entry.local.state.run,completed={...m.recordOutcome(beforeFinish,{kind:'story'}),cursor:{version:1,phase:'playing',round:0}};
 const finish={type:'run_saved',expected:m.tokenOf(beforeFinish),run:completed};go(finish);
 const finishedRun=entry.local.state.run;assert.equal(finishedRun.eventIndex,1);assert.equal(finishedRun.results.length,1);assert.equal(finishedRun.results[0].correct,null);assert.equal(finishedRun.scoredCount,0);assert.deepEqual(finishedRun.pendingRewards,[]);
 const stale=m.append(entry,[finish],getRules,1000);assert(!stale.result.ok);assert.equal(stale.result.error,'run');assert.deepEqual(stale.entry.local,entry.local);
 console.log('PASS actual Lab storybook journal/codec, legacy cursor and bounded stage resume; one unscored story end, stale retry rejected, no duplicate reward.');
})().catch(err=>{console.error(err);process.exitCode=1;});
