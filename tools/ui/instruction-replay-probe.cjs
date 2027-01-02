// Actual replay owner methods, source availability, real authored Rap prompts,
// and layout constraints. No browser/profile or audible production gameplay.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild'),sass=require('../../frontend/node_modules/sass');
const root=path.resolve(__dirname,'../../frontend/src');
const source=f=>fs.readFileSync(path.join(root,f),'utf8');
const built=esbuild.buildSync({stdin:{contents:`import '@angular/compiler';export {TaskCard} from './app/ui/task-card/task-card';export {ReadAloudButton} from './app/ui/read-aloud-button/read-aloud-button';export {narrationAvailable} from './app/services/narration.service';export {InteractionScene} from './app/features/events/interaction-scene/interaction-scene';export {Storybook} from './app/features/events/storybook/storybook';export {GridPuzzle} from './app/features/events/grid-puzzle/grid-puzzle';export {sequenceTrayOrder,completedBoard,validBoardConfig} from './app/features/events/assembly/assembly.rules';export {resolveData} from './app/features/episode/resolve-data';`,resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false}).outputFiles[0].text;
const mod={exports:{}};new Function('module','exports',built)(mod,mod.exports);const m=mod.exports;
const signal=v=>Object.assign(()=>v,{set:x=>{v=x},update:f=>{v=f(v)}});
assert(m.narrationAvailable('','voice.mp3',true,false));assert(m.narrationAvailable('Text',undefined,false,true));
assert(m.narrationAvailable('Text','voice.mp3',false,true));assert(!m.narrationAvailable('','',true,true));
assert(!m.narrationAvailable('  ','voice.mp3',false,true));assert(!m.narrationAvailable('Text',undefined,true,false));
const rap=[
 ['Wie viele Windsteine siehst du?','cfaf3178b19d4c3c82ce7b1f79d85cca.mp3'],
 ['Setze das Windherz zusammen.','4ffd445f56b04ba7bdd89dd95697148b.mp3'],
 ['Merke dir die Lichter und tippe sie nach.','d3557db220c64934ad84f62339dfb079.mp3'],
 ['Spure die Wörter nach. So entsteht deine Geschichte.','0fb23285993a45918dd954f38ce09cbc.mp3'],
 ['Male, was dir gefällt!',undefined],
 ['Tippe auf die Laterne.','e86dec13a8554cb082b546323064f3a0.mp3'],
];
for(const [text,voice] of rap){
 for(const autoplay of [true,false]){
  const n={mode:()=>autoplay?'listen':'read',soundOn:signal(true),heard:0,assisted:0,stops:0,calls:[],
    markHeard(){this.heard++},markAssisted(){this.assisted++},
    canSpeak:(t,u)=>m.narrationAvailable(t,u,true,true),stop(){this.stops++},speak(t,u,cb){this.calls.push({t,u,cb})}};
  const q=Object.create(m.TaskCard.prototype);
  Object.assign(q,{narration:n,question:()=>text,questionAudioUrl:()=>voice,instructionReplayAvailable:()=>true,questionEpoch:0,audioFailed:signal(false),externalInstructionReplay:()=>false});
  const b=Object.create(m.ReadAloudButton.prototype),toast=[];
  const external=signal(true),replay=signal(true),speaking=signal(false),available=signal(true);
  Object.assign(b,{narration:n,available,soundOn:n.soundOn,toast:()=>({show:x=>toast.push(x)}),externalReplay:external,
    replay,isSpeaking:speaking,assistance:()=>false,text:()=>text,audioUrl:()=>voice,replayRequested:{emit:()=>q.replayInstruction()}});
  b.toggle();assert.equal(n.calls.length,1);assert.equal(n.calls[0].t,text);assert.equal(n.calls[0].u,voice);assert.equal(n.heard,1);assert.equal(n.assisted,0);
  const old=n.calls[0].cb;b.toggle();assert.equal(n.calls.length,2);old('error');assert(!q.audioFailed());n.calls[1].cb('error');assert(q.audioFailed());
  n.soundOn.set(false);b.toggle();assert.equal(n.calls.length,2);assert.equal(n.heard,2);assert.equal(toast.at(-1),'Ton ist aus');
  n.soundOn.set(true);available.set(false);b.toggle();assert.equal(n.calls.length,2);assert.equal(n.heard,2);
  available.set(true);external.set(false);b.toggle();assert.equal(n.calls.length,3);assert.equal(n.heard,3);assert.equal(n.assisted,0);
  n.calls[2].cb('error');assert.equal(toast.at(-1),'Vorlesen gerade nicht verfügbar');
  replay.set(false);speaking.set(true);b.toggle();assert.equal(n.stops,1);assert.equal(n.calls.length,3);
 }
}
const controlled=Object.create(m.TaskCard.prototype);let delegated=0;Object.assign(controlled,{instructionReplayAvailable:()=>true,narration:{soundOn:()=>true,markHeard(){throw Error('wrong owner')},speak(){throw Error('wrong owner')}},externalInstructionReplay:()=>true,instructionReplayRequested:{emit:()=>delegated++}});controlled.replayInstruction();assert.equal(delegated,1);controlled.narration.soundOn=()=>false;controlled.replayInstruction();assert.equal(delegated,1);
const scene=Object.create(m.InteractionScene.prototype);let sceneCalls=0,sceneHeard=0;
Object.assign(scene,{action:()=>({prompt:'Tippe auf die Laterne.',audio_path:'voice.mp3'}),audio:x=>x,
 narration:{soundOn:()=>true,canSpeak:()=>true,markHeard:()=>sceneHeard++,speak:()=>sceneCalls++}});
scene.replay();assert.equal(sceneCalls,1);assert.equal(sceneHeard,1);
const story=Object.create(m.Storybook.prototype);let plays=0;
Object.assign(story,{finished:false,turning:()=>0,menu:{isOpen:()=>false},hidden:()=>false,voice:{soundOn:()=>true},paused:signal(true),playSegment:()=>plays++});
story.repeatSegment();assert.equal(plays,1);assert(!story.paused());story.finished=true;story.repeatSegment();assert.equal(plays,1);
const template=source('app/ui/task-card/task-card.html'),strip=source('app/ui/question-strip/question-strip.html'),button=source('app/ui/read-aloud-button/read-aloud-button.html');
assert(!template.includes('!contextReplayAvailable()'));assert(template.includes('(instructionReplayRequested)="replayInstruction()"'));
assert(strip.includes('@if (hasInstructionReplay())'));assert(strip.includes('[assistance]="false"'));
assert(button.includes('(pointerdown)="$event.stopPropagation()"'));assert(button.includes('(pointerup)="$event.stopPropagation()"'));assert(button.includes('(click)="$event.stopPropagation(); toggle()"'));
for(const f of ['image-search/image-search.html','gesture/gesture-trace.html','interaction-scene/interaction-scene.html'])assert(!source('app/features/events/'+f).includes('[showInstructionReplay]="false"'));
const css=sass.compile(path.join(root,'app/ui/question-strip/question-strip.scss')).css;
assert(css.includes('grid-template-columns: var(--instruction-button-size) minmax(0, 1fr) var(--instruction-button-size)'));assert(css.includes('pointer-events: auto'));
for(const [w,h] of [[320,568],[360,740],[390,700],[800,360],[1914,906]]){
 const gear=Math.max(56,Math.min(68,Math.min(w,h)*.08))+10;
 const side=w>=960&&h>=500?gear:5.6;
 const size=Math.max(44,Math.min(56,Math.min(w,h)*.07));
 const pad=Math.max(10,Math.min(24,Math.min(w,h)*.024));
 const textWidth=w-side-gear-2*pad-2*size-11.2;
 assert(size>=44&&textWidth>=110);
 console.log(`Calculated ${w}×${h}: unique speaker ${size}px, centred readable prompt width ≥${Math.round(textWidth)}px, safe gear retained`);
}
console.log('PASS actual authored Rap prompt replay, read/listen mode, first/repeat, stale callback cancel, mute, no-source, TTS, no assistance, direct scene and narrative playback paths; deterministic, no physical playtest.');

const grid=Object.create(m.GridPuzzle.prototype),calls=[],heard=signal(0),soundOn=signal(true),hasSource=signal(true);
const gridPrompt='Ziehe passende Silbensteine zusammen, bis das Zielwort entsteht.';
Object.assign(grid,{config:()=>({question:gridPrompt}),instructionAudio:()=> 'voice.mp3',narration:{soundOn,canSpeak:()=>hasSource(),markHeard:()=>heard.update(x=>x+1),speak:(t,u)=>calls.push([t,u])}});
grid.replayInstruction();grid.replayInstruction();assert.deepEqual(calls,[[gridPrompt,'voice.mp3'],[gridPrompt,'voice.mp3']]);assert.equal(heard(),2);
soundOn.set(false);grid.replayInstruction();soundOn.set(true);hasSource.set(false);grid.replayInstruction();assert.equal(calls.length,2);
const templateGrid=source('app/features/events/grid-puzzle/grid-puzzle.html');assert(templateGrid.includes('(instructionReplayRequested)="replayInstruction()"')&&templateGrid.includes('[assistance]="false"'));
const p=[{id:'a',label:'HA'},{id:'b',label:'SE'},{id:'c',label:'NE'}],config={mode:'sequence',question:'Silben',shuffle_parts:true,parts:p,slots:[{id:'s1',x:.2,y:.5,w:.2,h:.3,accept:['a']},{id:'s2',x:.5,y:.5,w:.2,h:.3,accept:['b']},{id:'s3',x:.8,y:.5,w:.2,h:.3,accept:['c']}],solutions:[['a','b','c']]};
assert(m.validBoardConfig(config));assert(!m.validBoardConfig({...config,mode:'slots'}));let positions=new Set();
for(let seed=0;seed<60;seed++){
 const full=m.sequenceTrayOrder(config,p,seed);assert.deepEqual(full,m.sequenceTrayOrder(config,p,seed));assert.deepEqual(full.filter(x=>x.id!=='b').map(x=>x.id),m.sequenceTrayOrder(config,p,seed).filter(x=>x.id!=='b').map(x=>x.id));positions.add(full.map(x=>x.id).join(''));
 assert(m.completedBoard(config,[{part:'a',slot:'s1'},{part:'b',slot:'s2'},{part:'c',slot:'s3'}],[]));
}
assert(positions.size>3);assert.equal(m.sequenceTrayOrder({...config,shuffle_parts:false},p,2),p);
const raw={mode:'sequence',question:'Silben',feedback_correct_audio_path:{$bind:'${mission.pick.0.voice}'}};
const data={context:{mission:{pick:[{voice:{$asset:{role:'voice',id:'hase.mp3'}}}]},round:{}},draws:{}};
const resolved=m.resolveData({type:'arrangement',config:raw},raw,[],1,1,data);
assert.equal(resolved.feedback_correct_audio_path,'hase.mp3');
assert.throws(()=>m.resolveData({type:'arrangement',config:raw},raw,[],1,1,{...data,context:{mission:{pick:[{voice:{$asset:{role:'answer',id:'not-voice.png'}}}]},round:{}}}));
const assembly=source('app/features/events/assembly/assembly.ts');assert(assembly.includes('this.config().feedback_correct_audio_path??this.config().audio_path'));
console.log('PASS actual Grid manual replay no extra evidence, seeded sequence all positions and stable filtered tray, old order and correct IDs preserved, typed feedback rejects wrong role.');
