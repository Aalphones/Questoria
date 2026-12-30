import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {battleOutcome,stackTimedEffect,shieldAbsorption,scheduledSlice} from '../../frontend/src/app/services/strategy-core/combat-primitives';
import {isStrategyConfig,initialStrategy,advanceStrategy,restoreStrategy, type StrategyConfig} from '../../frontend/src/app/services/strategy-core/simulation';
import {activeHazards,fireHits,outageAt,weatherMoveTicks} from '../../frontend/src/app/services/strategy-core/scenario-hazards';
import {isLaneTowerConfig,initialState,advance,place,schedule,restoreState,type LaneTowerConfig} from '../../frontend/src/app/features/events/lane-tower/lane-tower.rules';
assert.equal(battleOutcome(true,true),'draw');assert.equal(battleOutcome(true,true,'lose'),'lost');
assert.deepEqual(shieldAbsorption(7,3),{damage:4,remaining:0});
assert.deepEqual(stackTimedEffect({amount:80,until:20},20,10,5,90,'add'),{amount:90,until:20});
assert.deepEqual(scheduledSlice([{at:1},{at:2},{at:4}],1,2,x=>x.at),[{at:2}]);
const lane:LaneTowerConfig={title:'Bahn',instruction:'Schütze',lanes:2,depth:4,initial_supply:10,supply_interval:40,supply_amount:2,resource_label:'Vorrat',lives:2,last_defense:false,defenders:[{id:'plant',label:'Lichtball',role:'shooter',cost:2,health:10,cooldown:1,interval:3,power:4,range:4,projectile_speed:30}],enemies:[{id:'visitor',label:'Besucher',health:9,speed:5,damage:1,armor:1,interval:5}],waves:[{at:1,groups:[{enemy:'visitor',lane:0,count:2,spacing:8}]}]};
assert(isLaneTowerConfig(lane));let wd=place(lane,initialState(lane),0,0,0);wd={...wd,phase:'running'};
let sawShot=false,restored=wd;
for(let i=0;i<200&&wd.phase==='running';i++){
  wd=advance(lane,wd,schedule(lane));restored=advance(lane,restoreState(lane,JSON.parse(JSON.stringify(restored))),schedule(lane));
  assert.deepEqual(restored,wd);if(wd.projectiles.length)sawShot=true;
}
assert(sawShot);assert.equal(wd.phase,'won');assert.equal(wd.spawned,2);
const c=JSON.parse(readFileSync('tools/strategy/fixture.json','utf8')) as StrategyConfig;
c.starting_buildings.push({id:'supply-yard',type:'farm',side:'player',x:3,y:0});
c.scenario={win:'time',goals:[{kind:'time',id:'time',label:'Zeit',amount:100}],triggers:[
  {at:1,id:'weather',max:1,action:{kind:'hazard',hazard:'weather',area:{x:1,y:2,width:3,height:3},label:'Regen naht',active_label:'Regen',clear_label:'Trocken',warning_ticks:2,duration:20,power:50}},
  {at:1,id:'fire',max:1,action:{kind:'hazard',hazard:'fire',area:{x:0,y:2,width:1,height:1},label:'Feuer naht',active_label:'Feuer',clear_label:'Gelöscht',warning_ticks:2,duration:10,power:2,interval_ticks:4}},
  {at:1,id:'outage',max:1,action:{kind:'hazard',hazard:'outage',area:{x:3,y:0,width:1,height:1},label:'Ausfall naht',active_label:'Ausfall',clear_label:'Betrieb',warning_ticks:2,duration:40,power:1}}
]};
assert(isStrategyConfig(c));let s=initialStrategy(c);s=advanceStrategy(c,s);
assert(activeHazards(c,s).every(h=>h.phase==='warning'));
assert.equal(s.structures.find(b=>b.id==='home')!.hp,40);
s=advanceStrategy(c,s);s=advanceStrategy(c,s);
assert(activeHazards(c,s).every(h=>h.phase==='active'));
assert.equal(fireHits(c,s).get('home'),2);
assert.equal(s.structures.find(b=>b.id==='home')!.hp,38);
assert.equal(outageAt(c,s,s.structures.find(b=>b.id==='supply-yard')!),true);
assert.equal(weatherMoveTicks(c,s,s.troops.find(u=>u.id==='hero')!,5),10);
const start=s.resources.supply;
let resumed=restoreStrategy(c,JSON.stringify(s));assert.deepEqual(resumed,s);
while(s.tick<43){s=advanceStrategy(c,s);resumed=advanceStrategy(c,resumed!);assert.deepEqual(resumed,s);}
assert.equal(s.structures.find(b=>b.id==='home')!.hp,34);
assert.equal(outageAt(c,s,s.structures.find(b=>b.id==='supply-yard')!),false);
assert.equal(activeHazards(c,s).length,0);
assert(s.scenario?.notices.some(n=>n.label==='Betrieb'));
assert(s.resources.supply>start);
const bad=structuredClone(c);const t=bad.scenario!.triggers![0];t.max=2;t.repeat=3;assert(!isStrategyConfig(bad));
console.log('PASS shared combat + two lane spawns/projectiles/resume, weather movement, timed fire, paused/local outage, clear notices, exact strategy replay.');
