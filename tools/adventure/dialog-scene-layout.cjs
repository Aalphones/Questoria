// Local Chromium fixture uses production Sass and the actual shared
// scene geometry/actor sampler; optionally use real authorized art bytes.
// It is not a signed-in device playthrough.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process'),{pathToFileURL}=require('node:url');
const sass=require('../../frontend/node_modules/sass'),esbuild=require('../../frontend/node_modules/esbuild');
const src=path.resolve(__dirname,'../../frontend/src/app/features/events');
const css=sass.compile(path.join(src,'dialog/dialog.scss')).css.replaceAll(':host','qst-dialog')+'\n'+sass.compile(path.join(src,'dialog/dialog-stage.scss')).css.replaceAll(':host','qst-dialog-stage');
const layerSource=fs.readFileSync(path.join(src,'scene-media/scene-layer.ts'),'utf8');
const layerCss=layerSource.match(/styles:\s*\[\x60([^\x60]+)\x60\]/)[1].replaceAll(':host','qst-scene-layer').replace(' img{',' qst-scene-layer img{');
const core=esbuild.buildSync({entryPoints:[path.join(src,'dialog/dialog-scene.ts')],bundle:true,format:'iife',globalName:'DialogScene',platform:'browser',write:false}).outputFiles[0].text;
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'dialog-released-geometry.json'),'utf8')).find(f=>f.config.presentation==='cinematic').config;
const dir=process.env.DIALOG_ART_DIR;
const svg=(w,h,color)=>'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><rect rx="30" width="'+w+'" height="'+h+'" fill="'+color+'"/></svg>');
const art=name=>dir?'data:image/webp;base64,'+fs.readFileSync(path.join(dir,name)).toString('base64'):null;
const cutout=(color)=>'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="576" height="768"><circle cx="288" cy="180" r="125" fill="'+color+'"/><rect x="110" y="280" width="356" height="320" rx="48" fill="'+color+'"/></svg>');
const bg=art('Dialog-Scene-Art-Background.webp')||svg(1536,1024,'#53786a'),left=art('Dialog-Scene-Art-Nox.webp')||cutout('#c9a15b'),right=art('Dialog-Scene-Art-Pip.webp')||cutout('#b8dcee');
const markup=`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>
*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#173940;font:16px sans-serif}
qst-dialog{width:100%;height:100%;--look-paper:#f7ecd0;--look-on-paper:#252526;--look-radius:12px;--look-primary:#ad7c3c;--look-on-primary:#fff;--look-surface:#eee;--look-on-surface:#223;--size-frame-side:48px;--size-frame-inline:8px;--space-1:4px;--space-2:8px;--space-3:12px;}
qst-read-aloud-button button{width:44px;height:44px;border-radius:22px;border:0;background:#ead9af}
${css}
${layerCss}
</style><qst-dialog><qst-dialog-stage><img class="dialog__fill" src="${bg}" alt=""><div class="dialog__scene" aria-hidden="true"><div class="dialog__world"><img class="dialog__background" src="${bg}" alt=""></div></div></qst-dialog-stage><div class="dialog__cinema-caption" tabindex="0"><div class="dialog__utterance"><strong>Nox</strong><p>Ein gut lesbarer kurzer Satz für die Figur. Die Szene bleibt über dem Text vollständig sichtbar.</p></div><qst-read-aloud-button><button>♪</button></qst-read-aloud-button></div><nav class="dialog__controls"><button class="dialog__nav dialog__nav--next">▶</button></nav></qst-dialog><script>${core}
const config=${JSON.stringify(fixture)}, sprites=${JSON.stringify({left,right})};
window.classify=async()=>{
 const check=async url=>{const img=new Image();img.src=url;await img.decode();const canvas=document.createElement('canvas');canvas.width=32;canvas.height=32;const c=canvas.getContext('2d');c.drawImage(img,0,0,32,32);return DialogScene.hasPortraitAlpha(c.getImageData(0,0,32,32).data,32,32);};
 const alpha=await Promise.all([check(sprites.left),check(sprites.right)]),opaque=await check(document.querySelector('.dialog__fill').src);
 const canvas=document.createElement('canvas');canvas.width=32;canvas.height=32;const c=canvas.getContext('2d');c.fillRect(4,4,24,24);
 const paddedOpaque=DialogScene.hasPortraitAlpha(c.getImageData(0,0,32,32).data,32,32);
 return {alpha,opaque,paddedOpaque,standard:DialogScene.dialogStandard(config,alpha.every(Boolean)),legacy:DialogScene.dialogStandard(config,false),optout:DialogScene.dialogStandard({...config,scene_preset:'illustrated'},true)};
};
window.paint=(index,time,quiet=false,standard=false,solo=false)=>{
 const scene=document.querySelector('.dialog__scene'),world=document.querySelector('.dialog__world'),fill=document.querySelector('.dialog__fill');
 const actual=solo?{...config,lines:[config.lines[index]]}:config;
 const img=world.querySelector('img.dialog__background'),f=DialogScene.dialogSceneFrame({width:scene.getBoundingClientRect().width,height:scene.getBoundingClientRect().height},{width:img.naturalWidth||1536,height:img.naturalHeight||1024},standard);
 img.hidden=standard;fill.classList.toggle('dialog__fill--multiplan',standard);
 fill.style.transform=standard?DialogScene.dialogBackdropTransform(actual,time,quiet):'';
 Object.assign(world.style,{left:f.x+'px',top:f.y+'px',width:f.width+'px',height:f.height+'px'});
 world.querySelectorAll('qst-scene-layer').forEach(e=>e.remove());
 for(const actor of DialogScene.dialogActors(actual,solo?0:index,f,scene.getBoundingClientRect().height,true,quiet,standard)){
  const pose=DialogScene.dialogActorPose(actor,time,quiet),tag=document.createElement('qst-scene-layer'),image=document.createElement('img');image.src=sprites[actor.id];
  Object.assign(image.style,{left:pose.position.x+'%',top:pose.position.y+'%',width:actor.width+'%',height:actor.height+'%',transform:pose.motion.transform,opacity:pose.motion.opacity,filter:pose.motion.filter,transformOrigin:'50% 100%',objectPosition:'center bottom',zIndex:actor.z});
  tag.append(image);world.append(tag);
 }
};
window.measure=()=>{
 const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
 const s=document.querySelector('.dialog__scene'),w=document.querySelector('.dialog__world'),c=document.querySelector('.dialog__cinema-caption'),b=document.querySelector('.dialog__nav'),r=document.querySelector('qst-read-aloud-button button');
 const fill=document.querySelector('.dialog__fill');return {scene:rect(s),world:rect(w),fill:rect(fill),fillFit:getComputedStyle(fill).objectFit,fillTransform:getComputedStyle(fill).transform,caption:rect(c),controls:rect(b),speaker:rect(r),actors:[...w.querySelectorAll('qst-scene-layer img')].map(i=>({rect:rect(i),complete:i.complete&&i.naturalWidth>0})),nextHit:b.contains(document.elementFromPoint(rect(b).x+rect(b).w/2,rect(b).y+rect(b).h/2)),speakerHit:r.contains(document.elementFromPoint(rect(r).x+rect(r).w/2,rect(r).y+rect(r).h/2)),bodyScroll:[document.documentElement.scrollWidth,document.documentElement.scrollHeight]};
};
</script>`;
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'qst-dialog-layout-')),file=path.join(temp,'dialog.html');fs.writeFileSync(file,markup);
const browser=process.env.CHROME_BIN||['/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>fs.existsSync(p));assert(browser,'CHROME_BIN required');
const child=spawn(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+path.join(temp,'profile'),'about:blank'],{stdio:['ignore','ignore','pipe']});
let stderr='';child.stderr.on('data',d=>stderr+=d);
async function waitPort(){for(let i=0;i<100;i++){const m=stderr.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/);if(m)return +m[1];await new Promise(r=>setTimeout(r,100));}throw Error('Chromium startup: '+stderr.slice(-500))}
(async()=>{
 const port=await waitPort(),[tab]=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json(),ws=new WebSocket(tab.webSocketDebuggerUrl);
 await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true})});
 let id=0;const awaiting=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(awaiting.has(m.id)){const [ok,fail]=awaiting.get(m.id);awaiting.delete(m.id);m.error?fail(Error(JSON.stringify(m.error))):ok(m.result)}});
 const cdp=(method,params={})=>new Promise((res,rej)=>{const i=++id;awaiting.set(i,[res,rej]);ws.send(JSON.stringify({id:i,method,params}))});
 const evaluate=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value};
 await cdp('Page.enable');await cdp('Page.navigate',{url:pathToFileURL(file).href});
 for(let i=0;i<80;i++){if(await evaluate("typeof paint==='function'"))break;await new Promise(r=>setTimeout(r,50));}
 const classification=await evaluate('classify()');
 assert.deepEqual(classification,{alpha:[true,true],opaque:false,paddedOpaque:false,standard:true,legacy:false,optout:false});
 console.log('PASS real alpha/cutout, opaque and padded-opaque fallback, explicit legacy opt-out');
 for(const [w,h] of [[320,550],[430,900],[820,1180],[640,320],[844,390],[1024,768],[1600,900]]){
  await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:w<900,screenOrientation:{type:w<h?'portraitPrimary':'landscapePrimary',angle:w<h?0:90}});
  for(const [index,time,quiet] of [[0,260,true],[1,600,false],[2,270,false]]){
   await evaluate(`paint(${index},${time},${quiet})`);
   await evaluate('Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))).then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))');
   const g=await evaluate('measure()'),detail=JSON.stringify({w,h,index,g});
   assert(g.scene.w>0&&g.scene.h>0&&g.world.w>0&&g.world.h>0,detail);
   assert(g.world.x>=g.scene.x-.6&&g.world.y>=g.scene.y-.6&&g.world.right<=g.scene.right+.6&&g.world.bottom<=g.scene.bottom+.6,detail);
   assert(g.scene.bottom<=g.caption.y+.6&&g.caption.bottom<=g.controls.y+.6,detail);
   assert(g.controls.w>=55.9&&g.controls.h>=55.9&&g.speaker.w>=43.9&&g.speaker.h>=43.9&&g.nextHit&&g.speakerHit,detail);
   assert(g.actors.length===2&&g.actors.every(a=>a.complete),detail);
   for(const {rect:r} of g.actors){assert(r.x>=g.world.x-1&&r.right<=g.world.right+1&&r.y>=g.world.y-1&&r.bottom<=g.world.bottom+1,detail);}
   assert(g.bodyScroll[0]<=w+1&&g.bodyScroll[1]<=h+1,detail);
  }
  for(const [index,time,quiet,solo] of [[0,260,true,false],[1,6000,false,false],[0,260,true,true]]){
   await evaluate('paint('+[index,time,quiet,true,solo].join(',')+')');
   await evaluate('Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))');
   const g=await evaluate('measure()'),d=JSON.stringify({w,h,index,quiet,solo,g});
   assert(g.fillFit==='cover'&&g.fill.x<=.6&&g.fill.y<=.6&&g.fill.right>=w-.6&&g.fill.bottom>=h-.6,d);
   assert(Math.abs(g.world.w-g.scene.w)<.6&&Math.abs(g.world.h-g.scene.h)<.6,d);
   assert.equal(g.actors.length,solo?1:2,d);
   assert(g.actors.every(a=>a.complete&&a.rect.x>=g.world.x-1&&a.rect.right<=g.world.right+1&&a.rect.y>=g.world.y-1&&a.rect.bottom<=g.world.bottom+1),d);
   assert(quiet?g.fillTransform==='none':g.fillTransform!=='none',d);
   assert(g.nextHit&&g.speakerHit&&g.bodyScroll[0]<=w+1&&g.bodyScroll[1]<=h+1,d);
  }
  await evaluate('paint(1,6000,false,true,false)');
  if(dir&&process.env.DIALOG_SCREENSHOT_DIR&&([430,1600].includes(w))){
   const result=await cdp('Page.captureScreenshot',{format:'png'});
   fs.writeFileSync(path.join(process.env.DIALOG_SCREENSHOT_DIR,`Dialog-scene-${w}x${h}.png`),Buffer.from(result.data,'base64'));
  }
  console.log(`PASS ${w}×${h}: actual Sass, shared scene geometry, legacy contain, standard full-cover and solo/duo, reduced motion, separated captions, hit-safe controls${dir?' with canonical art':''}`);
 }
 ws.close();
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>{child.kill('SIGTERM');setTimeout(()=>fs.rmSync(temp,{recursive:true,force:true,maxRetries:3,retryDelay:200}),500)});
