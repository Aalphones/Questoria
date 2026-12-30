import {join} from 'node:path';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {isStrategyConfig,initialStrategy,advanceStrategy,readStrategySnapshot,restoreStrategy,command} from '../../frontend/src/app/services/strategy-core/simulation';
const examples=JSON.parse(readFileSync(join(__dirname,'../../data/_authoring/schemas/v2/mechanics.json'),'utf8')).mechanics.strategy_simulation.examples;
const e=Object.fromEntries(['management_park','management_restaurant','management_event'].map(name=>[name,examples[name]]));
const c=structuredClone(e.management_restaurant.operations[0].definition.events[0].config);
c.goal.amount=10000;c.duration_ticks=3000;
const restaurant=c.management.offers[0];restaurant.role='server';restaurant.interior_object='table_a';restaurant.servers=2;
c.operations={day_ticks:3000,currency:'cash',roles:[{id:'server',label:'Bedienung'}],staff:[{id:'worker',label:'Bedienung',role:'server',home:'restaurant',shifts:[{start:0,end:3000}],max_fatigue:1000}],
 interiors:[{building:'restaurant',floors:[{id:'ground',columns:5,rows:5,entry:[{x:0,y:2}]}],furniture:[{id:'table',label:'Tisch',width:1,height:1,capacity:4,access:'south',clean_ticks:20}],initial:[{id:'table_a',type:'table',floor:'ground',x:2,y:2,rotation:0}]}]};
assert(isStrategyConfig(c),'actual staff/interior fixture config');
let s=initialStrategy(c);
while(!s.management!.jobs.length&&s.tick<500)s=advanceStrategy(c,s);
assert.equal(s.management!.jobs.length,1);const job=s.management!.jobs[0],owner='service-'+job.id;
assert.equal(s.operations!.workers[0].reservedBy,owner);
assert.deepEqual(s.operations!.furniture.restaurant[0].uses,[{owner,count:job.places}]);
assert.deepEqual(restoreStrategy(c,JSON.stringify(s)),s,'restore actual active job, worker, seats');writeFileSync('/tmp/questoria-management-checkpoint.json',JSON.stringify(s));
let seen=0;while(s.management!.jobs.some(j=>j.id===job.id)&&s.tick<1000){s=advanceStrategy(c,s);assert(s.management!.jobs.length<=1);seen++;}
assert.equal(s.operations!.workers[0].reservedBy,null);
assert.equal(s.operations!.furniture.restaurant[0].uses.length,0);
assert(s.operations!.furniture.restaurant[0].cleanUntil>s.tick);
assert.deepEqual(restoreStrategy(c,JSON.stringify(s)),s);
console.log('actual staff & seat reservation, one worker no double staffing, cleaning, exact replay passed',seen,'ticks');
// Actual transport service; sourced from operations route, no fake timed ride.
const ride=structuredClone(e.management_park.operations[0].definition.events[0].config);ride.goal.amount=10000;ride.duration_ticks=2500;
ride.management.arrivals=[{...ride.management.arrivals[0],groups:4,size:2,every_ticks:10}];
ride.management.profiles=[{...ride.management.profiles[0],max_visits:1}];
ride.management.offers=[{...ride.management.offers[0],min_batch:2,departure_ticks:50,capacity:8,duration_ticks:5,ride:{route:'rail',from:'park',to:'cafe',exit:{x:7,y:3}}}];
ride.operations={routes:[{id:'rail',label:'Bahn',stations:['park','cafe'],circular:true,dwell_ticks:20,departure_ticks:60}],vehicles:[{id:'train',label:'Zug',route:'rail',home:'park',capacity:8,move_ticks:6}]};
assert(isStrategyConfig(ride),'actual ride fixture');
let r=initialStrategy(ride),boarded=false,arrived=false;
for(let i=0;i<800;i++){
 r=advanceStrategy(ride,r);
 if(r.operations!.rides.some(x=>x.state==='onboard')){boarded=true;assert(r.operations!.rides.filter(x=>x.state==='onboard').reduce((n,x)=>n+x.passengers.length,0)<=8);assert.deepEqual(restoreStrategy(ride,JSON.stringify(r)),r);const active=r.management!.jobs.find(j=>r.operations!.rides.some(x=>x.owner==='service-'+j.id&&x.state==='onboard'));if(active)assert(!command(ride,r,{kind:'management_cancel',seq:r.sequence+1,job:active.id}).ok);}
 if(r.management!.served>=8){arrived=true;break;}
}
assert(boarded&&arrived);assert.equal(r.management!.served,8);
assert.deepEqual(restoreStrategy(ride,JSON.stringify(r)),r);
console.log('actual route boarding/unloading, no cancellation while onboard, exactly 8 served and replay passed');

// Shared civil path respects explicit terrain and bridge construction, not only blocked legacy cells.
const water=structuredClone(e.management_park.operations[0].definition.events[0].config);
water.terrain={tiles:[{...water.management.arrivals[0].entry,surface:'water',height:0}],movement:[],fortifications:[],collapse:'retreat'};
assert(!isStrategyConfig(water),'water entry rejected');
