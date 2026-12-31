// Real run_saved reducer → journal append → strict save codec, using the released Energiepfad graph.
const assert = require('node:assert/strict');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const esbuild = require('../../frontend/node_modules/esbuild');
(async()=>{
  const stubs=path.join(__dirname,'../m3');
  const result=await esbuild.build({stdin:{contents:`export * from './services/world-actions';export * from './services/savegame-codec';export {EMPTY_SAVEGAME_STATE} from './models/savegame.types';export * from './features/events/semantic-path/semantic-path.rules';`,resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false,plugins:[{name:'stubs',setup(b){b.onResolve({filter:/^@angular\//},()=>({path:path.join(stubs,'ng-stub.ts')}));b.onResolve({filter:/save-journal$/},()=>({path:path.join(stubs,'journal-stub.ts')}));if(process.env.QST_OLD_CODEC)b.onLoad({filter:/savegame-codec\.ts$/},a=>({contents:execFileSync('git',['show','HEAD:frontend/src/app/services/savegame-codec.ts'],{encoding:'utf8'}),loader:'ts',resolveDir:path.dirname(a.path)}));}}]});
  const bundled={exports:{}};new Function('module','exports',result.outputFiles[0].text)(bundled,bundled.exports);const m=bundled.exports;
  const chain={nodes:[{id:'crystal',label:'Kristall',token:'crystal'},{id:'mod1',label:'Energiemodul',token:'module'},{id:'lamp',label:'Lampe',token:'lamp'},{id:'lightling',label:'Lichtling',token:'lightling'},{id:'mod2',label:'Energiemodul',token:'module'}],topology:{kind:'graph',directed:true,edges:[['crystal','mod1'],['mod1','lamp'],['crystal','mod2'],['mod2','lamp'],['crystal','lightling'],['lightling','lamp']]},min_length:3,max_length:3,rule:{kind:'sequence',approved:[{id:'energy',label:'Energiepfad',variants:[{tokens:['crystal','module','lamp'],witness:['crystal','mod1','lamp']}]}]}};
  assert(m.isSemanticPathConfig({mode:'semantic_path',question:'Energiepfad',chain}));
  const release='f5a4c4673d293bd11e8a6b1e6e6cddb7',episode='fd285fe788e2746304a9ebfec5f00475';
  const rules={buildings:{},missions:{[episode]:{eventCount:1,eventTypes:['arrangement'],objectives:[{type:'completed'}],optional:true}}};
  const getRules=id=>id===release?rules:null;
  const base={state:{...m.EMPTY_SAVEGAME_STATE,worldProgress:{...m.EMPTY_SAVEGAME_STATE.worldProgress,releaseId:release}},episodeId:null,nodeId:null,revision:0,updatedAt:''};
  let entry={format:1,account:1,profile:1,world:'lab',base,actions:[],local:{state:base.state,episodeId:null,nodeId:null},packet:null,conflicts:[],touchedAt:''};
  const go=input=>{const out=m.append(entry,[input],getRules,1000);assert(out.result.ok,JSON.stringify(out.result));entry=out.entry;return out.result;};
  go({type:'run_started',profileId:'profile',episodeId:episode,releaseId:release,eventCount:1,resume:false,expected:null,runId:'probe-run',attempt:1});
  const flags={phonemeAssisted:false,phonemeAudioFailed:false,phonemeResultHeard:false};
  const write=(semanticChain,extra={})=>{const run=entry.local.state.run;go({type:'run_saved',expected:m.tokenOf(run),run:{...run,cursor:{version:1,phase:'playing',round:0,interaction:{semanticChain,...flags,...extra}}}});};
  let state=m.emptyChain();state={...state,path:m.appendChain(chain,state.path,'crystal')};write(state); // formerly rejected on the first input
  assert.equal(entry.actions.length,2);assert.equal(entry.local.state.run.eventIndex,0);
  let encoded=m.encodeState(entry.local.state),loaded=m.decodeState(JSON.parse(JSON.stringify(encoded)));
  assert.deepEqual(m.restoreChain(chain,loaded.run.cursor.interaction.semanticChain),state);
  const stale=m.append(entry,[{type:'run_saved',expected:{...m.tokenOf(entry.local.state.run),step:0},run:entry.local.state.run}],getRules,1000);assert(!stale.result.ok);assert.equal(stale.entry,entry);
  for(const key of ['lightling','lamp'])state={...state,path:m.appendChain(chain,state.path,key)};
  const wrong=m.finishChain(chain,state);assert.equal(wrong.result,'wrong');state=wrong.state;write(state);assert.equal(state.attempts,1);
  state={...state,path:[]};for(const key of ['crystal','mod2','lamp'])state={...state,path:m.appendChain(chain,state.path,key)};
  const correct=m.finishChain(chain,state);assert.equal(correct.result,'done');state=correct.state;write(state,{phonemeAssisted:true,phonemeAudioFailed:false,phonemeResultHeard:true});
  encoded=m.encodeState(entry.local.state);loaded=m.decodeState(JSON.parse(JSON.stringify(encoded)));assert.deepEqual(m.restoreChain(chain,loaded.run.cursor.interaction.semanticChain),state);assert.equal(loaded.run.cursor.interaction.phonemeAssisted,true);assert.equal(loaded.run.cursor.interaction.phonemeResultHeard,true);
  const replay=m.replay(base,entry.actions,getRules);assert.equal(replay.rejected.length,0);assert.deepEqual(replay.local,entry.local);
  const withInteraction=interaction=>({...encoded,run:{...encoded.run,cursor:{...encoded.run.cursor,interaction}}});
  const valid=loaded.run.cursor.interaction;
  for(const invalid of [{...valid,semanticChain:{...state,path:Array(13).fill('crystal')}},{...valid,semanticChain:{...state,found:[state.found[0],state.found[0]]}},{...valid,semanticChain:{...state,path:['__proto__']}},{...valid,semanticChain:{...state,attempts:1_000_001}},{...valid,semanticChain:{...state,done:'yes'}},{...valid,semanticChain:{...state,extra:true}},{...valid,phonemeAssisted:'false'},{phonemeResultHeard:true}]){assert.throws(()=>m.decodeState(withInteraction(invalid)));}
  assert.equal(m.decodeState(withInteraction({semanticChain:null,...flags})).run.cursor.interaction.semanticChain,null);
  assert.deepEqual(m.decodeState(withInteraction({mistakes:1})).run.cursor.interaction,{mistakes:1});
  assert.equal(m.restoreChain(chain,{...state,found:[],done:true}).done,false);
  console.log('PASS actual Energiepfad first input, partial save, wrong attempt, alternative route, strict save/reload and journal replay, stale step rejection, malformed checkpoints, old keys and untrusted done.');
})().catch(err=>{console.error(err);process.exitCode=1;});
