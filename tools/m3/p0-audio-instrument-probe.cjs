// Deterministic production handlers, exact released eight-key geometry and
// released shutter rule. DOM/audio doubles: no device or live gameplay claim.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const esbuild=require('../../frontend/node_modules/esbuild');
const root=path.resolve(__dirname,'../../frontend/src/app');
const modules={
 core:`export const Component=()=>t=>t,Directive=()=>t=>t,Service=()=>t=>t,ElementRef=Symbol('element'),DestroyRef=Symbol('destroy'),ChangeDetectionStrategy={OnPush:0};export const inject=t=>globalThis.qstInject.get(t);export const signal=v=>{const f=()=>v;f.set=n=>v=n;f.update=g=>v=g(v);f.asReadonly=()=>f;return f};export const input=Object.assign(v=>signal(v),{required:()=>signal(undefined)}),computed=f=>f,linkedSignal=f=>signal(f()),output=()=>{const a=[];return{emit:v=>a.forEach(f=>f(v)),subscribe:f=>a.push(f)}};export const effect=f=>globalThis.effects.push(f);export const untracked=f=>f();export const afterNextRender=()=>{};`,
 common:'export const DOCUMENT=Symbol("document");',content:'export const ContentService=Symbol("content");',sound:'export const GameSound=Symbol("sound");',audio:'export const AudioOutputService=Symbol("audio");',state:'export const GameStateService=Symbol("state");',archive:'export const MusicArchiveService=Symbol("archive");',music:'export const MusicService=Symbol("music");',narration:'export const NarrationService=Symbol("narration");',task:'export const TaskCard=Symbol("task");',run:'export const EpisodeRun=Symbol("run");',pause:'export const StagePause=Symbol("pause");',controls:'export const learningControls=()=>{};',haptic:'export const learningHaptic=()=>()=>{};',question:'export const questionAudioUrlOf=()=>undefined;',image:'export const ImageSlot=Symbol("image");',read:'export const ReadAloudButton=Symbol("read");'
};
(async()=>{
const r=await esbuild.build({stdin:{contents:`export * from './features/events/light-sequence/light-sequence';export * from './features/events/light-sequence/light-sequence.types';export * from './features/events/interaction-scene/interaction-rules';export * from './ui/pick-place/pick-place';export * from './ui/pick-place/pick-source';export * from './ui/pick-place/pick-target';export * from './features/events/attention/attention';export * from './features/events/word-match/word-match';export * from './ui/solved-transition/solved-transition';export {DestroyRef,signal} from '@angular/core';export {DOCUMENT} from '@angular/common';export {ContentService} from './services/content.service';export {GameSound} from './services/game-sound.service';export {AudioOutputService} from './services/audio-output.service';export {GameStateService} from './services/game-state.service';export {MusicArchiveService} from './services/music-archive.service';export {MusicService} from './services/music.service';export {NarrationService} from './services/narration.service';export {EpisodeRun} from './features/episode/episode-run';export {StagePause} from './features/episode/stage-pause';`,resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false,plugins:[{name:'stubs',setup(b){b.onResolve({filter:/^@angular\/(core|common)$/},a=>({path:a.path.endsWith('core')?'core':'common',namespace:'mock'}));for(const [file,key] of Object.entries({'content.service':'content','game-sound.service':'sound','audio-output.service':'audio','game-state.service':'state','music-archive.service':'archive','music.service':'music','narration.service':'narration','task-card':'task','episode-run':'run','stage-pause':'pause','learning-controls':'controls','learning-haptic':'haptic','question-audio':'question','image-slot':'image','read-aloud-button':'read'}))b.onResolve({filter:new RegExp('(^|/)'+file.replace('.','\\.')+'$')},()=>({path:key,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:modules[a.path],loader:'js'}));}}]});
const exp={exports:{}};new Function('module','exports',r.outputFiles[0].text)(exp,exp.exports);const m=exp.exports;
const geometry=[[7.2591145833,11.1979166667],[19.3684895833,11.71875],[31.640625,11.3932291667],[43.3268229167,10.8072916667],[55.3385416667,11.2630208333],[67.3177083333,11.3932291667],[79.3294270833,11.4583333333],[91.89453125,12.3697916667]];
// Released Heimat mission 3450a983d24a4c9752632c55031c23a0, release 2f6ded1cde4138c49952fbb0adc7ce54.
const instrumentAsset='0313ba59bf2fd0ea3f1606324cecf755.png';
const config={mode:'free_play',question:'Spiel!',instrument_background:instrumentAsset,sequence:[],signals:geometry.map(([x,size],i)=>({id:['c4','d4','e4','f4','g4','a4','h4','c5'][i],label:'Note '+i,sound_asset_id:'fixture-note-'+i,shape:'square',color:'#f5d69c',x,y:75.1157407407,size,height:26.6203703704,key:'asdfghjk'[i],hit_shape:'rectangle'}))};
assert(m.isLightSequenceConfig(config));
const log=[],outcomes=[],cleanups=[],doc=new EventTarget(),menu=m.signal(false),line=m.signal(null);doc.defaultView={matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
globalThis.effects=[];globalThis.qstInject=new Map([[m.DOCUMENT,doc],[m.DestroyRef,{onDestroy:f=>cleanups.push(f)}],[m.NarrationService,{spokenLine:line,stop(){},textFor:x=>x}],[m.StagePause,{isOpen:menu}],[m.ContentService,{assetUrl:(_c,id)=>id}],[m.GameSound,{playFile(id){log.push(id);return()=>{}},tone(){},stop(){}}],[m.EpisodeRun,{bindFinish:()=>o=>outcomes.push(o),trackInteraction(){}}]]);
const game=new m.LightSequence();game.config.set(config);game.context.set({});const views=game.signals(),stage={getBoundingClientRect:()=>({left:0,top:0,width:400,height:225})};
let captured=false;const owner={parentElement:stage,querySelector:()=>({getBoundingClientRect:()=>({left:0,top:0,width:400,height:225})}),setPointerCapture(){captured=true},hasPointerCapture(){return captured},releasePointerCapture(){captured=false}};
const event=(x,type='pointermove')=>({type,pointerId:1,button:0,currentTarget:owner,clientX:x*4,clientY:75.1157407407*2.25,cancelable:true,preventDefault(){}});
game.pointerPad(event(views[0].x,'pointerdown'),views[0]);game.sweepPad(event(views[7].x));game.endSweep(event(views[7].x,'pointerup'));
assert.deepEqual(log,config.signals.map(v=>v.sound_asset_id));assert.equal(game.noteBursts().length,8);
log.length=0;game.pointerPad(event(views[7].x,'pointerdown'),views[7]);game.sweepPad(event(views[0].x));game.sweepPad(event(views[0].x));game.endSweep(event(views[0].x,'pointerup'));
assert.deepEqual(log,config.signals.map(v=>v.sound_asset_id).reverse());assert.equal(game.noteBursts().length,16);
game.tapKey({key:'a',preventDefault(){}});assert.equal(log.at(-1),'fixture-note-0');assert.equal(game.noteBursts().length,16);
menu.set(true);for(const f of globalThis.effects)f(()=>{});assert.equal(game.noteBursts().length,0);menu.set(false);
game.finish();assert.deepEqual(outcomes,[{kind:'story'}]);
// Background and sharp scene share the actual asset. The fitted stage is the
// sole hit/sweep coordinate rect, not the cover-scaled blur layer.
assert.equal(game.instrumentUrl(),instrumentAsset);
assert.equal(game.instrumentAspect(),16/9);
game.instrumentLoaded({target:{naturalWidth:1536,naturalHeight:864}},instrumentAsset);
assert.equal(game.instrumentAspect(),16/9);
const fitted=(w,h,aspect)=>{const width=Math.min(w,h*aspect),height=width/aspect;return {left:(w-width)/2,top:(h-height)/2,width,height};};
for (const [width,height] of [[349,520],[382,610],[636,190],[756,830],[1360,620],[1900,780]]) {
 const rect=fitted(width,height,game.instrumentAspect());
 assert(rect.left>=-1e-8 && rect.top>=-1e-8 && rect.left+rect.width<=width+1e-8 && rect.top+rect.height<=height+1e-8);
 const fittedStage={getBoundingClientRect:()=>rect};
 for(const [index,view] of views.entries()){
  const x=rect.left+rect.width*view.x/100,y=rect.top+rect.height*view.y/100;
  const point=game.instrumentPoint(fittedStage,{clientX:x,clientY:y});
  assert(Math.abs(point[0]-view.x)<1e-9 && Math.abs(point[1]-view.y)<1e-9);
  assert(x-rect.width*view.size/200>=rect.left-1e-8 && x+rect.width*view.size/200<=rect.left+rect.width+1e-8);
  assert(y-rect.height*view.height/200>=rect.top-1e-8 && y+rect.height*view.height/200<=rect.top+rect.height+1e-8);
  assert.equal(views[index].id,view.id);
 }
 log.length=0;owner.parentElement=fittedStage;
 const first=views[0],keyRect={left:rect.left+(first.x-first.size/2)*rect.width/100,top:rect.top+(first.y-first.height/2)*rect.height/100,width:first.size*rect.width/100,height:first.height*rect.height/100};
 owner.querySelector=()=>({getBoundingClientRect:()=>keyRect});
 const resizedEvent=(v,type)=>({type,pointerId:1,button:0,currentTarget:owner,clientX:rect.left+rect.width*v.x/100,clientY:rect.top+rect.height*v.y/100,cancelable:true,preventDefault(){}});
 game.pointerPad(resizedEvent(views[0],'pointerdown'),views[0]);game.sweepPad(resizedEvent(views[7],'pointermove'));game.endSweep(resizedEvent(views[7],'pointerup'));
 assert.deepEqual(log,config.signals.map(v=>v.sound_asset_id));
}
game.instrumentLoaded({target:{naturalWidth:1200,naturalHeight:900}},instrumentAsset);
assert.equal(game.instrumentAspect(),4/3);
game.instrumentLoaded({target:{naturalWidth:99,naturalHeight:99}},'old-image');
assert.equal(game.instrumentAspect(),4/3);
game.togglePadBank();assert(!game.scenePads());game.togglePadBank();assert(game.scenePads());
game.instrumentError('old-image');assert(!game.instrumentFailed());
game.instrumentError(instrumentAsset);assert(game.instrumentFailed()&&!game.scenePads());
// Return to the usual pad bank for the following standalone-bell legacy test.
// Exact Rap bell artwork and layout configuration: authored-only physical
// reaction alternates on fast retrigger, sound stays the existing sample.
const bells=['a20c5fe529aa53f8a411043c0036fe6b.png','bebda1b57348cfe2838937ea59f7afad.png','52f1af4ebd5ed37337b58b282899db22.png'].map((image,i)=>({id:'bell'+i,label:'Glocke '+i,image,reaction:'swing',sound_asset_id:'fixture-bell-sample-'+i,x:[23,50,77][i],y:50,size:30,hit_shape:'circle'}));
const bellConfig={mode:'repeat',question:'Höre!',signals:bells,sequence:['bell0','bell1','bell2']};
assert(m.isLightSequenceConfig(bellConfig));assert(!m.isLightSequenceConfig({...bellConfig,signals:[{...bells[0],image:undefined},...bells.slice(1)]}));assert(!m.isLightSequenceConfig({...bellConfig,signals:[{...bells[0],reaction:'bounce'},...bells.slice(1)]}));
game.config.set(bellConfig);const bellViews=game.signals();game.playPad(bellViews[0]);assert.equal(game.swinging().bell0,1);game.playPad(bellViews[0]);assert.equal(game.swinging().bell0,2);game.playPad(bellViews[1]);assert.equal(game.swinging().bell1,1);assert.equal(log.at(-1),'fixture-bell-sample-1');game.halt();assert.deepEqual(game.swinging(),{});assert.deepEqual(game.pressed(),[]);
// Reproduce actual Chromium synthetic click semantics recorded before reset.
// Actual studio component, synthetic registered 13-key geometry only (no final art).
const white=Array.from({length:8},(_,i)=>({id:'w'+i,label:'W'+i,x:6.25+i*12.5,y:65,size:12.4,height:50,key:'asdfghjk'[i],hit_shape:'rectangle'}));
const black=[0,1,3,4,5].map((g,i)=>({id:'b'+i,label:'B'+i,x:(g+1)*12.5,y:44,size:7,height:28,key:'wetyu'[i],hit_shape:'rectangle'}));
const keys=[...white,...black],studio={black_keys:black.map(v=>v.id),banks:['piano','guitar','synth','drums'].map(id=>({id,samples:keys.map(k=>({signal_id:k.id,sound_asset_id:id+'_'+k.id+'.mp3'}))})),beats:['pop','edm','lofi','hiphop'].map(id=>({id,bpm:100,lanes:[{sound_asset_id:'hit.mp3',hits:[0,4,8,12]}]})),scratch:{sprite:'platter.png',sound_asset_id:'scratch.mp3'}};
const studioCfg={mode:'free_play',question:'Test',instrument_background:'instrument.png',sequence:[],signals:keys,music_studio:studio};
const notes=[],noteOff=[],studioOutcomes=[],musicEffectStart=globalThis.effects.length;
let sessionClosed=false;
const fakeSession={get active(){return !sessionClosed;},setVolume(){},setTempo(){},prepare(){},note(url){notes.push(url);return cancel=>noteOff.push([url,cancel]);},stopBeat(){},stopScratch(){},stop(){sessionClosed=true;},startBeat:()=>Promise.resolve(true),scratch(){}};
globalThis.qstInject.set(m.AudioOutputService,{running:()=>({})});
globalThis.qstInject.set(m.NarrationService,{spokenLine:line,stop(){},textFor:x=>x,soundOn:()=>true});
globalThis.qstInject.set(m.GameSound,{musicSession:()=>fakeSession,stop(){},playFile(){throw Error('studio must use shared music session');},tone(){throw Error('no synth fallback');}});
globalThis.qstInject.set(m.EpisodeRun,{bindFinish:()=>o=>studioOutcomes.push(o),trackInteraction(){}});
const studioGame=new m.LightSequence();studioGame.config.set(studioCfg);studioGame.context.set({});const studioViews=studioGame.signals();
const captures=new Set(),stage2={getBoundingClientRect:()=>({left:0,top:0,width:400,height:200})};
const own=v=>({parentElement:stage2,querySelector:()=>({getBoundingClientRect:()=>({left:(v.x-v.size/2)*4,top:(v.y-v.height/2)*2,width:v.size*4,height:v.height*2})}),setPointerCapture:id=>captures.add(id),hasPointerCapture:id=>captures.has(id),releasePointerCapture:id=>captures.delete(id)});
const e=(v,pointerId,type='pointerdown',x=v.x,y=v.y)=>({pointerId,type,button:0,currentTarget:own(v),clientX:x*4,clientY:y*2,cancelable:true,preventDefault(){}});
studioGame.pointerPad(e(studioViews[0],11),studioViews[0]);studioGame.pointerPad(e(studioViews[8],12),studioViews[8]);
assert.deepEqual(notes,['piano_w0.mp3','piano_b0.mp3']);assert.deepEqual(studioGame.heldStudioKeys().sort(),['b0','w0']);
studioGame.endSweep(e(studioViews[0],11,'pointerup'));assert.deepEqual(studioGame.heldStudioKeys(),['b0']);assert.deepEqual(noteOff.at(-1),['piano_w0.mp3',false]);
studioGame.endSweep(e(studioViews[8],12,'pointercancel'));assert.deepEqual(studioGame.heldStudioKeys(),[]);assert.deepEqual(noteOff.at(-1),['piano_b0.mp3',true]);
studioGame.keyboardPad({detail:1},studioViews[0]);assert.equal(notes.length,2);
studioGame.tapKey({key:'s',preventDefault(){}});assert.equal(notes.at(-1),'piano_w1.mp3');studioGame.releaseKey({key:'s'});assert.deepEqual(noteOff.at(-1),['piano_w1.mp3',false]);
studioGame.selectBank('guitar');studioGame.pointerPad(e(studioViews[2],13),studioViews[2]);assert.equal(notes.at(-1),'guitar_w2.mp3');
studioGame.releaseStudioInput();assert.deepEqual(studioGame.heldStudioKeys(),[]);assert.deepEqual(noteOff.at(-1),['guitar_w2.mp3',true]);
studioGame.togglePadBank();assert(studioGame.padBank()&&!studioGame.scenePads());assert.equal(studioGame.signals().length,13);
for(const [i,v] of studioGame.signals().entries()){const event=e(v,20+i);studioGame.pointerPad(event,v);studioGame.endSweep(e(v,20+i,'pointerup'));}
assert.deepEqual(notes.slice(-13),keys.map(v=>'guitar_'+v.id+'.mp3'));
studioGame.togglePadBank();assert(studioGame.scenePads());
studioGame.finish();assert.deepEqual(studioOutcomes,[{kind:'story'}]);assert(sessionClosed);
globalThis.effects.splice(musicEffectStart);
console.log('PASS actual studio component independent two pointers, own release/cancel, keyboard note-off, no click duplicate, 4-bank sample selection and unscored finish.');
// Authored on-art mode is a separate, permanent surface. A failed raster
// cannot expose either the old keyboard/pad switch or phantom musical input.
const artConfig=JSON.parse(fs.readFileSync(path.join(__dirname,'music-studio-art-fixture.json')));
const archiveLog=[],artNotes=[],sessions=[],capturedBlob=new Blob(['mixer render'],{type:'audio/webm;codecs=opus'});
let latestAudio;
doc.createElement=(tag)=>{assert.equal(tag,'audio');return latestAudio={src:'',onended:null,onerror:null,play(){archiveLog.push('audio-play');return Promise.resolve()},pause(){archiveLog.push('audio-pause')},removeAttribute(){}};};
globalThis.qstInject.set(m.GameStateService,{activeProfileId:()=>7,playerKey:()=>7});
globalThis.qstInject.set(m.MusicService,{suspendForPlayback(){archiveLog.push('background-stop');return ()=>archiveLog.push('background-release');}});
globalThis.qstInject.set(m.MusicArchiveService,{save:async(profile,payload)=>{archiveLog.push(['save',profile,payload]);return {id:'saved'};}});
globalThis.qstInject.set(m.GameSound,{musicSession:()=>{
  let closed=false,cb=null,recording=false;
  const x={get active(){return !closed;},get recording(){return recording;},setVolume(){},setTempo(){},prepare(){},
    note(url){artNotes.push(url);return ()=>{};},stopBeat(){archiveLog.push('beat-stop');},stopScratch(){archiveLog.push('scratch-stop');},
    startBeat:async()=>{archiveLog.push('beat-start');return true;},scratch(){archiveLog.push('scratch');},
    recordingAvailable:()=>true,startRecording(fn){cb=fn;recording=true;archiveLog.push('capture-start');return true;},
    finishRecording:async()=>{recording=false;archiveLog.push('capture-finish');cb?.(capturedBlob);return capturedBlob;},
    cancelRecording(){if(recording){recording=false;archiveLog.push('capture-cancel');cb?.(null);}},
    stop(){closed=true;archiveLog.push('session-stop');}};
  sessions.push(x);return x;},stop(){},playFile(){throw Error('art studio uses mixer');},tone(){throw Error('no synth fallback');}});
const artGame=new m.LightSequence();artGame.config.set(artConfig);artGame.context.set({world_id:'world',release_id:'release'});const av=artGame.signals();
assert(artGame.artInputBlocked()&&artGame.scenePads()&&!artGame.padBank());
artGame.togglePadBank();assert(artGame.scenePads()&&!artGame.padBank());
artGame.pointerPad(e(av[0],51),av[0]);assert.equal(artNotes.length,0);
artGame.instrumentLoaded({target:{naturalWidth:1536,naturalHeight:1024}},artConfig.instrument_background);
assert(!artGame.artInputBlocked()&&artGame.scenePads());
artGame.togglePadBank();assert(!artGame.padBank());
artGame.pointerPad(e(av[0],52),av[0]);artGame.pointerPad(e(av[8],53),av[8]);
assert.equal(artNotes.length,2);assert.equal(artGame.heldStudioKeys().length,2);
artGame.endSweep(e(av[0],52,'pointerup'));artGame.endSweep(e(av[8],53,'pointercancel'));assert.equal(artGame.heldStudioKeys().length,0);
artGame.instrumentError(artConfig.instrument_background);assert(artGame.instrumentFailed()&&artGame.artInputBlocked()&&artGame.scenePads()&&!artGame.padBank());
artGame.pointerPad(e(av[1],54),av[1]);artGame.tapKey({key:av[1].key,preventDefault(){}});assert.equal(artNotes.length,2);
artGame.retryInstrument();assert(!artGame.instrumentFailed()&&artGame.artInputBlocked());artGame.instrumentLoaded({target:{naturalWidth:1536,naturalHeight:1024}},artConfig.instrument_background);assert(!artGame.artInputBlocked());
artGame.startArchiveRecording();assert(artGame.archiveRecording());artGame.selectArtBeat('pop');
artGame.pointerPad(e(av[1],55),av[1]);artGame.endSweep(e(av[1],55,'pointerup'));await Promise.resolve();
artGame.finishArchiveRecording();await Promise.resolve();assert(artGame.archiveBlob()===capturedBlob&&!artGame.archiveRecording());
artGame.playArchiveRecording();await Promise.resolve();assert(artGame.archivePlaying()&&artGame.musicInputBlocked());assert.equal(archiveLog.at(-1),'audio-play');assert(archiveLog.includes('session-stop'));assert.equal(archiveLog.at(-2),'background-stop');
const before=artNotes.length,logBefore=archiveLog.length,sessionCount=sessions.length;
artGame.pointerPad(e(av[0],56),av[0]);artGame.tapKey({key:av[0].key,preventDefault(){}});artGame.selectArtBeat('pop');artGame.scratchKey({key:'ArrowRight',preventDefault(){},stopPropagation(){}});artGame.startArchiveRecording();
assert.equal(artNotes.length,before);assert.equal(archiveLog.length,logBefore);assert.equal(sessions.length,sessionCount);
latestAudio.onended();assert.equal(archiveLog.at(-1),'background-release');assert(!artGame.archivePlaying()&&!artGame.musicInputBlocked()&&!artGame.studioPlaying());assert.equal(sessions.length,sessionCount);
artGame.pointerPad(e(av[0],57),av[0]);artGame.endSweep(e(av[0],57,'pointerup'));
assert.equal(artNotes.length,before+1);assert.equal(sessions.length,sessionCount+1);assert(!artGame.studioPlaying());
await artGame.saveArchiveRecording();assert(artGame.archiveSaved());const save=archiveLog.find(v=>Array.isArray(v)&&v[0]==='save');assert.equal(save[1],7);assert.equal(save[2].worldId,'world');assert.equal(save[2].releaseId,'release');assert.equal(save[2].blob,capturedBlob);
assert(artGame.archiveBlob()===capturedBlob);await artGame.saveArchiveRecording();assert.equal(archiveLog.filter(v=>Array.isArray(v)&&v[0]==='save').length,1);
artGame.startArchiveRecording();assert(artGame.archiveRecording());artGame.halt();assert(!artGame.archiveRecording()&&archiveLog.includes('capture-cancel'));
console.log('PASS art-only runtime no pad toggle or phantom raster input, two independent pointer notes, recovery, full-mix save, exclusive playback blocks note/beat/scratch/capture, no auto beat restart, resume deliberate note, capture cancel.');

const click={detail:1,isPrimary:false,pointerType:'touch'};
const pp=new m.PickPlace(),source=Object.create(m.PickSource.prototype),target=Object.create(m.PickTarget.prototype);
Object.assign(source,{pickPlace:pp,itemId:()=>'fruit',suppressNextClick:false});Object.assign(target,{pickPlace:pp,targetId:()=>'basket'});
const placed=[];pp.registerTarget('basket',{place:id=>placed.push(id)});source.onClick(click);target.onClick();assert.deepEqual(placed,['fruit']);
pp.beginPointer(99,'fruit');source.onClick(click);assert.equal(pp.selectedItemId(),null);pp.endPointer(99,'fruit');source.suppressNextClick=true;source.onClick(click);assert.equal(pp.selectedItemId(),null);
const accepted=[],attention=Object.create(m.Attention.prototype),word=Object.create(m.WordMatch.prototype);
Object.assign(attention,{suppressTap:false,targetPointer:null,tap:()=>accepted.push('attention')});attention.targetClick(click,{id:'target'});attention.suppressTap=true;attention.targetClick(click,{id:'ignored'});
Object.assign(word,{pointer:null,suppressClick:false,isLocked:()=>false,selectedImage:m.signal(null),selectedWord:m.signal(null),clearWrongAttempt(){},resolveAttempt:(image,text)=>accepted.push('word:'+image+':'+text)});word.pickImage(1);word.pickWord(click,1);word.suppressClick=true;word.pickWord(click,2);
assert.deepEqual(accepted,['attention','word:1:1']);
// Real released shutter action, with asset identifiers remapped to fixture.
const cfg={mode:'process',scored:true,start_scene:'szene',scenes:[{id:'szene',label:'Fenster schließen',background:'fixture-start.webp',layers:[]},{id:'geschlossen',label:'Fenster geschlossen',background:'fixture-end.webp',layers:[]}],tools:[{id:'hand',label:'Hand'}],variables:[],actions:[{id:'aktion',scene:'szene',label:'Fenster schließen',prompt:'Tippe auf den Fensterladen.',tool:'hand',zone:{x:.015,y:.03,width:.97,height:.94},gesture:'tap',effect:'sparkle',success:'Geschafft!',next_scene:'geschlossen'}],help:'on_request',allow_skip:false};
const state=m.addProgress(cfg,m.initialState(cfg),cfg.actions[0]);assert(m.solved(cfg,state));assert.equal(state.scene,'geschlossen');
const transition=new m.SolvedTransition();let finished=0;transition.completed.subscribe(()=>finished++);transition.solved.set(true);line.set({text:'Geschafft!'});
let cleanup=()=>{};const update=()=>{cleanup();globalThis.effects.at(-1)(f=>cleanup=f)};
update();await new Promise(r=>setTimeout(r,950));assert.equal(finished,0);
line.set(null);menu.set(true);update();await new Promise(r=>setTimeout(r,900));assert.equal(finished,0);
menu.set(false);update();await new Promise(r=>setTimeout(r,900));assert.equal(finished,1);update();assert.equal(finished,1);
cleanups.forEach(f=>f());
const sass=require('../../frontend/node_modules/sass');const css=sass.compile(path.join(root,'ui/main-button/main-button.scss')).css;
const instrumentCss=sass.compile(path.join(root,'features/events/light-sequence/light-sequence-instrument.scss')).css;
const stageCss=sass.compile(path.join(root,'features/events/light-sequence/light-sequence.scss')).css;
assert(instrumentCss.includes('aspect-ratio: var(--instrument-aspect, 1.777778)'));
assert(instrumentCss.includes('object-fit: contain'));
assert(stageCss.includes('object-fit: cover')&&stageCss.includes('pointer-events: none')&&stageCss.includes('filter: blur('));
const template=fs.readFileSync(path.join(root,'features/events/light-sequence/light-sequence.html'),'utf8');
assert(template.includes('class="instrument-backdrop"')&&template.includes('class="instrument-image" [src]="url"'));
// Shared actions: compile actual SCSS, then verify the explicit responsive
// size contract for small portrait, short landscape, tablet and desktop.
const menuCss=sass.compile(path.join(root,'ui/game-menu/game-menu.scss')).css;
const dialogCss=sass.compile(path.join(root,'features/events/dialog/dialog.scss')).css;
assert(css.includes('justify-content: var(--main-button-justify, center)') && css.includes('text-align: center'));
assert(css.includes('min-block-size: max(68px, var(--size-frame-way))'));
assert(css.includes('max(20px, 0.85em)')||css.includes('max(20px, .85em)'));
assert(menuCss.includes('inline-size: min(100%, 28rem, 86vw)')&&menuCss.includes('justify-self: center'));
assert(dialogCss.includes('min-inline-size: max(56px, 8rem)')&&dialogCss.includes('justify-content: center')&&dialogCss.includes('min-block-size: 56px')&&dialogCss.includes('--look-ui-button-fallback'));
const dialogTemplate=fs.readFileSync(path.join(root,'features/events/dialog/dialog.html'),'utf8');
assert(dialogTemplate.includes('(click)="next()"')&&dialogTemplate.includes('(click)="skip()"')&&dialogTemplate.includes('Weiter')&&dialogTemplate.includes('Überspringen'));
for(const [width,height,available] of [[320,560,288],[390,844,358],[740,320,330],[768,1024,728],[1920,1080,800]]){
  const fontSize=Math.max(16,Math.min(21.6,Math.min(width,height)*.03));
  const iconSize=fontSize*1.35;
  assert((56-iconSize)/2>=11&&available>=128+56+8); // labelled story controls, wrapping when necessary
  const menuWidth=Math.min(available,448,width*.86);
  assert(menuWidth<=available&&menuWidth<=448&&menuWidth>=224);
  assert((menuWidth-48)-28>=140); // two 24px pads, 28px icon, ample label area
}
assert(css.includes('max(17px, 0.7em)')||css.includes('max(17px, .7em)'));assert(css.includes('max(52px, var(--size-frame-side))'));
assert(fs.readFileSync(path.join(root,'features/events/light-sequence/light-sequence.scss'),'utf8').includes('pointer-events:none'));
console.log('PASS actual released instrument full-rect responsive placement, sweep/reverse/re-entry note bounds, aspect/stale source/fallback, free play story outcome, prior touch click semantics and drag suppression, shutter completion, voice/pause-gated transition, Sass spacing.');
})().catch(err=>{console.error(err);process.exitCode=1;});
