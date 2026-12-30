import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {initialStrategy,isStrategyConfig,advanceStrategy,restoreStrategy,command} from '../../frontend/src/app/services/strategy-core/simulation';
const examples=JSON.parse(readFileSync(join(__dirname,'../../data/_authoring/schemas/v2/mechanics.json'),'utf8')).mechanics.strategy_simulation.examples;
const create=()=>structuredClone(examples.management_analytics.operations[0].definition.events[0].config);
const c=create();c.goal.amount=10000000;c.duration_ticks=3000;
c.management.analytics={detail:'statistical',period_ticks:100,backlog_groups:1000};
c.management.arrivals=[{...c.management.arrivals[0],start_tick:1,groups:100,size:1,every_ticks:1,site:'branch'}];
c.management.profiles=[{...c.management.profiles[0],budget:1000,move_ticks:1,max_visits:1,no_offer:'leave'}];
c.management.offers=[{...c.management.offers[0],price:100,capacity:10,servers:4,departure_ticks:1,duration_ticks:5,quality:90}];
const offer=c.management.offers[0],arrival=c.management.arrivals[0];
c.operations={sites:[{id:'branch',label:'Filiale',buildings:[offer.site],demand:100}]};
c.management.market={period_ticks:100,competitors:[{id:'rival',label:'Eckladen',arrival:arrival.id,price:200,quality:60,capital:1000,cost:50,capacity:60}],
  franchises:[{id:'license',label:'Lizenz',offers:[offer.id],royalty_percent:10,period_fee:20}],
  managers:[{id:'manager',label:'Filialleitung',site:'branch',offer:offer.id,budget:20,adjust_cost:5,every_ticks:20,min_price:50,max_price:300,step:10,target_queue:5}]};
assert(isStrategyConfig(c));let s=initialStrategy(c);
const before=s.resources.cash;for(let i=0;i<500;i++){s=advanceStrategy(c,s);const m=s.management!,r=m.market!,pending=m.analytics!.pending.reduce((n,p)=>n+p.groups,0);assert.equal(m.analytics!.demand,m.arrived+m.denied+pending+r.external);assert(r.competitors.rival.periodServed<=60);}
const m=s.management!,market=m.market!;
assert.equal(market.external+market.player,100);assert(market.external>0&&market.player>0);
assert.equal(market.competitors.rival.revenue,market.external*200);
assert.equal(market.competitors.rival.capital,1000+market.external*150);
assert(market.franchises.license.gross>0);
assert.equal(market.franchises.license.paid+market.franchises.license.due,Math.floor(market.franchises.license.gross/10)+100);
assert.equal(s.resources.cash,before+m.revenue-m.expenses);assert(market.managers.manager.changes>0);assert(market.managers.manager.spent<=20);
assert.deepEqual(restoreStrategy(c,JSON.stringify(s)),s);
const forged=structuredClone(s);forged.management!.market!.competitors.rival.revenue+=100;assert.equal(restoreStrategy(c,JSON.stringify(forged)),null);
const reserved=structuredClone(c);reserved.management.arrivals[0].reservation='book';reserved.management.reservations=[{id:'book',offer:offer.id,start_tick:0,end_tick:1000,places:100}];let q=initialStrategy(reserved);for(let i=0;i<120;i++)q=advanceStrategy(reserved,q);assert.equal(q.management!.market!.external,0);
const insolvent=structuredClone(c);insolvent.management.market.competitors[0].capital=0;let z=initialStrategy(insolvent);for(let i=0;i<120;i++)z=advanceStrategy(insolvent,z);assert.equal(z.management!.market!.external,0);
const closed=structuredClone(c);let p=initialStrategy(closed);const applied=command(closed,p,{kind:'management_offer',seq:1,offer:offer.id,open:false,price:100});assert(applied.ok);p=applied.state;for(let i=0;i<100;i++)p=advanceStrategy(closed,p);assert(p.management!.market!.external>=market.external);
writeFileSync('/tmp/questoria-market-fixture.json',JSON.stringify(c));writeFileSync('/tmp/questoria-market-save.json',JSON.stringify(s));
console.log('Market: bounded real demand and external cash, reservation isolation, insolvent competitor, royalty/fixed fee conservation, bounded manager policy and exact restore passed');
