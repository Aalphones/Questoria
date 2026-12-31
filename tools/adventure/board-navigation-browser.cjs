const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({entryPoints:[path.join(__dirname,'../../frontend/src/app/features/events/assembly/board-navigation.ts')],bundle:true,format:'iife',globalName:'Navigation',platform:'browser',write:false});
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'questoria-navigation-'));
const html=path.join(dir,'probe.html');
fs.writeFileSync(html,`<!doctype html><meta charset="utf-8"><style>button,input,summary,a,select{display:inline-block;width:90px;height:44px;margin:6px}.hide{display:none}.visually-hidden{position:absolute;width:1px;height:1px;overflow:hidden}dialog{min-width:220px}#inner{margin-top:100px}</style>
<div id="host"><button id="a">A</button><button id="b" tabindex="-1" data-gamepad-target>B</button><input id="range" type="range" min="0" max="10" value="4"><select id="select"><option>A</option><option>B</option></select><button id="excluded" tabindex="-1">Not selectable</button><div class="visually-hidden"><button id="hidden">Hidden</button></div><details id="details" class="qst-mechanic-options"><summary id="summary">Options</summary><button id="extra">Extra</button></details><div id="inner"><button id="direct" data-gamepad-default>Default</button><svg id="canvas" tabindex="0" data-board-canvas width="100" height="100"></svg></div></div><dialog id="modal"><button id="modalButton">Modal</button></dialog><pre id="result">pending</pre>
<script>${result.outputFiles[0].text}</script>
<script>
try{
const el=id=>document.getElementById(id);let count=0,innerCount=0,sliderInput=0,sliderEnter=0,canvasEscape=0;
el('a').onclick=()=>count++;el('direct').onclick=()=>innerCount++;
el('range').oninput=()=>sliderInput++;el('range').onkeydown=e=>{if(e.key==='Enter'){sliderEnter++;e.preventDefault()}};
el('canvas').onkeydown=e=>{if(e.key==='Escape'){canvasEscape++;e.preventDefault()}};
const check=(value,message)=>{if(!value)throw Error(message)};
let pad=null;Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>pad?[pad]:[]});
const make=(indices=[],mapping='standard')=>({connected:true,index:0,mapping,buttons:Array.from({length:16},(_,i)=>({pressed:indices.includes(i)})),axes:[0,0]});
let blocked=false;
const outer=new Navigation.BoardNavigation(el('host'),true,()=>blocked),nested=new Navigation.BoardNavigation(el('inner'),true);
const dispose=outer.attach(),closeNested=nested.attach();clearInterval(outer.timer);clearInterval(nested.timer);
function poll(indices=[]){pad=make(indices);outer.pad();nested.pad();}
function pulse(indices){poll(indices);poll([])}
el('a').focus();poll();pulse([0]);check(count===1,'native button A once');
pulse([15]);check(document.activeElement===el('b'),'roving explicit gamepad target');
el('range').focus();pulse([15]);check(el('range').value==='5'&&sliderInput===1,'native range adjusts/input');
pulse([0]);check(sliderEnter===1,'range A uses semantic Enter');
el('select').focus();pulse([15]);check(el('select').selectedIndex===1,'native select adjustment');
el('summary').focus();pulse([0]);check(el('details').open,'summary A opens');
el('extra').focus();pulse([1]);check(!el('details').open,'B closes options');
el('direct').focus();poll();pulse([0]);check(innerCount===1,'nested no duplicate');
el('a').focus();el('modal').showModal();poll();pulse([0]);check(count===1,'external modal blocks outer');
el('modal').close();poll();el('a').focus();blocked=true;poll([0]);blocked=false;poll([0]);poll([]);check(count===1,'held on resume cannot activate');
pulse([0]);check(count===2,'next fresh A activates');
el('canvas').focus();poll();poll([0]);poll([0,15]);poll([0,1]);poll([]);check(canvasEscape===1,'canvas B cancels without activation');
document.activeElement.blur();poll();pulse([0]);check(innerCount===2,'default visible direct action');
closeNested();dispose();el('result').textContent='PASS';
}catch(e){document.getElementById('result').textContent='FAIL '+e.message+' '+e.stack}
</script>`);
const chrome=process.env.CHROMIUM??'/usr/bin/chromium';
try{
 const proc=spawnSync(chrome,['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--disable-background-networking','--virtual-time-budget=3000','--dump-dom','file://'+html],{encoding:'utf8',timeout:45000,maxBuffer:8*1024*1024});
 if(proc.error)throw proc.error;
 const marker=proc.stdout.match(/<pre id="result">([^<]+)<\/pre>/)?.[1];
 assert.equal(marker,'PASS',marker??proc.stderr.slice(-1200));
 console.log('PASS actual Chromium DOM: semantic controller focus/activation, roving target, range/select, modal, B, held resume, nested owner and explicit default.');
}finally{fs.rmSync(dir,{recursive:true,force:true});}
