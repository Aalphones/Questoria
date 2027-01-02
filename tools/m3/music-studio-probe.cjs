// Production algorithms and Web Audio API doubles; no actual music is rendered.
const assert=require('node:assert/strict'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const root=path.resolve(__dirname,'../../frontend/src/app');
const code=esbuild.buildSync({stdin:{contents:`export {MusicSession} from './services/music-session';export {isLightSequenceConfig,signalViews,studioSweep,validStudioGeometry} from './features/events/light-sequence/light-sequence.types';`,resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false}).outputFiles[0].text;
const mod={exports:{}};new Function('module','exports',code)(mod,mod.exports);const m=mod.exports;
const whites=Array.from({length:8},(_,i)=>({id:'w'+i,label:'W'+i,x:6.25+i*12.5,y:65,size:12.4,height:50,key:'asdfghjk'[i],hit_shape:'rectangle'}));
const blacks=[0,1,3,4,5].map((g,i)=>({id:'b'+i,label:'B'+i,x:(g+1)*12.5,y:44,size:7,height:28,key:'wetyu'[i],hit_shape:'rectangle'}));
const signals=[...whites,...blacks],black_keys=blacks.map(v=>v.id);
const bankIds=['piano','guitar','synth','drums'],beatIds=['pop','edm','lofi','hiphop'];
const studio={black_keys,banks:bankIds.map(id=>({id,samples:signals.map(s=>({signal_id:s.id,sound_asset_id:'test_'+id+'_'+s.id+'.mp3'}))})),beats:beatIds.map(id=>({id,bpm:100,lanes:[{sound_asset_id:'test_hit.mp3',hits:[0,4,8,12]}]})),scratch:{sprite:'test_platter.png',sound_asset_id:'test_scratch.mp3'},volume:80,bpm:100};
const config={mode:'free_play',question:'Test',instrument_background:'test_instrument.png',signals,sequence:[],music_studio:studio};
assert(m.isLightSequenceConfig(config));assert(m.validStudioGeometry(signals,black_keys));
const art=require('./music-studio-art-fixture.json');
assert(m.isLightSequenceConfig(art),'measured on-art geometry');
for(const variant of [
 c=>c.music_studio.art_controls.stop=c.music_studio.art_controls.platter,
 c=>c.music_studio.art_controls.volume.track.height=1,
 c=>c.music_studio.art_controls.platter.x=0,
 c=>{c.music_studio.art_controls.stop.y=75;c.music_studio.art_controls.stop.x=34;},
 c=>delete c.music_studio.art_controls,
]){const bad=structuredClone(art);variant(bad);assert(!m.isLightSequenceConfig(bad),'invalid on-art geometry');}
for(const bad of [{...studio,black_keys:[...black_keys.slice(0,4),'w0']},{...studio,beats:studio.beats.map((b,i)=>i===0?{...b,bpm:181}:b)},{...studio,banks:studio.banks.map((b,i)=>i===0?{...b,samples:b.samples.slice(1)}:b)},{...studio,volume:101},{...studio,scratch:{sprite:'https://bad/record.png',sound_asset_id:'x.mp3'}}])assert(!m.isLightSequenceConfig({...config,music_studio:bad}));
assert(!m.isLightSequenceConfig({...config,mode:'guided_melody',sequence:['w0']}));assert(!m.isLightSequenceConfig({...config,signals:signals.map((s,i)=>i===8?{...s,x:40}:s)}));
assert(m.isLightSequenceConfig({mode:'repeat',question:'Test',signals:[{id:'a',label:'A'},{id:'b',label:'B'}],sequence:['a','b','a']}));
const v=m.signalViews(signals);
const low=m.studioSweep(v,[6.25,85],[93.75,85],'w0',black_keys);assert.deepEqual(low.entered.map(x=>x.id),whites.slice(1).map(x=>x.id));
const high=m.studioSweep(v,[6.25,44],[93.75,44],'w0',black_keys);
assert.deepEqual(high.entered.filter(x=>black_keys.includes(x.id)).map(x=>x.id),black_keys);
assert.equal(m.studioSweep(v,[12.5,44],[12.5,44],'b0',black_keys).entered.length,0);
assert.deepEqual(m.studioSweep(v,[13,44],[13,85],'b0',black_keys).entered.map(x=>x.id),['w1']);
class Param{constructor(){this.value=0;this.events=[];}setValueAtTime(v,t){this.events.push(['set',v,t]);}linearRampToValueAtTime(v,t){this.events.push(['ramp',v,t]);}setTargetAtTime(v,t,s){this.events.push(['target',v,t,s]);}cancelScheduledValues(t){this.events.push(['cancel',t]);}}
class Gain{constructor(){this.gain=new Param();this.disconnected=false;}connect(dst){this.dst=dst;}disconnect(){this.disconnected=true;}}
class Buffer{constructor(n=1,len=4800,rate=48000){this.numberOfChannels=n;this.length=len;this.sampleRate=rate;this.duration=len/rate;this.data=Array.from({length:n},()=>Float32Array.from({length:len},(_,i)=>i/len));}getChannelData(i){return this.data[i];}}
class Source extends EventTarget{constructor(){super();this.playbackRate=new Param();this.stops=[];}connect(dst){this.dst=dst;}disconnect(){this.disconnected=true;}start(...args){this.startArgs=args;}stop(...args){this.stops.push(args);}}
class Context{constructor(){this.currentTime=1;this.state='running';this.sources=[];this.gains=[];}createGain(){const g=new Gain();this.gains.push(g);return g;}createDynamicsCompressor(){const n=new Gain();for(const k of ["threshold","knee","ratio","attack","release"])n[k]=new Param();return n;}createBufferSource(){const s=new Source();this.sources.push(s);return s;}createBuffer(n,l,r){return new Buffer(n,l,r);}}
const flush=()=>new Promise(r=>setImmediate(r));
(async()=>{
 const interval=global.setInterval,clear=global.clearInterval;let scheduled,clears=0;
 global.setInterval=f=>{scheduled=f;return 1;};global.clearInterval=()=>{scheduled=null;clears++;};
 try{
  const c=new Context(),b=new Buffer(),out=new Gain();let closed=0,allowed=true,loads=0;
  const session=new m.MusicSession(c,out,async()=>{loads++;return b;},()=>allowed,()=>closed++);
  session.setVolume(0);assert.equal(c.gains[0].gain.events.at(-1)[1],0);session.setVolume(200);assert.equal(c.gains[0].gain.events.at(-1)[1],.65);
  const releases=signals.map((_,i)=>session.note('note'+i));await flush();assert.equal(c.sources.length,13);
  assert(c.sources.every(s=>s.startArgs[0]===1));releases[0]();assert.equal(c.sources[0].stops.length,1);assert(c.sources.slice(1).every(s=>s.stops.length===0));
  releases[1](true);assert(c.sources[1].disconnected);assert.equal(c.sources[2].stops.length,0);session.note('note0',12);await flush();assert.equal(c.sources.at(-1).playbackRate.value,2);
  assert(await session.startBeat({bpm:60,lanes:[{url:'beat',hits:Array.from({length:16},(_,i)=>i)},{url:'beat2',hits:[0,4,8,12]}]}));
  const beatStart=c.sources.length;const start0=c.sources.at(-1).startArgs[0];
  for(let i=1;i<=16;i++){c.currentTime=start0+i*.25-.08;scheduled();}
  const beatSources=c.sources.slice(beatStart);assert(beatSources.length>=16);assert.equal(Math.round((beatSources.find(s=>s.startArgs[0]>start0).startArgs[0]-start0)*1000),250);
  session.setTempo(180);const before=c.sources.length;
  for(let i=0;i<15;i++){c.currentTime+=.05;scheduled();}
  const newStarts=[...new Set(c.sources.slice(before).map(s=>s.startArgs[0]))];assert(newStarts.some((v,i)=>i>0&&Math.abs(v-newStarts[i-1]-1/12)<1e-5));
  assert(c.sources.filter(s=>!s.disconnected).length<=30);
  session.scratch('scratch',40,20);await flush();const forward=c.sources.at(-1);assert(forward.playbackRate.value===2.5);
  c.currentTime+=.06;session.scratch('scratch',-4,100);await flush();const reverse=c.sources.at(-1);assert.equal(reverse.playbackRate.value,.5);assert.equal(reverse.buffer.data[0][0],b.data[0].at(-1));assert.equal(reverse.buffer.data[0].at(-1),b.data[0][0]);
  session.stopScratch();assert(reverse.disconnected);session.stopBeat();assert(!scheduled);assert(!c.sources.find(s=>s===forward&&!s.disconnected));
  const pending=session.note('late');pending(true);await flush();const count=c.sources.length;
  c.state='suspended';session.note('muted');await flush();assert.equal(c.sources.length,count);c.state='running';
  allowed=false;session.note('muted2');await flush();assert.equal(c.sources.length,count);session.stop();assert.equal(closed,1);assert(c.sources.every(s=>s.disconnected));assert(!session.active);session.stop();assert.equal(closed,1);
  assert(loads>=13&&clears>0);
 }finally{global.setInterval=interval;global.clearInterval=clear;}
 console.log('PASS 13 chromatic registered rectangles, topmost black sweep, legacy repeat, 13 simultaneous sample voices, independent note release, bounded 16-step multilane audio-clock scheduler, BPM and volume bounds, forward/reverse scratch, mute/cancel/stop cleanup (Web Audio mocks).');
})().catch(e=>{console.error(e);process.exitCode=1;});
