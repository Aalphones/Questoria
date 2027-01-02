// Local Chromium layout regression using production Sass and actual component
// host hierarchy. No network, authentication or live Questoria interaction.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process'),{pathToFileURL}=require('node:url');
const sass=require('../../frontend/node_modules/sass'),postcss=require('../../frontend/node_modules/postcss'),esbuild=require('../../frontend/node_modules/esbuild');
const root=path.resolve(__dirname,'../../frontend/src');
const css=(f,host)=>{
 const result=postcss.parse(sass.compile(path.join(root,f)).css);
 if(host)result.walkRules(r=>{
   if(r.parent.type==='atrule'&&/keyframes/.test(r.parent.name))return;
   r.selectors=r.selectors.map(s=>s.includes(':host')?s.replace(/:host\(([^()]*)\)/g,host+'$1').replaceAll(':host',host):host+' '+s);
 });
 return result.toString();
};
const allCss=[
 ['styles.scss'],['app/app.scss','qst-root'],
 ['app/features/main-hub/main-hub.scss','qst-main-hub'],
 ['app/features/main-hub/world-panel/world-panel.scss','qst-world-panel'],
 ['app/features/main-hub/world-details/world-details.scss','qst-world-details'],
 ['app/ui/night-bar/night-bar.scss','qst-night-bar'],
 ['app/ui/night-button/night-button.scss','qst-night-button'],
 ['app/ui/world-field/world-field.scss','qst-world-field'],
 ['app/ui/space-sky/space-sky.scss','qst-space-sky'],
 ['app/ui/read-aloud-button/read-aloud-button.scss','qst-read-aloud-button'],
].map(([f,h])=>css(f,h)).join('\n')
 // Simulate a WebView whose dynamic layout height reports the full device
 // screen while the actual visual viewport excludes its system controls.
 .replaceAll('100dvh','var(--fixture-dvh,100dvh)')
 .replace(/env\(safe-area-inset-(top|bottom|left|right)(?:,\s*0px)?\)/g,'var(--fixture-safe-$1,0px)')
 .replace(/url\(['"]?\/fonts\/([a-z0-9.-]+)\.woff2['"]?\)/g,(_,name)=>'url(data:font/woff2;base64,'+fs.readFileSync(path.resolve(root,'../public/fonts',name+'.woff2')).toString('base64')+')');
const helper=esbuild.buildSync({entryPoints:[path.join(root,'app/features/main-hub/galaxy-viewport.ts')],bundle:true,format:'iife',globalName:'GalaxyViewport',platform:'browser',write:false}).outputFiles[0].text;
const arrow='<svg viewBox="0 0 24 24"><path d="m9 5 8 7-8 7"/></svg>';
const picture='data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="1600" height="450"%3E%3Crect width="100%25" height="100%25" fill="%23789abc"/%3E%3C/svg%3E';
const text='Ein ausführlicher sehr langer Weltentitel mit vielen Wörtern und ohne Abkürzungen. '.repeat(15);
// Actual app/route/component nesting and action elements; conditional template
// branches materialized exactly as the content authoring data would render.
const markup=`<!doctype html><html lang="de"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${allCss}</style></head><body><qst-root><main class="stage"><router-outlet></router-outlet><qst-main-hub data-game-surface><qst-space-sky><div class="space-sky"></div></qst-space-sky><h1 class="visually-hidden">Deine Welten</h1><qst-night-bar><div class="night-bar night-bar--collection"><button class="night-bar__edge">☰</button><p class="night-bar__title"><bdi>Galaxie</bdi></p><div class="night-bar__tail"><a class="night-bar__city">Meine Stadt</a><a class="night-bar__city night-bar__collection">Trophäenzimmer</a></div><button class="night-bar__edge">⌂</button></div></qst-night-bar><qst-game-menu><dialog></dialog></qst-game-menu><div class="main-hub__stage"><qst-world-field class="main-hub__field"><div class="world-field__scroller"><ul class="world-field__canvas" style="--columns:6;--pitch:160px;--island:100px"><li class="world-field__place" style="--column:0"><button class="world-field__island">Welt</button></li></ul></div></qst-world-field><div class="main-hub__filter"><button class="main-hub__step">‹</button><span class="main-hub__filter-name">Alle</span><button class="main-hub__step">›</button></div><button class="main-hub__search">⌕</button></div><qst-world-panel class="main-hub__panel"><section class="world-panel" aria-labelledby="world-panel-name"><h2 id="world-panel-name" class="world-panel__name">Numeria</h2><div class="world-panel__text" aria-label="Weltinformationen" tabindex="0"><p class="world-panel__genre">Abenteuer · Mathematik <span class="world-panel__note">Privat</span></p><p class="world-panel__trophies">Gesamt erhaltene Trophäen: <span class="world-panel__earned">0</span> / 20</p><p class="world-panel__description">${text}</p></div><div class="world-panel__actions"><qst-read-aloud-button><button class="read-aloud-button" aria-label="Vorlesen">♪</button></qst-read-aloud-button><button class="world-panel__more">Mehr</button><qst-night-button class="world-panel__play"><button class="night-button" type="button"><span>Spielen</span><span class="night-button__arrow">${arrow}</span></button></qst-night-button></div><qst-world-details><dialog class="world-details"><h2>Weltinformationen</h2><p class="world-details__description">${text}</p><button>Schließen</button></dialog></qst-world-details></section></qst-world-panel></qst-main-hub></main></qst-root><script>${helper}\nwindow.attachViewport=()=>GalaxyViewport.attachGalaxyViewport(document.querySelector("qst-main-hub"));window.disposeViewport=window.attachViewport();</script></body></html>`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qst-galaxy-layout-'));
const file=path.join(dir,'fixture.html');fs.writeFileSync(file,markup);
const windows=[process.env.PROGRAMFILES,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean).flatMap(dir=>[path.join(dir,'Google/Chrome/Application/chrome.exe'),path.join(dir,'Microsoft/Edge/Application/msedge.exe')]);
const browser=process.env.CHROME_BIN||['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium',...windows].find(x=>fs.existsSync(x));
assert(browser,'Chromium required for the real layout contract');
const child=spawn(browser,['--headless','--no-sandbox','--disable-gpu','--disable-background-networking','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+path.join(dir,'profile'),'about:blank'],{stdio:['ignore','ignore','pipe']});
let stderr='';child.stderr.on('data',x=>stderr+=x);
async function waitFile(){
 for(let i=0;i<100;i++){try{return fs.readFileSync(path.join(dir,'profile','DevToolsActivePort'),'utf8').split('\n')[0]}catch{}await new Promise(r=>setTimeout(r,100))}
 throw Error('Chromium debugging endpoint did not start: '+stderr.slice(-400));
}
async function run(){
 const port=await waitFile(); const [tab]=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})});
 let id=0;const awaiting=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(awaiting.has(m.id)){const [ok,fail]=awaiting.get(m.id);awaiting.delete(m.id);m.error?fail(Error(JSON.stringify(m.error))):ok(m.result)}});
 const cdp=(method,params={})=>new Promise((res,rej)=>{const i=++id;awaiting.set(i,[res,rej]);ws.send(JSON.stringify({id:i,method,params}))});
 const evaluate=async expression=>{
  const result=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
  return result.result.value;
 };
 await cdp('Page.enable');await cdp('Page.navigate',{url:pathToFileURL(file).href});
 for(let i=0;i<50;i++){if(await evaluate("document.readyState==='complete'&&!!document.querySelector('.world-panel')"))break;await new Promise(r=>setTimeout(r,50))}
 for(const [w,h,dpr,top,bottom,shrink] of [[320,480,2,0,20,0],[360,640,2.5,0,0,0],[351,704,2.625,0,0,0],[409,822,2.25,0,0,0],[393,750,3,12,24,0],[430,900,2,0,34,0],[568,320,2,0,10,0],[844,390,2,0,20,0],[1280,720,1,0,0,0],[1906,901,1,0,0,0],[1920,1080,1,0,0,0],[351,704,2.625,0,0,76],[351,300,2.625,0,0,480]]){
   await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:dpr,mobile:w<900,screenOrientation:{type:w<h?'portraitPrimary':'landscapePrimary',angle:w<h?0:90}});
   await evaluate(`window.disposeViewport();document.documentElement.style.setProperty('--fixture-safe-top','${top}px');document.documentElement.style.setProperty('--fixture-safe-bottom','${bottom}px');document.documentElement.style.setProperty('--fixture-dvh','${h+shrink}px');window.disposeViewport=window.attachViewport();`);
   await evaluate('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))');
   for(const logo of [false,true]){
    const geometry=await evaluate(`(()=>{const panel=document.querySelector('.world-panel'),title=panel.querySelector('h2');title.textContent=${JSON.stringify(logo?'Numeria':text.slice(0,130))};title.classList.toggle('visually-hidden',${logo});panel.querySelector('img')?.remove();if(${logo}){const image=document.createElement('img');image.className='world-panel__logo';image.src=${JSON.stringify(picture)};title.after(image)} const box=s=>{const e=document.querySelector(s),r=e.getBoundingClientRect(),c=getComputedStyle(e);return {x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom,right:r.right,scroll:e.scrollHeight,client:e.clientHeight,rows:c.gridTemplateRows,display:c.display,overflow:c.overflow}};return {innerHeight,visible:visualViewport.height,root:box('qst-root'),stage:box('.stage'),hub:box('qst-main-hub'),gallery:box('.main-hub__stage'),panel:box('qst-world-panel'),section:box('.world-panel'),text:box('.world-panel__text'),action:box('.world-panel__actions'),button:box('.world-panel__play button'),bodyHeight:document.body.scrollHeight,hit:(()=>{const b=document.querySelector('.world-panel__play button'),r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})(),focus:(()=>{const b=document.querySelector('.world-panel__play button');b.focus({preventScroll:true});return document.activeElement===b})()}})()`);
    console.log(`${w}×${h} DPR${dpr} ${logo?'logo':'long title'} ${shrink?'layout +'+shrink:'matched'}: root=${geometry.root.h}, gallery=${geometry.gallery.h.toFixed(1)}, CTA=${geometry.button.y.toFixed(1)}…${geometry.button.bottom.toFixed(1)} (safe ${h-bottom}), hit=${geometry.hit}, focus=${geometry.focus}`);
      assert(geometry.button.h>=44,JSON.stringify(geometry));assert(geometry.button.bottom<=h-bottom+1,JSON.stringify(geometry));
      assert(geometry.button.y>=geometry.panel.y&&geometry.button.right<=w+1,JSON.stringify(geometry));
      assert(geometry.hit&&geometry.focus,JSON.stringify(geometry));
      assert(geometry.bodyHeight<=h+1,JSON.stringify(geometry));
      assert(geometry.root.h<=h+1&&geometry.gallery.h>0,JSON.stringify(geometry));
      assert(geometry.text.bottom<=geometry.action.y+1||w>h||w>=900,JSON.stringify(geometry));
      // Actual text is retained and independently scrollable, not clipped by a
      // line clamp or hidden via global overflow. Native bar consumes no width.
      const metadata=await evaluate(`(()=>{const e=document.querySelector('.world-panel__text'),p=e.querySelector('.world-panel__description'),style=getComputedStyle(e),desc=getComputedStyle(p);e.scrollTop=e.scrollHeight;const result={bar:style.scrollbarWidth,gutter:e.offsetWidth-e.clientWidth,scrollable:e.scrollHeight>e.clientHeight,atEnd:Math.abs(e.scrollHeight-e.clientHeight-e.scrollTop)<=2,lastVisible:p.getBoundingClientRect().bottom<=e.getBoundingClientRect().bottom+2,clamp:desc.webkitLineClamp,focusable:e.tabIndex===0,full:p.textContent.length};e.scrollTop=0;return result})()`);
      assert(metadata.bar==='none'&&metadata.gutter<=1&&metadata.clamp==='none'&&metadata.focusable&&metadata.full===text.length,JSON.stringify({w,h,metadata}));
      assert(!metadata.scrollable||(metadata.atEnd&&metadata.lastVisible),JSON.stringify({w,h,metadata}));
      if(w>=900){
        const regular=await evaluate(`(()=>{const e=document.querySelector('.world-panel__text'),p=e.querySelector('.world-panel__description'),previous=p.textContent;p.textContent='Peyton und Sam entdecken Beiseförth und Malsfeld. Hilf bei kleinen Abenteuern und finde gemeinsam vertraute Orte wieder.';const result={scroll:e.scrollHeight,client:e.clientHeight,lastVisible:p.getBoundingClientRect().bottom<=e.getBoundingClientRect().bottom+2};p.textContent=previous;return result})()`);
        assert(regular.scroll<=regular.client+1&&regular.lastVisible,JSON.stringify({w,h,regular}));
      }
   }
 }
 // Actual browser resize after attachment, no re-initialization, including an
 // offset route under the existing preview banner and a focus/keyboard click.
 await cdp('Emulation.setDeviceMetricsOverride',{width:351,height:704,deviceScaleFactor:2.625,mobile:true,screenOrientation:{type:'portraitPrimary',angle:0}});
 await evaluate(`document.documentElement.style.setProperty('--fixture-dvh','780px')`);
 await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
 assert.equal(await evaluate("document.querySelector('qst-root').getBoundingClientRect().height"),704);
 // Prove the failure would still occur if someone removed the real viewport
 // observer and trusted the CSS layout height alone.
 const withoutObserver=await evaluate(`(()=>{window.disposeViewport();return {root:document.querySelector('qst-root').getBoundingClientRect().height,button:document.querySelector('.world-panel__play button').getBoundingClientRect().bottom}})()`);
 assert(withoutObserver.root===780&&withoutObserver.button>704,JSON.stringify(withoutObserver));
 await evaluate(`window.disposeViewport=window.attachViewport();const root=document.querySelector('qst-root');root.classList.add('app--preview');const banner=document.createElement('qst-draft-preview-banner');banner.style.height='48px';root.prepend(banner)`);
 await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))))');
 const preview=await evaluate(`(()=>{const root=document.querySelector('qst-root').getBoundingClientRect(),hub=document.querySelector('qst-main-hub').getBoundingClientRect(),b=document.querySelector('.world-panel__play button');return{root:root.height,top:hub.top,hub:hub.height,bottom:b.getBoundingClientRect().bottom}})()`);
 assert(preview.root<=704&&preview.top===48&&preview.hub<=656&&preview.bottom<=704,JSON.stringify(preview));
 assert(await evaluate(`(()=>{window.clicked=0;const b=document.querySelector('.world-panel__play button');b.addEventListener('click',()=>window.clicked++);b.focus({preventScroll:true});return document.activeElement===b})()`));
 await cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:' ',code:'Space',windowsVirtualKeyCode:32,nativeVirtualKeyCode:32});
 await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32,nativeVirtualKeyCode:32});
 await evaluate('new Promise(r=>requestAnimationFrame(r))');
 assert.equal(await evaluate('window.clicked'),1);
 await evaluate('window.disposeViewport()');
 assert(await evaluate("!document.querySelector('qst-root').style.getPropertyValue('--galaxy-root-visible-block')&&!document.querySelector('qst-main-hub').style.getPropertyValue('--galaxy-visible-block')"));
 const details=await evaluate(`(()=>{const dialog=document.querySelector('qst-world-details dialog'),p=dialog.querySelector('.world-details__description');dialog.showModal();dialog.scrollTop=dialog.scrollHeight;const r={bar:getComputedStyle(dialog).scrollbarWidth,full:p.textContent.length,reachable:dialog.scrollTop>0||dialog.scrollHeight===dialog.clientHeight};dialog.close();return r})()`);
 assert(details.bar==='none'&&details.full===text.length&&details.reachable,JSON.stringify(details));
 console.log('PASS actual hidden native bars, complete readable metadata, natural scroll and full More dialog on small/desktop viewports.');
 console.log('PASS real dynamic viewport resize, preview-banner offset, keyboard activation and route-scoped cleanup.');
 ws.close();
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{child.kill('SIGTERM');setTimeout(()=>{fs.rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:200})},500)});
