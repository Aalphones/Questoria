const assert=require('node:assert/strict'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({stdin:{contents:"import '@angular/compiler'; export * from './features/events/assembly/board-navigation'; export * from './features/events/assembly/palette-drag'; export * from './features/events/assembly/pointer-input'; export * from './features/events/assembly/assembly'; export * from './features/events/creative/creative'; export * from './features/events/gesture/gesture-trace'; export * from './features/events/image-search/image-search'; export * from './features/events/interaction-scene/interaction-scene'; export * from './features/events/storybook/storybook'; export * from './features/events/trace-path/trace-path'; export * from './features/events/dialog/dialog'; export * from './ui/reward-stage/reward-stage';",resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const mod={exports:{}};new Function('module','exports',result.outputFiles[0].text)(mod,mod.exports);const m=mod.exports;
const signal=state=>Object.assign(()=>state,{set:x=>{state=x;},update:f=>{state=f(state);}});
let doc=global.document={hidden:false,body:null,activeElement:null,querySelectorAll:()=>[]};
class Element {
 constructor(tag='button',x=0,y=0){this.tagName=tag.toUpperCase();this.x=x;this.y=y;this.attrs={};this.children=[];this.parent=null;this.isConnected=true;this.events=[];this.count=0;this.listeners={};}
 append(v){this.children.push(v);v.parent=this;}
 contains(v){return v===this||this.children.some(c=>c.contains(v));}
 querySelectorAll(){return this.children.flatMap(c=>[c,...c.querySelectorAll()]);}
 querySelector(){return this.children[0]??null;}
 matches(q){return q.split(',').some(s=>s.trim().replace(/\[.*\]/,'')===this.tagName.toLowerCase());}
 closest(q){if(q.includes('details[open]')&&this.tagName==='DETAILS'&&this.open)return this;if(q.includes('.visually-hidden')&&this.hidden)return this;if(q.includes('[inert]')&&this.inert)return this;return this.parent?.closest(q)??null;}
 setAttribute(k,v){this.attrs[k]=v;} removeAttribute(k){delete this.attrs[k];} getAttribute(k){return this.attrs[k]??null;} hasAttribute(k){return Object.hasOwn(this.attrs,k);}
 getClientRects(){return this.hidden?[]:[{}];}getBoundingClientRect(){return {left:this.x,top:this.y,width:90,height:44,right:this.x+90,bottom:this.y+44};}
 focus(){doc.activeElement=this;}click(){this.count++;}addEventListener(k,f){this.listeners[k]=f;}removeEventListener(k){delete this.listeners[k];}
 dispatchEvent(e){e.target=this;this.events.push(e);for(let parent=this;parent;parent=parent.parent){parent.listeners[e.type]?.(e);}return !e.defaultPrevented;}
}
class Input extends Element {constructor(){super('input',200,0);this.type='range';this.value='4';}stepUp(){this.value=String(Number(this.value)+1);}stepDown(){this.value=String(Number(this.value)-1);}}
class Select extends Element {constructor(){super('select',300,0);this.options=[{},{}];this.selectedIndex=0;}}
class KEvent {constructor(type,opts={}){this.type=type;Object.assign(this,opts);this.defaultPrevented=false;}preventDefault(){this.defaultPrevented=true;}}
Object.assign(global,{Element,HTMLElement:Element,SVGElement:Element,HTMLInputElement:Input,HTMLSelectElement:Select,KeyboardEvent:KEvent,Event:KEvent,getComputedStyle:()=>({visibility:'visible',display:'flex',flexDirection:'row'})});
let pad=null;Object.defineProperty(global,'navigator',{value:{getGamepads:()=>pad?[pad]:[]},configurable:true});
const body=doc.body=new Element('body'),host=new Element('div'),inner=new Element('div');body.append(host);
const a=new Element('button',0,0),b=new Element('button',100,0),range=new Input(),select=new Select(),inert=new Element('button',400,0),canvas=new Element('svg',0,100),direct=new Element('button',100,100);
b.attrs.tabindex='-1';b.attrs['data-gamepad-target']='';inert.attrs.tabindex='-1';canvas.attrs['data-board-canvas']='';direct.attrs['data-gamepad-default']='';
for(const e of [a,b,range,select,inert,inner])host.append(e);inner.append(canvas);inner.append(direct);
let blocked=false,nav=new m.BoardNavigation(host,true,()=>blocked),nested=new m.BoardNavigation(inner,true);
const dispose=nav.attach(),close=nested.attach();clearInterval(nav.timer);clearInterval(nested.timer);
const make=(indices=[],mapping='standard')=>({connected:true,index:0,mapping,buttons:Array.from({length:16},(_,i)=>({pressed:indices.includes(i)})),axes:[0,0]});
function poll(indices=[]){pad=make(indices);nav.pad();nested.pad();}function pulse(x){poll(x);poll();}
a.focus();poll();pulse([0]);assert.equal(a.count,1);pulse([15]);assert.equal(doc.activeElement,b);assert(b.hasAttribute('data-gamepad-focus'));
range.focus();pulse([15]);assert.equal(range.value,'5');assert(range.events.some(e=>e.type==='input'));pulse([0]);assert(range.events.some(e=>e.key==='Enter'));
select.focus();pulse([15]);assert.equal(select.selectedIndex,1);
direct.focus();poll();pulse([0]);assert.equal(direct.count,1);
a.focus();blocked=true;poll([0]);blocked=false;poll([0]);poll();assert.equal(a.count,1);pulse([0]);assert.equal(a.count,2);
canvas.focus();poll();poll([0]);poll([0,15]);poll([0,1]);poll();assert(canvas.events.some(e=>e.key==='Escape'));assert(!canvas.events.some(e=>e.key==='Enter'));
doc.activeElement=body;poll();pulse([0]);assert.equal(direct.count,2);
pad=make([0],'');nav.pad();nested.pad();assert.equal(direct.count,2);close();dispose();
assert.equal(m.railIntent(45,4,true),'scroll');assert.equal(m.railIntent(2,-40,true),'drag');assert.equal(m.railIntent(2,40,false),'scroll');assert.equal(m.railIntent(40,2,false),'drag');assert.equal(m.railIntent(3,3,true),null);
const proto=Class=>Object.create(Class.prototype), key=(key,shift=false)=>{const target={};return {key,shiftKey:shift,target,currentTarget:target,preventDefault(){this.defaultPrevented=true;}}};
const g=proto(m.GestureTrace);let attempts=[],casts=[];
const spell={id:'line',label:'line',effect:{kind:'light'},path:[[.5,.5],[.8,.5]],anchored:true,tolerance:.055};
Object.assign(g,{spell:()=>spell,paths:()=>[spell.path],progress:signal(0),keyPoint:signal([.5,.5]),keyVisible:signal(false),keyDrawing:false,activePointer:null,points:signal([]),failed:signal(false),completed:signal([]),isDone:signal(false),attempted:{emit:v=>attempts.push(v)},casted:{emit:v=>casts.push(v)},pause:{isOpen:()=>false},endTracking(){}});
g.keyboard(key('ArrowRight',true));g.keyboard(key('Escape'));assert.equal(attempts.length,0);assert.equal(g.points().length,0);
g.keyPoint.set([.5,.5]);for(let i=0;i<12;i++)g.keyboard(key('ArrowRight',true));g.keyReleased(key('Shift'));assert.deepEqual(attempts,[true]);assert.equal(casts.length,1);
const search=proto(m.ImageSearch);const box={getBoundingClientRect:()=>({left:100,top:50,width:300,height:200}),querySelector(){return this;}};
let clicked=[];
Object.assign(search,{imageReady:signal(true),pause:{isOpen:()=>false},solved:()=>false,explore:()=>false,advanced:()=>false,pan:()=>({x:0,y:0}),keyCursor:signal({x:.5,y:.5}),keyCursorVisible:signal(false),cancelPan(){},registerTap:(x,y,w)=>clicked.push([x,y,w])});
const searchKey=k=>({key:k,currentTarget:box,preventDefault(){this.defaultPrevented=true;}});
search.moveKey(searchKey('ArrowRight'));assert.equal(clicked.length,0);search.moveKey(searchKey('Enter'));assert.equal(clicked.length,1);assert(Math.abs(clicked[0][0]-54)<1e-7);assert.equal(clicked[0][1],50);search.imageReady.set(false);search.moveKey(searchKey('Enter'));assert.equal(clicked.length,1);search.imageReady.set(true);
const scene=proto(m.InteractionScene);let applied=0;const action={id:'wash',tool:'sponge',gesture:'stroke'};
Object.assign(scene,{finished:false,pause:{isOpen:()=>false},choices:()=>[action],currentTool:()=>({id:'sponge'}),cells:Array.from({length:36},(_,i)=>i),hasCell:()=>false,apply:(a,cells)=>{applied+=cells.length;},notice:signal('')});
scene.alternative(action);assert.equal(applied,6);scene.alternative({...action,id:'foreign'});assert.equal(applied,6);
const reward=proto(m.RewardStage);let opens=0;const p=(id,x=10,y=10)=>({pointerId:id,clientX:x,clientY:y,isPrimary:true,button:0,currentTarget:{setPointerCapture(){}}});
Object.assign(reward,{tearStart:null,skipChestClick:false,opening:()=>false,paused:()=>false,open:()=>opens++});
reward.startTear(p(1));reward.cancelTear(p(2));assert(reward.tearStart);reward.cancelTear(p(1));reward.chestClick({detail:1});assert.equal(opens,0);reward.chestClick({detail:0});assert.equal(opens,1);

const rail={scrollWidth:300,clientWidth:100,scrollHeight:100,clientHeight:100,scrollLeft:80,scrollTop:0};
const captured=new Set(),surface={closest:()=>rail,setPointerCapture:id=>captured.add(id),hasPointerCapture:id=>captured.has(id),releasePointerCapture:id=>captured.delete(id)};
const pe=(x,y,type='touch')=>({pointerId:1,isPrimary:true,button:0,pointerType:type,clientX:x,clientY:y,currentTarget:surface,cancelable:true,preventDefault(){this.prevented=true;}});
const assembly=proto(m.Assembly);let picked=0;
Object.assign(assembly,{photoGrid:()=>false,labelledPieces:()=>false,sequenceArt:()=>undefined,pause:{isOpen:()=>false},done:()=>false,gesture:new m.PointerInput(),swallowClick:false,returning:signal(false),ghost:signal(null),snapped:signal(null),board:()=>({nativeElement:{getBoundingClientRect:()=>({left:0,top:0,right:240,bottom:200,width:240,height:200})}}),boardViewport:()=>null,activePart:()=>null,selected:()=>null,select:()=>picked++});
const first=pe(200,460);assembly.startDrag(first,{id:'part'});assert(!first.prevented);assembly.dragMove(pe(150,462));assert.equal(assembly.drag.scrolling,true);assembly.cancelDrag(pe(150,462));assert.equal(picked,0);assert(!captured.size);
assembly.startDrag(pe(200,460,'mouse'),{id:'part'});assembly.dragMove(pe(150,462,'mouse'));assert.equal(rail.scrollLeft,130);assembly.endDrag(pe(150,462,'mouse'));assert.equal(picked,0);
const creative=proto(m.Creative);let colors=0;
Object.assign(creative,{pause:{isOpen:()=>false},readOnly:()=>false,pointer:new m.PointerInput(),stirPointer:new m.PointerInput(),palettePointer:new m.PointerInput(),paletteGhost:signal(null),pickPalette:()=>colors++});
creative.paletteStart(pe(200,460),'color','red');creative.paletteMove(pe(150,462));assert(!creative.paletteGhost());creative.paletteCancel(pe(150,462));assert.equal(colors,0);assert(!captured.size);
creative.paletteStart(pe(200,460,'mouse'),'color','red');creative.paletteMove(pe(150,462,'mouse'));creative.paletteEnd(pe(150,462,'mouse'));assert.equal(colors,0);
creative.keyDrawing=false;creative.previewStroke=signal({points:[[.2,.2],[.4,.4]]});creative.cancelKeyboard();assert(creative.previewStroke());
const tool=proto(m.InteractionScene);let chosen=0;
Object.assign(tool,{pause:{isOpen:()=>false},finished:false,pointer:new m.PointerInput(),carry:signal(null),cursor:signal(null),touching:signal(null),chooseTool:()=>chosen++});
tool.toolStart(pe(200,460),'sponge');tool.pointerMove(pe(150,461));assert.equal(chosen,0);tool.pointerCancel(pe(150,461));assert(!captured.size);
const book=proto(m.Storybook);let turns=[];
Object.assign(book,{cutscene:()=>false,menu:{isOpen:()=>false},turn:n=>turns.push(n),swipeInput:{owns:()=>true},swiping:{x:200,y:100,width:400,time:0},clearSwipe(){this.swiping=undefined;},resumeDeferred(){},pageIndex:()=>1});
book.bookKey({key:'ArrowRight',target:null,preventDefault(){}});assert.deepEqual(turns,[1]);
book.swipeEnd({clientX:198,clientY:180});assert.deepEqual(turns,[1]);
book.swiping={x:200,y:100,width:400,time:0};book.swipeEnd({clientX:120,clientY:102});assert.deepEqual(turns,[1,1]);
book.cutscene=()=>true;book.bookKey({key:'ArrowRight',target:null,preventDefault(){}});assert.deepEqual(turns,[1,1]);book.swipeStart({});assert.equal(book.swiping,undefined);
const dialog=proto(m.Dialog);let dialogNext=0;
Object.assign(dialog,{document:{querySelector:()=>null},next:()=>dialogNext++,previous(){}});
dialog.onKey({key:'ArrowRight',target:null,preventDefault(){}});assert.equal(dialogNext,1);
const trace=proto(m.TracePath);Object.assign(trace,{keyDrawing:true,trail:signal([[.2,.2],[.4,.4]]),pointer:{active:false}});trace.cancelKeyboard();assert.deepEqual(trace.trail(),[]);assert(!trace.keyDrawing);
console.log('PASS actual BoardNavigation polling/semantic entry, nested ownership, held pause, roving focus, slider/selection/canvas B; assembly/creative/tool rail handlers, gesture keyboard stroke and cancellation, image cursor coordinates, trace cancellation, bounded scene alternative, storybook swipe, dialog key and reward cancel/keyboard.');
