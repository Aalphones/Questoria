import {join} from 'node:path';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isStrategyConfig,initialStrategy,advanceStrategy,readStrategySnapshot,restoreStrategy,command} from '../../frontend/src/app/services/strategy-core/simulation';
import {managementMetric,readManagement,advanceManagement,managementCommand,type ManagementAdapter} from '../../frontend/src/app/services/strategy-core/management';
const examples=JSON.parse(readFileSync(join(__dirname,'../../data/_authoring/schemas/v2/mechanics.json'),'utf8')).mechanics.strategy_simulation.examples;
const e=Object.fromEntries(['management_park','management_restaurant','management_event'].map(name=>[name,examples[name]]));
let count=0;
for(const name of Object.keys(e)){
 const c=e[name].operations[0].definition.events[0].config;
 assert(isStrategyConfig(c),name+' guard');count++;
 let s=initialStrategy(c),saved=false,maxBytes=0;
 for(let i=0;i<1800&&s.phase==='active';i++){
  const prior=s,serialized=JSON.stringify(s);
  s=advanceStrategy(c,s);
  assert.equal(JSON.stringify(prior),serialized,'input immutable');count++;
  maxBytes=Math.max(maxBytes,JSON.stringify(s).length);
  assert(readManagement(s.management,c),'management state at '+s.tick);count++;
  if(!saved&&s.management?.jobs.length){const snapshot=JSON.stringify(s);assert(readStrategySnapshot(snapshot,c));assert.deepEqual(restoreStrategy(c,snapshot),s);saved=true;count+=2;}
 }
 console.log(name,'phase',s.phase,'ticks',s.tick,'served',s.management?.served,'cash',s.resources.cash,'arrived',s.management?.arrived,'departed',s.management?.departed,'max bytes',maxBytes);
 assert(saved);assert(s.phase==='won',name+' goal');assert.deepEqual(restoreStrategy(c,JSON.stringify(s)),s);count+=3;
}
// 25 single visitors arrive while ride is closed; after 2 full batches one queued remains.
const park=structuredClone(e.management_park.operations[0].definition.events[0].config);
park.duration_ticks=4000;park.goal.amount=10000;
park.management.profiles=[{...park.management.profiles[0],max_visits:1,group_policy:'together',budget:5000,no_offer:'wait'}];
park.management.arrivals=[{...park.management.arrivals[0],groups:25,size:1,every_ticks:1}];
park.management.offers=[{...park.management.offers[0],open:false,capacity:12,min_batch:12,departure_ticks:2000}];
let p=initialStrategy(park);for(let n=0;n<40;n++)p=advanceStrategy(park,p);
let decision=command(park,p,{kind:'management_offer',seq:1,offer:'ride',price:200,open:true});assert(decision.ok);if(decision.ok)p=decision.state;
for(let n=0;n<500;n++)p=advanceStrategy(park,p);
assert.equal(p.management?.served,24);assert.equal(p.management?.visitors.filter(v=>v.phase==='queue').reduce((n,v)=>n+v.size,0),1);assert.equal(p.management?.jobs.length,0);
assert.deepEqual(restoreStrategy(park,JSON.stringify(p)),p);count+=4;
// Interrupted service refunds only unconsumed ingredients and guest escrow, no duplicate revenue.
const res=structuredClone(e.management_restaurant.operations[0].definition.events[0].config);res.goal.amount=10000;res.management.offers[0].interrupt='refund';
let r=initialStrategy(res);
while(!r.management!.jobs.length&&r.tick<800)r=advanceStrategy(res,r);
assert(r.management!.jobs.length);const job=r.management!.jobs[0],cash=r.resources.cash,guestBudget=r.management!.visitors.filter(v=>job.visitors.includes(v.id)).reduce((n,v)=>n+v.budget,0);
const cancelled=command(res,r,{kind:'management_cancel',seq:1,job:job.id});assert(cancelled.ok);
if(cancelled.ok){assert.equal(cancelled.state.resources.cash,cash);assert.equal(cancelled.state.management?.visitors.filter(v=>job.visitors.includes(v.id)).reduce((n,v)=>n+v.budget,0),guestBudget+job.paid);assert.equal(cancelled.state.management?.jobs.some(j=>j.id===job.id),false);assert.deepEqual(restoreStrategy(res,JSON.stringify(cancelled.state)),cancelled.state);assert(!command(res,cancelled.state,{kind:'management_cancel',seq:2,job:job.id}).ok);}
count+=7;
console.log(count,'management deterministic/state/queue/ticket/refund assertions pass');
