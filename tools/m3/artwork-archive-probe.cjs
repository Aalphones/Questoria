// Real local Chromium of the production Sass and actual pointer/completion methods.
// No Questoria server, profile, live save or physical device.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process'),{pathToFileURL}=require('node:url');
const sass=require('../../frontend/node_modules/sass'),postcss=require('../../frontend/node_modules/postcss'),esbuild=require('../../frontend/node_modules/esbuild');
const root=path.resolve(__dirname,'../../frontend/src');
function css(f,host){
 const tree=postcss.parse(sass.compile(path.join(root,f)).css);
 if(host)tree.walkRules(r=>{if(r.parent.type==='atrule'&&/keyframes/.test(r.parent.name))return;r.selectors=r.selectors.map(s=>s.includes(':host')?s.replace(/:host\(([^()]*)\)/g,host+'$1').replaceAll(':host',host):host+' '+s)});
 return tree.toString();
}
const styles=[['styles.scss'],['app/ui/task-card/task-card.scss','qst-task-card'],['app/features/events/creative/creative.scss','qst-creative'],['app/features/events/creative/creative-painting-art.scss','qst-creative'],['app/features/collection/artwork-gallery/artwork-gallery.scss','qst-artwork-gallery']].map(([f,h])=>css(f,h)).join('\n');
const code=esbuild.buildSync({stdin:{contents:"import '@angular/compiler';export {Creative} from './app/features/events/creative/creative';export {PointerInput} from './app/features/events/assembly/pointer-input';export * from './app/features/events/creative/artwork-snapshot';",resolveDir:root,loader:'ts'},bundle:true,format:'iife',globalName:'Probe',platform:'browser',write:false}).outputFiles[0].text;
const positions=[[.179,.301],[.701,.129],[.872,.352],[.483,.493],[.155,.575],[.835,.615],[.312,.808],[.653,.838]];
const colors=[['gold','#F4C04B'],['lila','#A779BD'],['rosa','#E9ABC9'],['blau','#527EB7'],['gruen','#78A56A'],['rot','#C65968'],['creme','#F5E7C8'],['braun','#8E624C']].map(([id,hex])=>({id,label:id,hex}));
const fixture=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${styles}
body{margin:0;width:100vw;height:100dvh;overflow:hidden;padding:7px;box-sizing:border-box;--size-frame-gap:8px;--look-paper:#f2e7cb;--look-on-paper:#203c34;--look-primary:#517b53;}qst-creative{height:100%;width:100%;} .task-card__question{min-height:44px;padding:.3rem;box-sizing:border-box;font-size:1.2rem;} .task-card__actions button{height:52px;} .painting-palette{background:#d7ad7b;border-radius:44%;}</style>
<qst-creative class="episode-stage-fill"><qst-task-card class="task-card--fill"><div class="task-card__top"><div class="task-card__question">Male, was dir gefällt!</div></div><div class="task-card__body"><div class="workspace workspace--painting-art"><div class="art-area"><svg class="canvas" style="--canvas-ratio:1.333333333" viewBox="0 0 100 100" preserveAspectRatio="none"><rect width="100" height="100" fill="#fffffa"/></svg></div><div class="tools tools--painting-art"><div class="painting-palette-shell" style="--palette-ratio:.8335745296671491"><div class="painting-palette" style="--palette-ratio:.8335745296671491">${positions.map(([x,y],i)=>'<button class="paint-dab" data-color="'+colors[i].id+'" style="--dab-x:'+x+';--dab-y:'+y+';--pigment:'+colors[i].hex+'"><span class="paint-dab-shape" style="background:'+colors[i].hex+';mask:none;border-radius:50%"></span></button>').join('')}</div></div><div class="toolbar painting-tools"><button class="selected" data-tool="brush">Pinsel</button><button data-tool="erase">Radierer</button><button data-tool="undo">Rückgängig</button></div></div></div></div><div class="task-card__actions"><button id="finish">Weiter</button></div></qst-task-card></qst-creative>
<script>${code}
const signal=v=>Object.assign(()=>v,{set:x=>{v=x},update:f=>{v=f(v)}});
const config={id:'turm_malerin',work_id:'rapunzel_turm_malerei',mode:'free',question:'Male, was dir gefällt!',palette:${JSON.stringify(colors)},layers:2,frames:1,background:'paper'};
const canvas=document.querySelector('.canvas'),paper=document.createElement('canvas');paper.width=40;paper.height=30;const pp=paper.getContext('2d');pp.fillStyle='#ddcba0';pp.fillRect(0,0,40,30);
const source=paper.toDataURL();const p=Object.create(Probe.Creative.prototype),art=signal({fills:{},strokes:[],stickers:[]}),color=signal('gold'),tool=signal('brush'),frames=()=>[art()];
let localSaves=0,finished=0,attempts=[],fail=true,profile=10;
Object.assign(p,{pointer:new Probe.PointerInput(),palettePointer:new Probe.PointerInput(),stirPointer:new Probe.PointerInput(),pause:{isOpen:()=>false},readOnly:()=>false,tool,color,config:()=>config,art,frames,width:()=>3,layer:()=>0,keyboardMode:signal(false),keyDrawing:false,brushPoint:signal(null),previewStroke:signal(null),notice:signal(null),paletteGhost:signal(null),history:signal([]),redoHistory:signal([]),setArt:x=>art.set(x),save:()=>localSaves++,scored:()=>false,canvasAspect:()=>4/3,context:()=>({world_id:'a'.repeat(32),release_id:'b'.repeat(32)}),game:{activeProfileId:()=>10,playerKey:()=>profile},document,content:{assetUrl:()=>source},archive:{save:async(owner,body)=>{attempts.push({owner,body});if(fail)throw Error('offline');}},finish:()=>finished++,savingArtwork:signal(false),archiveError:signal(false),archiveFinished:false,destroyed:false});
for(const button of document.querySelectorAll('[data-color]')){
 button.addEventListener('pointerdown',e=>p.paletteStart(e,'color',button.dataset.color));button.addEventListener('pointermove',e=>p.paletteMove(e));button.addEventListener('pointerup',e=>p.paletteEnd(e));button.addEventListener('pointercancel',e=>p.paletteCancel(e));button.addEventListener('lostpointercapture',e=>p.paletteCancel(e));button.addEventListener('click',e=>p.paletteClick('color',button.dataset.color,e));
}
for(const [event,method] of [['pointerdown','start'],['pointermove','move'],['pointerup','end'],['pointercancel','cancel'],['lostpointercapture','cancel']])canvas.addEventListener(event,e=>p[method](e));
window.paint=()=>({color:color(),art:art(),localSaves,finished,attempts:attempts.map(t=>({...t,body:{...t.body,png:t.body.png.slice(0,30)}})),archiveError:p.archiveError(),saving:p.savingArtwork()});
window.tryFinish=()=>p.done();window.allowSave=()=>{fail=false};window.dedupe=()=>attempts.length===2&&attempts[0].body.png===attempts[1].body.png;window.previewFinish=()=>{profile=-1;p.archiveFinished=false;return p.done()};window.emptyFinish=()=>{profile=10;p.archiveFinished=false;art.set({fills:{},strokes:[],stickers:[]});return p.done()};window.quality=async()=>{
 const b=await Probe.renderArtworkSnapshot(document,config,{fills:{},strokes:[{color:'rot',size:10,layer:0,points:[[.5,.5]]}],stickers:[]},4/3,()=>source);
 const image=new Image();image.src='data:image/png;base64,'+b;await image.decode();const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;const cx=c.getContext('2d');cx.drawImage(image,0,0);
 return{w:c.width,h:c.height,center:[...cx.getImageData(c.width/2,c.height/2,1,1).data],corner:[...cx.getImageData(1,1,1,1).data]};
};
</script>`;
(async()=>{
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'questoria-artwork-')),file=path.join(dir,'fixture.html');fs.writeFileSync(file,fixture);
const browser=process.env.CHROME_BIN||['/usr/bin/google-chrome','/usr/bin/chromium'].find(f=>fs.existsSync(f));assert(browser,'Chromium required');
const child=spawn(browser,['--headless','--no-sandbox','--disable-gpu','--disable-background-networking','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+path.join(dir,'profile'),'about:blank'],{stdio:['ignore','ignore','pipe']});
let stderr='';child.stderr.on('data',x=>stderr+=x);
try{
 let port;for(let i=0;i<200&&!port;i++){try{port=fs.readFileSync(path.join(dir,'profile','DevToolsActivePort'),'utf8').split('\n')[0]}catch{await new Promise(r=>setTimeout(r,100))}}assert(port,'Chromium failed: '+stderr.slice(-500));
 const [tab]=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true})});
 let id=0;const inflight=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(inflight.has(m.id)){const [ok,fail]=inflight.get(m.id);inflight.delete(m.id);m.error?fail(Error(JSON.stringify(m.error))):ok(m.result)}});
 const cdp=(method,params={})=>new Promise((ok,fail)=>{const i=++id;inflight.set(i,[ok,fail]);ws.send(JSON.stringify({id:i,method,params}))});
 const js=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
 await cdp('Page.enable');await cdp('Page.navigate',{url:pathToFileURL(file).href});for(let i=0;i<50;i++){if(await js("typeof window.paint==='function'"))break;await new Promise(r=>setTimeout(r,40))}
 for(const [w,h,touch] of [[1024,768,true],[1280,800,true],[820,1180,true],[360,740,true],[320,568,true],[800,360,true],[1280,800,false]]){
  await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:touch,screenOrientation:{type:w<h?'portraitPrimary':'landscapePrimary',angle:w<h?0:90}});await cdp('Emulation.setTouchEmulationEnabled',{enabled:touch});await js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
  const g=await js(`(()=>{const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}};return {canvas:box(document.querySelector('.canvas')),palette:box(document.querySelector('.painting-palette')),dabs:[...document.querySelectorAll('.paint-dab')].map(box),tools:[...document.querySelectorAll('.painting-tools button')].map(box),finish:box(document.querySelector('#finish')),height:document.body.scrollHeight,coarse:matchMedia('(pointer:coarse)').matches};})()`);
  const portrait=h>w||w<=680;
  assert.equal(g.coarse,touch);assert(Math.abs(g.canvas.w/g.canvas.h-4/3)<.03,JSON.stringify(g));
  assert(portrait?g.palette.y>=g.canvas.bottom-1:g.palette.x>=g.canvas.right-1,JSON.stringify(g));
  for(const item of [...g.dabs,...g.tools])assert(item.w>=44-.5&&item.h>=44-.5&&item.hit&&item.right<=w+1&&item.bottom<=h+1,JSON.stringify(g));
  assert(g.finish.hit&&g.finish.bottom<=h+1&&g.height<=h+1,JSON.stringify(g));
  console.log(`${w}×${h} ${touch?'touch':'mouse'} canvas ${Math.round(g.canvas.w)}×${Math.round(g.canvas.h)}, palette ${Math.round(g.palette.w)}×${Math.round(g.palette.h)} ${portrait?'bottom':'right'}, all targets visible PASS`);
 }
 // Real touch and pen through the actual Creative pointer lease, no archive on strokes.
 await cdp('Emulation.setDeviceMetricsOverride',{width:1024,height:768,deviceScaleFactor:1,mobile:true});await cdp('Emulation.setTouchEmulationEnabled',{enabled:true});
 const b=await js("(()=>{const r=document.querySelector('[data-color=rot]').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()");
 await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[b]});await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.equal((await js('paint()')).color,'rot');
 const xy=await js("(()=>{const r=document.querySelector('.canvas').getBoundingClientRect();return{x:r.x+r.width*.3,y:r.y+r.height*.4,x2:r.x+r.width*.65,y2:r.y+r.height*.6}})()");
 await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:xy.x,y:xy.y}]});await cdp('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:xy.x2,y:xy.y2}]});await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.equal((await js('paint()')).art.strokes.length,1);assert.equal((await js('paint()')).attempts.length,0);
 await cdp('Emulation.setTouchEmulationEnabled',{enabled:false});
 await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:xy.x,y:xy.y,button:'left',buttons:1,clickCount:1,pointerType:'pen'});await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:xy.x2,y:xy.y2,button:'left',buttons:1,pointerType:'pen'});await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:xy.x2,y:xy.y2,button:'left',buttons:0,clickCount:1,pointerType:'pen'});
 assert.equal((await js('paint()')).art.strokes.length,2);
 const image=await js('quality()');assert.deepEqual([image.w,image.h],[1024,768]);assert.deepEqual(image.center,[198,89,104,255]);assert.deepEqual(image.corner,[221,203,160,255]);
 await js('tryFinish()');let state=await js('paint()');assert(state.archiveError&&state.finished===0&&state.attempts.length===1);
 await js('allowSave();tryFinish()');state=await js('paint()');assert(state.finished===1&&state.attempts.length===2&&await js('dedupe()'));
 await js('tryFinish()');assert.equal((await js('paint()')).attempts.length,2);
 await js('previewFinish()');assert.equal((await js('paint()')).attempts.length,2);
 await js('emptyFinish()');assert.equal((await js('paint()')).attempts.length,2);
 console.log('PASS preview and empty art do not upload.');
 // Actual gallery CSS/branch fixture, no real player's media.
 await js(`document.body.innerHTML='<qst-artwork-gallery style="height:100%"><div class="gallery-count">Meine Kunstwerke</div><main class="art-gallery"><div class="gallery-wall">'+Array.from({length:12},(_,i)=>'<button class="gallery-picture"><span class="picture-frame"><img src="'+source+'" alt="Bild"></span><span class="picture-caption"><strong>Rapunzel</strong><span>Male, was dir gefällt!</span></span></button>').join('')+'</div></main><footer class="gallery-paging"><button>❮</button><span>Seite 1 / 5</span><button>❯</button></footer></qst-artwork-gallery>'`);
 for(const [w,h] of [[320,568],[820,1180],[1024,768]]){
  await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:w<1000,screenOrientation:{type:w<h?'portraitPrimary':'landscapePrimary',angle:w<h?0:90}});await js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
  const g=await js(`(()=>{const e=document.querySelector('.gallery-picture'),r=e.getBoundingClientRect(),rail=document.querySelector('.art-gallery'),p=document.querySelector('.gallery-paging').getBoundingClientRect();return {w:r.width,h:r.height,right:r.right,padding:p.bottom,scroll:rail.scrollHeight,client:rail.clientHeight,fit:getComputedStyle(e.querySelector('img')).objectFit};})()`);
  assert(g.w>=100&&g.h>=100&&g.right<=w&&g.padding<=h+1&&g.fit==='contain'&&g.scroll>=g.client,JSON.stringify(g));
 }
 console.log('PASS responsive private artwork gallery thumbnails, aspect-contain and visible paging.');
 console.log('PASS real touch and pen stroke ownership, no per-stroke upload, actual canvas background+paint pixels/aspect, offline failure/local draft, same-payload retry and exactly one finish.');
 ws.close();
}finally{child.kill('SIGTERM');await new Promise(r=>setTimeout(r,200));fs.rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:200});}
})().catch(err=>{console.error(err);process.exitCode=1;});
