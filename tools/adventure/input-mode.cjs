// Service state, standard pad mapping and platformer control state. No browser/Prod.
const assert=require('node:assert/strict');
const path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
(async()=>{
  const bundle=await esbuild.build({
    stdin:{contents:`export * from './services/input-mode.service'; export * from './features/events/platformer/controls';`,
      resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},
    bundle:true,write:false,platform:'node',format:'cjs',
    plugins:[{name:'angular-test-di',setup(build){
      build.onResolve({filter:/^@angular\/core$/},()=>({path:'test-di',namespace:'mock'}));
      build.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:`
        export const Injectable=()=>type=>type;
        export const signal=v=>{const f=()=>v;f.set=n=>v=n;f.asReadonly=()=>f;return f};
        export class DestroyRef{};export class NgZone{};
        export const inject=t=>t===DestroyRef?{onDestroy:fn=>globalThis.cleanup=fn}:{runOutsideAngular:fn=>fn()};
      `}));
    }}]
  });
  const result={exports:{}};
  new Function('module','exports',bundle.outputFiles[0].text)(result,result.exports);
  const {InputModeService,standardGamepad,pulseHaptic,PlatformerControls}=result.exports;
  global.window=new EventTarget();
  global.document=new EventTarget();document.hidden=false;
  global.Element=class Element{closest(){return false;}};
  global.matchMedia=query=>({matches:query==='(pointer: coarse)'||query==='(any-pointer: coarse)'});
  let frames=new Map(),timers=new Map(),seq=0,pads=[],buzz=0;
  const realSetTimeout=global.setTimeout,realClearTimeout=global.clearTimeout;
  global.setTimeout=(fn,ms)=>{assert.equal(ms,250);timers.set(++seq,fn);return seq;};
  global.clearTimeout=id=>timers.delete(id);
  Object.defineProperty(global,'navigator',{configurable:true,value:{getGamepads:()=>pads,vibrate:()=>{buzz++;return true;}}});
  global.requestAnimationFrame=fn=>{frames.set(++seq,fn);return seq;};
  global.cancelAnimationFrame=id=>frames.delete(id);
  const tick=()=>{const work=[...frames,...timers];frames.clear();timers.clear();work.forEach(([,fn])=>fn());};
  const touch=()=>{const event=new Event('pointerdown');Object.assign(event,{pointerType:'touch'});window.dispatchEvent(event);};
  const pad=(axes=[0,0],pressed=[],mapping='standard')=>({index:0,connected:true,mapping,axes,buttons:Array.from({length:17},(_,i)=>({pressed:pressed.includes(i),value:pressed.includes(i)?1:0}))});
  const mode=new InputModeService();
  assert.equal(mode.mode(),'touch');assert(mode.showTouchControls());assert.equal(frames.size,0);assert.equal(timers.size,1);
  window.dispatchEvent(Object.assign(new Event('keydown'),{key:'ArrowRight'}));
  assert.equal(mode.mode(),'keyboard');assert(!mode.showTouchControls());
  touch();assert.equal(mode.mode(),'touch');
  pads=[pad([],[],'')];tick();assert.equal(mode.mode(),'touch');assert.equal(standardGamepad(pads),null);
  pads=[pad()];window.dispatchEvent(new Event('gamepadconnected'));assert.equal(frames.size,1);assert.equal(timers.size,0);assert.equal(mode.mode(),'gamepad');assert(!mode.showTouchControls());assert(mode.showTouchControls(false));
  mode.toggleTouchControls();assert(mode.showTouchControls());mode.toggleTouchControls();assert(!mode.showTouchControls());
  touch();tick();assert.equal(mode.mode(),'touch');
  pads=[pad([0.3,0])];tick();assert.equal(mode.mode(),'touch'); // stick drift
  pads=[pad([.9,0])];tick();assert.equal(mode.mode(),'gamepad');
  touch();tick();assert.equal(mode.mode(),'touch'); // held stick no modality stealing
  pads=[pad()];tick();assert.equal(mode.mode(),'touch'); // release alone does not steal
  pads=[pad([0,0],[0])];tick();assert.equal(mode.mode(),'gamepad');
  pads=[];window.dispatchEvent(new Event('gamepaddisconnected'));assert.equal(frames.size,0);assert.equal(timers.size,1);assert.equal(mode.mode(),'touch');assert(mode.showTouchControls());
  window.dispatchEvent(Object.assign(new Event('pointerdown'),{pointerType:'mouse'}));assert.equal(mode.device(),'mouse');assert.equal(mode.mode(),'keyboard');
  window.dispatchEvent(Object.assign(new Event('keydown'),{key:'Tab'}));assert.equal(mode.device(),'keyboard');
  pads=[pad(),{...pad(),index:1,id:'second'}];tick();assert(mode.controllerConnected());
  pads=[pad(),{...pad([.9,0]),index:1,id:'second'}];tick();assert.equal(mode.gamepad().index,1);
  window.dispatchEvent(new Event('blur'));assert.equal(mode.gamepad(),null);
  window.dispatchEvent(new Event('focus'));assert.equal(mode.gamepad().index,1);
  document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));assert.equal(mode.gamepad(),null);
  document.hidden=false;document.dispatchEvent(new Event('visibilitychange'));assert.equal(mode.gamepad().index,1);
  touch();pulseHaptic();assert(buzz>=1);
  cleanup();assert.equal(frames.size,0);assert.equal(timers.size,0);global.setTimeout=realSetTimeout;global.clearTimeout=realClearTimeout;

  const controls=new PlatformerControls({isPlaying:()=>true,pauseRequested:()=>{paused++},touchDetected:()=>{},keyboardDetected:()=>{},gestureMade:()=>{}});
  let paused=0;
  controls.updateGamepad(pad());controls.updateGamepad(pad([1,0],[0]));
  assert.deepEqual(controls.read(),{run:1,isJumpHeld:true});
  controls.updateGamepad(pad([1,0]));assert.deepEqual(controls.read(),{run:1,isJumpHeld:false});
  controls.updateGamepad(null);assert.deepEqual(controls.read(),{run:0,isJumpHeld:false});
  controls.updateGamepad(pad([1,0],[0]));assert.deepEqual(controls.read(),{run:0,isJumpHeld:false}); // reconnect requires neutral
  controls.updateGamepad(pad());controls.updateGamepad(pad([0,0],[14]));
  assert.equal(controls.read().run,-1);
  controls.updateGamepad(pad([0,0],[14]),false);assert.equal(controls.read().run,0);
  controls.updateGamepad(pad(),false);controls.updateGamepad(pad([0,0],[15]));
  assert.equal(controls.read().run,0); // handover requires neutral
  controls.updateGamepad(pad());controls.updateGamepad(pad([0,0],[15]));assert.equal(controls.read().run,1);
  controls.setAssistedMode(true);controls.updateGamepad(pad());controls.updateGamepad(pad([0,1]));
  assert.equal(controls.read().run,0);
  controls.updateGamepad(pad());controls.updateGamepad(pad([0,0],[15]));
  assert.equal(controls.read().run,1);
  controls.updateGamepad(pad([0,0],[9]));assert.equal(paused,2);assert.equal(controls.read().run,0);
  // Haptic helper rate-limits and never throws on unsupported hardware.
  assert(buzz>=1);const before=buzz;pulseHaptic();pulseHaptic();assert(buzz-before<=1);
  console.log('Input modality, controller attach/detach, platformer actions and haptics: passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
