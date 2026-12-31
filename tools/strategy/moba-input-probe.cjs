const assert=require('node:assert/strict'),path=require('node:path');
const result=require('../../frontend/node_modules/esbuild').buildSync({stdin:{contents:`export * from './features/events/strategy/moba-input';`,resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const m={exports:{}};new Function('module','exports',result.outputFiles[0].text)(m,m.exports);const {stickDirection,keyDirection,equalDirection,STOP}=m.exports;
assert.deepEqual(stickDirection(.05,.06),STOP);assert.deepEqual(stickDirection(NaN,1),STOP);assert.deepEqual(stickDirection(.9,.06),{x:1,y:0});assert.deepEqual(stickDirection(.65,-.65),{x:1,y:-1});assert.deepEqual(stickDirection(-.9,.05),{x:-1,y:0});assert.deepEqual(stickDirection(0,.37,.38),STOP);
assert(equalDirection(stickDirection(.8,.81),stickDirection(.7,.74)));assert.deepEqual(keyDirection(new Set(['arrowup','arrowright'])),{x:1,y:-1});assert.deepEqual(keyDirection(new Set(['arrowleft','arrowright'])),STOP);assert.deepEqual(keyDirection(new Set()),STOP);
console.log('PASS MOBA joystick dead-zone, eight-direction quantization, diagonal/neutral keys, identical intent suppressed.');
