import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';
import {initialStrategy,isStrategyConfig,advanceStrategy,restoreStrategy,command} from '../../frontend/src/app/services/strategy-core/simulation';
import {readManagement} from '../../frontend/src/app/services/strategy-core/management';
import {cohortGuests,validCohorts} from '../../frontend/src/app/services/strategy-core/management-cohorts';
const examples=JSON.parse(readFileSync(join(__dirname,'../../data/_authoring/schemas/v2/mechanics.json'),'utf8')).mechanics.strategy_simulation.examples;
const fixture=(id:string)=>structuredClone(examples[id].operations[0].definition.events[0].config);
function ruleState(c:any){assert(isStrategyConfig(c));return initialStrategy(c);}
function verify(c:any,s:any){assert.equal(s.management.arrived-s.management.departed,s.management.visitors.reduce((n:number,v:any)=>n+v.size,0)+cohortGuests(s.management));assert(validCohorts(s.management,c.management));assert.deepEqual(restoreStrategy(c,JSON.stringify(s)),s);}
function run(c:any,s:any,until:(s:any)=>boolean,limit=6000){while(!until(s)&&s.tick<limit&&s.phase==='active')s=advanceStrategy(c,s);return s;}
function offer(c:any,s:any,id:string,open:boolean){const r=command(c,s,{kind:'management_offer',seq:s.sequence+1,offer:id,price:s.management.offers[id].price,open});assert(r.ok);if(!r.ok)throw Error();return r.state;}
const ride=fixture('management_park');ride.goal.amount=100000;ride.duration_ticks=3000;
ride.management.arrivals=[{...ride.management.arrivals[0],groups:25,size:1,batch_groups:25,every_ticks:1}];
ride.management.profiles=[{...ride.management.profiles[0],max_visits:1,move_ticks:1,price_weight:0}];
ride.management.offers=[{...ride.management.offers[0],min_batch:12,departure_ticks:6000,capacity:12,duration_ticks:5,ride:{route:'rail',from:'park',to:'cafe',exit:{x:7,y:3}}}];
ride.operations={routes:[{id:'rail',label:'Bahn',stations:['park','cafe'],circular:true,dwell_ticks:20,departure_ticks:60}],vehicles:[{id:'train',label:'Zug',route:'rail',home:'park',capacity:12,move_ticks:6}]};
let s=ruleState(ride),rides=0,previous=0;
while((s.management?.served??0)<24&&s.tick<1600){s=advanceStrategy(ride,s);const served=s.management!.served;if(served>previous){assert.equal(served-previous,12);rides++;previous=served;}assert(s.operations!.rides.filter(x=>x.state==='onboard').reduce((n,r)=>n+r.passengers.length,0)<=12);}
assert.equal(rides,2);assert.equal(s.management!.served,24);assert.equal(s.management!.visitors.filter(v=>v.target==='ride'&&v.phase==='queue').reduce((n,v)=>n+v.size,0),1);
assert.equal(s.management!.jobs.length,0);assert.equal(s.operations!.rides.length,0);verify(ride,s);
console.log('PASS: 25 arrivals, two actual 12-seat rail rides, one waiting, no orphan job/ride, exact restore.');
const concert=fixture('management_event');concert.goal.amount=100000;concert.duration_ticks=1800;
concert.management.arrivals=[{...concert.management.arrivals[0],groups:1,size:1,reservation:undefined}];delete concert.management.arrivals[0].reservation;
concert.management.reservations=[];concert.management.contracts=[];concert.management.ticket_identity=true;concert.management.explain_choices=true;concert.management.tickets[0].quota=1;
concert.management.profiles=[{...concert.management.profiles[0],max_visits:3,move_ticks:1,quality_weight:3,ambience_weight:5,price_weight:1}];
const [sale,gate]=concert.management.offers;gate.price=100;gate.servers=2;gate.queue_mode='separate';gate.ambience=100;gate.capacity=1;
concert.management.offers=[sale,gate,{...gate,id:'gate_other',label:'Anderer Schalter',ambience:10}];
let k=ruleState(concert);let sawTicket=false,sawDecision=false,sawRace=false;
for(let i=0;i<500;i++){k=advanceStrategy(concert,k);if(k.management!.visitors.some(v=>v.tickets.some(t=>t.ref?.startsWith('ticket-'))))sawTicket=true;if(k.management!.visitors.some(v=>v.decision?.offer==='gate'&&v.decision.ambience===500))sawDecision=true;
 const job=k.management!.jobs.find(j=>j.offer==='gate');if(job&&!sawRace){writeFileSync('/tmp/questoria-ticket-identity-checkpoint.json',JSON.stringify(k));const tampered=structuredClone(k.management!);tampered.jobs.push({...job,id:job.id+1,counter:1-(job.counter??0)});assert(!readManagement(tampered,concert));sawRace=true;}
}
assert(sawTicket&&sawDecision&&sawRace);assert.equal(k.management!.tickets.concert.sold,1);assert.equal(k.management!.tickets.concert.used,1);assert.equal(k.management!.offers.gate.served,1);assert.equal(k.management!.offers.gate_other.served,0);assert.equal(k.management!.revenue,600);verify(concert,k);
console.log('PASS: one stable ticket accepted exactly once despite two alternate counters, real separate queue mode and explainable ambience preference.');
const counterTest=fixture('management_park');counterTest.goal.amount=100000;counterTest.duration_ticks=1200;
counterTest.management.profiles=[{...counterTest.management.profiles[0],id:'ordinary',max_visits:1,move_ticks:1,price_weight:0,priority:0},
  {...counterTest.management.profiles[0],id:'priority',max_visits:1,move_ticks:1,price_weight:0,priority:50}];
