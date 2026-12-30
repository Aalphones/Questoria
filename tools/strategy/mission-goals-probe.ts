import fs from 'node:fs';
import assert from 'node:assert/strict';
import {initialStrategy,isStrategyConfig,advanceStrategy,readStrategySnapshot,restoreStrategy,command} from '../../frontend/src/app/services/strategy-core/simulation';
import {updateGoals,advanceScenario} from '../../frontend/src/app/services/strategy-core/scenario';
const read=(name:string)=>JSON.parse(fs.readFileSync('tools/strategy/'+name+'-fixture.json','utf8'));
const legacy=read('scenario');assert(isStrategyConfig(legacy));const old=advanceStrategy(legacy,initialStrategy(legacy));assert(!('spawned' in old.scenario!));assert(restoreStrategy(legacy,JSON.stringify(old)));
const c=read('scenario');
c.sandbox=true;
c.scenario={goals:[
{id:'waves',label:'Wellen abgewehrt',kind:'waves_resolved',triggers:['wave'],amount:2},
{id:'escort',label:'Held angekommen',kind:'arrive',entity:'hero',area:{x:3,y:3,width:1,height:1}},
{id:'deadline',label:'Rechtzeitig',kind:'deadline',item:'escort',end_tick:20},
{id:'score',label:'Punkte',kind:'score',items:[{goal:'waves',points:2},{goal:'deadline',points:3}],amount:5},
],win:'score',triggers:[{id:'wave',at:2,max:2,repeat:5,action:{kind:'reinforce',type:'drifter',side:'enemy',at:{x:3,y:2},label:'Welle'}}]};
assert(isStrategyConfig(c));
let s=initialStrategy(c);
const order=command(c,s,{kind:'move',seq:1,troop:'hero',x:3,y:3});assert(order.ok);s=order.state;
let spawned=0,allResolved=false;
for(let i=0;i<200;i++){
  const prev=s;s=advanceStrategy(c,s);
  const members=s.scenario!.spawned!.wave??[];
  assert.equal(s.scenario!.goals.waves.value,members.filter(id=>!s.troops.some(u=>u.id===id&&u.hp>0)).length);
  if(members.length>spawned){spawned=members.length;assert.equal(s.scenario!.goals.waves.complete,false);}
  if(s.scenario!.goals.score.complete){allResolved=true;break;}
  if(i%20===0)assert(readStrategySnapshot(JSON.stringify(s),c));
}
assert.equal(spawned,2);assert(allResolved);assert(restoreStrategy(c,JSON.stringify(s)));
fs.writeFileSync('/tmp/mission-goal-save.json',JSON.stringify(s));
const bad=structuredClone(s);bad.scenario!.spawned!.wave[1]=bad.scenario!.spawned!.wave[0];assert(!readStrategySnapshot(JSON.stringify(bad),c));
const blocked=structuredClone(c);blocked.scenario.triggers[0].action.at={x:2,y:3};
let b=initialStrategy(blocked);
b=advanceScenario(blocked,{...b,tick:2},()=>false,40);
assert.equal(b.scenario!.goals.waves.value,0);assert.equal(b.scenario!.triggerCounts.wave,undefined);assert.equal(b.scenario!.spawned!.wave,undefined);
let config=read('logistics');config.sandbox=true;config.logistics.track_production=true;
config.scenario={goals:[{id:'window',label:'Produktion im Fenster',kind:'production_window',site:'field',resource:'grain',start_tick:41,end_tick:100,amount:8}],win:'window'};
assert(isStrategyConfig(config));
let stock=initialStrategy(config);
for(let i=0;i<160;i++)stock=advanceStrategy(config,stock);
assert.equal(stock.scenario!.productionBaseline!.window,2);
assert((stock.logistics.produced.field.grain??0)>stock.scenario!.goals.window.value+2);
assert.equal(stock.scenario!.goals.window.value,2);
assert(restoreStrategy(config,JSON.stringify(stock)));
fs.writeFileSync('/tmp/mission-window-save.json',JSON.stringify(stock));
const cyclic=structuredClone(c);cyclic.scenario.goals[2].item='score';assert(!isStrategyConfig(cyclic));const invalid=structuredClone(c);invalid.scenario.goals[0].amount=3;assert(!isStrategyConfig(invalid));
console.log('PASS actual waves defeated, no spawn-credit, escort, deadline/score, fixed real production delta and replay; legacy unchanged; malformed and invalid goals rejected.');
