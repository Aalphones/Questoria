const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process'),{pathToFileURL}=require('node:url');
const esbuild=require('../../frontend/node_modules/esbuild'),sass=require('../../frontend/node_modules/sass');
const app=path.resolve(__dirname,'../../frontend/src/app');
const bundle=esbuild.buildSync({stdin:{contents:"export * from './services/music-session';",resolveDir:app,loader:'ts'},bundle:true,format:'iife',globalName:'Mixer',platform:'browser',write:false}).outputFiles[0].text;
const album=sass.compile(path.join(app,'features/collection/collection.scss')).css.replaceAll(':host','#album');
const gallery=sass.compile(path.join(app,'features/collection/music-gallery/music-gallery.scss')).css.replaceAll(':host','qst-music-gallery');
const html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}'+album+gallery+'</style><div id="album"><nav class="album-tabs"><button>Sammlung</button><button>Kunstwerke</button><button>♫ Musik</button></nav><qst-music-gallery><div class="music-player"><strong>Mein Musikstück</strong><audio controls></audio><button>■ Stopp</button></div><ul class="music-list"><li class="music-card"><span class="music-art">♫</span><div class="music-desc"><strong>Mein erstes selbst gespieltes Musikstück</strong><small>Musikstudio · 01.01.2027</small></div><button class="music-play">▶ Abspielen</button><button class="remove">Löschen</button></li></ul></qst-music-gallery></div><script>'+bundle+`
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function capture(){
 const ctx=new AudioContext(),output=ctx.createGain();output.connect(ctx.destination);await ctx.resume();
 const tones={};for(const [id,hz] of [['key',440],['beat',110],['scratch',880]]){const b=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);const data=b.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=.6*Math.sin(2*Math.PI*hz*i/ctx.sampleRate);tones[id]=b;}
 const session=new Mixer.MusicSession(ctx,output,async id=>tones[id],()=>true,()=>{});
 session.prepare(Object.keys(tones));await wait(80);if(!session.recordingAvailable())throw Error('MediaRecorder unsupported');
 let calls=0,callback=null;
 if(!session.startRecording(blob=>{calls++;callback=blob;}))throw Error('capture failed');
 if(session.startRecording())throw Error('duplicate start accepted');
 const release=session.note('key');await wait(450);release();await wait(100);
 await session.startBeat({bpm:120,lanes:[{url:'beat',hits:[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]}]});
 await wait(450);session.setTempo(150);session.setVolume(50);
 for(let i=0;i<5;i++){session.scratch('scratch',i%2?-50:50,50);await wait(80);}
 session.stopBeat();session.stopScratch();await wait(160);
 const blob=await session.finishRecording();const repeat=await session.finishRecording();
 if(!blob||blob!==repeat||blob!==callback||calls!==1||session.recording)throw Error('recording completion inconsistent');
 const buf=await ctx.decodeAudioData(await blob.arrayBuffer());let peak=0;const samples=buf.getChannelData(0);for(const n of samples)peak=Math.max(peak,Math.abs(n));
 const spectrum=hz=>{let sin=0,cos=0;for(let i=0;i<samples.length;i++){let p=2*Math.PI*hz*i/buf.sampleRate;sin+=samples[i]*Math.sin(p);cos+=samples[i]*Math.cos(p);}return Math.hypot(sin,cos)/samples.length;};
 const result={size:blob.size,type:blob.type,duration:buf.duration,peak,key:spectrum(440),beat:spectrum(110),scratch:spectrum(1760),calls};
 const reader=new FileReader();result.bytes=await new Promise(r=>{reader.onload=()=>r(reader.result.split(',')[1]);reader.readAsDataURL(blob);});
 // Actual browser playback from a protected-response equivalent local Blob.
 const audio=document.querySelector('audio');audio.src=URL.createObjectURL(blob);await audio.play();await wait(150);result.playing=!audio.paused&&audio.currentTime>0;audio.pause();result.stopped=audio.paused;URL.revokeObjectURL(audio.src);
 if(!session.startRecording(b=>{if(b)throw Error('cancel emitted bytes');calls++;}))throw Error('second capture failed');session.cancelRecording();if(await session.finishRecording()!==null)throw Error('cancel persisted recording');
 session.stop();await ctx.close();result.cancelledCalls=calls;return result;
}
function geometry(){const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};return {tabs:[...document.querySelectorAll('.album-tabs button')].map(box),buttons:[...document.querySelectorAll('qst-music-gallery button')].map(box),scroll:document.documentElement.scrollWidth};}
</script>`;
(async()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qst-cinema-stage-')),file=path.join(dir,'fixture.html');fs.writeFileSync(file,html);const browser=process.env.CHROME_BIN||['/usr/bin/google-chrome','/usr/bin/chromium'].find(f=>fs.existsSync(f));assert(browser,'CHROME_BIN required');const child=spawn(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--autoplay-policy=no-user-gesture-required','--remote-debugging-port=0','--user-data-dir='+path.join(dir,'profile'),'about:blank'],{stdio:['ignore','ignore','pipe']});let stderr='',ws;child.stderr.on('data',x=>stderr+=x);
try{let port;for(let i=0;i<200&&!port;i++){try{port=fs.readFileSync(path.join(dir,'profile','DevToolsActivePort'),'utf8').split('\n')[0]}catch{await new Promise(r=>setTimeout(r,100))}}assert(port,stderr.slice(-500));const [tab]=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true})});let id=0;const inflight=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(inflight.has(m.id)){const [ok,fail]=inflight.get(m.id);inflight.delete(m.id);m.error?fail(Error(JSON.stringify(m.error))):ok(m.result)}});const cdp=(method,params={})=>new Promise((ok,fail)=>{const i=++id;const timer=setTimeout(()=>{inflight.delete(i);fail(Error(method+' timeout'))},10000);inflight.set(i,[r=>{clearTimeout(timer);ok(r)},e=>{clearTimeout(timer);fail(e)}]);ws.send(JSON.stringify({id:i,method,params}))});const js=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
await cdp('Page.enable');await cdp('Page.navigate',{url:pathToFileURL(file).href});for(let i=0;i<100;i++){if(await js('typeof capture==="function"'))break;await new Promise(r=>setTimeout(r,50))}
const rec=await js('capture()');
assert(rec.size>1000&&rec.size<2*1024*1024&&rec.type==='audio/webm;codecs=opus'&&rec.duration>1&&rec.duration<3&&rec.peak>.005&&rec.key>.001&&rec.beat>.001&&rec.scratch>.0002&&rec.playing&&rec.stopped&&rec.calls===1&&rec.cancelledCalls===2,JSON.stringify({...rec,bytes:'omitted'}));
if(process.env.QST_CAPTURE_FILE)fs.writeFileSync(process.env.QST_CAPTURE_FILE,Buffer.from(rec.bytes,'base64'));
delete rec.bytes;console.log('PASS real mixer capture and decode (note, beat, tempo/volume, scratch), playback/stop, cancel:',rec);
for(const [w,h] of [[320,550],[390,844],[740,390],[1024,768],[1600,900]]){
 await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:w<900,screenOrientation:{type:w<h?'portraitPrimary':'landscapePrimary',angle:w<h?0:90}});
 const g=await js('geometry()');assert(g.scroll<=w&&g.tabs.length===3&&g.tabs.every(b=>b.w>=44&&b.h>=44&&b.x>=0&&b.right<=w+.5)&&g.buttons.every(b=>b.w>=44&&b.h>=44&&b.x>=0&&b.right<=w+.5),JSON.stringify({w,h,g}));console.log(w+'×'+h+': 3 album tabs and music playback/delete reachable');
}
console.log('PASS native Chromium Music archive responsive layout.');}finally{ws?.close();child.kill('SIGTERM');await new Promise(r=>setTimeout(r,200));fs.rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:200});}})().catch(e=>{console.error(e);process.exitCode=1;});