counterTest.management.arrivals=[{...counterTest.management.arrivals[0],id:'ordinary',profile:'ordinary',groups:4,size:1,batch_groups:4},
 {...counterTest.management.arrivals[0],id:'priority',profile:'priority',groups:2,size:1,batch_groups:2}];
counterTest.management.offers=[{...counterTest.management.offers[0],queue_mode:'separate',capacity:1,servers:2,min_batch:1,departure_ticks:1,duration_ticks:30}];
let counters=ruleState(counterTest);counters=run(counterTest,counters,x=>x.management.jobs.length===2,250);
assert.equal(counters.management!.jobs.length,2);assert.equal(new Set(counters.management!.jobs.map(j=>j.counter)).size,2);
assert(counters.management!.jobs.every(j=>j.visitors.every(id=>counters.management!.visitors.find(v=>v.id===id)?.profile==='priority')));verify(counterTest,counters);
console.log('PASS: independent parallel counters both active, deterministic priority before ordinary FIFO, no shared reservation duplication.');
const process=fixture('management_restaurant');process.goal.amount=100000;process.duration_ticks=1500;process.management.arrivals=[{...process.management.arrivals[0],groups:1,size:1}];
const o=process.management.offers[0];o.servers=1;o.interrupt='pause';o.duration_ticks=20;o.process=[{id:'prepare',label:'Vorbereiten',ticks:20},{id:'serve',label:'Servieren',ticks:30}];
let p=ruleState(process);p=run(process,p,z=>z.management.jobs.length>0,400);assert(p.management!.jobs.length===1);
const started=p.management!.jobs[0],held=started.paid;p=offer(process,p,o.id,false);const after=run(process,p,z=>z.tick===p.tick+50,500);assert.equal(after.management!.jobs[0].remaining,started.remaining);assert(after.management!.jobs[0].paused);verify(process,after);
p=offer(process,after,o.id,true);p=run(process,p,z=>z.management.served>=1,800);assert.equal(p.management!.revenue,held);assert.equal(p.management!.jobs.length,0);verify(process,p);
console.log('PASS: interrupted/resumed process, exact saved remainder, one settlement.');
for(const load of [100,1000,10000]){
 const c=fixture('management_park');c.duration_ticks=6000;c.goal.amount=10000000;
 c.management.analytics={detail:'statistical',period_ticks:100,backlog_groups:1000,active_cohort_groups:10000};
 c.management.max_active=160;c.management.profiles=[{...c.management.profiles[0],patience_ticks:6000,max_visits:1,move_ticks:1,price_weight:0}];
 c.management.offers=[{...c.management.offers[0],capacity:20,servers:8,min_batch:1,departure_ticks:1,duration_ticks:1,max_queue:1000,price:0,open:false}];
 c.management.arrivals=[{...c.management.arrivals[0],groups:load,size:1,batch_groups:1000,start_tick:1,every_ticks:1}];
 let z=ruleState(c),peak=0,peakDetail=0,peakBytes=0,peakCompressed=0,worst=0;const start=performance.now();
 const update=()=>{const before=performance.now();z=advanceStrategy(c,z);worst=Math.max(worst,performance.now()-before);
  const m=z.management!,active=m.arrived-m.departed;peak=Math.max(peak,active);peakDetail=Math.max(peakDetail,m.visitors.length);peakCompressed=Math.max(peakCompressed,cohortGuests(m));if(z.tick%10===0||z.tick<=10)peakBytes=Math.max(peakBytes,Buffer.byteLength(JSON.stringify(z)));assert.equal(active,m.visitors.reduce((n,v)=>n+v.size,0)+cohortGuests(m));};
 while(z.tick<Math.ceil(load/1000))update();const m=z.management!;assert.equal(m.arrived,load);assert.equal(peak,load);assert(m.cohorts!.length<=10);verify(c,z);
 if(load===10000){writeFileSync('/tmp/questoria-active-cohort-checkpoint.json',JSON.stringify(z));const invalid=structuredClone(z);invalid.management!.cohorts![0].firstId=1;assert(!validCohorts(invalid.management!,c.management));assert.equal(restoreStrategy(c,JSON.stringify(invalid)),null);}
 z=offer(c,z,'ride',true);while(z.management!.departed<load&&z.tick<6000)update();
 assert.equal(z.management!.arrived,load);assert.equal(z.management!.served,load);assert.equal(z.management!.departed,load);assert.equal(z.management!.cohorts!.length,0);assert.equal(z.management!.denied,0);assert(peakDetail<=160);verify(c,z);
 console.log(JSON.stringify({scheduled:load,peakConcurrentPersons:peak,peakDetailedGroups:peakDetail,peakCohortPersons:peakCompressed,served:z.management!.served,departed:z.management!.departed,ticks:z.tick,peakSampleBytes:peakBytes,wallMs:Math.round(performance.now()-start),worstTickMs:Math.round(worst*100)/100}));
}
