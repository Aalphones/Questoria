// Actual Angular router + pause/exit methods and standard Fullscreen API, local fixture only.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process');
const esbuild=require('../../frontend/node_modules/esbuild');
const root=path.resolve(__dirname,'../../frontend/src');
const manifest=fs.readFileSync(path.resolve(root,'../public/manifest.webmanifest'),'utf8'),parsed=JSON.parse(manifest);
assert.equal(parsed.display,'fullscreen');assert.deepEqual(parsed.display_override,['fullscreen','standalone']);assert.equal(parsed.start_url,'./');assert.equal(parsed.scope,'./');
assert(parsed.icons.some(x=>x.sizes==='192x192')&&parsed.icons.some(x=>x.sizes==='512x512'));
assert(fs.readFileSync(path.join(root,'index.html'),'utf8').includes('viewport-fit=cover'));
const app=fs.readFileSync(path.join(root,'app/app.routes.ts'),'utf8');assert.equal((app.match(/canDeactivate: \[gameNavigationGuard\]/g)||[]).length,2);
assert(fs.readFileSync(path.join(root,'app/app.config.ts'),'utf8').includes("canceledNavigationResolution:'computed'"));
for(const side of ['top','bottom','left','right'])assert(fs.readFileSync(path.join(root,'styles/_tokens.scss'),'utf8').includes('safe-area-inset-'+side));
const bundle=esbuild.buildSync({stdin:{contents:`
import '@angular/compiler';
import {Component,inject} from '@angular/core';
import {bootstrapApplication} from '@angular/platform-browser';
import {Router,RouterOutlet,provideRouter,withRouterConfig} from '@angular/router';
import {StagePause} from './app/features/episode/stage-pause';
import {EpisodeScreen} from './app/features/episode/episode';
import {SingleGame} from './app/features/single-game/single-game';
import {HillSingle} from './app/features/single-game/hill-single';
import {FullscreenService} from './app/services/fullscreen.service';
import {gameNavigationGuard} from './app/routing/game-navigation.guard';
let checkpoints=0,exits=0;let current:StagePause|null=null;
class MapScreen{router=inject(Router);start(){return this.router.navigateByUrl('/play')}}
Component({selector:'test-map',template:'<button id="start" (click)="start()">Start</button>'})(MapScreen);
class Play{pause=inject(StagePause);constructor(){current=this.pause;}
 prepareGameNavigation(back:boolean){return EpisodeScreen.prototype.prepareGameNavigation.call({isRunning:()=>true,completion:()=> 'open',pause:this.pause,openEpisodeMenu:()=>{checkpoints++;this.pause.isOpen.set(true);},run:{prepareExit:async()=>{exits++;return true;}}},back)}
}
Component({selector:'test-play',providers:[StagePause],template:'<p>Local technical route</p>'})(Play);
class Root{fullscreen=inject(FullscreenService);router=inject(Router);constructor(){
 (window as any).state=()=>({path:location.pathname,open:current?.isOpen()??false,checkpoints,exits,available:this.fullscreen.available(),active:this.fullscreen.active(),error:this.fullscreen.error()});
 (window as any).nativeClose=()=>current?.isOpen.set(false);
 (window as any).resume=()=>{current?.deliberateInput();current?.isOpen.set(false)};
 (window as any).explicitExit=()=>this.router.navigateByUrl('/');
 (window as any).direct=async()=>{const p=new StagePause();let n=0;const game={hillScreen:()=>null,playing:()=>true,stage:p,openMenu:()=>{n++;p.isOpen.set(true)},busy:()=>false,actions:{notifyPending:()=>{}},themeId:()=> 'w'};
 const first=SingleGame.prototype.prepareGameNavigation.call(game,true);const second=await SingleGame.prototype.prepareGameNavigation.call(game,true);
 const h=new StagePause();const hill={activeTrack:()=>({id:'route'}),stage:h,openMenu:()=>h.isOpen.set(true),sending:false,pending:null,retryable:()=>false,actions:{notifyPending:()=>{}},context:()=>({world_id:'w'})};
 return [first,second,n,HillSingle.prototype.prepareGameNavigation.call(hill,true),await HillSingle.prototype.prepareGameNavigation.call(hill,true)]};
}}
Component({selector:'test-root',imports:[RouterOutlet],template:'<button id="full" style="min-width:48px;min-height:48px" (click)="fullscreen.toggle()">Vollbild</button><router-outlet></router-outlet>'})(Root);
bootstrapApplication(Root,{providers:[provideRouter([{path:'',component:MapScreen},{path:'play',component:Play,canDeactivate:[gameNavigationGuard]}],withRouterConfig({canceledNavigationResolution:'computed'}))]});
`,resolveDir:root,loader:'ts'},bundle:true,format:'iife',platform:'browser',write:false}).outputFiles[0].text;
(async()=>{
const fixture='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><base href="/"><link rel="manifest" href="/manifest.webmanifest"><test-root></test-root><script>'+bundle+'</script>';
const server=http.createServer((req,res)=>{if(req.url==='/manifest.webmanifest'){res.writeHead(200,{'Content-Type':'application/manifest+json'});res.end(manifest);}else{res.writeHead(200,{'Content-Type':'text/html'});res.end(fixture);}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'questoria-pwa-'));const browser=process.env.CHROME_BIN||['/usr/bin/google-chrome','/usr/bin/chromium'].find(f=>fs.existsSync(f));assert(browser);
const child=spawn(browser,['--headless','--no-sandbox','--disable-gpu','--disable-background-networking','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+path.join(dir,'profile'),'about:blank'],{stdio:['ignore','ignore','pipe']});
let stderr='';child.stderr.on('data',x=>stderr+=x);
try{
 let port;for(let i=0;i<200&&!port;i++){try{port=fs.readFileSync(path.join(dir,'profile','DevToolsActivePort'),'utf8').split('\n')[0]}catch{await new Promise(r=>setTimeout(r,100))}}assert(port,'Chromium failed: '+stderr.slice(-500));
 const [tab]=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true})});
 let id=0;const inflight=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(inflight.has(m.id)){const [ok,fail]=inflight.get(m.id);inflight.delete(m.id);m.error?fail(Error(JSON.stringify(m.error))):ok(m.result)}});
 const cdp=(method,params={})=>new Promise((ok,fail)=>{const i=++id;inflight.set(i,[ok,fail]);ws.send(JSON.stringify({id:i,method,params}))});
 const js=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
 const wait=async(expression)=>{for(let i=0;i<100;i++){if(await js(expression))return;await new Promise(r=>setTimeout(r,35))}throw Error('condition not reached: '+expression+' '+JSON.stringify(await js('typeof state==="function"?state():null')))};
 await cdp('Page.enable');await cdp('Page.navigate',{url});await wait("!!document.querySelector('#start')&&typeof state==='function'");
 const liveManifest=await cdp('Page.getAppManifest');assert.equal(JSON.parse(liveManifest.data).display,'fullscreen');
 await js("document.querySelector('#start').click()");await wait("state().path==='/play'");
 await js('history.back()');await wait("state().path==='/play'&&state().open&&state().checkpoints===1");
 assert.equal((await js('state()')).exits,0);
 await js('nativeClose();history.back()');await wait("state().path==='/'&&state().exits===1");
 await js("document.querySelector('#start').click()");await wait("state().path==='/play'");
 await js('history.back()');await wait("state().open&&state().checkpoints===2");
 await js('resume();history.back()');await wait("state().path==='/play'&&state().open&&state().checkpoints===3");
 await js('explicitExit()');await wait("state().path==='/'&&state().exits===2");
 assert.deepEqual(await js('direct()'),[false,true,1,false,true]);
 console.log('PASS real Angular history Back pause + restored URL, native dialog close cannot trap later Back, deliberate resume re-arms guard, explicit exit and actual direct/Hill methods.');
 for(const [w,h] of [[1024,768],[820,1180],[360,740]]){
  await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:true,screenOrientation:{type:w<h?'portraitPrimary':'landscapePrimary',angle:w<h?0:90}});
  const g=await js("(()=>{const r=document.querySelector('#full').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height};})()");assert(g.w>=48&&g.h>=48);
 }
 const before=await js('state()');
 if(before.available){const g=await js("(()=>{const r=document.querySelector('#full').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()");
  await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:g.x,y:g.y,button:'left',clickCount:1});await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:g.x,y:g.y,button:'left',clickCount:1});
  await wait('state().active||state().error');const after=await js('state()');console.log('Standard user-gesture Fullscreen API result:',after.active?'active':'denied with explicit fallback');
 }else console.log('Fullscreen API not available in this browser fixture, manifest fallback verified.');
 ws.close();
}finally{child.kill('SIGTERM');server.close();await new Promise(r=>setTimeout(r,200));fs.rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:200});}
})().catch(err=>{console.error(err);process.exitCode=1;});
