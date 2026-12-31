const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({stdin:{contents:`export * from './services/strategy-core/simulation';export * from './services/strategy-core/logistics';`,resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const mod={exports:{}};new Function('module','exports',result.outputFiles[0].text)(mod,mod.exports);
const {initialStrategy,isStrategyConfig,advanceStrategy,command,restoreStrategy,readStrategySnapshot,reservedInbound,siteRecipeStatus}=mod.exports;
const c=JSON.parse(fs.readFileSync(path.join(__dirname,'logistics-fixture.json'),'utf8'));c.logistics.automation='manual'; // explicit legacy route/worker exercise; automation-probe covers defaults.
const legacy=JSON.parse(fs.readFileSync(path.join(__dirname,'fixture.json'),'utf8'));
assert(isStrategyConfig(c));assert(isStrategyConfig(legacy));
const old=initialStrategy(legacy);assert(!('logistics' in old));assert.deepEqual(restoreStrategy(legacy,JSON.stringify(old)),old);
const copy=structuredClone;
let invalid=copy(c);invalid.starting_buildings[2].stock[0].amount=7;assert(!isStrategyConfig(invalid));
invalid=copy(c);invalid.buildings[2].recipe.outputs[0].amount=7;assert(!isStrategyConfig(invalid));
invalid=copy(c);invalid.logistics.starting_routes[0].target='home';assert(!isStrategyConfig(invalid));
invalid=copy(c);invalid.goal.destination='missing';assert(!isStrategyConfig(invalid));
let s=initialStrategy(c);
const snapshot=JSON.stringify(s);
assert.equal(siteRecipeStatus(c,s,s.structures.find(b=>b.id==='oven')),'ingredients');
const issue=(kind,fields)=>{const r=command(c,s,{kind,seq:s.sequence+1,...fields});assert(r.ok,JSON.stringify(r));s=r.state;};
issue('route',{source:'oven',target:'home',resource_id:'bread',amount:1});
assert.equal(command(c,s,{kind:'route',seq:s.sequence+1,source:'oven',target:'home',resource_id:'bread',amount:1}).reason,'already');
let observedTransport=false,observedReserved=false,saved=false;
while(s.phase==='active'&&s.tick<c.duration_ticks){
  s=advanceStrategy(c,s);
  if(s.logistics.carriers.length){observedTransport=true;const p=s.logistics.carriers[0];assert(reservedInbound(s.logistics,p.target,p.resource_id)>=p.amount);observedReserved=true;}
  if(s.logistics.carriers.length&&s.logistics.sites.oven.remaining&&!saved){assert.deepEqual(restoreStrategy(c,JSON.stringify(s)),s);const forged=copy(s);forged.logistics.carriers[0].amount++;assert.equal(restoreStrategy(c,JSON.stringify(forged)),null);saved=true;}
}
assert(observedTransport&&observedReserved&&saved);assert.equal(s.phase,'won');assert((s.logistics.delivered.home.bread??0)>=6);
assert(s.logistics.sites.oven.stock.bran>=3);assert.equal(s.resources.coin,8);
assert.deepEqual(restoreStrategy(c,JSON.stringify(s)),s);assert.equal(JSON.stringify(initialStrategy(c)),snapshot);
// Isolated conservation and interruption fixture: no recipe generation.
const small=copy(c);small.id='cargo_conservation';small.columns=6;small.rows=4;small.blocked=[];
small.buildings=[{id:'store',label:'Lager',width:1,height:1,health:20,build_ticks:1,costs:[],storage:[{resource_id:'bread',capacity:8}]},{id:'wall',label:'Block',width:1,height:1,health:20,build_ticks:1,costs:[]}];
small.starting_buildings=[{id:'a',type:'store',side:'player',x:0,y:1,stock:[{resource_id:'bread',amount:6}]},{id:'home',type:'store',side:'player',x:5,y:1}];
small.logistics.starting_routes=[];small.logistics.step_ticks=2;small.goal={kind:'delivery',destination:'home',resource:'bread',amount:8};assert(isStrategyConfig(small));
const total=x=>Object.values(x.logistics.sites).reduce((n,v)=>n+(v.stock.bread??0),0)+x.logistics.carriers.reduce((n,p)=>n+(p.resource_id==='bread'?p.amount:0),0);
let t=initialStrategy(small);
t=command(small,t,{kind:'route',seq:1,source:'a',target:'home',resource_id:'bread',amount:2}).state;
t=advanceStrategy(small,t);assert.equal(t.logistics.sites.a.stock.bread,4);assert.equal(total(t),6);assert.equal(t.logistics.carriers.length,1);
t=command(small,t,{kind:'cancel_route',seq:2,route:'route-1'}).state;
assert(t.logistics.carriers[0].returning);assert.equal(reservedInbound(t.logistics,'home','bread'),0);
while(t.logistics.carriers.length)t=advanceStrategy(small,t);
assert.equal(t.logistics.sites.a.stock.bread,6);assert.equal(total(t),6);assert(!t.logistics.delivered.home);
assert.deepEqual(restoreStrategy(small,JSON.stringify(t)),t);
const full=copy(small);full.starting_buildings[1].stock=[{resource_id:'bread',amount:8}];let f=initialStrategy(full);f=command(full,f,{kind:'route',seq:1,source:'a',target:'home',resource_id:'bread',amount:2}).state;
for(let i=0;i<20;i++)f=advanceStrategy(full,f);
assert.equal(f.logistics.carriers.length,0);assert.equal(f.logistics.sites.a.stock.bread,6);
const blocked=copy(small);blocked.blocked=[{x:2,y:0},{x:2,y:1},{x:2,y:2},{x:2,y:3}];let b=initialStrategy(blocked);
b=command(blocked,b,{kind:'route',seq:1,source:'a',target:'home',resource_id:'bread',amount:2}).state;
for(let i=0;i<20;i++)b=advanceStrategy(blocked,b);assert.equal(b.logistics.carriers.length,0);assert.equal(b.logistics.sites.a.stock.bread,6);
const productionFull=copy(c);productionFull.starting_buildings[2].stock=[{resource_id:'water',amount:2},{resource_id:'flour',amount:2},{resource_id:'bread',amount:6}];
const p=initialStrategy(productionFull);assert.equal(siteRecipeStatus(productionFull,p,p.structures.find(b=>b.id==='oven')),'full');
const next=advanceStrategy(productionFull,p);assert.equal(next.logistics.sites.oven.stock.flour,2);assert.equal(next.logistics.sites.oven.stock.water,2);
// A newly built blocking structure interrupts an already moving parcel, a
// real enemy impact destroys the obstruction, and the same parcel resumes.
const corridor=copy(small);corridor.id='interrupted_cargo';corridor.blocked=[];
for(let y=0;y<4;y++)if(y!==1)for(let x=0;x<6;x++)if(!(x===2&&y===0))corridor.blocked.push({x,y});
corridor.buildings[0].health=1000;corridor.buildings[1].health=10;
corridor.units.push({id:'breaker',label:'Schattenwache',health:100,move_ticks:100,damage:10,range:2,attack_ticks:100,projectile_ticks:8,train_ticks:10,costs:[]});
corridor.starting_units=[{id:'foe',type:'breaker',side:'enemy',x:2,y:0}];
assert(isStrategyConfig(corridor));let moving=initialStrategy(corridor);
moving=command(corridor,moving,{kind:'route',seq:1,source:'a',target:'home',resource_id:'bread',amount:2}).state;moving=advanceStrategy(corridor,moving);
const carrierId=moving.logistics.carriers[0].id;
const wall=command(corridor,moving,{kind:'build',seq:2,type:'wall',x:3,y:1});assert(wall.ok);moving=wall.state;
let stalledOnce=false,arrived=false;
for(let i=0;i<80;i++){moving=advanceStrategy(corridor,moving);const cargo=moving.logistics.carriers.find(p=>p.id===carrierId);if(cargo?.stalled)stalledOnce=true;if((moving.logistics.delivered.home?.bread??0)>=2){arrived=true;break;}}
assert(stalledOnce&&arrived);assert(!moving.structures.some(b=>b.type==='wall'));assert.equal(total(moving),6);assert.deepEqual(restoreStrategy(corridor,JSON.stringify(moving)),moving);
// Cargo already picked up is returned after a target is physically destroyed.
const disaster=copy(small);disaster.id='lost_destination';disaster.buildings[0].health=1000;
disaster.buildings.push({id:'fragile',label:'Nebenlager',width:1,height:1,health:10,build_ticks:1,costs:[],storage:[{resource_id:'bread',capacity:8}]});
disaster.starting_buildings.push({id:'target',type:'fragile',side:'player',x:4,y:2});
disaster.units.push({id:'breaker',label:'Schattenwache',health:100,move_ticks:100,damage:10,range:1,attack_ticks:100,projectile_ticks:1,train_ticks:10,costs:[]});
disaster.starting_units=[{id:'foe',type:'breaker',side:'enemy',x:4,y:3}];
assert(isStrategyConfig(disaster));let d=initialStrategy(disaster);d=command(disaster,d,{kind:'route',seq:1,source:'a',target:'target',resource_id:'bread',amount:2}).state;
d=advanceStrategy(disaster,d);assert.equal(d.logistics.carriers.length,1);d=advanceStrategy(disaster,d);assert(!d.structures.some(b=>b.id==='target'));assert(d.logistics.carriers[0].returning);assert.equal(d.logistics.routes.length,0);
while(d.logistics.carriers.length)d=advanceStrategy(disaster,d);assert.equal(d.logistics.sites.a.stock.bread,6);assert.equal(total(d),6);assert(!d.logistics.delivered.target);assert.deepEqual(restoreStrategy(disaster,JSON.stringify(d)),d);
fs.writeFileSync(path.join(require('node:os').tmpdir(),'questoria-logistics-checkpoint.json'),JSON.stringify(s));
console.log('Logistics: legacy exact, multi-input/output recipes, actual arrivals & win tick '+s.tick+' ('+(s.tick/20).toFixed(2)+'s), reservation, cancelled cargo return, full and blocked route, replay anti-tamper passed.');
