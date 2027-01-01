// Real local Chromium input + production styles/materialized branch hierarchy.
// No Questoria server, signin, live player/save or physical handset.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process'),{pathToFileURL}=require('node:url');
const sass=require('../../frontend/node_modules/sass'),postcss=require('../../frontend/node_modules/postcss'),esbuild=require('../../frontend/node_modules/esbuild');
const root=path.resolve(__dirname,'../../frontend/src');
const css=(f,host)=>{
 const result=postcss.parse(sass.compile(path.join(root,f)).css);
 if(host)result.walkRules(r=>{if(r.parent.type==='atrule'&&/keyframes/.test(r.parent.name))return;r.selectors=r.selectors.map(s=>s.includes(':host')?s.replace(/:host\(([^()]*)\)/g,host+'$1').replaceAll(':host',host):host+' '+s);});
 return result.toString();
};
const allCss=[['styles.scss'],['app/ui/task-card/task-card.scss','qst-task-card'],['app/features/events/number-line/number-line.scss','qst-number-line'],['app/features/events/math-workbench/math-workbench.scss','qst-math-workbench'],['app/features/events/math-workbench/math-instruments.scss','qst-math-workbench'],['app/features/events/math-workbench/math-instrument-art.scss','qst-math-workbench']].map(([f,h])=>css(f,h)).join('\n');
const mock={
 core:`export const ChangeDetectionStrategy={OnPush:0};export const Component=()=>t=>t;export const Directive=()=>t=>t;export const Service=()=>t=>t;export const viewChildren=()=>()=>[];export const DestroyRef=Symbol('destroy');export const ElementRef=Symbol('element');export const signal=v=>{const f=()=>v;f.set=x=>v=x;f.update=g=>v=g(v);return f};export const input={required:()=>signal(undefined)};export const computed=f=>f;export const inject=t=>globalThis.____inject.get(t);export const afterNextRender=()=>{};export const effect=()=>{};export const untracked=f=>f();`,
 content:'export const ContentService=Symbol("content");',sound:'export const GameSound=Symbol("sound");',narration:'export const NarrationService=Symbol("narration");',task:'export const TaskCard=Symbol("task");',run:'export const EpisodeRun=Symbol("run");',tracker:'export const LearningTracker=Symbol("tracker");',controls:'export const learningControls=()=>{};',haptic:'export const learningHaptic=()=>()=>{};',question:'export const questionAudioUrlOf=()=>undefined;'};
