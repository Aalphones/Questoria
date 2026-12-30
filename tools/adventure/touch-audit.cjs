const assert=require('node:assert/strict');
const path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({
  stdin:{contents:`export * from './events/runner/runner-pointer'; export * from './events/gesture/stroke-input';`,resolveDir:path.join(__dirname,'../../frontend/src/app/features'),loader:'ts'},
  bundle:true,write:false,platform:'node',format:'cjs',
});
const mod={exports:{}};new Function('module','exports',result.outputFiles[0].text)(mod,mod.exports);
const {RunnerPointers,insideDrawingSquare,drawingPoint}=mod.exports;
const p=new RunnerPointers();
const failing={setPointerCapture(){throw Error('capture not available');}};
const e=(pointerId,clientX,clientY,button=0)=>({pointerId,clientX,clientY,button});
assert(p.begin(e(1,10,10),failing));assert(p.owns(1));assert.equal(p.move(e(1,15,12)),null);
assert.equal(p.move(e(1,35,10)),'right');assert.equal(p.move(e(1,80,10)),null);assert.equal(p.finish(e(1,80,10)),null);
assert(!p.owns(1));assert(p.begin(e(2,20,20),failing));assert.equal(p.finish(e(2,20,0)),'up');
assert(p.begin(e(3,10,10),failing));assert.equal(p.finish(e(3,12,10)),'action');
assert(p.begin(e(4,10,10),failing));p.cancel(4);assert.equal(p.finish(e(4,40,10)),null);
assert(!p.begin(e(5,10,10,2),failing));assert(p.begin(e(5,10,10),failing));assert(!p.begin(e(5,10,10),failing));
assert(p.begin(e(6,10,10),failing));assert(!p.begin(e(7,10,10),failing));p.clear();assert.equal(p.finish(e(5,50,10)),null);
const captured=new Set(),surface={setPointerCapture(id){captured.add(id);},hasPointerCapture(id){return captured.has(id);},releasePointerCapture(id){captured.delete(id);}};
assert(p.begin(e(8,10,10),surface));assert(captured.has(8));p.clear();assert(!captured.has(8));assert.equal(p.finish(e(8,10,10)),null);
assert(p.begin(e(9,10,10),surface));assert.equal(p.finish(e(9,30,10)),'right');assert(!captured.has(9));
const wide={left:20,top:10,width:500,height:240};
assert(!insideDrawingSquare(25,120,wide));assert(insideDrawingSquare(150,10,wide));assert.deepEqual(drawingPoint(150,10,wide),[0,0]);
const tall={left:10,top:20,width:240,height:500};
assert(!insideDrawingSquare(100,25,tall));assert(insideDrawingSquare(10,150,tall));assert.deepEqual(drawingPoint(10,150,tall),[0,0]);
assert(insideDrawingSquare(4,150,tall));assert(!insideDrawingSquare(2,150,tall));
assert(!insideDrawingSquare(0,0,{left:0,top:0,width:0,height:0}));
console.log('Real runner fallback capture failure, one gesture/command, tap, multitouch, cancellation; SVG visible square hit geometry passed.');
