import assert from 'node:assert/strict';
import {isMemoryConfig,numberMemoryCards,initialNumberMemory,chooseNumberCard,closeNumberCards,readNumberMemorySave,validNumberMemory,memoryRepresentation,memoryCards,isMistake,numberMemoryLayout,memoryColumns} from '../../frontend/src/app/features/events/memory/memory.types';
import {quantityValue} from '../../frontend/src/app/models/learning/quantity-rules';
import {seededRandom,shuffle} from '../../frontend/src/app/services/variation';
import {resolveData} from '../../frontend/src/app/features/episode/resolve-data';
import {resolveBindings} from '../../frontend/src/app/services/data-context';
import type {MemoryConfig,MemoryNumberGroups,MemoryNumberForm} from '../../frontend/src/app/models/content.types';
import actual from './legacy-release.json';
import pilot from './pilot.json';
const cfg=pilot as MemoryConfig;
assert(isMemoryConfig(cfg));assert(isMemoryConfig(actual.config));
const legacy=memoryCards(actual.config.pairs);
assert.deepEqual(legacy.map(c=>[c.id,c.partnerId,c.pairNumber]),[[0,1,1],[1,0,1],[2,3,2],[3,2,2],[4,5,3],[5,4,3]]);
assert(isMistake(legacy[0],legacy[2],[1]));assert(!isMistake(legacy[0],legacy[1],[1]));assert(!isMistake(legacy[0],legacy[2],[]));
const base=cfg.number_groups!;
for(let value=1;value<=20;value++){
 const groups=memoryRepresentation(value);
 assert.equal(groups.length,Math.ceil(value/10));assert(groups.every(g=>g.length<=2&&g.every(v=>v>=1&&v<=5)));
 assert.equal(quantityValue(groups.flat().map(n=>({value:1,count:n}))),value);
 assert.deepEqual(groups.flat(),Array.from({length:Math.ceil(value/5)},(_,i)=>Math.min(5,value-i*5)));
}
assert.deepEqual(memoryRepresentation(14),[[5,5],[4]]);
assert.deepEqual(memoryRepresentation(20),[[5,5],[5,5]]);
assert.deepEqual(memoryRepresentation(0),[]);assert.deepEqual(memoryRepresentation(21),[]);
const forms:MemoryNumberForm[][]=[['digit','quantity'],['digit','fingers'],['quantity','fingers'],['digit','quantity','fingers']];
for(const f of forms){
 const c:MemoryNumberGroups={version:1,values:[1,6,14,20],forms:f,...(f.includes('quantity')?{quantity_asset_id:base.quantity_asset_id}:{}),...(f.includes('fingers')?{finger_assets:base.finger_assets}:{}),card_back_asset_id:base.card_back_asset_id};
 assert(isMemoryConfig({...cfg,number_groups:c}));
 const cards=numberMemoryCards(c),k=f.length;
 assert.equal(cards.length,4*k);assert.equal(new Set(cards.map(v=>v.id)).size,cards.length);
 for(let i=0;i<4;i++){const group=cards.filter(v=>v.pairNumber===i+1);assert.deepEqual(group.map(v=>v.form),f);assert(group.every(v=>v.value===c.values[i]));}
 assert.deepEqual(shuffle(cards,seededRandom(-51)),shuffle(cards,seededRandom(-51)));
 let state=initialNumberMemory(c,-51);assert(validNumberMemory(state,c,-51));
 state=chooseNumberCard(c,state,0);assert.equal(state.open.length,1);assert.equal(chooseNumberCard(c,state,0),state);
 const partialRaw=JSON.stringify(state);state=readNumberMemorySave(partialRaw);assert(validNumberMemory(state,c,-51));
 state=chooseNumberCard(c,state,k);
 if(k===3){assert.equal(state.open.length,2);assert.equal(state.mistakes,0);state=chooseNumberCard(c,state,2*k);}
 assert.equal(state.open.length,k);assert.equal(state.mistakes,1);assert.equal(chooseNumberCard(c,state,3*k),state);
 const mismatched=readNumberMemorySave(JSON.stringify(state));assert.deepEqual(mismatched,state);state=closeNumberCards(c,state);
 assert.deepEqual(state.open,[]);assert.deepEqual(state.matched,[]);
 for(let g=0;g<4;g++){
  for(let i=k-1;i>=0;i--)state=chooseNumberCard(c,state,g*k+i);
  assert(state.matched.includes(g+1));assert(validNumberMemory(state,c,-51));assert.equal(chooseNumberCard(c,state,g*k),state);
 }
 assert.equal(state.matched.length,4);assert(!validNumberMemory(state,c,52));
 assert.deepEqual(readNumberMemorySave(JSON.stringify(state)),state);
 for(const bad of [{...state,seen:[...state.seen,state.seen[0]]},{...state,open:[0]},{...state,matched:[1,1]},{...state,seen:[]},{...state,key:'-51|1,1,20|digit,quantity'},{...state,extra:true}]){
  assert.throws(()=>readNumberMemorySave(JSON.stringify(bad)));
 }
}
for(const bad of [
 {...cfg,pairs:actual.config.pairs},
 {...cfg,number_groups:{...base,values:[0,1,2]}},
 {...cfg,number_groups:{...base,values:[1,1,3]}},
 {...cfg,number_groups:{...base,forms:['digit','digit']}},
 {...cfg,number_groups:{...base,finger_assets:['x.png']}},
 {...cfg,number_groups:{...base,quantity_asset_id:'x.svg'}},
 {...cfg,number_groups:{...base,card_back_asset_id:'https://example.com/a.png'}}
])assert(!isMemoryConfig(bad));
// A generated/bound numeric list retains exact integer values, without baked art.
const bound=resolveBindings({values:{$bind:'${round.values}'},forms:['digit','quantity']},{mission:{},round:{values:[1,14,20]}},'/config/number_groups') as {values:number[]};
assert.deepEqual(bound.values,[1,14,20]);
const boundConfig={question:'Finde Zahlen',number_groups:{version:1,values:{$bind:'${round.values}'},forms:['digit','quantity'],quantity_asset_id:base.quantity_asset_id}};
const resolved=resolveData({type:'memory',config:boundConfig} as never,boundConfig,[],7,0,{context:{mission:{},round:{values:[1,14,20]}},draws:{}});
assert(isMemoryConfig(resolved));assert.deepEqual(resolved.number_groups?.values,[1,14,20]);
for(const [w,h] of [[320,510],[349,640],[390,715],[699,300],[800,900],[1600,790]]){
 for(const cards of [6,8,9,12,18]){
  const layout=numberMemoryLayout(cards,w,h,7);
  assert(layout.size>=66&&layout.columns*layout.size+(layout.columns-1)*7<=w+1);
  assert(layout.rows*layout.size+(layout.rows-1)*7<=h+1);
  if(cards>=12){const face=layout.size*.80;assert(face/5>=12&&face/4>=14&&face/2>=30);}
  console.log({w,h,cards,...layout});
 }
}
assert.equal(memoryColumns(6,320,500,8,64),2);
console.log('PASS actual legacy pair config, deterministic group rules, 1–20 quantity/finger decomposition, partial/mismatch/finished resume, invalid/duplicate states, bound values, measured card layout.');
