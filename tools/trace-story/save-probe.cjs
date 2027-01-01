const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const esbuild=require('../../frontend/node_modules/esbuild');
(async()=>{
 const root=path.join(__dirname,'../../frontend/src/app');
 const bundle=await esbuild.build({stdin:{contents:`export * from './services/world-actions';export * from './services/savegame-codec';export {EMPTY_SAVEGAME_STATE} from './models/savegame.types';export * from './features/events/trace-path/trace-story.rules';`,resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false,plugins:[{name:'stubs',setup(b){b.onResolve({filter:/^@angular\//},()=>({path:path.join(__dirname,'../m3/ng-stub.ts')}));b.onResolve({filter:/save-journal$/},()=>({path:path.join(__dirname,'../m3/journal-stub.ts')}));}}]});
 const exp={exports:{}};new Function('module','exports',bundle.outputFiles[0].text)(exp,exp.exports);const m=exp.exports;
 const release='55cdc93e044f5b88a5d5ff3e21746c19',episode='375e0c0904801d61fbbfaec7350462d9';
 const rules={buildings:{},missions:{[episode]:{eventCount:1,eventTypes:['trace_path'],objectives:[{type:'completed'}],optional:true}}};
 const getRules=id=>id===release?rules:null;
 const base={state:{...m.EMPTY_SAVEGAME_STATE,worldProgress:{...m.EMPTY_SAVEGAME_STATE.worldProgress,releaseId:release}},episodeId:null,nodeId:null,revision:0,updatedAt:''};
 let entry={format:1,account:1,profile:1,world:'lab',base,actions:[],local:{state:base.state,episodeId:null,nodeId:null},packet:null,conflicts:[],touchedAt:''};
 const go=input=>{const out=m.append(entry,[input],getRules,1000);assert(out.result.ok,JSON.stringify(out.result));entry=out.entry;};
 go({type:'run_started',profileId:'profile',episodeId:episode,releaseId:release,eventCount:1,resume:false,expected:null,runId:'probe-trace-story',attempt:1});
 const raw=fs.readFileSync(path.join(__dirname,'pilot-replay.json'),'utf8').trim();
 const decoded=m.readTraceStorySave(raw);assert(decoded.ink.length>0&&decoded.spoken===4);
 const run=entry.local.state.run;
 go({type:'run_saved',expected:m.tokenOf(run),run:{...run,cursor:{version:1,phase:'playing',round:0,interaction:{traceStory:raw}}}});
 const wire=m.encodeState(entry.local.state);
 assert.equal(m.decodeState(wire).run.cursor.interaction.traceStory,raw);
 assert.deepEqual(m.replay(base,entry.actions,getRules).local,entry.local);
 assert.equal(entry.local.state.run.eventIndex,0);assert.deepEqual(entry.local.state.run.pendingRewards??[],[]);
 const withInteraction=interaction=>({...wire,run:{...wire.run,cursor:{...wire.run.cursor,interaction}}});
 for(const r of [{...decoded,unknown:true},{...decoded,spoken:100},{...decoded,page:-1},{...decoded,ink:[[[0,0],[2,1]]]},{...decoded,ink:Array(97).fill([[0,0],[.5,.5]])}]){
  assert.throws(()=>m.decodeState(withInteraction({traceStory:JSON.stringify(r)})));
 }
 assert.throws(()=>m.decodeState(withInteraction({traceStory:'x'.repeat(96001)})));
 const actual=JSON.parse(fs.readFileSync(path.join(__dirname,'released-pilot.json'),'utf8')).config,plan=m.compileStory(actual.story);
 let writing={version:1,id:actual.id,page:0,ink:[],spoken:0,retries:0};
 const stroke=plan.strokes[0].points;
 writing=m.addStoryPiece(actual,plan,writing,[stroke[0],stroke[1]]);
 const partialRaw=JSON.stringify(writing);
 go({type:'run_saved',expected:m.tokenOf(entry.local.state.run),run:{...entry.local.state.run,cursor:{version:1,phase:'playing',round:0,interaction:{traceStory:partialRaw}}}});
 assert.equal(m.decodeState(m.encodeState(entry.local.state)).run.cursor.interaction.traceStory,partialRaw);
 assert(m.validateStorySave(m.readTraceStorySave(partialRaw),actual,plan));
 for(let i=1;i<4;i++)writing=m.addStoryPiece(actual,plan,writing,[stroke[i],stroke[i+1]]);
 assert(writing.pieces?.['0'].length===4);
 const partsRaw=JSON.stringify(writing);
 go({type:'run_saved',expected:m.tokenOf(entry.local.state.run),run:{...entry.local.state.run,cursor:{version:1,phase:'playing',round:0,interaction:{traceStory:partsRaw}}}});
 assert.equal(m.decodeState(m.encodeState(entry.local.state)).run.cursor.interaction.traceStory,partsRaw);
 assert.deepEqual(m.replay(base,entry.actions,getRules).local,entry.local);
 for(const invalid of [{...writing,pieces:{0:[[[0,0],[.5,.5]],[[0,0],[.1,.1]]]}},{...writing,partial:Array(9).fill([[0,0],[.5,.5]])},{...writing,pieces:{99:writing.pieces['0']}},{...writing,pieces:[writing.pieces['0']]}]){
   assert.throws(()=>m.readTraceStorySave(JSON.stringify(invalid)));
 }
 const legacy={matched:[0,1],retries:2};
 assert.deepEqual(m.decodeState(withInteraction(legacy)).run.cursor.interaction,legacy);
 console.log('PASS actual savegame codec/journal preserved real handwritten ink and word acknowledgements; invalid bounds rejected; legacy matched/retries preserved; no event/reward advance.');
})().catch(err=>{console.error(err);process.exitCode=1;});
