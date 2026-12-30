const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const result=require('../../frontend/node_modules/esbuild').buildSync({stdin:{contents:`export * from './services/strategy-core/simulation';export * from './services/strategy-core/opponent';`,resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const m={exports:{}};new Function('module','exports',result.outputFiles[0].text)(m,m.exports);const {initialStrategy,isStrategyConfig,advanceStrategy,command,restoreStrategy,readStrategySnapshot}=m.exports;
const c=JSON.parse(fs.readFileSync(path.join(__dirname,'opponent-fixture.json'),'utf8'));assert(isStrategyConfig(c));
let s=initialStrategy(c);assert.equal(s.enemyResources.supply,6);assert.equal(s.resources.supply,12);
assert.equal(command(c,s,{kind:'research',seq:1,type:'tools',side:'enemy'}).ok,false);assert.equal(command(c,s,{kind:'move',seq:1,troop:'enemyhome',x:1,y:1}).ok,false);assert.equal(command(c,s,{kind:'opponent_trade',seq:1,site:'enemyhome',offer:'fake'}).ok,false);
let observedProducer=false,observedFunds=false,observedResearch=false,observedGuard=false,observedMovement=false;
while(s.phase==='active'){
  const previous=s;s=advanceStrategy(c,s);
  if(s.structures.some(b=>b.side==='enemy'&&b.type==='producer')){if(!observedProducer){assert.equal(s.enemyResources.supply,2);observedProducer=true;}}
  if(s.enemyResources.supply>previous.enemyResources.supply)observedFunds=true;
  if(s.development.enemyResearch.completed.includes('tools'))observedResearch=true;
  if(s.troops.some(u=>u.side==='enemy'&&u.type==='guard'))observedGuard=true;
  if(s.troops.some(u=>u.side==='enemy'&&previous.troops.some(p=>p.id===u.id&&(p.x!==u.x||p.y!==u.y))))observedMovement=true;
  assert.equal(s.sequence,0);assert.equal(s.history.length,0);assert.equal(s.resources.supply,12);assert(s.enemyResources.supply>=0&&s.enemyResources.supply<=40);
}
assert(observedProducer&&observedFunds&&observedResearch&&observedGuard&&observedMovement);assert.equal(s.phase,'won');assert.equal(s.tick,400);assert.equal(s.development.eras.enemy,'werkstatt');assert.equal(s.development.eras.player,'start');assert.deepEqual(restoreStrategy(c,JSON.stringify(s)),s);
const forged=structuredClone(s);forged.enemyResources.supply++;assert.equal(restoreStrategy(c,JSON.stringify(forged)),null);forged.enemyResources.supply--;forged.opponent.decisions++;assert.equal(restoreStrategy(c,JSON.stringify(forged)),null);forged.opponent.decisions--;forged.sequence=1;forged.history=[{kind:'research',seq:1,tick:0,type:'tools',side:'enemy'}];assert.equal(readStrategySnapshot(JSON.stringify(forged),c),null);
// Producer destruction forces a genuine rebuild in a different location using earned resources.
const recovery=structuredClone(c);recovery.id='ai_recovery';recovery.starting_buildings.push({id:'oldproducer',type:'producer',side:'enemy',x:3,y:3});recovery.opponent.initial[0].amount=10;let r=initialStrategy(recovery);let lost=false,recovered=false;
for(let i=0;i<200&&r.phase==='active';i++){r=advanceStrategy(recovery,r);if(!r.structures.some(b=>b.id==='oldproducer'))lost=true;if(lost&&r.structures.some(b=>b.side==='enemy'&&b.type==='producer'&&b.id!=='oldproducer'&&b.ready<=r.tick))recovered=true;}
assert(lost&&recovered);assert.deepEqual(restoreStrategy(recovery,JSON.stringify(r)),r);
const poor=structuredClone(c);poor.id='ai_broke';poor.opponent.initial=[];let p=initialStrategy(poor);for(let i=0;i<100;i++)p=advanceStrategy(poor,p);assert.equal(p.structures.filter(b=>b.side==='enemy').length,1);assert.equal(p.enemyResources.supply,0);assert.equal(p.opponent.decisions,0);
// Explicit global-account AI trades with the same independent supplier stocks and treasury.
const merchant=JSON.parse(fs.readFileSync(path.join(__dirname,'economy-fixture.json'),'utf8'));merchant.id='ai_market';merchant.starting_buildings.push({id:'ai_market',type:'market',side:'enemy',x:7,y:0});merchant.opponent={initial:[{resource_id:'bread',amount:4}],reserve:[{resource_id:'coin',amount:1},{resource_id:'water',amount:4}],think_ticks:4,max_buildings:1,max_units:0,build_radius:2,risk:0,aggression:0,trade_offers:['bread_sale','water_buy']};assert(isStrategyConfig(merchant));let t=initialStrategy(merchant);for(let i=0;i<16;i++)t=advanceStrategy(merchant,t);assert.equal(t.opponent.traded.bread_sale,1);assert.equal(t.opponent.traded.water_buy,1);assert.equal(t.enemyResources.coin,1);assert.equal(t.enemyResources.bread,2);assert.equal(t.enemyResources.water,8);assert.equal(t.economy.suppliers.bread_buyer.cash,18);assert.equal(t.economy.suppliers.water_seller.stock.water,4);assert.equal(t.resources.coin,0);assert.deepEqual(restoreStrategy(merchant,JSON.stringify(t)),t);
fs.writeFileSync('/tmp/questoria-opponent-checkpoint.json',JSON.stringify(s));fs.writeFileSync('/tmp/questoria-opponent-trade-checkpoint.json',JSON.stringify(t));console.log(`Solo opponent: independently earned funds, producer build and real destruction/recovery, paid research/era, recruitment, movement, actual supplier trade, no cheating funds, no journal spoofing, replay. Lab won at ${s.tick/20}s.`);