const map={'content.service':'content','game-sound.service':'sound','narration.service':'narration','task-card':'task','episode-run':'run','learning-tracker':'tracker','learning-controls':'controls','learning-haptic':'haptic','question-audio':'question'};
(async()=>{
const result=await esbuild.build({stdin:{contents:`export * from './features/events/number-line/number-line';export * from './features/events/math-workbench/math-workbench';export {DestroyRef,ElementRef,signal} from '@angular/core';export {ContentService} from './services/content.service';export {GameSound} from './services/game-sound.service';export {NarrationService} from './services/narration.service';export {EpisodeRun} from './features/episode/episode-run';export {LearningTracker} from './features/episode/learning-tracker';`,resolveDir:path.join(root,'app'),loader:'ts'},bundle:true,format:'iife',globalName:'Probe',platform:'browser',write:false,plugins:[{name:'stubs',setup(b){b.onResolve({filter:/^@angular\/core$/},()=>({path:'core',namespace:'mock'}));for(const [file,key]of Object.entries(map))b.onResolve({filter:new RegExp('/'+file.replace('.','\\.')+'$')},()=>({path:key,namespace:'mock'}));if(process.env.QST_OLD_NATIVE_CLICK)b.onLoad({filter:/number-line\.ts$/},a=>({contents:fs.readFileSync(a.path,'utf8').replace('this.solved()||this.railPointer!==null||(typeof event','this.solved()||this.railPointer!==null||(event&&event.detail>0&&\"isPrimary\" in event&&!(event as PointerEvent).isPrimary)||(typeof event'),loader:'ts'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:mock[a.path],loader:'js'}));}}]});
const script=result.outputFiles[0].text;
const fixture=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${allCss}
body{margin:0;display:grid;grid-template-rows:1fr;width:100vw;height:100dvh;overflow:hidden;--look-paper:#f2e7cb;--look-on-paper:#203c34;--look-line:#48675b;--look-primary:#517b53;--look-on-primary:white;--look-surface:#e6d7ae;--look-on-surface:#233c34;--look-radius:12px;--look-ui-button-ink:#fff;--look-ui-button-underlay:#517b53}
#stage{min-height:0;min-width:0;height:100%;padding:5px;box-sizing:border-box}
qst-task-card{height:100%;width:100%}
</style><main id="stage"></main><script>${script}
window.events=[];for(const name of ['pointerdown','pointerup','pointercancel','touchstart','touchend','click'])document.addEventListener(name,e=>window.events.push([name,e.target?.outerHTML?.slice(0,120),e.isPrimary,e.detail,e.pointerType,e.clientX,e.clientY]),true);
window.make=(kind)=>{
 const stage=document.querySelector('#stage'),line=kind==='line';
 stage.innerHTML=line?'<qst-number-line><qst-task-card class="task-card--fill"><div class="task-card__top"><div class="task-card__question">Schiebe den Spielstein zur Station 4.</div></div><div class="task-card__body"><div class="number-line__board"><div class="number-line__scroll"><div class="number-line__track"><div class="number-line__rail"><span class="number-line__trail"></span><span class="number-line__marker">◆</span></div><ul class="number-line__fields" style="grid-template-columns:repeat(11,minmax(0,1fr))">'+Array.from({length:11},(_,i)=>'<li class="number-line__slot"><button type="button" class="number-line__field" data-number="'+i+'"><span class="number-line__value">'+i+'</span><span class="number-line__tick"></span></button></li>').join('')+'</ul></div></div></div></div></qst-task-card></qst-number-line>':'<qst-math-workbench><qst-task-card class="task-card--fill"><div class="task-card__top"><div class="task-card__question">Miss das benötigte Kabel: 12 Zentimeter.</div></div><div class="task-card__body"><div class="workbench instrument-mode"><div class="instrument-main"><div class="ruler direct-scale" tabindex="0" role="slider"><span class="marker"></span></div></div><div class="instrument-side"><output class="readout">0 cm</output></div></div></div><div class="task-card__actions"><button type="button" class="confirm" aria-label="Antwort prüfen">✓ Prüfen</button></div></qst-task-card></qst-math-workbench>';
 let fields={};const host=stage.firstElementChild,tracker={answerHelp:Probe.signal('none'),markAnswerHelp(){}},captured=[];
 globalThis.____inject=new Map([[Probe.DestroyRef,{onDestroy(){}}],[Probe.ElementRef,{nativeElement:host}],[Probe.ContentService,{assetUrl:(_c,id)=>id}],[Probe.GameSound,{play(){}}],[Probe.NarrationService,{spokenLine:()=>null,textFor:t=>t,taskHearingState:Probe.signal({mode:'read',audioFailed:false}),taskHearing:()=>({mode:'read',audioFailed:false}),stop(){},mode:()=> 'read'}],[Probe.EpisodeRun,{bindFinish:()=>o=>captured.push(o),attemptDuration:()=>200,trackInteraction:f=>Object.assign(fields,f)}],[Probe.LearningTracker,tracker]]);
 const game=line?new Probe.NumberLine():new Probe.MathWorkbench();game.config.set(line?{question:'Schiebe den Spielstein zur Station 4.',min:0,max:10,target:4,step:1,label_every:1,ui_skin:{preset:'wood'}}:{instrument:'ruler',question:'Miss das benötigte Kabel: 12 Zentimeter.',min:0,max:20,initial:0,increment:1,target_value:12,unit:'cm',ui_skin:{preset:'wood'}});game.context.set({});
 if(line){const track=host.querySelector('.number-line__track');track.style.minInlineSize=game.layout().minRem+'rem';for(const b of host.querySelectorAll('[data-number]'))b.addEventListener('click',e=>game.pickField(Number(b.dataset.number),e));}
 else{const scale=host.querySelector('.ruler');for(const [name,handler] of [['pointerdown',e=>game.scaleDown(e,false)],['pointermove',e=>game.scaleMove(e,false)],['pointerup',e=>game.scaleRelease(e,false)],['pointercancel',e=>game.dialEnd(e)],['lostpointercapture',e=>game.dialEnd(e)]])scale.addEventListener(name,handler);host.querySelector('.confirm').addEventListener('click',()=>game.confirm());}
 window.state=()=>({solved:game.solved(),attempts:fields.learningAttempts(),amount:line?null:game.amount(),outcomes:captured});
};
</script>`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qst-learning-p0-')),file=path.join(dir,'fixture.html');fs.writeFileSync(file,fixture);
const windows=[process.env.PROGRAMFILES,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean).map(d=>path.join(d,'Google/Chrome/Application/chrome.exe'));
const browser=process.env.CHROME_BIN||['/usr/bin/google-chrome','/usr/bin/chromium',...windows].find(x=>fs.existsSync(x));assert(browser,'local Chromium required');
const p=spawn(browser,['--headless','--no-sandbox','--disable-gpu','--disable-background-networking','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+path.join(dir,'profile'),'about:blank'],{stdio:['ignore','ignore','pipe']});
try {
 let port;for(let i=0;i<100&&!port;i++){try{port=fs.readFileSync(path.join(dir,'profile','DevToolsActivePort'),'utf8').split('\n')[0]}catch{await new Promise(r=>setTimeout(r,100))}}assert(port);
 const [tab]=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true})});
 let id=0;const inflight=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(inflight.has(m.id)){const [ok,fail]=inflight.get(m.id);inflight.delete(m.id);m.error?fail(Error(JSON.stringify(m.error))):ok(m.result)}});
 const cdp=(method,params={})=>new Promise((ok,fail)=>{const i=++id;inflight.set(i,[ok,fail]);ws.send(JSON.stringify({id:i,method,params}))});
 const js=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
 const box=async(sel,f=.5)=>js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.scrollIntoView({block:'nearest',inline:'nearest'});const r=e.getBoundingClientRect();return {x:r.x+r.width*${f},y:r.y+r.height/2,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width*${f},r.y+r.height/2)),bottom:r.bottom}})()`);
 const click=async(pos,touch)=>{assert(pos.hit,JSON.stringify(pos));if(touch){await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pos.x,y:pos.y}]});await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}else{await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:pos.x,y:pos.y,button:'left',clickCount:1});await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:pos.x,y:pos.y,button:'left',clickCount:1});}await new Promise(r=>setTimeout(r,400));};
 await cdp('Page.enable');await cdp('Page.navigate',{url:pathToFileURL(file).href});for(let i=0;i<50;i++){if(await js("typeof window.make==='function'"))break;await new Promise(r=>setTimeout(r,40))}
 for(const [w,h,touch] of [[393,750,true],[1280,720,false]]){
  await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:touch});await cdp('Emulation.setTouchEmulationEnabled',{enabled:touch});
  await js("make('line')");
  const rejectPos=await box('[data-number="2"]');
  if(touch){
    await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rejectPos.x,y:rejectPos.y,id:1},{x:rejectPos.x+5,y:rejectPos.y+5,id:2}]});
    await cdp('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  }else{
    await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:rejectPos.x,y:rejectPos.y,button:'right',clickCount:1});
    await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:rejectPos.x,y:rejectPos.y,button:'right',clickCount:1});
  }
  assert.equal((await js('state()')).attempts.length,0);
  await click(await box('[data-number="3"]'),touch);let a=await js('state()');assert.deepEqual(a.attempts.map(x=>[x.given,x.correct]),[['3',false]],JSON.stringify(await js('window.events')));assert(!a.solved);
  await click(await box('[data-number="4"]'),touch);a=await js('state()');assert.deepEqual(a.attempts.map(x=>[x.given,x.correct]),[['3',false],['4',true]]);assert(a.solved);assert.equal(a.outcomes.length,0);
  await js("make('math')");await new Promise(r=>setTimeout(r,350));const action=await box('.confirm');assert(action.h>=47.9&&action.bottom<=h+1&&action.hit,JSON.stringify(action));
  if(touch){const cancelled=await box('.ruler',.45);await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cancelled.x,y:cancelled.y}]});await cdp('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});const v=await js('state()');assert.equal(v.amount,0);assert.equal(v.attempts.length,0);}
  await click(await box('.ruler',.35),touch);a=await js('state()');assert.equal(a.amount,7);assert.equal(a.attempts.length,0);await click(await box('.confirm'),touch);a=await js('state()');assert.deepEqual(a.attempts.map(x=>[x.given,x.correct]),[['7',false]]);
  await click(await box('.ruler',.6),touch);a=await js('state()');assert.equal(a.amount,12);assert(!a.solved);assert.equal(a.attempts.length,1);await click(await box('.confirm'),touch);a=await js('state()');assert(a.solved);assert.deepEqual(a.attempts.map(x=>[x.given,x.correct]),[['7',false],['12',true]]);console.log(`${w}x${h} real ${touch?'touch':'mouse'} hit, committed answers and ${action.h}px visible check PASS`);
 }
 ws.close();
}finally{p.kill('SIGTERM');await new Promise(r=>setTimeout(r,150));fs.rmSync(dir,{recursive:true,force:true});}
console.log('PASS local Chromium actual pointer dispatch to NumberLine and Workbench handlers, production CSS/branch fixture, no live or physical-device claim.');
})().catch(err=>{console.error(err);process.exitCode=1;});
