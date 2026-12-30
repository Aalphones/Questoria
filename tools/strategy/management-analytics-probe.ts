import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';
import {initialStrategy,isStrategyConfig,advanceStrategy,restoreStrategy,command} from '../../frontend/src/app/services/strategy-core/simulation';
const examples=JSON.parse(readFileSync(join(__dirname,'../../data/_authoring/schemas/v2/mechanics.json'),'utf8')).mechanics.strategy_simulation.examples;
const create=()=>structuredClone(examples.management_analytics.operations[0].definition.events[0].config);
let c=create();c.goal.amount=10000000;c.duration_ticks=3000;c.management.analytics.windows=[];c.management.analytics.reputation_weight=0;c.management.arrivals=[{...c.management.arrivals[0],start_tick:1,groups:100,size:1,every_ticks:1}];
assert(isStrategyConfig(c));let base=initialStrategy(c),s=base;const paid=command(c,s,{kind:'management_campaign',seq:1,campaign:'flyers'});assert(paid.ok);if(!paid.ok)throw Error();s=paid.state;assert.equal(s.resources.cash,base.resources.cash-100);assert(!command(c,s,{kind:'management_campaign',seq:2,campaign:'flyers'}).ok);
for(let i=0;i<120;i++){s=advanceStrategy(c,s);base=advanceStrategy(c,base);}
assert.equal(s.management!.analytics!.demand,150);assert.equal(base.management!.analytics!.demand,100);assert.equal(s.management!.expenses,100);assert.deepEqual(restoreStrategy(c,JSON.stringify(s)),s);writeFileSync('/tmp/questoria-management-analytics-checkpoint.json',JSON.stringify(s));
const local=create();local.goal.amount=10000000;local.duration_ticks=3000;local.management.analytics={detail:'grouped',period_ticks:100};local.management.arrivals=[{...local.management.arrivals[0],start_tick:1,groups:10,size:1,every_ticks:1,site:'district'}];local.operations={sites:[{id:'district',label:'Bezirk',buildings:['park'],demand:50}]};assert(isStrategyConfig(local));let l=initialStrategy(local);for(let i=0;i<15;i++)l=advanceStrategy(local,l);assert.equal(l.management!.analytics!.demand,5);assert.deepEqual(restoreStrategy(local,JSON.stringify(l)),l);
const reserved=create();reserved.duration_ticks=3000;reserved.goal.amount=10000000;reserved.management.analytics.windows=[{start_tick:0,end_tick:1000,percent:0}];reserved.management.arrivals=[{...reserved.management.arrivals[0],start_tick:1,groups:10,size:1,every_ticks:1,reservation:'book'}];reserved.management.reservations=[{id:'book',offer:reserved.management.offers[0].id,start_tick:0,end_tick:2000,places:10}];
let r=initialStrategy(reserved);for(let i=0;i<15;i++)r=advanceStrategy(reserved,r);assert.equal(r.management!.analytics!.demand,10);assert.equal(r.management!.arrived,10);assert.equal(r.management!.analytics!.pending.length,0);assert.deepEqual(restoreStrategy(reserved,JSON.stringify(r)),r);
// Force saturation: anonymous demand waits and expires; reserved demand is never queued statistically.
const congested=create();congested.duration_ticks=3000;congested.goal.amount=10000000;congested.management.analytics={detail:'statistical',period_ticks:20,backlog_groups:20};congested.management.max_active=2;
congested.management.arrivals=[{...congested.management.arrivals[0],start_tick:1,groups:100,size:1,every_ticks:1}];congested.management.profiles=[{...congested.management.profiles[0],patience_ticks:30,no_offer:'wait'}];congested.management.offers=congested.management.offers.map((o:any)=>({...o,open:false}));
let q=initialStrategy(congested),maxPending=0;for(let i=0;i<200;i++){q=advanceStrategy(congested,q);const a=q.management!.analytics!,pending=a.pending.reduce((n,r)=>n+r.groups,0);assert.equal(a.demand,q.management!.arrived+q.management!.denied+pending);maxPending=Math.max(maxPending,pending);assert(pending<=20);}
assert(maxPending>0&&q.management!.denied>0);assert.deepEqual(restoreStrategy(congested,JSON.stringify(q)),q);
for(const load of [100,1000,10000]){
 c=create();c.duration_ticks=6000;c.goal.amount=10000000;c.management.analytics={detail:'statistical',period_ticks:100,backlog_groups:1000};c.management.max_active=160;
 c.management.profiles=[{...c.management.profiles[0],move_ticks:1,max_visits:1,no_offer:'leave'}];
 c.management.offers=[{...c.management.offers[0],capacity:20,servers:4,min_batch:1,departure_ticks:1,duration_ticks:30,max_queue:160,price:0}];
 c.management.arrivals=Array.from({length:load>5000?2:1},(_,i)=>({...c.management.arrivals[0],id:'guests_'+i,start_tick:1,every_ticks:1,groups:load/(load>5000?2:1),size:1}));
 assert(isStrategyConfig(c));let state=initialStrategy(c),peak=0,bytes=0,start=performance.now(),worst=0;const ticks=Math.min(6000,(load>5000?load/2:load)+500);
 for(let t=0;t<ticks;t++){const before=performance.now();state=advanceStrategy(c,state);worst=Math.max(worst,performance.now()-before);peak=Math.max(peak,state.management!.visitors.length);if(t%50===0)bytes=Math.max(bytes,Buffer.byteLength(JSON.stringify(state)));}
 const m=state.management!,a=m.analytics!,pending=a.pending.reduce((n,r)=>n+r.groups,0);assert.equal(a.planned,load);assert.equal(a.demand,m.arrived+m.denied+pending);assert(peak<=160);assert(a.periods.length<=24);assert.equal(m.arrived-m.departed,m.visitors.reduce((n,v)=>n+v.size,0));assert.deepEqual(restoreStrategy(c,JSON.stringify(state)),state);
 console.log(JSON.stringify({scheduled:load,admitted:m.arrived,denied:m.denied,pending,peakActiveGroups:peak,peakSampleBytes:bytes,ticks,wallMs:Math.round(performance.now()-start),maxTickMs:Math.round(worst*100)/100,periods:a.periods.length}));
}
console.log('Campaign cost, deterministic demand gain, reservations protected, bounded analytics and 100/1k/10k schedule conservation passed.');
