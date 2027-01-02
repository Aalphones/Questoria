const assert=require('node:assert/strict'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
(async()=>{
 const root=path.join(__dirname,'../../frontend/src/app');
 const bundle=await esbuild.build({stdin:{contents:`export * from './services/world-actions';export * from './services/savegame-codec';export {recordOutcome} from './services/mission-result';export {EMPTY_SAVEGAME_STATE} from './models/savegame.types';`,resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false,plugins:[{name:'stubs',setup(b){b.onResolve({filter:/^@angular\//},()=>({path:path.join(__dirname,'../m3/ng-stub.ts')}));b.onResolve({filter:/save-journal$/},()=>({path:path.join(__dirname,'../m3/journal-stub.ts')}));}}]});
 const exp={exports:{}};new Function('module','exports',bundle.outputFiles[0].text)(exp,exp.exports);const m=exp.exports;
 const release='2f6ded1cde4138c49952fbb0adc7ce54',episode='b8617b73dff6dbfcfd220efb6f340468';
 const rules={buildings:{},missions:{[episode]:{eventCount:2,eventTypes:['image_search','reward'],objectives:[{type:'completed'}],optional:true}}};
 const getRules=id=>id===release?rules:null;
 const base={state:{...m.EMPTY_SAVEGAME_STATE,worldProgress:{...m.EMPTY_SAVEGAME_STATE.worldProgress,releaseId:release}},episodeId:null,nodeId:null,revision:0,updatedAt:''};
 let entry={format:1,account:1,profile:1,world:'schoolyard',base,actions:[],local:{state:base.state,episodeId:null,nodeId:null},packet:null,conflicts:[],touchedAt:''};
 const go=input=>{const out=m.append(entry,[input],getRules,1000);assert(out.result.ok,JSON.stringify(out.result));entry=out.entry;};
 go({type:'run_started',profileId:'profile',episodeId:episode,releaseId:release,eventCount:2,resume:false,expected:null,runId:'probe-schoolyard',attempt:1});
 const interaction={foundIndexes:[0,2],missCount:1,exploredTargets:[0,2],hiddenTargets:[0,2],motionCompletedTargets:[],searchSceneState:JSON.stringify({clock_ms:3720,calm:false,caught:{'0':{x:14,y:22},'2':{x:70,y:50}}})};
 const run=entry.local.state.run;
 go({type:'run_saved',expected:m.tokenOf(run),run:{...run,cursor:{version:1,phase:'playing',round:0,interaction}}});
 const wire=m.encodeState(entry.local.state);
 assert.deepEqual(m.decodeState(wire).run.cursor.interaction,interaction);
 assert.deepEqual(m.replay(base,entry.actions,getRules).local,entry.local);
 assert.equal(entry.local.state.run.eventIndex,0);assert.deepEqual(entry.local.state.run.pendingRewards??[],[]);
 const old={foundIndexes:[0],missCount:0};
 assert.deepEqual(m.decodeState({...wire,run:{...wire.run,cursor:{...wire.run.cursor,interaction:old}}}).run.cursor.interaction,old);
 console.log('PASS real schoolyard found/miss/hidden/exploration save/journal and older keys unchanged; no event/reward advancement.');
 // Real first Malsfeld/Numeria/Lexoria mission IDs, event sequence and first
 // authored draw; exercise the same locally atomic writes as EpisodeRun.
 const cursor=(interaction)=>({version:1,phase:'playing',round:0,...(interaction?{interaction}:{})});
 const first=[
 {name:'Malsfeld',release:'5e36bbac6ad1dd60899374d67cd6912c',episode:'b8617b73dff6dbfcfd220efb6f340468',types:['image_search','reward'],card:'malsfeld_schule',events:[{checkpoint:{foundIndexes:[0,1,2,3],missCount:0,exploredTargets:[0,1,2,3],hiddenTargets:[0,1,2,3],motionCompletedTargets:[],searchSceneState:JSON.stringify({clock_ms:3720,calm:false,caught:{0:{x:9.2,y:71.9},1:{x:33.5,y:61.1},2:{x:92,y:69.3},3:{x:34,y:85.5}}})},outcome:{kind:'scored',correctFirstTry:true,retries:0}},{outcome:{kind:'story',cardId:'malsfeld_schule'}}]},
 {name:'Numeria',release:'1fdb0fe9649cf354f88e9d3f3c9eef94',episode:'e59e903763b82980838bd150e469de30',types:['dialog','quantity_board','multiple_choice','multiple_choice'],events:[{checkpoint:{lineIndex:0},outcome:{kind:'story'}},{checkpoint:{mathValues:[1],mathUndo:[[0]],mathFirst:[1],mathMistakes:0,mathSolved:true,mathFlashSeen:true,mathPartitions:[],learningAttempts:[{item:0,given:'1',expected:'1',correct:true,help:'none',mode:'heard',audioFailed:false,occurredAt:'2027-01-02T10:00:00.000Z',durationMs:1000}],learningHelp:'none',learningHearing:{mode:'heard',audioFailed:false}},outcome:{kind:'scored',correctFirstTry:true,retries:0,answer:[1]},variant:['29ede31dda596d3bacf5ed8aa04247b2','zaehl_1']},{checkpoint:{firstPick:0,pickedIndexes:[0],firstMultiPick:[],multiAttempts:0,multiSolved:false},outcome:{kind:'scored',correctFirstTry:true,retries:0,answer:0},variant:['4feb00bf3852a07df86bb88f91fbc526','zahl_0']} ]},
 {name:'Lexoria',release:'976399535e4c0bf7912295f873d3a6aa',episode:'518a7f2610ce2af4393f642ee7ba3440',types:['dialog','multiple_choice','multiple_choice'],events:[{checkpoint:{lineIndex:0},outcome:{kind:'story'}},{checkpoint:{firstPick:2,pickedIndexes:[2],firstMultiPick:[],multiAttempts:0,multiSolved:false},outcome:{kind:'scored',correctFirstTry:true,retries:0,answer:2},variant:['8c80e61e5fac3116244df927574217e4','haus_maus_tisch']},{checkpoint:{firstPick:2,pickedIndexes:[2],firstMultiPick:[],multiAttempts:0,multiSolved:false},outcome:{kind:'scored',correctFirstTry:true,retries:0,answer:2}}]}
 ];
 for(const c of first){
   const mission={eventCount:c.types.length,eventTypes:c.types,objectives:[{type:'completed'}],...(c.card?{awards:{1:c.card}}:{})};
   const r={buildings:{},missions:{[c.episode]:mission},...(c.card?{cards:new Set([c.card])}:{})};const get=id=>id===c.release?r:null;
   const base={state:{...m.EMPTY_SAVEGAME_STATE,worldProgress:{...m.EMPTY_SAVEGAME_STATE.worldProgress,releaseId:c.release}},episodeId:null,nodeId:null,revision:0,updatedAt:''};
   let j={format:1,account:1,profile:2,world:c.name,base,actions:[],local:{state:base.state,episodeId:null,nodeId:null},packet:null,conflicts:[],touchedAt:''};
   const go=(...inputs)=>{let out;try{out=m.append(j,inputs,get,1000)}catch(e){throw Error(c.name+' event '+(j.local.state.run?.eventIndex??'start')+' local append: '+e.message)}assert(out.result.ok,JSON.stringify(out.result));j=out.entry;const wire=m.encodeState(j.local.state);assert.deepEqual(m.decodeState(wire).run,j.local.state.run);};
   go({type:'run_started',profileId:'2',episodeId:c.episode,releaseId:c.release,eventCount:c.types.length,resume:false,expected:null,runId:'probe-'+c.name,attempt:1});
   for(const e of c.events){
     let run=j.local.state.run;if(e.checkpoint){go({type:'run_saved',expected:m.tokenOf(run),run:{...run,cursor:cursor(e.checkpoint)}});run=j.local.state.run;}
     const next={...m.recordOutcome(run,{...e.outcome,round:0}),cursor:cursor()};const save={type:'run_saved',expected:m.tokenOf(run),run:next};
     go(save,...(e.variant?[{type:'variant_used',eventId:e.variant[0],poolItemId:e.variant[1]}]:[]));
   }
   assert.equal(j.local.state.run.eventIndex,c.events.length);assert.equal(j.local.state.run.results.length,c.events.length);assert.deepEqual(m.replay(base,j.actions,get).local,j.local);console.log('PASS actual '+c.name+' start/checkpoint/first task/next step local append, replay and codec');
 }
 // Prior versions used matchedPairs; neither integer array is a scene checkpoint.
 for(const field of ['pickedIndexes','matchedPairs'])for(const values of [[],[0],[0,2]]){
   const fixture={...wire,run:{...wire.run,cursor:{...wire.run.cursor,interaction:{[field]:values}}}};
   assert.deepEqual(m.decodeState(fixture).run.cursor.interaction,{[field]:values});
 }
 assert.throws(()=>m.decodeState({...wire,run:{...wire.run,cursor:{...wire.run.cursor,interaction:{pickedIndexes:'invalid'}}}}));
 assert.throws(()=>m.decodeState({...wire,run:{...wire.run,cursor:{...wire.run.cursor,interaction:{searchSceneState:[0]}}}}));
 // Families intentionally share structural decoders, not a neighbouring event's
 // semantics. Cover each numeric-array member (the original regression was a
 // switch fall-through), representative other typed fields, and legacy shape.
 const decodeInteraction=(interaction)=>m.decodeState({...wire,run:{...wire.run,cursor:{...wire.run.cursor,interaction}}}).run.cursor.interaction;
 for(const field of ['matchedPairs','pickedIndexes','foundIndexes','exploredTargets','hiddenTargets','motionCompletedTargets','matched','seen']){
   assert.deepEqual(decodeInteraction({[field]:[]}),{[field]:[]});assert.deepEqual(decodeInteraction({[field]:[0,2]}),{[field]:[0,2]});
   for(const invalid of ['0',{},[-1],[1.5],['2']])assert.throws(()=>decodeInteraction({[field]:invalid}),field);
 }
 const typed={lineIndex:0,retries:1,missCount:2,spellAttempts:0,multiAttempts:1,firstPick:null,selectedImage:2,selectedWord:null,firstTryCorrect:null,multiSolved:false,magicCast:true,mathSolved:true,value:'1',firstAnswer:'0',placements:{slot1:'piece1'},magic:['spell1'],answers:['answer1'],mathValues:[-1,2],mathFirst:[0,1],mathUndo:[[0,1]],mathPartitions:[[1,2]],learningHelp:'orientation',learningHearing:{mode:'heard',audioFailed:false},semanticChain:{path:['letter_a'],found:[],attempts:0,done:false}};
 assert.deepEqual(decodeInteraction(typed),typed);assert.throws(()=>decodeInteraction({firstPick:'0'}));assert.throws(()=>decodeInteraction({multiSolved:1}));assert.throws(()=>decodeInteraction({placements:[]}));
 const scene={clock_ms:0,calm:false,caught:{}};assert.deepEqual(decodeInteraction({searchSceneState:scene}),{searchSceneState:JSON.stringify(scene)});assert.deepEqual(decodeInteraction({searchSceneState:JSON.stringify(scene)}),{searchSceneState:JSON.stringify(scene)});
 for(const bad of [{},{clock_ms:-1,calm:false,caught:{}},{clock_ms:0,calm:false,caught:[]},'not JSON'])assert.throws(()=>decodeInteraction({searchSceneState:bad}));
 console.log('PASS numeric arrays, scalar/nullable counters, booleans, text, ID maps/arrays, math vectors, typed learning and semantic objects, nested Wimmel JSON/legacy shape and malformed rejection.');

})().catch(err=>{console.error(err);process.exitCode=1;});
