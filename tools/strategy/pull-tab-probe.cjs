const assert=require('node:assert/strict');
const path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({entryPoints:[path.join(__dirname,'../../frontend/src/app/features/events/strategy/strategy-pull-tab.ts')],bundle:true,write:false,platform:'node',format:'cjs'});
const m={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(require,m,m.exports);
const {deliberatePull}=m.exports;
assert(deliberatePull('left',-35,3));assert(deliberatePull('right',35,3));assert(deliberatePull('down',3,35));assert(!deliberatePull('left',35,0));assert(!deliberatePull('right',8,2));assert(!deliberatePull('down',35,27));
console.log('PASS intentional tab pulls, reverse/short/cross-axis gestures rejected.');
