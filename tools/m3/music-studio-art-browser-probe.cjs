/** Native Chromium hit testing and input using production compiled Sass and
 * the art branch's materialized element hierarchy. Requires the owner-authorized
 * existing keyboard file; not a simulated published world or physical tablet. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process'),{pathToFileURL}=require('node:url'),crypto=require('node:crypto');
const sass=require('../../frontend/node_modules/sass');
const keyFile=process.env.QST_DJ_KEYBOARD;
assert(keyFile,'QST_DJ_KEYBOARD with existing owned keyboard required');
const bytes=fs.readFileSync(keyFile);
const hash=crypto.createHash('sha256').update(bytes).digest('hex');
const composed=hash==='4a3efbfc33536fc2f34577b26944db52320627d35b37ce035267eb34cbe54b63';
assert(composed||hash==='f7c51747fb241b6a058ae0477eba180c23740eb4360d47f46fa0086661a53705');
const aspect=composed?1.2:1.5;
const url='data:image/webp;base64,'+bytes.toString('base64');
const root=path.resolve(__dirname,'../../frontend/src/app/features/events/light-sequence');
const css=['light-sequence.scss','light-sequence-instrument.scss','light-sequence-studio.scss'].map(f=>sass.compile(path.join(root,f)).css.replaceAll(':host','qst-light-sequence')).join('\n');
const config=require('./music-studio-art-fixture.json'),art=config.music_studio.art_controls;
if(composed){
 const transform=r=>{r.y=(r.y*1024+33800)/1280;r.height*=.8;};
 for(const k of config.signals)transform(k);
 transform(art.platter);transform(art.stop);
 for(const r of Object.values(art.banks))transform(r);
 for(const r of Object.values(art.beats))transform(r);
 for(const s of [art.volume,art.tempo])for(const r of [s.track,s.track_source,s.handle])transform(r);
}
const template=fs.readFileSync(path.join(root,'light-sequence.html'),'utf8');
const branch=template.slice(template.indexOf('@if (artStudio())'),template.indexOf('} @else {',template.indexOf('@if (artStudio())')));
assert(!/togglePadBank|Große Tasten anzeigen|>Pads</.test(branch),'authored branch must not render alternate input');
assert(branch.includes('Aufnehmen')&&branch.includes('Abspielen'));
const box=r=>'left:'+r.x+'%;top:'+r.y+'%;width:'+r.width+'%;height:'+r.height+'%;';
const crop=r=>'background-image:url('+url+');background-size:'+10000/r.width+'% '+10000/r.height+'%;background-position:'+(r.x-r.width/2)*100/(100-r.width)+'% '+(r.y-r.height/2)*100/(100-r.height)+'%;';
const artButton=(r,id,cl='studio-art-toggle')=>'<button type="button" class="studio-art-control '+cl+'" data-control="'+id+'" style="'+box(r)+'" aria-label="'+id+'"></button>';
const sliders=['volume','tempo'].map(k=>{const s=art[k];return '<div class="studio-art-control studio-art-slider" style="'+box(s.track)+crop(s.track_source)+'--handle-height:'+s.handle.height/s.track.height*100+'%"><span class="studio-art-handle" style="top:50%;width:'+s.handle.width/s.track.width*100+'%;height:'+s.handle.height/s.track.height*100+'%;'+crop(s.handle)+'"></span><input aria-label="'+k+'" type="range" min="'+(k==='volume'?0:60)+'" max="'+(k==='volume'?100:180)+'" value="'+(k==='volume'?50:120)+'"></div>';}).join('');
const keyButtons=(scene)=>config.signals.map(k=>'<button type="button" class="light-sequence__signal '+(scene?'positioned geometric registered-key ':'')+(config.music_studio.black_keys.includes(k.id)?'studio-black-key':'')+'" data-key="'+k.id+'" style="'+(scene?box({...k,width:k.size}):'')+'"><span class="light-sequence__light" style="clip-path:inset(0)"><span class="light-sequence__shape"></span></span></button>').join('');
const html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'\nbody{margin:0;width:100vw;height:100dvh;overflow:hidden;background:#d3d5cb;--space-1:.25rem;--look-radius:10px;--look-paper:#f4ead1;--look-on-paper:#24382e;--look-focus-inner:#fff;--signal-color:gold;}qst-light-sequence{container-type:size;width:100%;height:100%;}</style><qst-light-sequence></qst-light-sequence><script>window.presses=[];window.ranges=[];window.make=(scene)=>{document.querySelector("qst-light-sequence").innerHTML=scene?'+JSON.stringify('<div class="light-sequence music-studio art-studio" style="--instrument-aspect:'+aspect+'"><div class="studio-aux studio-art-aux"><button class="studio-playback"><span>●</span><span>Aufnehmen</span></button><button class="studio-playback"><span>▶</span><span>Abspielen</span></button></div><div class="sound-stage"><div class="light-sequence__signals instrument"><img class="instrument-image" src="'+url+'">'+artButton(art.platter,'platter','studio-art-platter')+Object.entries(art.banks).map(([k,r])=>artButton(r,k)).join('')+Object.entries(art.beats).map(([k,r])=>artButton(r,k)).join('')+artButton(art.stop,'stop')+sliders+keyButtons(true)+'</div></div></div>')+':'+JSON.stringify('<div class="light-sequence music-studio"><div class="studio-controls"><div class="studio-bank">'+['piano','guitar','synth','drums'].map(k=>'<button>'+k+'</button>').join('')+'</div><div class="studio-bank">'+['pop','edm','lofi','hiphop','stop'].map(k=>'<button>'+k+'</button>').join('')+'</div><div class="studio-sliders"><label><span>Volume</span><input type="range"></label><label><span>Tempo</span><input type="range"></label></div><button class="studio-platter">Platte</button><div class="studio-aux"><button>Klavier</button></div></div><div class="sound-stage"><div class="light-sequence__signals pad-bank many-pads">'+keyButtons(false)+'</div></div></div>')+';for(const e of document.querySelectorAll("[data-control],[data-key]"))e.addEventListener("pointerdown",()=>presses.push(e.dataset.control||e.dataset.key));for(const e of document.querySelectorAll(".studio-art-slider input"))e.addEventListener("input",()=>ranges.push([e.getAttribute("aria-label"),Number(e.value)]));};make(true)</script>';
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qst-dj-art-')),file=path.join(dir,'fixture.html');fs.writeFileSync(file,html);
 const browser=process.env.CHROME_BIN;assert(browser,'CHROME_BIN required');
 const p=spawn(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+path.join(dir,'profile'),'about:blank'],{stdio:['ignore','ignore','pipe']});
 try{
 let port;for(let i=0;i<100&&!port;i++){try{port=fs.readFileSync(path.join(dir,'profile','DevToolsActivePort'),'utf8').split('\n')[0]}catch{await new Promise(r=>setTimeout(r,100))}}assert(port);
 const [tab]=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true})});
 let id=0;const inflight=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(inflight.has(m.id)){const [ok,fail]=inflight.get(m.id);inflight.delete(m.id);m.error?fail(Error(JSON.stringify(m.error))):ok(m.result)}});
 const cdp=(method,params={})=>new Promise((ok,fail)=>{const i=++id;inflight.set(i,[ok,fail]);ws.send(JSON.stringify({id:i,method,params}))});
 const js=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
 const pos=async(sel,f=.5)=>js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}),r=e.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height*${f};return {x,y,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(x,y)),bottom:r.bottom,right:r.right}})()`);
 const tap=async(pos,touch)=>{assert(pos.hit,JSON.stringify(pos));if(touch){await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pos.x,y:pos.y,id:1}]});await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}else{await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:pos.x,y:pos.y,button:'left',clickCount:1});await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:pos.x,y:pos.y,button:'left',clickCount:1});}};
 await cdp('Page.enable');await cdp('Page.navigate',{url:pathToFileURL(file).href});for(let i=0;i<50;i++){if(await js("typeof window.make==='function'"))break;await new Promise(r=>setTimeout(r,40))}
 for(const [w,h,touch] of [[320,550,true],[390,844,true],[740,390,true],[1024,768,true],[1600,900,false]]){
 await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:touch});await cdp('Emulation.setTouchEmulationEnabled',{enabled:touch});await js('make(true);presses=[];ranges=[]');
 const stage=await pos('.instrument');assert(Math.abs(stage.w/stage.h-aspect)<.01&&stage.bottom<=h+1&&stage.right<=w+1,JSON.stringify(stage));
 const controls=await js('[...document.querySelectorAll("[data-control]")].map(e=>e.dataset.control)');
 for(const ctl of controls)await tap(await pos('[data-control="'+ctl+'"]'),touch);
 for(const k of config.signals)await tap(await pos('[data-key="'+k.id+'"]',config.music_studio.black_keys.includes(k.id)?.5:.85),touch);
 assert.deepEqual(await js('presses'),[...controls,...config.signals.map(k=>k.id)]);
 for(const k of ['volume','tempo']){
  const sel='input[aria-label="'+k+'"]';await tap(await pos(sel,.23),touch);const hi=await js('Number(document.querySelector('+JSON.stringify(sel)+').value)');
  await tap(await pos(sel,.77),touch);const lo=await js('Number(document.querySelector('+JSON.stringify(sel)+').value)');
  assert(hi>lo,`${w}x${h} ${k} hi=${hi} lo=${lo}`);
 }
 assert.equal(await js('document.querySelectorAll(".studio-controls,.pad-bank").length'),0);
 assert(!(await js('document.body.innerText')).includes('Pads'));
 // Physical keyboard focus remains visible even with the native blue touch
 // overlay fully suppressed. This is native button activation, not a second UI.
 if(!touch){
  await cdp('Page.bringToFront');
  await js('document.activeElement?.blur()');
  await cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,nativeVirtualKeyCode:9});
  await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,nativeVirtualKeyCode:9});
  const focus=await js('({tag:document.activeElement?.tagName,visible:document.activeElement?.matches(":focus-visible"),outline:getComputedStyle(document.activeElement).outlineStyle})');
  assert(focus.tag==='BUTTON'&&focus.visible&&focus.outline!=='none','Keyboard focus must remain visible: '+JSON.stringify(focus));
 }
 const playback=await pos('.studio-art-aux button:last-child');assert(playback.w>=110&&playback.h>=47.9&&playback.bottom<=h+1,JSON.stringify(playback));
 assert.equal(await js('getComputedStyle(document.querySelector("[data-key]")).webkitTapHighlightColor'),'rgba(0, 0, 0, 0)');
 if(touch){
  await js('presses=[]');
  const a=await pos('[data-key="'+config.signals[0].id+'"]',.85),b=await pos('[data-key="'+config.signals[8].id+'"]',.5);
  await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:a.x,y:a.y,id:1},{x:b.x,y:b.y,id:2}]});
  await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.deepEqual((await js('presses')).sort(),[config.signals[0].id,config.signals[8].id].sort());
 }
 console.log(`${w}x${h}: ${controls.length} authored controls + 13 notes, 2 vertical inputs, no alternate pads, themed playback and native multitouch PASS`);
 }
 ws.close();
 }finally{p.kill('SIGTERM');await new Promise(r=>setTimeout(r,150));fs.rmSync(dir,{recursive:true,force:true});}
 console.log('PASS actual original raster fit and native Chromium click/touch layout; production Sass, materialized branch fixture.');
})().catch(err=>{console.error(err);process.exitCode=1;});
