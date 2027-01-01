import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PlatformerGame} from '../../frontend/src/app/features/events/platformer/platformer-game';
import {readLevel} from '../../frontend/src/app/features/events/platformer/platformer.types';
import {climbLook} from '../../frontend/src/app/features/events/platformer/climb-look';
import {NEW_CLIMB} from '../../frontend/src/app/features/events/platformer/climb-progress';
import {NO_SKILLS} from '../../frontend/src/app/features/events/platformer/skills';

// Real game constructor, listeners, prepare/play/pause, fixed-step clock and
// physics. Only the pixel painter and browser surface APIs are test doubles.
class Surface extends EventTarget {
  width=400;height=300;
  readonly ids=new Set<number>();readonly attrs=new Map<string,string>();
  getBoundingClientRect(){return {left:0,top:0,width:400,height:300};}
  getContext(){return {canvas:this};}
  setPointerCapture(id:number){this.ids.add(id);}
  hasPointerCapture(id:number){return this.ids.has(id);}
  releasePointerCapture(id:number){this.ids.delete(id);}
  setAttribute(k:string,v:string){this.attrs.set(k,v);}
  closest(){return null;}
}
class Button extends Surface{}
const windowMock=new EventTarget(),documentMock=Object.assign(new EventTarget(),{hidden:false,createElement:()=>new Surface()});
let nextFrame=0,time=0;
const frames=new Map<number,FrameRequestCallback>();
Object.assign(globalThis,{
  window:windowMock,document:documentMock,HTMLElement:Surface,HTMLButtonElement:Button,
  matchMedia:()=>({matches:false}),ResizeObserver:class {observe(){}disconnect(){}},
  requestAnimationFrame:(cb:FrameRequestCallback)=>{frames.set(++nextFrame,cb);return nextFrame;},
  cancelAnimationFrame:(id:number)=>frames.delete(id),
});
const fire=(target:EventTarget,type:string,data:Record<string,unknown>)=>{const e=new Event(type,{cancelable:true});Object.assign(e,data);target.dispatchEvent(e);return e;};
const down=(code:string,repeat=false,extra={})=>fire(windowMock,'keydown',{code,repeat,ctrlKey:false,metaKey:false,altKey:false,isComposing:false,...extra});
const up=(code:string)=>fire(windowMock,'keyup',{code});
const pointer=(id:number,x:number,y:number)=>({pointerId:id,clientX:x,clientY:y,pointerType:'touch',button:0});
const paintFrames=(n:number)=>{for(let i=0;i<n;i++){time+=17;const todo=[...frames];frames.clear();for(const [,cb] of todo)cb(time);}};
const flat=Array.from({length:10},(_,i)=>i===6?'.S.................................T....':i>=7?'#'.repeat(40):'.'.repeat(40));
const actual=process.argv[2]?JSON.parse(readFileSync(process.argv[2],'utf8')) as {id:string;level:string[]}[]:[];
const pad=(pressed:number[]=[],axes=[0,0]):Gamepad=>({index:0,id:'probe-pad',mapping:'standard',connected:true,axes,buttons:Array.from({length:17},(_,i)=>({pressed:pressed.includes(i),value:pressed.includes(i)?1:0,touched:pressed.includes(i)}))} as unknown as Gamepad);
function create(rows:string[]=flat){
  const canvas=new Surface(),stock=new Surface(),run=new Surface(),jump=new Surface();
  let currentPad:Gamepad|null=null,activePad=false,pauses=0;
  const noop=()=>undefined;
  const game=new PlatformerGame({canvas:canvas as any,context:canvas.getContext() as any,stock:stock as any,controls:{run:run as any,jump:jump as any,stage:canvas as any}},
    {level:readLevel(rows),labels:[],colors:{} as any,look:climbLook(undefined,x=>x),lines:[],save:NEW_CLIMB,foundBefore:[],skills:NO_SKILLS,perks:{}},
    {findsChanged:noop,gateChanged:noop,answered:noop,lineReached:noop,segmentsFinished:noop,progressMade:noop,finished:noop,pauseRequested:()=>{pauses++;game.pause();},sounded:noop,touchDetected:noop,keyboardDetected:noop,gamepad:()=>currentPad,gamepadActive:()=>activePad});
  // Testing actual simulation, not Canvas pixels. Preserve the renderer's real
  // construction, lifetime and resize paths, but don't emulate paint methods.
  const internals=game as any;internals.renderer.render=noop;
  return {game,canvas,run,jump,position:()=>internals.stage.state.x,input:()=>internals.controls.read(),pad:(p:Gamepad|null,active:boolean)=>{currentPad=p;activePad=active;},pauses:()=>pauses};
}
async function main(){
  for(const key of ['ArrowRight','KeyD']){
    const t=create();await t.game.prepare();t.game.play();t.game.setFingerMode(true,false); // initial desktop mouse device
    const x=t.position();assert(down(key).defaultPrevented);
    t.game.setFingerMode(false,false); // effect after the first DOM keydown
    down(key,true);down(key,true);paintFrames(20);
    assert(t.position()>x+.2,`${key}: first direction must survive auto device transition`);
    assert.equal(t.input().run,1);up(key);assert.equal(t.input().run,0);t.game.destroy();
  }
  // Loading-held direction survives only if still actually held when play begins.
  const loaded=create();assert(down('ArrowRight').defaultPrevented);await loaded.game.prepare();loaded.game.play();loaded.game.setFingerMode(false,false);let x=loaded.position();paintFrames(15);assert(loaded.position()>x+.2);up('ArrowRight');loaded.game.destroy();
  const released=create();down('KeyD');up('KeyD');assert(!down('Space').defaultPrevented);assert(!down('ArrowRight',false,{ctrlKey:true}).defaultPrevented);await released.game.prepare();released.game.play();assert.equal(released.input().run,0);assert(!released.input().isJumpHeld);released.game.destroy();
  const blurred=create();down('ArrowRight');fire(windowMock,'blur',{});assert.equal(blurred.pauses(),1);await blurred.game.prepare();blurred.game.play();assert.equal(blurred.input().run,0);blurred.game.destroy();
  const paused=create();await paused.game.prepare();paused.game.play();down('KeyD');paused.game.pause();paused.game.play();down('KeyD',true);assert.equal(paused.input().run,0);up('KeyD');down('KeyD');assert.equal(paused.input().run,1);paused.game.setFingerMode(true);assert.equal(paused.input().run,0);up('KeyD');paused.game.destroy();
  // Fresh touch ownership is not cancelled by automatic selection or release
  // of the other pointer; explicit pause still cancels it.
  const touch=create();await touch.game.prepare();touch.game.play();fire(touch.canvas,'pointerdown',pointer(1,370,180));touch.game.setFingerMode(true,false);assert.equal(touch.input().run,1);fire(windowMock,'pointerup',pointer(1,370,180));assert.equal(touch.input().run,0);fire(touch.run,'pointerdown',pointer(2,340,180));fire(touch.jump,'pointerdown',pointer(3,10,180));assert.deepEqual(touch.input(),{run:1,isJumpHeld:true});fire(windowMock,'pointercancel',pointer(3,10,180));assert.deepEqual(touch.input(),{run:1,isJumpHeld:false});touch.game.pause();assert.equal(touch.input().run,0);touch.game.destroy();
  // Actual classic mobile pad at first touch, with independent simultaneous
  // movement/jump ownership and a clean reacquire after release.
  const classic=create();await classic.game.prepare();classic.game.play();
  fire(classic.run,'pointerdown',pointer(11,340,180));
  classic.game.setFingerMode(false,false);
  assert.equal(classic.input().run,1);x=classic.position();paintFrames(15);
  assert(classic.position()>x+.15);
  fire(classic.jump,'pointerdown',pointer(12,10,180));assert.deepEqual(classic.input(),{run:1,isJumpHeld:true});
  fire(windowMock,'pointerup',pointer(11,340,180));assert.deepEqual(classic.input(),{run:0,isJumpHeld:true});
  fire(classic.run,'pointerdown',pointer(13,40,180));assert.deepEqual(classic.input(),{run:-1,isJumpHeld:true});
  fire(windowMock,'pointercancel',pointer(12,10,180));assert.deepEqual(classic.input(),{run:-1,isJumpHeld:false});
  fire(windowMock,'pointerup',pointer(13,40,180));assert.deepEqual(classic.input(),{run:0,isJumpHeld:false});classic.game.destroy();
  // Standard pad's neutral guard, then first active stick remains held across
  // the adaptive mode change; disconnect still requests pause.
  const controller=create();await controller.game.prepare();controller.game.play();controller.game.setFingerMode(true,false);controller.pad(pad(),true);paintFrames(2);controller.pad(pad([],[1,0]),true);paintFrames(2);controller.game.setFingerMode(false,false);assert.equal(controller.input().run,1);controller.pad(null,false);paintFrames(1);assert.equal(controller.pauses(),1);assert.equal(controller.input().run,0);controller.game.destroy();
  // Optional actual live course data remains outside the repository. Each
  // first move on the real terrain must advance without a second keydown.
  for(const fixture of actual){const t=create(fixture.level);await t.game.prepare();t.game.play();t.game.setFingerMode(true,false);x=t.position();down('ArrowRight');t.game.setFingerMode(false,false);paintFrames(12);assert(t.position()>x+.15,`${fixture.id}: real authored starting terrain`);up('ArrowRight');t.game.destroy();}
  console.log(`Platformer startup: held first ArrowRight/KeyD, preload→play/release/blur, explicit switch/pause, touch/pad, actual ${actual.length} optional courses PASS`);
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
