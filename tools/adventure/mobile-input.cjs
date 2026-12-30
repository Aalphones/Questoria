// Technical input state/geometry tests; no gameplay, browser or production calls.
const assert=require('node:assert/strict');
const path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({
  stdin:{contents:`export * from './events/platformer/controls';
    export * from './events/pokemon-catch/pokemon-catch.types';
    export * from './events/gesture/stroke-input';
    export * from './events/image-search/pointer-geometry';`,
    resolveDir:path.join(__dirname,'../../frontend/src/app/features'),loader:'ts'},
  bundle:true,write:false,platform:'node',format:'cjs',
});
const bundled={exports:{}};
new Function('module','exports',result.outputFiles[0].text)(bundled,bundled.exports);
const {PlatformerControls,runActionAt,estimateFlick,appendStroke,drawingPoint,panAtFocalPoint,isPointerTap}=bundled.exports;
function pointer(target,type,id,x=0,button=0){const e=new Event(type,{cancelable:true});Object.assign(e,{pointerId:id,clientX:x,button,pointerType:'touch'});target.dispatchEvent(e);}
class Surface extends EventTarget{
  constructor(fail=false){super();this.fail=fail;this.ids=new Set();this.attrs={};}
  setPointerCapture(id){if(this.fail)throw new Error('test capture failure');this.ids.add(id);}
  hasPointerCapture(id){return this.ids.has(id);}
  releasePointerCapture(id){this.ids.delete(id);pointer(this,'lostpointercapture',id);}
  setAttribute(name,val){this.attrs[name]=val;}
  getBoundingClientRect(){return {left:0,width:200};}
}
global.window=new EventTarget();
global.document=new EventTarget();
global.document.hidden=false;
let paused=0,playing=true;
const run=new Surface(),jump=new Surface();
const c=new PlatformerControls({isPlaying:()=>playing,pauseRequested:()=>paused++,touchDetected:()=>{},keyboardDetected:()=>{},gestureMade:()=>{}});
let detach=c.attach({run,jump});
pointer(run,'pointerdown',1,20);pointer(jump,'pointerdown',2,20);
assert.deepEqual(c.read(),{run:-1,isJumpHeld:true});
pointer(jump,'pointercancel',2);
assert.deepEqual(c.read(),{run:-1,isJumpHeld:false});
assert.equal(paused,0);
pointer(run,'pointermove',1,103);
assert.equal(c.read().run,-1); // hysteresis at center
pointer(run,'pointermove',1,120);
assert.equal(c.read().run,1);
pointer(run,'lostpointercapture',1);
assert.deepEqual(c.read(),{run:0,isJumpHeld:false});
pointer(jump,'pointerdown',3);pointer(jump,'pointerup',3);
assert(c.read().isJumpHeld);assert(!c.read().isJumpHeld); // quick tap buffered
pointer(jump,'pointerdown',4);pointer(jump,'pointercancel',4);
assert(!c.read().isJumpHeld); // cancellation doesn't jump
pointer(run,'pointerdown',5,0,2);
assert.equal(c.read().run,0); // right button ignored
playing=false;
pointer(run,'pointerdown',6,10);assert.equal(c.read().run,0);
playing=true;
pointer(run,'pointerdown',7,180);pointer(jump,'pointerdown',8);
window.dispatchEvent(new Event('blur'));assert.equal(paused,1);
assert.deepEqual(c.read(),{run:0,isJumpHeld:false});assert.equal(run.ids.size+jump.ids.size,0);
detach();
const fails=new Surface(true);
detach=c.attach({run:fails,jump});
pointer(fails,'pointerdown',9,0);
assert.equal(c.read().run,-1);
pointer(window,'pointerup',9);assert.equal(c.read().run,0);
detach();
assert.equal(runActionAt(run,100,'right'),'right');

const samples=[{x:0,y:0,time:0},{x:0,y:-18,time:80}];
assert(estimateFlick(samples,{x:0,y:-18},300,true));
assert.equal(estimateFlick(samples,{x:0,y:-18},300,false),null);
assert.equal(estimateFlick(samples,{x:0,y:-2},300,true),null);
const drag=estimateFlick([{x:0,y:0,time:0},{x:0,y:-120,time:1200}],{x:0,y:-120},300,true);
assert.equal(drag.y,-120);assert.equal(drag.distance,0);
const fast=estimateFlick([{x:0,y:0,time:0},{x:30,y:-60,time:65}],{x:30,y:-60},360,true);
assert(fast.x>30&&fast.y<-60);
assert.equal(estimateFlick([{x:0,y:0,time:10}],{x:0,y:0},300,true),null);

assert.deepEqual(drawingPoint(120,80,{left:20,top:30,width:200,height:100}),[.5,.5]);
assert.deepEqual(drawingPoint(20,30,{left:20,top:30,width:200,height:100}),[0,0]);
const stroke=appendStroke([],Array.from({length:2500},(_,i)=>[i/2500,i%2]));
assert(stroke.length<=1024);assert.deepEqual(stroke.at(-1),[2499/2500,1]);
assert.deepEqual(appendStroke([[0,0]],[[.0001,0],[.5,.5]]),[[0,0],[.5,.5]]);

assert.deepEqual(panAtFocalPoint({x:10,y:15},2,2,{x:0,y:0},{x:20,y:-10}),{x:30,y:5});
assert.deepEqual(panAtFocalPoint({x:0,y:0},1,2,{x:40,y:20},{x:40,y:20}),{x:-40,y:-20});
assert(isPointerTap({x:10,y:10},{x:14,y:12},false,true,false));
assert(!isPointerTap({x:10,y:10},{x:14,y:12},true,true,false));
assert(!isPointerTap({x:10,y:10},{x:14,y:12},false,false,false));
assert(!isPointerTap({x:10,y:10},{x:14,y:12},false,true,true));
assert(!isPointerTap({x:10,y:10},{x:30,y:10},false,true,false));
console.log('Mobile Input: Pointer capture/release/cancel/fallback, simultanes Laufen+Sprung, Flick, Striche, Pinch und Tap-Isolation bestanden.');
