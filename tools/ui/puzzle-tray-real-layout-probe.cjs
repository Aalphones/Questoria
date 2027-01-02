// Production Sass + actual responsive rail-layout helper in local Chromium.
// The artwork URI is a tiny transparent test stencil, not game art. No live
// account or network is involved. Actual game-art alpha QA is independent.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process'),{pathToFileURL}=require('node:url');
const sass=require('../../frontend/node_modules/sass'),esbuild=require('../../frontend/node_modules/esbuild');
const src=path.resolve(__dirname,'../../frontend/src'),dir=path.join(src,'app/features/events/assembly');
const css=['assembly.scss','assembly-reading.scss','assembly-scene.scss','assembly-labelled.scss'].map(f=>sass.compile(path.join(dir,f)).css.replaceAll(':host','qst-assembly')).join('\n');
const helper=esbuild.buildSync({entryPoints:[path.join(dir,'photo-tray-layout.ts')],bundle:true,format:'iife',globalName:'PhotoTray',platform:'browser',write:false}).outputFiles[0].text;
const stencil='data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="100" height="150"%3E%3Cpath fill="%23b49366" d="M12 0Q24 35 6 72T19 150H100V0Z"/%3E%3C/svg%3E';
const markup=`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;background:#29445c}qst-assembly{--look-ui-puzzle-tray:url('${stencil}')} ${css} qst-assembly{display:block;width:100%;height:calc(100% - 75px);position:absolute;top:75px;left:0}</style><qst-assembly><div class="strip-table-edge" hidden aria-hidden="true"></div><div class="workspace photo-grid"><div class="build-area"><div class="scroll-board"><div class="board"></div></div><div class="tray-shell"><div class="tray" role="group" aria-label="Teileablage"></div></div></div></div></qst-assembly><script>${helper}
window.configure=(count,ratio,pieceRatio,labelled=false)=>{
const tray=document.querySelector('.tray'),board=document.querySelector('.board'),scroll=document.querySelector('.scroll-board');
document.querySelector('.workspace').classList.toggle('labelled-pieces',labelled);
document.querySelector('.strip-table-edge').hidden=!labelled;
scroll.style.setProperty('--board-ratio',ratio);board.style.aspectRatio=String(ratio);board.style.width='100%';
tray.innerHTML=Array.from({length:count},(_,i)=>'<button class="piece" style="--photo-piece-ratio:'+pieceRatio+'" aria-label="Puzzleteil '+(i+1)+'">'+(labelled?'<span class="labelled-strip"><span style="background:#cabded"></span><span class="piece-caption">5</span></span>':'<span class="crop" style="background:#cabded"></span>')+'</button>').join('');
const update=()=>{const s=getComputedStyle(tray),w=tray.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight),h=tray.clientHeight-parseFloat(s.paddingTop)-parseFloat(s.paddingBottom),axis=matchMedia('(orientation:portrait),(max-width:680px)').matches;let l;
if(!labelled){ l=PhotoTray.photoTrayLayout(w,h,count,pieceRatio,axis);tray.dataset.photoFit=String(l.fits);tray.dataset.photoAxis=l.horizontal?'x':'y';tray.style.setProperty('--photo-tray-columns',l.columns);tray.style.setProperty('--photo-tray-rows',l.rows);tray.style.setProperty('--photo-tray-row-height',l.rowHeight+'px');tray.style.setProperty('--photo-tray-gap',l.gap+'px');}else{delete tray.dataset.photoFit;delete tray.dataset.photoAxis;for(const k of ['columns','rows','row-height','gap'])tray.style.removeProperty('--photo-tray-'+k);}
return l;};
return update();};
window.measure=()=>{const b=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};const area=document.querySelector('.build-area'),tray=document.querySelector('.tray'),surface=document.querySelector('.tray-shell'),edge=document.querySelector('.strip-table-edge'),labelled=!edge.hidden,p=labelled?getComputedStyle(edge):getComputedStyle(area,'::before');const a=b(area),t=b(tray),cells=[...tray.querySelectorAll('button')].map(e=>{const q=b(e),crop=e.querySelector('.crop');return {...q,art:crop?b(crop):null,hit:e.contains(document.elementFromPoint(q.x+q.w/2,q.y+q.h/2))}});
return {area:a,tray:t,shell:b(surface),board:b(document.querySelector('.scroll-board')),cells,overflowX:tray.scrollWidth-tray.clientWidth,overflowY:tray.scrollHeight-tray.clientHeight,overflowStyle:getComputedStyle(tray).overflow,layer:{width:parseFloat(p.width),height:parseFloat(p.height),transform:p.transform,events:p.pointerEvents,left:p.left,top:p.top,size:p.backgroundSize,rect:labelled?b(edge):null,host:labelled?b(document.querySelector('qst-assembly')):null},shellBackground:getComputedStyle(surface).backgroundColor,buttons:document.querySelectorAll('.rail-scroll').length};}</script>`;
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'qst-photo-tray-')),file=path.join(temp,'fixture.html');fs.writeFileSync(file,markup);
const windows=[process.env.PROGRAMFILES,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean).flatMap(d=>[path.join(d,'Google/Chrome/Application/chrome.exe'),path.join(d,'Microsoft/Edge/Application/msedge.exe')]);
const browser=process.env.CHROME_BIN||['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium',...windows].find(x=>fs.existsSync(x));assert(browser,'Chromium required');
const child=spawn(browser,['--headless','--no-sandbox','--disable-gpu','--disable-background-networking','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+path.join(temp,'profile'),'about:blank'],{stdio:['ignore','ignore','pipe']});
let stderr='';child.stderr.on('data',x=>stderr+=x);
async function waitPort(){for(let i=0;i<100;i++){try{return fs.readFileSync(path.join(temp,'profile','DevToolsActivePort'),'utf8').split('\n')[0]}catch{}await new Promise(r=>setTimeout(r,100))}throw Error('Chromium startup: '+stderr.slice(-400))}
async function run(){
 const port=await waitPort(),[tab]=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json(),ws=new WebSocket(tab.webSocketDebuggerUrl);
 await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true})});
 let id=0;const awaiting=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(awaiting.has(m.id)){const [ok,fail]=awaiting.get(m.id);awaiting.delete(m.id);m.error?fail(Error(JSON.stringify(m.error))):ok(m.result)}});
 const cdp=(method,params={})=>new Promise((res,rej)=>{const i=++id;awaiting.set(i,[res,rej]);ws.send(JSON.stringify({id:i,method,params}))});
 const evaluate=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value};
 await cdp('Page.enable');await cdp('Page.navigate',{url:pathToFileURL(file).href});
 for(let i=0;i<50;i++){if(await evaluate("typeof configure==='function'"))break;await new Promise(r=>setTimeout(r,50))}
 for(const [w,h] of [[320,568],[393,780],[768,1024],[844,390],[1280,720],[1920,1080]]){
  await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:w<900,screenOrientation:{type:w<h?'portraitPrimary':'landscapePrimary',angle:w<h?0:90}});
  const portrait=h>w||w<=680;
  for(const [count,ratio,pieceRatio,labelled] of [[4,16/9,16/9,false],[4,.75,.75,false],[6,.75,.5,false],[5,4/3,20/3,true]]){
   const layout=await evaluate(`configure(${count},${ratio},${pieceRatio},${labelled})`);
   await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
   const g=await evaluate('measure()');const evidence=JSON.stringify({w,h,count,layout,g});
   assert(g.buttons===0,evidence);assert(g.shellBackground==='rgba(0, 0, 0, 0)',evidence);assert(g.layer.events==='none'&&g.layer.size==='100% 100%',evidence);
   if(labelled){
    const {rect,host}=g.layer;
    assert(portrait?Math.abs(rect.w-host.w)<1&&Math.abs(rect.bottom-host.bottom)<1:Math.abs(rect.h-host.h)<1&&Math.abs(rect.right-host.right)<1,evidence);
    assert(portrait?g.layer.transform!=='none':g.layer.transform==='none',evidence);
   }else{
    assert(portrait?Math.abs(g.layer.height-g.area.w)<1:Math.abs(g.layer.height-g.area.h)<1,evidence);
    assert(portrait?g.layer.width>g.shell.h&&g.layer.transform!=='none':g.layer.width>g.shell.w&&g.layer.transform==='none',evidence);
   }
   assert(portrait?Math.abs(g.shell.w-g.area.w)<1:Math.abs(g.shell.h-g.area.h)<1,evidence);
   assert(g.cells.length===count,evidence);
   for(const c of g.cells){assert(c.w>=43.9&&c.h>=43.9&&c.hit,evidence);assert(c.x>=g.tray.x-1&&c.right<=g.tray.right+1&&c.y>=g.tray.y-1&&c.bottom<=g.tray.bottom+1,evidence);if(c.art)assert(Math.abs(c.art.w/c.art.h-pieceRatio)<.02,evidence);}
   assert(g.overflowX<=1&&g.overflowY<=1,evidence);
   if(!labelled)assert(layout.fits,evidence);
   console.log(`PASS ${w}×${h} ${count} ${labelled?'labelled':'photo'}: ${layout?layout.columns+'×'+layout.rows:'labelled'} all visible, hit>=44, art aspect exact, full-axis transparent tabletop behind interaction`);
  }
 }
 for(const [w,h] of [[320,568],[844,390]]){
  await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:w<900,screenOrientation:{type:w<h?'portraitPrimary':'landscapePrimary',angle:w<h?0:90}});
  const l=await evaluate('configure(64,1,.75,false)');await evaluate('new Promise(r=>requestAnimationFrame(r))');const g=await evaluate('measure()');assert(!l.fits);assert(w<h?g.overflowX>0:g.overflowY>0);
  assert(await evaluate(`(()=>{const t=document.querySelector('.tray'),b=t.lastElementChild;b.focus();return document.activeElement===b})()`));await evaluate('new Promise(r=>requestAnimationFrame(r))');
  const end=await evaluate('measure()');assert(end.cells.at(-1).hit);console.log(`PASS ${w}×${h} 64 pieces: swipe-axis overflow and keyboard last piece reachable, no arrows`);
 }
 ws.close();
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{child.kill('SIGTERM');setTimeout(()=>fs.rmSync(temp,{recursive:true,force:true,maxRetries:3,retryDelay:200}),500)});
