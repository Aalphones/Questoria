const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({stdin:{contents:"export * from './services/strategy-core/simulation';export * from './services/strategy-core/factions';export * from './services/strategy-core/complex-navigation';export * from './services/strategy-core/navigation-config';",resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const bundle={exports:{}};new Function('module','exports',result.outputFiles[0].text)(bundle,bundle.exports);const r=bundle.exports;
const c=JSON.parse(fs.readFileSync(path.join(__dirname,'faction-4-fixture.json'),'utf8'));
assert(r.isStrategyConfig(c));let s=r.initialStrategy(c);
const explored=new Map(c.factions.parties.map(p=>[p.side,new Set()]));
function verify(state,{memory=true}={}){
 const batch=r.factionVisibleMap(c,state);
 for(const p of c.factions.parties){
  const expected=new Set();for(let y=0;y<c.rows;y++)for(let x=0;x<c.columns;x++)if(r.factionVision(c,state,p.side,{x,y}))expected.add(y*c.columns+x);
  assert.deepEqual(batch.get(p.side),expected,'exact visible cells '+p.side);
  if(memory)for(const i of expected)explored.get(p.side).add(i);
 }
 if(!memory)return state;const next=r.updateFactionSight(c,state,batch);
 for(const p of c.factions.parties){for(let y=0;y<c.rows;y++)for(let x=0;x<c.columns;x++)assert.equal(r.factionExplored(c,next,p.side,x,y),explored.get(p.side).has(y*c.columns+x));}
 return next;
}
s=verify(s);const held=r.factionVisibleMap(c,s);const original=structuredClone(s);
s={...s,troops:s.troops.map((u,i)=>i===0?{...u,x:u.x+2}:u)};s=verify(s);
s={...s,troops:s.troops.map((u,i)=>i===1?{...u,side:'ai2'}:u),structures:s.structures.slice(1)};s=verify(s);
s={...s,troops:[...s.troops.slice(1),{...s.troops[0],id:'spawned_for_cache',x:13,y:14,side:'enemy'}]};s=verify(s);
s={...s,troops:s.troops.map((u,i)=>i===2?{...u,embarkedOn:'temporary-test'}:u)};s=verify(s);
s={...s,factions:{...s.factions,relations:{...s.factions.relations,'ai2:player':'allied'}}};s=verify(s);
// Old snapshot's visible set must not mutate on later movement; rewind must reconcile.
assert.deepEqual(held,r.factionVisibleMap(c,original));verify(original,{memory:false});
c.factions.vision.line_of_sight=true;c.blocked=[{x:3,y:3}];verify(s,{memory:false});
c.factions.vision.line_of_sight=false;verify(s,{memory:false});
assert.strictEqual(r.factionActorConfig(c,'enemy'),r.factionActorConfig(c,'enemy'));
assert.strictEqual(r.terrainConfig(r.factionActorConfig(c,'enemy')),c);
console.log('Exact radius/LOS visibility, explored bytes, movement/ownership/death/spawn/transport/pact/rewind and actor terrain cache identity PASS');
