const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const ts=require('../../frontend/node_modules/typescript');
const Module=require('node:module');
const old=Module._extensions['.ts'];
Module._extensions['.ts']=(mod,filename)=>mod._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
const q=require('../../frontend/src/app/models/learning/quantity-rules.ts');
const work=require('../../frontend/src/app/features/events/math-workbench/math-workbench.types.ts');
for(const n of [0,5,10,20]){
 const signatures=new Set(),mirrored=new Set();
 for(let left=0;left<=n;left++){
  const right=n-left;
  assert(q.evaluateIntegerRelation([{value:left,coefficient:1},{value:right,coefficient:1}],'equal',n));
  signatures.add(q.partitionSignature([left,right],'ordered'));
  mirrored.add(q.partitionSignature([left,right],'unordered'));
 }
 assert.equal(signatures.size,n+1);assert.equal(mirrored.size,Math.floor(n/2)+1);
}
assert.equal(q.quantityValue([{value:10,count:1},{value:1,count:5}]),15);
assert(q.evaluateIntegerRelation([{value:7,coefficient:1},{value:2,coefficient:-1}],'equal',5));
assert(q.evaluateIntegerRelation([{value:7,coefficient:1}],'greater',5));
assert(!q.evaluateIntegerRelation([{value:Number.MAX_SAFE_INTEGER,coefficient:2}],'greater',5));
const state={counts:[10,0],weights:[1,10],capacities:[20,2],inventory:20};
assert.deepEqual(q.exchangeCounts(state,0,1),[0,1]);
assert.deepEqual(q.exchangeCounts({...state,counts:[0,1]},1,0),[10,0]);
assert.deepEqual(q.exchangeCounts(state,-1,0),[11,0]);
assert.equal(q.exchangeCounts({...state,counts:[9,0]},0,1),null);
assert.deepEqual(state.counts,[10,0]);
const config={question:'Teile',groups:[{label:'A',initial:5,capacity:5},{label:'B',initial:0,capacity:5}],inventory:5,number_space:5,partition:{target:5,symmetry:'unordered',distinct:3},solution:[5,0]};
assert(work.isQuantityConfig(config));assert(work.quantitySolved(config,[1,4]));assert(!work.quantitySolved(config,[0,4]));
assert.equal(work.distinctPartitions(config,[[1,4],[4,1],[5,0],[0,5],[2,3],[2,2]]).length,3);
assert.equal(work.distinctPartitions(config,JSON.parse(JSON.stringify([[1,4],[4,1],[5,0]]))).length,2);
assert(!work.isQuantityConfig({...config,partition:{...config.partition,distinct:4}}));
assert(!work.isQuantityConfig({...config,quantity_flash:{group:0,count:3}}));
assert(work.isQuantityConfig({...config,groups:config.groups.map(g=>({...g,image:'a.png'})),quantity_flash:{group:0,count:3}}));
const grid={question:'sum',rows:1,columns:2,cells:[{},{}],palette:[{label:'1',value:1},{label:'andere 1',value:1}],rules:[{cells:[0,1],operator:'sum',value:2}],solution:[0,1]};
assert(work.gridSolved(grid,[0,1]));
assert(!work.gridSolved({...grid,rules:[{cells:[0,1],operator:'same'}]},[0,1]));
assert(work.gridSolved({...grid,rules:[{cells:[0,1],operator:'same'}]},[0,0]));
console.log('PASS shared quantities, all ordered/unordered partitions, overflow/transfer, legacy grid identity and actual quantity witness/restore signatures.');
const fields=require('../../frontend/src/app/features/events/math-workbench/quantity-field-layout.ts');
const cases=require('./numeria-quantity-scene-fixtures.json');
assert.equal(cases.length,100);
for(const {config} of cases){
 assert(work.isQuantityConfig(config));assert(work.picturedQuantity(config));assert(work.quantitySolved(config,config.solution));
 if(config.groups.length===2)assert(work.fixedPicturedPartition(config));
 if(config.quantity_flash){
   const remembered=work.quantityPhaseInstruction(config,true),recalled=work.quantityPhaseInstruction(config,false);
   assert.notEqual(remembered.text,recalled.text);assert.equal(remembered.audio,undefined);
 }
}
const art={sprite:'pen.png',aspect:1.5,inside:{x:.11458,y:.25977,w:.76042,h:.72461},open_front:true};
assert(work.validQuantityArea(art));assert(!work.validQuantityArea({...art,inside:{...art.inside,x:.5}}));
for(const [w,h] of [[292,360],[360,500],[640,560],[960,660]])for(let n=0;n<=20;n++){
 const f=fields.quantityFieldLayout(n,w,h,5,art);assert(f.cell>=44);assert(f.art.w<=w&&f.art.h<=h);
 assert(!f.scroll,JSON.stringify({w,h,n,f}));
}
console.log('PASS 100 exact live/draft configs; phase labels and measured geometry, 84 count/viewport layouts.');
if(old)Module._extensions['.ts']=old;
