const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({stdin:{contents:"export * from './services/strategy-core/simulation';export * from './services/strategy-core/factions';export * from './services/strategy-core/development';export * from './services/strategy-core/session';",resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const bundle={exports:{}};new Function('module','exports',result.outputFiles[0].text)(bundle,bundle.exports);const r=bundle.exports;
for(const n of [4,8]){
 const c=JSON.parse(fs.readFileSync(path.join(__dirname,'faction-'+n+'-fixture.json'),'utf8'));
 assert(r.isStrategyConfig(c),'config '+n);const initial=r.initialStrategy(c);let s=initial;
 assert.equal(Object.keys(s.factions.bots).length,n-1);assert.equal(r.partyRelation(s,'player','ai3'),'allied');assert.equal(r.partyRelation(s,'enemy','ai2'),'neutral');
 assert(!r.canSee(c,s,'player',{x:19,y:0}));assert(!r.canSee(c,s,'enemy',s.troops.find(u=>u.side==='ai3')));assert(r.canSee(c,s,'player',s.troops.find(u=>u.side==='ai3')));
 assert(!r.hostile(s,'player','ai3'));assert(!r.hostile(s,'enemy','ai2'));assert(r.hostile(s,'ai2','ai3'));
 const denied=r.command(c,s,{kind:'move',seq:1,troop:'guard1',x:0,y:0});assert(!denied.ok);
 assert(!r.command(c,s,{kind:'train',seq:1,structure:'base2',type:c.units[0].id}).ok);
 let d=r.command(c,s,{kind:'faction_pact',seq:1,target:'enemy',relation:'allied'});assert(d.ok);s=d.state;assert(!r.hostile(s,'player','enemy'));
 const sources=new Set(),cross=new Set();
 for(let i=0;i<130&&s.phase==='active';i++){s=r.advanceStrategy(c,s);for(const bolt of s.bolts){sources.add(bolt.side);const victim=[...s.troops,...s.structures].find(e=>e.id===bolt.target);if(victim){assert(r.hostile(s,bolt.side,victim.side));if(bolt.side!=='player'&&victim.side!=='player')cross.add(bolt.side+':'+victim.side);}}}
 assert(s.phase==='active');assert.equal(s.history.length,1);assert(!s.opponent&&!s.enemyResources);
 for(const p of c.factions.parties.filter(x=>x.profile)){const b=s.factions.bots[p.side];assert(b.brain.decisions>0,p.side);assert(b.resources.supply>=0);assert(s.structures.some(e=>e.side===p.side&&e.id.startsWith('spawn-')),p.side+' actual construction');assert(s.troops.some(e=>e.side===p.side&&e.id.startsWith('spawn-')),p.side+' actual training');}
 assert(cross.size>0,'actual inter-AI combat');assert.deepEqual(r.restoreStrategy(c,JSON.stringify(s)),s);
 const forged=structuredClone(s);forged.factions.bots.ai2.resources.supply++;assert.equal(r.restoreStrategy(c,JSON.stringify(forged)),null);
 const invalid=structuredClone(c);invalid.factions.parties[1].side='player';assert(!r.isStrategyConfig(invalid));
 const unknown=structuredClone(c);unknown.starting_units[1].side='bogus';assert(!r.isStrategyConfig(unknown));
 fs.writeFileSync('/tmp/questoria-faction-'+n+'-checkpoint.json',JSON.stringify(s));
 console.log(n+' parties: real independent construction/training/ledgers, inter-AI attacks '+JSON.stringify([...cross])+', symmetric diplomacy/vision, exact replay and ownership/tamper rejection');
}
const c=JSON.parse(fs.readFileSync(path.join(__dirname,'faction-4-fixture.json'),'utf8'));c.id='labor_parteien_forschung';c.development={eras:[{id:'early',label:'Früh'},{id:'late',label:'Spät'}],factions:{enemy:{id:'east',label:'Ost',research:['upgrade_a']},ai2:{id:'west',label:'West',research:['upgrade_b']},ai3:{id:'north',label:'Nord',research:[]}}};
c.research=[{id:'upgrade_a',label:'A',facility:c.buildings[0].id,costs:[{resource_id:'supply',amount:3}],duration_ticks:10,grants_era:'late'},{id:'upgrade_b',label:'B',facility:c.buildings[0].id,costs:[{resource_id:'supply',amount:5}],duration_ticks:15,grants_era:'late'}];
for(const p of c.factions.parties.slice(1)){p.profile.max_buildings=1;p.profile.max_units=0;p.profile.aggression=0;delete p.profile.building_targets;delete p.profile.unit_targets;}
c.factions.parties[1].profile.research_priority=['upgrade_a'];c.factions.parties[2].profile.research_priority=['upgrade_b'];
assert(r.isStrategyConfig(c));let s=r.initialStrategy(c);for(let i=0;i<100;i++)s=r.advanceStrategy(c,s);
assert.deepEqual(s.factions.bots.enemy.research.completed,['upgrade_a']);assert.deepEqual(s.factions.bots.ai2.research.completed,['upgrade_b']);assert.deepEqual(s.factions.bots.ai3.research.completed,[]);assert.equal(s.factions.bots.enemy.era,'late');assert.equal(s.factions.bots.ai2.era,'late');assert.equal(s.factions.bots.ai3.era,'early');assert.deepEqual(s.research.completed,[]);assert.deepEqual(s.development.enemyResearch.completed,[]);assert.deepEqual(r.restoreStrategy(c,JSON.stringify(s)),s);
fs.writeFileSync('/tmp/questoria-faction-research-checkpoint.json',JSON.stringify(s));fs.writeFileSync('/tmp/questoria-faction-research-config.json',JSON.stringify(c));console.log('Independent asymmetric paid research paths and era per faction, exact replay passed');
const local=JSON.parse(fs.readFileSync(path.join(__dirname,'faction-local-fixture.json'),'utf8'));
assert(r.isStrategyConfig(local),'multi local config');let z=r.initialStrategy(local);
for(let i=0;i<190&&z.phase==='active';i++)z=r.advanceStrategy(local,z);
for(const side of ['enemy','ai2','ai3']){const bot=z.factions.bots[side];assert(bot.local);assert(Object.keys(bot.local.logistics.sites).every(id=>id.startsWith(side+'_')));assert(Object.keys(bot.local.economy.jobs).every(id=>id.startsWith(side+'_')));assert(bot.local.logistics.routes.length>0,side+' real owned routes');assert(bot.local.economy.jobs[side+'_oven'].workers>0);assert.deepEqual(bot.local.economy.suppliers,{});}
const buyer=z.economy.suppliers.bread_buyer,seller=z.economy.suppliers.water_seller;
const buyerLots=(z.civic.trades.bread_sale??0)+Object.values(z.factions.bots).reduce((a,b)=>a+(b.local.civic.trades.bread_sale??0),0);
const waterLots=(z.civic.trades.water_buy??0)+Object.values(z.factions.bots).reduce((a,b)=>a+(b.local.civic.trades.water_buy??0),0);
assert(buyerLots>0);assert.equal(buyer.stock.bread,buyerLots*2);assert.equal(seller.stock.water,12-waterLots*8);assert(waterLots<=1);assert.deepEqual(r.restoreStrategy(local,JSON.stringify(z)),z);
fs.writeFileSync('/tmp/questoria-faction-local-checkpoint.json',JSON.stringify(z));console.log('Real separate local stocks, route reservations, actual workers and one finite shared market, exact replay passed:',buyerLots,waterLots);
const terrain=JSON.parse(fs.readFileSync(path.join(__dirname,'faction-4-fixture.json'),'utf8'));
terrain.id='labor_parteien_terrain';terrain.terrain={tiles:[{x:7,y:3,surface:'land',height:0,owner:'ai2'},{x:11,y:3,surface:'land',height:0,owner:'ai3'}],movement:[],fortifications:[],collapse:'retreat'};
terrain.tactics={defend_radius:3,escort_radius:2,replan_ticks:5,allow_disband:true,safe_points:[{side:'player',x:0,y:1},{side:'enemy',x:3,y:3},{side:'ai2',x:7,y:3},{side:'ai3',x:11,y:3}],bot_retreat_hp_percent:80,cover_weight:8};
assert(r.isStrategyConfig(terrain),'multi terrain + tactics config');let k=r.initialStrategy(terrain);k=r.command(terrain,k,{kind:'escort',seq:1,troops:['guard0'],target:'guard3'}).state;assert(k.tactics.orders.guard0.kind==='escort');
let fought=false;for(let i=0;i<190&&k.phase==='active';i++){k=r.advanceStrategy(terrain,k);if(k.bolts.some(b=>b.side==='ai2'||b.side==='ai3'))fought=true;}
assert(fought);assert.deepEqual(r.restoreStrategy(terrain,JSON.stringify(k)),k);
fs.writeFileSync('/tmp/questoria-faction-terrain-config.json',JSON.stringify(terrain));fs.writeFileSync('/tmp/questoria-faction-terrain-checkpoint.json',JSON.stringify(k));console.log('Real multi-party terrain, allied escort, own safe-point validation and combat replay passed');
const round=JSON.parse(fs.readFileSync(path.join(__dirname,'faction-4-fixture.json'),'utf8'));
round.id='labor_parteien_runden';round.flow={mode:'turn_based',ticks_per_round:20,action_budget:3};round.scenario={goals:[{id:'map',label:'Erkundet',kind:'explored',amount:20},{id:'time',label:'Zeit',kind:'time',amount:60},{id:'win',label:'Sieg',kind:'all',items:['map','time']}],win:'win',triggers:[{id:'ally_wave',at:10,max:1,action:{kind:'reinforce',type:round.units[0].id,side:'ai3',at:{x:13,y:3},label:'Hilfe'}}]};
assert(r.isStrategyConfig(round));let q=r.initialStrategy(round);const first=JSON.stringify(q);assert.equal(JSON.stringify(q),first);for(const rel of ['allied','neutral','hostile']){const d=r.command(round,q,{kind:'faction_pact',seq:q.sequence+1,target:'enemy',relation:rel});assert(d.ok);q=d.state;}assert.equal(r.actionsLeft(round,q),0);assert.equal(r.command(round,q,{kind:'faction_pact',seq:q.sequence+1,target:'enemy',relation:'allied'}).reason,'turn_budget');q=r.nextWorldRound(round,q);assert.equal(q.tick,20);assert.equal(r.actionsLeft(round,q),3);for(let i=0;i<2;i++)q=r.nextWorldRound(round,q);assert.equal(q.phase,'won');assert.equal(q.tick,60);assert(q.troops.some(u=>u.id.startsWith('spawn-')&&u.side==='ai3'));assert(q.scenario.goals.map.complete);assert.deepEqual(r.restoreStrategy(round,JSON.stringify(q)),q);
fs.writeFileSync('/tmp/questoria-faction-round-config.json',JSON.stringify(round));fs.writeFileSync('/tmp/questoria-faction-round-checkpoint.json',JSON.stringify(q));console.log('Multi-party scenario reinforcement/independent exploration and rounds on shared deterministic clock passed.');
