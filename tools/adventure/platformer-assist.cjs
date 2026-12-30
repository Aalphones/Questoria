// Technical tests of the actual input-state machine. No production/browser playing.
const assert=require('node:assert/strict');
const path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({
  stdin:{contents:`export * from './events/platformer/controls';`,
    resolveDir:path.join(__dirname,'../../frontend/src/app/features'),loader:'ts'},
  bundle:true,write:false,platform:'node',format:'cjs',
});
const bundled={exports:{}};
new Function('module','exports',result.outputFiles[0].text)(bundled,bundled.exports);
const {PlatformerControls,isJumpSwipe}=bundled.exports;
function pointer(target,type,id,x=0,y=0){
  const e=new Event(type,{cancelable:true});
  Object.assign(e,{pointerId:id,clientX:x,clientY:y,button:0,pointerType:'touch'});
  target.dispatchEvent(e);
}
class Surface extends EventTarget{
  constructor(fail=false){super();this.fail=fail;this.ids=new Set();}
  setPointerCapture(id){if(this.fail)throw new Error('test capture failure');this.ids.add(id);}
  hasPointerCapture(id){return this.ids.has(id);}
  releasePointerCapture(id){this.ids.delete(id);pointer(this,'lostpointercapture',id);}
  setAttribute(){}
  getBoundingClientRect(){return {left:0,top:0,width:300,height:400};}
}
global.window=new EventTarget();
global.document=new EventTarget();
global.document.hidden=false;
global.HTMLElement=Surface;
let paused=0,playing=true,assist={enabled:false,direction:0,lastDirection:1};
const run=new Surface(),jump=new Surface(),stage=new Surface();
const c=new PlatformerControls({isPlaying:()=>playing,pauseRequested:()=>paused++,touchDetected:()=>{},keyboardDetected:()=>{},gestureMade:()=>{},assistChanged:s=>assist=s});
let detach=c.attach({run,jump,stage});
function read(dir,jump=false){assert.deepEqual(c.read(),{run:dir,isJumpHeld:jump});}
function key(type,code){const e=new Event(type,{cancelable:true});Object.assign(e,{code,repeat:false});window.dispatchEvent(e);}
read(0);
pointer(stage,'pointerdown',1,20,20);pointer(window,'pointerup',1,20,20);read(0); // classic canvas tap unchanged
c.setAssistedMode(true);
assert.deepEqual(assist,{enabled:true,direction:1,lastDirection:1});
read(1);read(1); // no automatic jumps
pointer(stage,'pointerdown',2,100,100);pointer(window,'pointerup',2,100,102);
read(1,true);read(1); // tap buffered only once
pointer(stage,'pointerdown',3,100,130);pointer(window,'pointermove',3,101,70);
read(1,true);read(1,true); // held swipe opens same jump/glide input
pointer(window,'pointerup',3,101,70);read(1);
pointer(stage,'pointerdown',4,100,160);pointer(window,'pointerup',4,100,105);read(1,true);read(1);
pointer(stage,'pointerdown',5,0,100);pointer(window,'pointermove',5,90,90);pointer(window,'pointerup',5,90,90);read(1);
pointer(window,'pointerup',99,5,5);read(1); // unrelated UI touch
pointer(stage,'pointerdown',6,100,100);pointer(window,'pointercancel',6,100,50);
read(0);assert(assist.enabled);assert.equal(paused,0); // no cancelled jump
c.toggleAssistedRun();read(1);
c.reverseAssistedRun();read(-1);assert.equal(assist.lastDirection,-1);
c.toggleAssistedRun();read(0);
c.toggleAssistedRun();read(-1); // remembers facing after stop
c.stopAssistedRun();read(0); // gate/fall safe-stop callback
c.reverseAssistedRun();read(1);
key('keydown','ArrowLeft');key('keyup','ArrowLeft');read(-1); // deliberate keyboard direction latch
key('keydown','ArrowDown');read(0);
c.toggleAssistedRun();read(-1);
c.releaseAll();read(0);assert(assist.enabled);assert.equal(assist.lastDirection,-1);
read(0); // game menu play should not restore old direction
c.toggleAssistedRun();read(-1);
window.dispatchEvent(new Event('blur'));assert.equal(paused,1);read(0);
c.toggleAssistedRun();read(-1);
document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));document.hidden=false;
assert.equal(paused,2);read(0);
c.setAssistedMode(false);read(0);assert(!assist.enabled);
pointer(run,'pointerdown',7,20);pointer(jump,'pointerdown',8,20);read(-1,true);
pointer(window,'pointerup',8,20);pointer(window,'pointerup',7,20);read(0);
playing=false;c.setAssistedMode(true);read(0);assert(assist.enabled);
playing=true;c.toggleAssistedRun();read(1);
detach();
assert.equal(run.ids.size+jump.ids.size+stage.ids.size,0);
const fails=new Surface(true);
detach=c.attach({run,jump,stage:fails});
c.toggleAssistedRun();read(1);
pointer(fails,'pointerdown',9,0,100);pointer(window,'pointerup',9,0,100);read(1,true);read(1);
c.setAssistedMode(false);detach();
// A held finger controls horizontal strength relative to the avatar and
// jumps when lifted diagonally. Window receives bubbled movement/capture
// fallback; the synthetic EventTargets do not produce browser propagation.
detach=c.attach({run,jump,stage});
c.setFingerMode(true);
pointer(stage,'pointerdown',10,170,160);
let follow=c.read();assert.equal(follow.run,1);assert(follow.runStrength>0);
pointer(window,'pointermove',10,275,90);
follow=c.read();assert.equal(follow.run,1);assert(follow.runStrength>=.8);assert(follow.isJumpHeld);
pointer(window,'pointermove',10,260,150);follow=c.read();assert(!follow.isJumpHeld);
pointer(window,'pointermove',10,15,145);follow=c.read();assert.equal(follow.run,-1);
pointer(window,'pointerup',10,15,145);read(0);
c.setFingerMode(false);detach();
assert(isJumpSwipe(5,-35,400));
assert(!isJumpSwipe(80,-35,400));
assert(!isJumpSwipe(0,-12,400));
console.log('Opt-in Auto-Lauf: klassische Eingabe, Tap/Swipe, Richtung, Halt, Menu/Blur/Visibility, Capture-Fallback geprüft.');
