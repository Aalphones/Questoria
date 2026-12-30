// Shared screen-space camera regression. Pure geometry and simulated input events only.
const assert=require('node:assert/strict');
const path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({stdin:{contents:`export * from './services/strategy-core/viewport-geometry';export * from './features/city/canvas/city-projection';export * from './features/city/canvas/city-gestures';export * from './features/events/strategy/strategy-gestures';`,resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const mod={exports:{}};new Function('module','exports',result.outputFiles[0].text)(mod,mod.exports);
const {anchoredOffset,pinchStep,zoomed,panned,fromScreen,toScreen,toWorld,cellAt,CityGestures,StrategyGestures}=mod.exports;
const close=(a,b)=>{assert.ok(Math.abs(a.x-b.x)<1e-8);assert.ok(Math.abs(a.y-b.y)<1e-8);};
const view={width:400,height:300},camera={x:170,y:100,zoom:.8},a={x:110,y:90};
close(fromScreen(camera,view,a),fromScreen(zoomed(camera,view,1.3,a),view,a));
const step=pinchStep({x:100,y:100},{x:120,y:140},{x:50,y:70});
const p=fromScreen(camera,view,step.anchor),newCam=panned(zoomed(camera,view,step.factor,step.anchor),step.delta.x,step.delta.y);
close(toScreen(newCam,view,p),{x:step.anchor.x+step.delta.x,y:step.anchor.y+step.delta.y});
const offset={x:-43,y:19},center={x:100,y:65},scaled=anchoredOffset(offset,center,step.factor);
const world={x:center.x-offset.x,y:center.y-offset.y};
close({x:world.x*step.factor+scaled.x,y:world.y*step.factor+scaled.y},center);
assert.deepEqual(cellAt(toWorld(1.5,2.5)),{x:1,y:2});
assert.equal(pinchStep({x:0,y:0},{x:1,y:1},{x:0,y:0}).factor,1);
global.window=new EventTarget();global.document=new EventTarget();document.hidden=false;
class View extends EventTarget{getBoundingClientRect(){return {left:20,top:10,width:400,height:300};}setPointerCapture(){}hasPointerCapture(){return false;}}
function emit(target,type,id,x,y){const e=new Event(type,{cancelable:true});Object.assign(e,{pointerId:id,clientX:x,clientY:y,button:0,pointerType:'touch'});target.dispatchEvent(e);}
function record(City){
 const element=new View(),log=[],taps=[];
 const handlers={tap:p=>taps.push(p),pan:(x,y)=>log.push(['pan',x,y]),zoom:(f,a)=>log.push(['zoom',f,a]),begin:()=>false, dragTo:()=>{},finish:()=>{},abort:()=>{},coast:()=>{},isHot:()=>false,cursorChanged:()=>{}};
 const g=City?new CityGestures(handlers):new StrategyGestures(handlers);
 const dispose=g.attach(element),moving=City?element:window;
 emit(element,'pointerdown',1,70,80);emit(element,'pointerdown',2,120,110);
 emit(moving,'pointermove',2,140,150);emit(moving,'pointerup',2,140,150);emit(moving,'pointerup',1,70,80);
 dispose();assert.equal(taps.length,0);return log;
}
assert.deepEqual(record(true),record(false));assert.deepEqual(record(true),[['zoom',step.factor,step.anchor],['pan',step.delta.x,step.delta.y]]);
console.log('PASS: shared moving pinch, stationary anchors, isometric inverse, zero-distance guard and actual gesture handler parity.');
