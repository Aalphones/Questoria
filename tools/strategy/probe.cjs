const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('../../frontend/node_modules/esbuild');
const { outputFiles } = esbuild.buildSync({
  stdin: { contents: "export * from './services/strategy-core/simulation'; export * from './services/strategy-core/grid'; export * from './services/strategy-core/ledger';", resolveDir: path.join(__dirname,'../../frontend/src/app'), loader:'ts' },
  bundle:true,write:false,platform:'node',format:'cjs',
});
const bundled={exports:{}};new Function('module','exports',outputFiles[0].text)(bundled,bundled.exports);
const r=bundled.exports,c=JSON.parse(fs.readFileSync(path.join(__dirname,'fixture.json'),'utf8'));
assert(r.isStrategyConfig(c));
let s=r.initialStrategy(c);
const old=JSON.stringify(s);
assert.equal(r.command(c,s,{kind:'build',seq:1,type:'farm',x:0,y:2}).reason,'occupied');
assert.equal(r.command(c,s,{kind:'build',seq:1,type:'farm',x:4,y:0}).reason,'terrain');
assert.equal(JSON.stringify(s),old);
let next=r.command(c,s,{kind:'build',seq:1,type:'farm',x:2,y:5});
assert(next.ok); s=next.state;assert.equal(s.resources.supply,5);
assert.equal(r.command(c,s,{kind:'build',seq:1,type:'farm',x:3,y:5}).reason,'sequence');
next=r.command(c,s,{kind:'train',seq:2,structure:'barracks',type:'guard'});assert(next.ok);s=next.state;
assert.equal(s.resources.supply,1);
assert.equal(r.command(c,s,{kind:'train',seq:3,structure:'barracks',type:'guard'}).reason,'unavailable');
const route=r.pathTo({x:0,y:0},{x:2,y:0},p=>p.x>=0&&p.x<=2&&p.y>=0&&p.y<=2&&!(p.x===1&&p.y===0),9);
assert.deepEqual(route,[{x:0,y:1},{x:1,y:1},{x:2,y:1},{x:2,y:0}]);
let reference=s, restored=null, sawBolt=false, sawProduction=false, sawTraining=false, sawMovement=false;
for(let i=0;i<1000&&reference.phase==='active';i++){
  reference=r.advanceStrategy(c,reference);
  if(reference.bolts.length&&!restored){
    sawBolt=true;restored=r.readStrategySnapshot(JSON.stringify(reference),c);
    assert.deepEqual(restored,reference);
    assert.deepEqual(r.restoreStrategy(c,JSON.stringify(restored)),reference);
    const forged={...restored,resources:{supply:40}};assert.equal(r.restoreStrategy(c,JSON.stringify(forged)),null);
  } else if(restored){restored=r.advanceStrategy(c,restored);assert.deepEqual(restored,reference);}
  if(reference.resources.supply>1)sawProduction=true;
  if(reference.troops.some(e=>e.id.startsWith('spawn-')))sawTraining=true;
  if(reference.troops.some(e=>e.side==='enemy'&&e.x<9))sawMovement=true;
}
assert(sawBolt&&sawProduction&&sawTraining&&sawMovement);
assert.equal(reference.phase,'won');
assert.equal(r.advanceStrategy(c,reference),reference);
assert.equal(r.readStrategySnapshot(JSON.stringify(reference),{...c,id:'different'}),null);
const peaceful={...c,id:'peaceful',starting_units:[],goal:{kind:'stockpile',resource:'supply',amount:12},duration_ticks:800};
assert(r.isStrategyConfig(peaceful));
let p=r.initialStrategy(peaceful);p=r.command(peaceful,p,{kind:'build',seq:1,type:'farm',x:2,y:5}).state;
for(let i=0;i<800&&p.phase==='active';i++)p=r.advanceStrategy(peaceful,p);
assert.equal(p.phase,'won');assert(p.resources.supply>=12);
const doomed={...c,id:'doomed',starting_units:[{id:'foe',type:'drifter',side:'enemy',x:2,y:3}],units:c.units.map(u=>u.id==='drifter'?{...u,damage:100}:u)};
assert(r.isStrategyConfig(doomed));
let failure=r.initialStrategy(doomed);
for(let i=0;i<100&&failure.phase==='active';i++)failure=r.advanceStrategy(doomed,failure);
assert.equal(failure.phase,'lost');assert.equal(r.advanceStrategy(doomed,failure),failure);
const frozen=JSON.stringify(failure);assert.deepEqual(r.readStrategySnapshot(frozen,doomed),failure);
const invalid={...c,starting_buildings:[...c.starting_buildings,{...c.starting_buildings[0],id:'other'}]};
assert(!r.isStrategyConfig(invalid));
const inventory={wood:3};assert.equal(r.debit(inventory,[{resource_id:'wood',amount:2},{resource_id:'wood',amount:2}],()=>true).error,'insufficient');assert.deepEqual(inventory,{wood:3});
assert.deepEqual(r.debit(inventory,[{resource_id:'wood',amount:1},{resource_id:'wood',amount:2}],()=>true).resources,{wood:0});
console.log('Shared raster/ledger, placement, atomic costs, movement, production, training, in-flight projectile save/resume, deterministic win/loss and separate peaceful configuration passed.');
