// Real Storybook methods, fake authorized media playback (not a game/production session).
const assert=require('node:assert/strict'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const app=path.join(__dirname,'../../frontend/src/app');
const out=esbuild.buildSync({stdin:{contents:`import '@angular/compiler';export {Storybook} from './features/events/storybook/storybook';`,resolveDir:app,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false}).outputFiles[0].text;
const mod={exports:{}};new Function('module','exports',out)(mod,mod.exports);const {Storybook}=mod.exports;
const page=require('./cinematic-stage-fixture.json').pages[0];
const signal=(v)=>Object.assign(()=>v,{set:x=>{v=x},update:f=>{v=f(v)}});
let played=[],stopped=[],preloaded=[],speech=[],scheduled=[];
const stage={page:()=>page,segment:()=>page.segments[0],voice:{soundOn:()=>true,speak:(text,url,cb)=>speech.push({text,url,cb})},sound:{preload:id=>preloaded.push(id),playFile:id=>{played.push(id);return ()=>stopped.push(id)}},url:id=>id,stageResume:signal(0),cueStops:[],cueTime:-1,clearCues:Storybook.prototype.clearCues,shotMs:signal(0),segmentGeneration:0,running:signal(false),reachedEnd:false,awaitingStart:true,finished:false,scheduleSegment:v=>scheduled.push(v)};
Storybook.prototype.resetCues.call(stage);assert.equal(preloaded.length,4);Storybook.prototype.fireCues.call(stage,1250);assert.deepEqual(played,['ambient.wav','plane.wav']);assert.equal(stage.stageResume(),1250);
Storybook.prototype.clearCues.call(stage);assert.deepEqual(stopped,played);Storybook.prototype.fireCues.call(stage,1250);assert.equal(played.length,2);Storybook.prototype.fireCues.call(stage,2500);assert.deepEqual(played,['ambient.wav','plane.wav','second.wav','third.wav']);
Storybook.prototype.resetCues.call(stage,2500);Storybook.prototype.fireCues.call(stage,4500);assert.equal(played.length,4);Storybook.prototype.resetCues.call(stage);Storybook.prototype.fireCues.call(stage,25);assert.equal(played.at(-1),'ambient.wav');
Storybook.prototype.playSegment.call(stage);assert.equal(speech.length,0);assert(stage.awaitingStart);stage.shotMs.set(400);Storybook.prototype.playSegment.call(stage);assert.equal(speech.length,1);assert.equal(speech[0].url,'line.wav');assert.equal(stage.awaitingStart,false);Storybook.prototype.playSegment.call(stage);assert.equal(speech.length,2);speech[0].cb('ended');assert.equal(scheduled.length,0);speech[1].cb('ended');assert.deepEqual(scheduled,[true]);
console.log('PASS actual Storybook cue preload/fire/cancel/resume/replay once, earliest audio start and stale voice callback cancellation.');

// Passive film completes naturally only after the last spoken segment AND shot time.
let finishes=0,stops=0,timerCallback,autoAttempts=0;
const oldTimer=global.setTimeout,oldClear=global.clearTimeout;
const film={finished:false,menu:{isOpen:()=>false},turning:()=>0,pageIndex:()=>0,config:()=>({pages:[page],playback:'cutscene'}),page:()=>page,segment:()=>page.segments[0],segmentIndex:signal(page.segments.length-1),auto:signal(true),cutscene:()=>true,cinematic:()=>true,shotFraction:()=>.6,swiping:undefined,isPaused:()=>false,running:signal(false),reachedEnd:false,stop:()=>stops++,end:x=>{assert.deepEqual(x,{kind:'story'});finishes++},finish:Storybook.prototype.finish,turn:Storybook.prototype.turn};
try {
 global.setTimeout=fn=>{timerCallback=fn;return 99};global.clearTimeout=()=>{};
 Storybook.prototype.scheduleSegment.call(film,true);timerCallback();assert(film.reachedEnd);assert.equal(finishes,0);
 film.shotFraction=()=>1;film.isPaused=()=>true;Storybook.prototype.resumeDeferred.call(film);assert.equal(finishes,0);
 film.isPaused=()=>false;Storybook.prototype.resumeDeferred.call(film);assert.equal(finishes,1);assert.equal(stops,1);
 Storybook.prototype.resumeDeferred.call(film);Storybook.prototype.finish.call(film);assert.equal(finishes,1);
 film.auto={update:()=>autoAttempts++};Storybook.prototype.toggleAuto.call(film);assert.equal(autoAttempts,0);
}finally{global.setTimeout=oldTimer;global.clearTimeout=oldClear;}
console.log('PASS passive film natural completion waits for narration and scene, pause retains it, repeated finish/skip emits one story outcome.');
