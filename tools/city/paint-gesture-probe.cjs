const assert=require('node:assert/strict'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({stdin:{contents:"export * from './features/city/canvas/city-gestures';export * from './services/strategy-core/grid-paint';",resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const mod={exports:{}};new Function('module','exports',result.outputFiles[0].text)(mod,mod.exports);
const {CityGestures,appendPaintStroke,paintAnchors}=mod.exports;
const win=new EventTarget(),doc=new EventTarget();doc.defaultView=win;doc.hidden=false;
class View extends EventTarget{ownerDocument=doc;getBoundingClientRect(){return {left:0,top:0,width:400,height:300};}setPointerCapture(){throw Error('capture fallback')}hasPointerCapture(){return false;}focus(){}}
function emit(target,type,id,x,y,button=0){const e=new Event(type,{cancelable:true});Object.assign(e,{pointerId:id,clientX:x,clientY:y,button,pointerType:button===1?'mouse':'touch'});target.dispatchEvent(e);}
const view=new View(),log=[];
const handlers={tap:()=>log.push('tap'),pan:()=>log.push('pan'),zoom:()=>log.push('zoom'),begin:()=>{log.push('begin');return true;},dragTo:()=>log.push('stroke'),finish:()=>log.push('commit'),abort:()=>log.push('abort'),coast:()=>{},isHot:()=>false,cursorChanged:()=>{}};
const detach=new CityGestures(handlers).attach(view);
emit(view,'pointerdown',1,10,10);emit(win,'pointermove',1,110,10);emit(win,'pointerup',1,110,10);
assert.deepEqual(log,['begin','stroke','commit']);log.length=0;
emit(view,'pointerdown',1,10,10);emit(win,'pointermove',1,110,10);emit(view,'pointerdown',2,130,20);emit(win,'pointermove',2,180,30);emit(win,'pointerup',2,180,30);emit(win,'pointerup',1,110,10);
assert(log.includes('abort')&&log.includes('zoom')&&!log.includes('commit')&&!log.includes('tap'));log.length=0;
emit(view,'pointerdown',1,10,10);emit(win,'pointermove',1,110,10);emit(win,'pointercancel',1,110,10);
assert.deepEqual(log,['begin','stroke','abort']);log.length=0;
emit(view,'pointerdown',1,10,10,1);emit(win,'pointermove',1,110,10,1);emit(win,'pointerup',1,110,10,1);
assert.deepEqual(log,['pan']);log.length=0;
emit(view,'pointerdown',1,10,10);emit(win,'pointerup',1,450,10);assert.deepEqual(log,[]);
emit(view,'pointerdown',1,10,10);emit(win,'pointermove',1,110,10);emit(win,'pointermove',1,450,10);emit(win,'pointerup',1,100,10);assert.deepEqual(log,['begin','stroke','abort']);log.length=0;
emit(view,'pointerdown',1,10,10);emit(win,'pointermove',1,110,10);win.dispatchEvent(new Event('blur'));emit(win,'pointerup',1,110,10);assert.deepEqual(log,['begin','stroke','abort']);log.length=0;
emit(view,'pointerdown',1,10,10);emit(win,'pointermove',1,110,10);doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));emit(win,'pointerup',1,110,10);assert.deepEqual(log,['begin','stroke','abort']);detach();
const cells=appendPaintStroke([], {x:0,y:0},{x:7,y:0});
assert.deepEqual(paintAnchors(cells,2,1),[0,2,4,6].map(x=>({x,y:0})));
console.log('PASS city paint drag, cancellation, pinch takeover, middle-mouse camera pan and shared multi-tile raster.');
