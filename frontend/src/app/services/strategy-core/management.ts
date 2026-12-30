import {admitCohort,cohortGuests,materializeCohorts,validCohorts,type VisitorCohort} from './management-cohorts';
import {isMarketConfig,initialMarket,cloneMarket,marketTakes,accrueFranchise,readMarket,type ManagementMarketConfig,type ManagementMarketState} from './management-market';
import {initialAnalytics,cloneAnalytics,analyticsPeriod,demandGroups,readAnalytics,type ManagementAnalytics,type ManagementAnalyticsConfig} from './management-analytics';
import {civilGround} from './operations.shared';
import type {Material} from '../../models/economy.types';
import type {StrategyConfig,StrategyState} from './simulation';
import {cellKey,pathTo,type Cell} from './grid';
import {debit} from './ledger';
import {aggregate} from '../material.rules';
import {freeSpace} from './logistics';

export interface VisitorNeed {id:string;initial:number;max:number;rate:number;weight:number}
export interface VisitorProfile {
  id:string;label:string;sprite_asset_id?:string;budget:number;patience_ticks:number;move_ticks:number;min_bind_ticks:number;
  needs:VisitorNeed[];prefer?:string[];avoid?:string[];permissions?:string[];price_weight?:number;distance_weight?:number;wait_weight?:number;quality_weight?:number;ambience_weight?:number;priority?:number;
  max_visits:number;group_policy?:'together'|'split_reunite';no_offer?:'wait'|'leave';
}
export interface VisitorArrival {id:string;profile:string;entry:Cell;start_tick:number;every_ticks:number;groups:number;size:number;batch_groups?:number;reservation?:string;site?:string}
export interface ManagementTicket {id:string;label:string;price:number;quota:number;valid_ticks:number;zone?:string;reentry?:boolean}
export interface ManagementReservation {id:string;offer:string;start_tick:number;end_tick:number;places:number;priority?:number}
export interface ManagementProcessStep {id:string;label:string;ticks:number;materials?:Material[]}
export interface ManagementOffer {
  id:string;label:string;site:string;entry:Cell;sprite_asset_id?:string;tags?:string[];
  price:number;capacity:number;servers:number;max_queue:number;queue_mode?:'shared'|'separate';min_batch?:number;departure_ticks?:number;virtual_queue?:boolean;
  duration_ticks:number;role?:string;interior_object?:string;ride?:{route:string;from:string;to:string;exit:Cell};materials?:Material[];material_scope?:'guest'|'batch';process?:ManagementProcessStep[];
  fulfill?:{need:string;amount:number}[];permission?:string;zone?:string;ticket_sale?:string;requires_ticket?:string;consume_ticket?:boolean;
  interrupt?:'pause'|'refund';quality?:number;ambience?:number;open?:boolean;
}
export interface ManagementContract {id:string;label:string;direction:'income'|'cost';amount:number;due_tick:number;requires_served?:number}
export interface ManagementConfig {
  market?:ManagementMarketConfig;analytics?:ManagementAnalyticsConfig;currency:string;profiles:VisitorProfile[];arrivals:VisitorArrival[];offers:ManagementOffer[];
  tickets?:ManagementTicket[];reservations?:ManagementReservation[];contracts?:ManagementContract[];
  max_active?:number;ticket_identity?:boolean;explain_choices?:boolean;decision_ticks?:number;path_capacity?:number;zones?:{id:string;cells:Cell[]}[];exit:Cell;
}
export type ManagementMetric='served'|'revenue'|'arrived'|'contracts'|'satisfaction';
export type ManagementCommand=
  | {kind:'management_offer';seq:number;offer:string;open:boolean;price:number}
  | {kind:'management_contract';seq:number;contract:string}
  | {kind:'management_cancel';seq:number;job:number}
  | {kind:'management_campaign';seq:number;campaign:string};
export type ManagementOrder=ManagementCommand extends infer T?T extends ManagementCommand?Omit<T,'seq'>:never:never;
export interface VisitorTicket {id:string;expires:number;used:boolean;ref?:string}
export type VisitorPhase='seek'|'walk'|'queue'|'serving'|'exit'|'reunion';
export interface VisitorDecision {offer:string;score:number;needs:number;preference:number;reservation:number;ticket:number;quality:number;ambience:number;price:number;distance:number;wait:number}
export interface Visitor {
  id:number;group:number;profile:string;size:number;x:number;y:number;budget:number;needs:number[];
  phase:VisitorPhase;target:string|null;queuedAt:number;nextMove:number;nextDecision:number;boundUntil:number;visits:number;idleSince:number;
  counter?:number;decision?:VisitorDecision;tickets:VisitorTicket[];zones:string[];reservation:string|null;avoidOffer:string|null;reason:string;
}
export interface ServiceJob {id:number;offer:string;counter?:number;visitors:number[];places:number;remaining:number;step:number;paid:number;materials:Material[];paused:boolean}
export interface ManagementBooking {sold:number;used:number}
export interface ManagementOfferState {open:boolean;price:number;served:number;lastWait:number;blocked:string|null}
export interface ManagementEntry {ref:string;tick:number;kind:'income'|'expense'|'refund'|'obligation'|'release';amount:number;site:string}
export interface ManagementRefund {site:string;materials:Material[]}
export interface ManagementState {
  market?:ManagementMarketState;analytics?:ManagementAnalytics;cohorts?:VisitorCohort[];version:1;nextId:number;nextGroup:number;nextJob:number;arrivals:Record<string,number>;visitors:Visitor[];jobs:ServiceJob[];
  offers:Record<string,ManagementOfferState>;tickets:Record<string,ManagementBooking>;reservations:Record<string,number>;
  contracts:Record<string,'open'|'done'|'blocked'>;refunds:ManagementRefund[];ledger:ManagementEntry[];
  arrived:number;departed:number;denied:number;served:number;revenue:number;expenses:number;refunded:number;satisfaction:number;ledgerCount:number;
}
export interface ManagementAdapter {
  availability:(c:StrategyConfig,s:StrategyState,site:string,role:string)=>number;
  reserve:(c:StrategyConfig,s:StrategyState,site:string,role:string,count:number,owner:string)=>StrategyState|null;
  release:(s:StrategyState,owner:string)=>StrategyState;
  utilityReady:(s:StrategyState,building:string)=>boolean;
  staffReady?:(c:StrategyConfig,s:StrategyState,owner:string,expected:number)=>boolean;
  handover?:(c:StrategyConfig,s:StrategyState,site:string,role:string,owner:string)=>{state:StrategyState;ready:boolean};
  seatReserve?:(c:StrategyConfig,s:StrategyState,site:string,object:string,owner:string,count:number)=>StrategyState|null;
  seatRelease?:(c:StrategyConfig,s:StrategyState,owner:string)=>StrategyState;
  rideReserve?:(c:StrategyConfig,s:StrategyState,route:string,from:string,to:string,passengers:string[],owner:string)=>StrategyState|null;
  rideStatus?:(s:StrategyState,owner:string)=>'waiting'|'onboard'|'arrived'|'cancelled'|null;
  rideRelease?:(s:StrategyState,owner:string)=>StrategyState;
}
type C=StrategyConfig&{management?:ManagementConfig;goal:StrategyConfig['goal']|{kind:'management';metric:ManagementMetric;amount:number}};
type S=StrategyState&{management?:ManagementState};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(v)&&!['constructor','prototype'].includes(v);
const text=(v:unknown)=>typeof v==='string'&&v.trim().length>0&&v.length<=160;
const integer=(v:unknown,a:number,b:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=a&&v<=b;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const rows=<T>(v:unknown,min:number,max:number,check:(row:T)=>boolean):v is T[]=>Array.isArray(v)&&v.length>=min&&v.length<=max&&v.every(r=>object(r)&&check(r as T));
const strings=(v:unknown,max=16)=>v===undefined||Array.isArray(v)&&v.length<=max&&v.every(id)&&new Set(v).size===v.length;
const unique=(v:{id:string}[])=>new Set(v.map(x=>x.id)).size===v.length;
const known=(c:StrategyConfig,key:string)=>c.resources.some(r=>r.id===key);
const asset=(v:unknown)=>v===undefined||typeof v==='string'&&/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(png|webp|svg|jpe?g|avif)$/i.test(v);
function passable(c:StrategyConfig,s:StrategyState,p:Cell):boolean {
  return civilGround(c,s,p);
}
function startPassable(c:StrategyConfig,p:Cell):boolean{
  if(!p||!integer(p.x,0,c.columns-1)||!integer(p.y,0,c.rows-1))return false;
  return civilGround(c,{tick:0,structures:c.starting_buildings.map(b=>({...b,hp:1,ready:0,nextProduction:0,training:null,trainReady:0}))},p);
}
export const defaultManagementAdapter:ManagementAdapter={availability:()=>0,reserve:()=>null,release:s=>s,utilityReady:()=>true};
function costs(c:StrategyConfig,items:unknown):items is Material[]{
  return rows<Material>(items,0,6,m=>known(c,m.resource_id)&&integer(m.amount,1,100000))&&aggregate(items)!==null;
}
function materials(o:ManagementOffer,places=1):Material[]{
  return [...aggregate([...(o.materials??[]),...(o.process??[]).flatMap(p=>p.materials??[])])??[]].map(([resource_id,amount])=>({resource_id,amount:amount*(o.material_scope==='batch'?1:places)}));
}
function serviceTicks(o:ManagementOffer):number{return o.process?.length?o.process.reduce((n,step)=>n+step.ticks,0):o.duration_ticks;}
function stepTicks(o:ManagementOffer,index:number):number{return o.process?.[index]?.ticks??o.duration_ticks;}
function priceOf(d:ManagementConfig,m:ManagementState,o:ManagementOffer):number{return o.ticket_sale?d.tickets?.find(t=>t.id===o.ticket_sale)?.price??m.offers[o.id].price:m.offers[o.id].price;}
export function isManagementConfig(c:C):boolean{
  const d=c.management;if(d===undefined)return (c.goal.kind as string)!=='management';
  if(!object(d)||(d.explain_choices!==undefined&&typeof d.explain_choices!=='boolean')||(d.ticket_identity!==undefined&&typeof d.ticket_identity!=='boolean')||!known(c,d.currency)||!startPassable(c,d.exit)||!integer(d.max_active??100,1,160)||!integer(d.decision_ticks??10,1,200)||!integer(d.path_capacity??100,1,100))return false;
  if(!rows<VisitorProfile>(d.profiles,1,16,p=>id(p.id)&&text(p.label)&&asset(p.sprite_asset_id)&&integer(p.budget,0,1000000)&&integer(p.patience_ticks,1,6000)&&integer(p.move_ticks,1,200)&&integer(p.min_bind_ticks,0,600)&&integer(p.max_visits,1,30)&&
    rows<VisitorNeed>(p.needs,1,6,n=>id(n.id)&&integer(n.max,1,1000)&&integer(n.initial,0,n.max)&&integer(n.rate,-100,100)&&integer(n.weight,0,100))&&unique(p.needs)&&strings(p.prefer)&&strings(p.avoid)&&strings(p.permissions)&&
    [p.price_weight??1,p.distance_weight??1,p.wait_weight??1,p.quality_weight??1,p.ambience_weight??0,p.priority??0].every(v=>integer(v,0,100))&&(!p.group_policy||['together','split_reunite'].includes(p.group_policy))&&(!p.no_offer||['wait','leave'].includes(p.no_offer)))||!unique(d.profiles))return false;
  if(!rows<VisitorArrival>(d.arrivals,1,24,a=>id(a.id)&&d.profiles.some(p=>p.id===a.profile)&&startPassable(c,a.entry)&&integer(a.start_tick,0,c.duration_ticks)&&integer(a.every_ticks,1,6000)&&integer(a.groups,1,10000)&&integer(a.batch_groups??1,1,1000)&&integer(a.size,1,Math.min(20,d.path_capacity??100))&&(!a.reservation||id(a.reservation))&&(!a.site||id(a.site)))||!unique(d.arrivals))return false;
  if(d.tickets!==undefined&&(!rows<ManagementTicket>(d.tickets,0,24,t=>id(t.id)&&text(t.label)&&integer(t.price,0,100000)&&integer(t.quota,1,10000)&&integer(t.valid_ticks,1,6000)&&(!t.zone||id(t.zone))&&(t.reentry===undefined||typeof t.reentry==='boolean'))||!unique(d.tickets)))return false;
  if(!rows<ManagementOffer>(d.offers,1,24,o=>id(o.id)&&text(o.label)&&asset(o.sprite_asset_id)&&strings(o.tags)&&c.starting_buildings.some(b=>b.id===o.site&&b.side==='player')&&startPassable(c,o.entry)&&
    integer(o.price,0,100000)&&integer(o.capacity,1,100)&&integer(o.servers,1,12)&&(!o.queue_mode||['shared','separate'].includes(o.queue_mode))&&integer(o.max_queue,1,1000)&&integer(o.min_batch??1,1,o.capacity)&&integer(o.departure_ticks??1,1,6000)&&integer(o.duration_ticks,1,6000)&&
    (!o.role||id(o.role))&&(!o.interior_object||id(o.interior_object))&&(!o.ride||object(o.ride)&&id(o.ride.route)&&id(o.ride.from)&&id(o.ride.to)&&o.ride.from===o.site&&o.ride.to!==o.site&&o.capacity<=40&&startPassable(c,o.ride.exit))&&(o.materials===undefined||costs(c,o.materials))&&
    (o.process===undefined||rows<ManagementProcessStep>(o.process,1,12,p=>id(p.id)&&text(p.label)&&integer(p.ticks,1,6000)&&(p.materials===undefined||costs(c,p.materials)))&&unique(o.process)&&serviceTicks(o)<=6000)&&
    (o.fulfill===undefined||rows<{need:string;amount:number}>(o.fulfill,0,6,f=>id(f.need)&&d.profiles.some(p=>p.needs.some(n=>n.id===f.need))&&integer(f.amount,1,1000)))&&
    (!o.permission||id(o.permission))&&(!o.zone||id(o.zone))&&(!o.ticket_sale||!!d.tickets?.some(t=>t.id===o.ticket_sale))&&(!o.requires_ticket||!!d.tickets?.some(t=>t.id===o.requires_ticket))&&
    (!o.material_scope||['guest','batch'].includes(o.material_scope))&&(!o.interrupt||['pause','refund'].includes(o.interrupt))&&integer(o.quality??50,0,100)&&integer(o.ambience??50,0,100)&&(o.open===undefined||typeof o.open==='boolean')&&(o.virtual_queue===undefined||typeof o.virtual_queue==='boolean')&&(o.consume_ticket===undefined||typeof o.consume_ticket==='boolean'))||!unique(d.offers))return false;
  const ops=(c as unknown as {operations?:{roles?:{id:string}[];interiors?:{building:string;initial?:{id:string}[]}[];routes?:{id:string;stations:string[]}[];vehicles?:{route?:string;capacity:number}[]}}).operations;
  if(d.offers.some(o=>o.role&&!ops?.roles?.some(r=>r.id===o.role)||o.interior_object&&!ops?.interiors?.some(r=>r.building===o.site&&r.initial?.some(x=>x.id===o.interior_object))||o.ride&&(!ops?.routes?.some(r=>r.id===o.ride?.route&&r.stations.includes(o.ride.from)&&r.stations.includes(o.ride.to))||!ops?.vehicles?.some(v=>v.route===o.ride?.route&&v.capacity>=o.capacity))))return false;
  if(d.reservations!==undefined&&(!rows<ManagementReservation>(d.reservations,0,24,r=>id(r.id)&&d.offers.some(o=>o.id===r.offer)&&integer(r.start_tick,0,c.duration_ticks)&&integer(r.end_tick,r.start_tick,c.duration_ticks)&&integer(r.places,1,1000)&&integer(r.priority??1,0,100))||!unique(d.reservations)))return false;
  if(d.zones!==undefined&&(!rows<{id:string;cells:Cell[]}>(d.zones,0,24,z=>id(z.id)&&rows<Cell>(z.cells,1,400,p=>startPassable(c,p))&&new Set(z.cells.map(p=>cellKey(p.x,p.y))).size===z.cells.length)||!unique(d.zones)))return false;
  if(d.arrivals.some(a=>a.reservation&&!d.reservations?.some(r=>r.id===a.reservation)||a.site&&(!d.analytics||!c.operations?.sites?.some(s=>s.id===a.site))))return false;
  if(d.contracts!==undefined&&(!rows<ManagementContract>(d.contracts,0,24,r=>id(r.id)&&text(r.label)&&['income','cost'].includes(r.direction)&&integer(r.amount,1,100000)&&integer(r.due_tick,0,c.duration_ticks)&&integer(r.requires_served??0,0,100000))||!unique(d.contracts)))return false;
  if(d.analytics){const a=d.analytics;if(!object(a)||!integer(a.period_ticks,20,6000)||!integer(a.backlog_groups??1000,1,10000)||(a.active_cohort_groups!==undefined&&(!integer(a.active_cohort_groups,1,10000)||a.detail!=='statistical'))||!integer(a.reputation_weight??0,0,100)||a.detail&&!['individual','grouped','statistical'].includes(a.detail)||
    a.windows!==undefined&&!rows<NonNullable<ManagementAnalyticsConfig['windows']>[number]>(a.windows,0,24,w=>integer(w.start_tick,0,c.duration_ticks)&&integer(w.end_tick,w.start_tick,c.duration_ticks)&&integer(w.percent,0,300)&&(!w.arrival||d.arrivals.some(x=>x.id===w.arrival)))||
    a.campaigns!==undefined&&(!rows<NonNullable<ManagementAnalyticsConfig['campaigns']>[number]>(a.campaigns,0,12,w=>id(w.id)&&text(w.label)&&integer(w.cost,1,10000000)&&integer(w.duration_ticks,20,6000)&&integer(w.boost_percent,1,200)&&(!w.arrival||d.arrivals.some(x=>x.id===w.arrival)))||!unique(a.campaigns)))return false;}
  if(!isMarketConfig(c,d))return false;
  if(d.arrivals.some(a=>!d.offers.some(o=>pathTo(a.entry,o.entry,p=>startPassable(c,p),c.columns*c.rows))))return false;
  if((c.goal.kind as string)==='management'){const g=c.goal as {metric?:string;amount?:number;resource?:string;destination?:string};return !g.resource&&!g.destination&&['served','revenue','arrived','contracts','satisfaction'].includes(g.metric??'')&&integer(g.amount,1,g.metric==='satisfaction'?100:10000000);}
  return true;
}
export function initialManagement(c:C):ManagementState{
  const d=c.management!;
  return {...(d.analytics?.active_cohort_groups?{cohorts:[]}:{}),...(d.market?{market:initialMarket(d.market)}:{}),...(d.analytics?{analytics:initialAnalytics(d.arrivals.map(a=>a.id),d.offers.map(o=>o.id))}:{}),version:1,nextId:1,nextGroup:1,nextJob:1,arrivals:Object.fromEntries(d.arrivals.map(a=>[a.id,0])),visitors:[],jobs:[],
    offers:Object.fromEntries(d.offers.map(o=>[o.id,{open:o.open??true,price:o.price,served:0,lastWait:0,blocked:null}])),
    tickets:Object.fromEntries((d.tickets??[]).map(t=>[t.id,{sold:0,used:0}])),reservations:Object.fromEntries((d.reservations??[]).map(r=>[r.id,0])),
    contracts:Object.fromEntries((d.contracts??[]).map(r=>[r.id,'open'])),refunds:[],ledger:[],arrived:0,departed:0,denied:0,served:0,revenue:0,expenses:0,refunded:0,satisfaction:0,ledgerCount:0};
}
function clone(m:ManagementState):ManagementState{
  return {...m,...(m.cohorts?{cohorts:m.cohorts.map(r=>({...r}))}:{}),...(m.market?{market:cloneMarket(m.market)}:{}),...(m.analytics?{analytics:cloneAnalytics(m.analytics)}:{}),arrivals:{...m.arrivals},visitors:m.visitors.map(v=>({...v,...(v.decision?{decision:{...v.decision}}:{}),needs:[...v.needs],tickets:v.tickets.map(t=>({...t})),zones:[...v.zones]})),
    jobs:m.jobs.map(j=>({...j,visitors:[...j.visitors],materials:j.materials.map(r=>({...r}))})),offers:Object.fromEntries(Object.entries(m.offers).map(([k,o])=>[k,{...o}])),
    tickets:Object.fromEntries(Object.entries(m.tickets).map(([k,t])=>[k,{...t}])),reservations:{...m.reservations},contracts:{...m.contracts},refunds:[...m.refunds],ledger:[...m.ledger]};
}
function journal(m:ManagementState,row:ManagementEntry):void{m.ledgerCount++;m.ledger.push(row);if(m.ledger.length>120)m.ledger.shift();}
function profile(d:ManagementConfig,v:Visitor):VisitorProfile{return d.profiles.find(p=>p.id===v.profile)!;}
function ticketValid(d:ManagementConfig,v:Visitor,ticket:string,tick:number,consume=false):boolean{
  const def=d.tickets?.find(t=>t.id===ticket);
  return !!def&&v.tickets.some(t=>t.id===ticket&&t.expires>=tick&&(!consume||!t.used||def.reentry));
}
const active=(s:StrategyState,o:ManagementOffer)=>s.structures.some(b=>b.id===o.site&&b.side==='player'&&b.hp>0&&b.ready<=s.tick);
function queueSize(m:ManagementState,o:ManagementOffer):number{return m.visitors.filter(v=>v.target===o.id&&(v.phase==='queue'||v.phase==='walk')).reduce((n,v)=>n+v.size,0);}
function chooseCounter(m:ManagementState,o:ManagementOffer):number{
  const pressure=Array.from({length:o.servers},(_,counter)=>({counter,load:m.visitors.filter(v=>v.target===o.id&&v.counter===counter&&(v.phase==='queue'||v.phase==='walk')).reduce((n,v)=>n+v.size,0)+m.jobs.filter(j=>j.offer===o.id&&j.counter===counter).reduce((n,j)=>n+j.places,0)}));
  return pressure.sort((a,b)=>a.load-b.load||a.counter-b.counter)[0].counter;
}
export function queueForecast(c:C,s:S,offer:string,adapter:ManagementAdapter=defaultManagementAdapter):number|null{
  const d=c.management,m=s.management,o=d?.offers.find(o=>o.id===offer);if(!d||!m||!o||!m.offers[o.id].open||!active(s,o)||!adapter.utilityReady(s,o.site))return null;
  const jobs=m.jobs.filter(j=>j.offer===o.id),servers=o.role?Math.min(o.servers,adapter.availability(c as StrategyConfig,s,o.site,o.role)+jobs.length):o.servers;
  if(!servers||jobs.length>=servers&&jobs.every(j=>j.paused))return null;
  if(o.queue_mode==='separate'){
    const freeStaff=o.role?adapter.availability(c as StrategyConfig,s,o.site,o.role):o.servers;
    const running=jobs.filter(j=>!j.paused);
    const nextWorker=freeStaff>0?0:running.length?Math.min(...running.map(j=>j.remaining)):Infinity;
    const forecasts=Array.from({length:o.servers},(_,counter)=>{
      const job=jobs.find(j=>j.counter===counter),waiting=m.visitors.filter(v=>v.target===o.id&&v.counter===counter&&(v.phase==='queue'||v.phase==='walk')).reduce((n,v)=>n+v.size,0);
      return (job?.paused?Infinity:job?.remaining??nextWorker)+Math.floor(waiting/o.capacity)*serviceTicks(o);
    }).filter(Number.isFinite);
    return forecasts.length?Math.min(...forecasts):null;
  }
  const first=jobs.length>=servers?Math.min(...jobs.map(j=>j.remaining)):0;
  return first+Math.floor(queueSize(m,o)/(o.capacity*servers))*serviceTicks(o);
}
function reservationFor(d:ManagementConfig,v:Visitor,o:ManagementOffer,tick:number){return d.reservations?.find(r=>r.id===v.reservation&&r.offer===o.id&&tick>=r.start_tick&&tick<=r.end_tick);}
function eligible(c:C,s:S,d:ManagementConfig,m:ManagementState,v:Visitor,o:ManagementOffer):string|null{
  const p=profile(d,v);
  if(!m.offers[o.id].open||!active(s,o))return 'closed';
  if(v.size>o.capacity)return 'group_too_large';
  if(v.budget<priceOf(d,m,o)*v.size)return 'budget';
  if(o.permission&&!p.permissions?.includes(o.permission))return 'permission';
  if(o.zone&&!v.zones.includes(o.zone))return 'zone';
  if(o.requires_ticket&&!ticketValid(d,v,o.requires_ticket,s.tick,o.consume_ticket))return 'ticket';
  if(o.ticket_sale){
    const t=d.tickets?.find(t=>t.id===o.ticket_sale);
    if(!t||ticketValid(d,v,t.id,s.tick,true)||m.tickets[t.id].sold+v.size>t.quota)return 'ticket_quota';
  }
  if(p.avoid?.some(t=>o.tags?.includes(t)))return 'preference';
  if(!reservationFor(d,v,o,s.tick)&&queueSize(m,o)+v.size>o.max_queue)return 'queue_full';
  return null;
}
function choose(c:C,s:S,d:ManagementConfig,m:ManagementState,v:Visitor,path:(a:Cell,b:Cell)=>Cell[]|null,adapter:ManagementAdapter):{offer:ManagementOffer;reason:string;decision:VisitorDecision}|null{
  const p=profile(d,v);let best:{offer:ManagementOffer;score:number;reason:string;decision:VisitorDecision}|null=null;
  for(const o of d.offers){
    const reason=eligible(c,s,d,m,v,o);const stats=m.analytics?.offers[o.id];if(stats){stats.intent+=v.size;if(reason==='budget')stats.budget+=v.size;if(reason==='queue_full')stats.queue+=v.size;}
    if(reason||o.id===v.avoidOffer)continue;
    const route=path(v,o.entry);if(!route)continue;
    const wait=queueForecast(c,{...s,management:m},o.id,adapter);if(wait===null||wait>p.patience_ticks)continue;
    const need=(o.fulfill??[]).reduce((n,f)=>{const index=p.needs.findIndex(n=>n.id===f.need);return n+(index<0?0:Math.min(v.needs[index],f.amount)*p.needs[index].weight);},0);
    const preferred=(p.prefer??[]).filter(tag=>o.tags?.includes(tag)).length*50;
    const reservation=reservationFor(d,v,o,s.tick),bonus=(reservation?.priority??0)*1000;
    const ticketBonus=o.ticket_sale&&!ticketValid(d,v,o.ticket_sale,s.tick,true)?100:0;
    const decision:VisitorDecision={offer:o.id,score:0,needs:need,preference:preferred,reservation:bonus,ticket:ticketBonus,
      quality:(o.quality??50)*(p.quality_weight??1),ambience:(o.ambience??50)*(p.ambience_weight??0),
      price:priceOf(d,m,o)*(p.price_weight??1),distance:route.length*(p.distance_weight??1),wait:wait*(p.wait_weight??1)};
    const score=decision.needs+decision.preference+decision.reservation+decision.ticket+decision.quality+decision.ambience-decision.price-decision.distance-decision.wait;decision.score=score;
    if(!best||score>best.score||score===best.score&&o.id<best.offer.id)best={offer:o,score,decision,reason:reservation?'reservation':need>0?'needs':preferred?'preference':ticketBonus?'ticket':(p.ambience_weight??0)>0?'ambience':(p.quality_weight??1)>1?'quality':'reachable'};
  }
  return best;
}
function spawn(c:C,s:S,d:ManagementConfig,m:ManagementState):void{
  materializeCohorts(d,m,s.tick);
  const a=m.analytics,conf=d.analytics,period=a&&conf?analyticsPeriod(a,conf,s.tick):null;
  const canAdmit=(arrival:VisitorArrival)=>{const p=d.profiles.find(p=>p.id===arrival.profile)!;return m.visitors.length+(p.group_policy==='split_reunite'?arrival.size:1)<=(d.max_active??100);};
  const deny=(arrival:VisitorArrival,groups:number)=>{m.denied+=arrival.size*groups;if(period)period.denied+=arrival.size*groups;};
  const admit=(arrival:VisitorArrival)=>{
    const p=d.profiles.find(p=>p.id===arrival.profile)!;
    const split=p.group_policy==='split_reunite',members=split?arrival.size:1;
    const group=m.nextGroup++;
    const reservation=arrival.reservation&&d.reservations?.find(r=>r.id===arrival.reservation);
    const reserved=reservation&&m.reservations[reservation.id]+arrival.size<=reservation.places;
    if(reservation&&reserved)m.reservations[reservation.id]+=arrival.size;
    for(let i=0;i<members;i++){const size=split?1:arrival.size;
      m.visitors.push({id:m.nextId++,group,profile:p.id,size,x:arrival.entry.x,y:arrival.entry.y,budget:p.budget*size,needs:p.needs.map(n=>n.initial),
        phase:'seek',target:null,queuedAt:s.tick,nextMove:s.tick,nextDecision:s.tick,boundUntil:s.tick,visits:0,idleSince:s.tick,tickets:[],zones:[],reservation:reservation&&reserved?reservation.id:null,avoidOffer:null,reason:'arrival'});
    }
    m.arrived+=arrival.size;if(period)period.admitted+=arrival.size;
  };
  // Anonymous not-yet-admitted demand can wait in compact cohorts. No reservation or ticket is compressed.
  // FIFO stable, bounded runs; each cohort stores original schedule tick and group count.
  if(a&&conf?.detail==='statistical'){
    while(a.pending.length){const first=a.pending[0],arrival=d.arrivals.find(x=>x.id===first.arrival)!;
      if(s.tick-first.tick>d.profiles.find(p=>p.id===arrival.profile)!.patience_ticks){deny(arrival,first.groups);a.pending.shift();continue;}
      if(!canAdmit(arrival))break;admit(arrival);if(--first.groups===0)a.pending.shift();
    }
  }
  for(const arrival of d.arrivals){
    const done=m.arrivals[arrival.id],batch=arrival.batch_groups??1;
    if(done>=arrival.groups||s.tick<arrival.start_tick+Math.floor(done/batch)*arrival.every_ticks)continue;
    const scheduled=Math.min(batch,arrival.groups-done);m.arrivals[arrival.id]=done+scheduled;
    for(let i=0;i<scheduled;i++){
      const groups=a&&conf?demandGroups(a,conf,arrival.id,s.tick,arrival.size,!!arrival.reservation,c.operations?.sites?.find(site=>site.id===arrival.site)?.demand??100):1;
      for(let n=0;n<groups;n++){
        if(marketTakes(c,d,s,m,arrival))continue;
        const statistical=!!a&&conf?.detail==='statistical'&&!arrival.reservation;
        if(canAdmit(arrival)&&(!statistical||!a!.pending.length||!!arrival.reservation)&&(!m.cohorts?.length||!!arrival.reservation)){admit(arrival);continue;}
        if(!a?.pending.length&&admitCohort(d,m,arrival,s.tick)){if(period)period.admitted+=arrival.size;continue;}
        if(statistical&&a!.pending.reduce((sum,p)=>sum+p.groups,0)<(conf!.backlog_groups??1000)){
          const last=a!.pending[a!.pending.length-1];
          if(last?.arrival===arrival.id&&last.tick===s.tick){last.groups++;continue;}
          if(a!.pending.length<64){a!.pending.push({arrival:arrival.id,tick:s.tick,groups:1});continue;}
        }
        deny(arrival,1);
      }
    }
  }
}
function departure(m:ManagementState,v:Visitor):void{m.departed+=v.size;}
function releaseReservation(d:ManagementConfig,m:ManagementState,v:Visitor):void{
  const reservation=d.reservations?.find(r=>r.id===v.reservation);
  if(reservation)m.reservations[reservation.id]=Math.max(0,m.reservations[reservation.id]-v.size);
  v.reservation=null;
}
function leave(d:ManagementConfig,m:ManagementState,v:Visitor,reason:string):void{
  releaseReservation(d,m,v);v.phase=profile(d,v).group_policy==='split_reunite'?'reunion':'exit';v.target=null;delete v.counter;v.reason=reason;
}
function advanceVisitors(c:C,s:S,d:ManagementConfig,m:ManagementState,adapter:ManagementAdapter):void{
  const cache=new Map<string,Cell[]|null>(),zones=new Map<string,string[]>();
  for(const z of d.zones??[])for(const cell of z.cells){const key=cellKey(cell.x,cell.y);zones.set(key,[...(zones.get(key)??[]),z.id]);}
  const occupants=new Map<string,number>();
  const onPath=(v:Visitor)=>v.phase==='walk'||v.phase==='exit'||v.phase==='reunion';
  for(const v of m.visitors.filter(onPath)){const k=cellKey(v.x,v.y);occupants.set(k,(occupants.get(k)??0)+v.size);}
  const path=(v:Visitor,a:Cell,b:Cell)=>{
    const permissions=[...v.zones,...(profile(d,v).permissions??[])].sort();
    const key=permissions.join(',')+':'+cellKey(a.x,a.y)+'>'+cellKey(b.x,b.y);
    if(!cache.has(key))cache.set(key,pathTo(a,b,p=>passable(c,s,p)&&(zones.get(cellKey(p.x,p.y))??[]).every(z=>permissions.includes(z)),c.columns*c.rows));
    return cache.get(key)!;
  };
  const walk=(v:Visitor,target:Cell):boolean=>{
    if(v.x===target.x&&v.y===target.y)return true;
    const route=path(v,v,target);if(!route)return false;
    const step=route[0];if(!step)return true;
    const to=cellKey(step.x,step.y),from=cellKey(v.x,v.y);
    if(!(step.x===d.exit.x&&step.y===d.exit.y)&&(occupants.get(to)??0)+v.size>(d.path_capacity??100)){v.reason='crowd';return true;}
    occupants.set(from,Math.max(0,(occupants.get(from)??0)-v.size));occupants.set(to,(occupants.get(to)??0)+v.size);
    v.x=step.x;v.y=step.y;return true;
  };
  for(const v of m.visitors){
    const p=profile(d,v);
    if(s.tick%(d.decision_ticks??10)===0)v.needs=v.needs.map((n,i)=>Math.max(0,Math.min(p.needs[i].max,n+p.needs[i].rate)));
    if(v.phase==='serving')continue;
    if(v.reservation){const r=d.reservations?.find(r=>r.id===v.reservation);if(!r||s.tick>r.end_tick)releaseReservation(d,m,v);}
    if(v.phase==='exit'||v.phase==='reunion'){
      if(s.tick>=v.nextMove){walk(v,d.exit);v.nextMove=s.tick+p.move_ticks;}continue;
    }
    if(v.visits>=p.max_visits){leave(d,m,v,'done');continue;}
    if(v.phase==='queue'||v.phase==='walk'){
      const o=d.offers.find(o=>o.id===v.target);
      const timedOut=s.tick-v.queuedAt>p.patience_ticks&&s.tick>=v.boundUntil;
      if(!o||!m.offers[o.id].open||!active(s,o)||timedOut){
        v.avoidOffer=v.target;v.phase='seek';v.target=null;delete v.counter;v.nextDecision=s.tick;v.idleSince=s.tick;v.reason=timedOut?'wait':'closed';
      }else if(v.phase==='walk'&&s.tick>=v.nextMove){
        if(!walk(v,o.entry)){v.phase='seek';v.avoidOffer=o.id;v.target=null;delete v.counter;v.idleSince=s.tick;v.reason='blocked';}
        v.nextMove=s.tick+p.move_ticks;
        if(v.x===o.entry.x&&v.y===o.entry.y){v.phase='queue';if(!o.virtual_queue)v.queuedAt=s.tick;}
      }
    }
    if(v.phase==='seek'&&s.tick>=v.nextDecision){
      const choice=choose(c,s,d,m,v,(a,b)=>path(v,a,b),adapter);
      if(!choice){
        if(v.avoidOffer){v.avoidOffer=null;v.nextDecision=s.tick+(d.decision_ticks??10);v.reason='alternative';}
        else if(p.no_offer==='wait'&&s.tick-v.idleSince<p.patience_ticks){v.nextDecision=s.tick+(d.decision_ticks??10);v.reason='waiting';}
        else leave(d,m,v,'no_offer');
      }else{v.target=choice.offer.id;if(d.explain_choices)v.decision=choice.decision;if(choice.offer.queue_mode==='separate')v.counter=chooseCounter(m,choice.offer);v.phase='walk';v.queuedAt=s.tick;v.boundUntil=s.tick+p.min_bind_ticks;v.nextMove=s.tick;v.reason=choice.reason;}
    }
  }
  const reunion=new Set(m.visitors.filter(v=>v.phase==='reunion').map(v=>v.group));
  const finished=new Set([...reunion].filter(group=>m.visitors.filter(v=>v.group===group).every(v=>v.phase==='reunion'&&v.x===d.exit.x&&v.y===d.exit.y)));
  m.visitors=m.visitors.filter(v=>{if((v.phase==='exit'&&v.x===d.exit.x&&v.y===d.exit.y)||finished.has(v.group)){departure(m,v);return false;}return true;});
}
function siteCapacity(c:StrategyConfig,s:StrategyState,site:string,key:string):number{
  const building=s.structures.find(b=>b.id===site);return c.buildings.find(d=>d.id===building?.type)?.storage?.find(r=>r.resource_id===key)?.capacity??0;
}
function materialDebit(c:StrategyConfig,s:StrategyState,o:ManagementOffer,rows:Material[]):StrategyState|null{
  const site=s.logistics?.sites[o.site],balance=site?.stock??s.resources;
  const paid=debit(balance,rows,k=>known(c,k));if(!paid.ok)return null;
  if(site&&s.logistics)return {...s,logistics:{...s.logistics,sites:{...s.logistics.sites,[o.site]:{...site,stock:paid.resources}}}};
  return {...s,resources:paid.resources};
}
function materialRefund(c:StrategyConfig,s:StrategyState,refund:ManagementRefund):StrategyState|null{
  const site=s.logistics?.sites[refund.site],balance=site?.stock??s.resources;
  const next={...balance};
  for(const row of refund.materials){const limit=site?siteCapacity(c,s,refund.site,row.resource_id):c.resources.find(r=>r.id===row.resource_id)?.capacity??0;
    const amount=(next[row.resource_id]??0)+row.amount;
    const building=s.structures.find(b=>b.id===refund.site);
    if(amount>limit||site&&s.logistics&&building&&freeSpace(c,s.logistics,building,row.resource_id)<row.amount)return null;next[row.resource_id]=amount;}
  if(site&&s.logistics)return {...s,logistics:{...s.logistics,sites:{...s.logistics.sites,[refund.site]:{...site,stock:next}}}};
  return {...s,resources:next};
}
function moneyRoom(c:StrategyConfig,s:StrategyState,d:ManagementConfig,amount:number):boolean{
  const cap=c.resources.find(r=>r.id===d.currency)?.capacity??0;return (s.resources[d.currency]??0)+amount<=cap;
}
function jobOwner(j:Pick<ServiceJob,'id'>):string{return 'service-'+j.id;}
function releaseJob(c:StrategyConfig,s:StrategyState,job:ServiceJob,adapter:ManagementAdapter):StrategyState{
  const next=adapter.release(s,jobOwner(job)),seated=adapter.seatRelease?.(c,next,jobOwner(job))??next;return adapter.rideRelease?.(seated,jobOwner(job))??seated;
}
function removeMaterials(rows:Material[],consumed:Material[]):Material[]{
  const used=aggregate(consumed)??new Map<string,number>();
  return rows.map(r=>({...r,amount:r.amount-(used.get(r.resource_id)??0)})).filter(r=>r.amount>0);
}
function cancelJob(c:C,s:S,d:ManagementConfig,m:ManagementState,job:ServiceJob,adapter:ManagementAdapter):StrategyState{
  const offer=d.offers.find(o=>o.id===job.offer)!;
  let next=releaseJob(c,s,job,adapter);
  for(const v of m.visitors.filter(v=>job.visitors.includes(v.id))){
    v.budget+=priceOf(d,m,offer)*v.size;if(offer.ride&&adapter.rideStatus?.(s,jobOwner(job))==='arrived'){v.x=offer.ride.exit.x;v.y=offer.ride.exit.y;}releaseReservation(d,m,v);v.phase='seek';v.target=null;delete v.counter;v.avoidOffer=offer.id;v.reason='refund';v.nextDecision=s.tick+1;v.idleSince=s.tick;
  }
  // Prices cannot change while the offer has active jobs, so held payment is exact.
  m.refunded+=job.paid;journal(m,{ref:'refund-'+job.id,tick:s.tick,kind:'refund',amount:job.paid,site:offer.site});
  if(job.materials.length){const refund={site:offer.site,materials:job.materials};const restored=materialRefund(c,next,refund);if(restored)next=restored;else m.refunds.push(refund);}
  m.jobs=m.jobs.filter(j=>j.id!==job.id);return next;
}
function completeJob(c:C,s:S,d:ManagementConfig,m:ManagementState,job:ServiceJob,adapter:ManagementAdapter):StrategyState|null{
  const offer=d.offers.find(o=>o.id===job.offer)!;
  if(!moneyRoom(c,s,d,job.paid))return null;
  let next:StrategyState={...s,resources:{...s.resources,[d.currency]:(s.resources[d.currency]??0)+job.paid}};
  const ticket=d.tickets?.find(t=>t.id===offer.ticket_sale);
  for(const v of m.visitors.filter(v=>job.visitors.includes(v.id))){
    const p=profile(d,v);
    for(const f of offer.fulfill??[]){const i=p.needs.findIndex(n=>n.id===f.need);if(i>=0)v.needs[i]=Math.max(0,v.needs[i]-f.amount);}
    if(ticket){v.tickets=v.tickets.filter(t=>t.id!==ticket.id);v.tickets.push({id:ticket.id,expires:s.tick+ticket.valid_ticks,used:false,...(d.ticket_identity?{ref:'ticket-'+job.id+'-'+v.id}:{})});m.tickets[ticket.id].sold+=v.size;}
    if(offer.requires_ticket&&offer.consume_ticket){
      const owned=v.tickets.find(t=>t.id===offer.requires_ticket);
      if(owned&&!owned.used){owned.used=true;m.tickets[owned.id].used+=v.size;}
      const def=d.tickets?.find(t=>t.id===offer.requires_ticket);
      if(def?.zone&&!v.zones.includes(def.zone))v.zones.push(def.zone);
    }
    if(reservationFor(d,v,offer,s.tick))releaseReservation(d,m,v);
    if(offer.ride){v.x=offer.ride.exit.x;v.y=offer.ride.exit.y;}
    v.phase='seek';v.target=null;delete v.counter;v.avoidOffer=null;v.visits++;v.nextDecision=s.tick+1;v.idleSince=s.tick;v.reason='served';
    m.served+=v.size;m.satisfaction+=(offer.quality??50)*v.size;
  }
  accrueFranchise(d,m,offer.id,job.paid);
  m.revenue+=job.paid;m.offers[offer.id].served+=job.places;
  if(m.analytics&&d.analytics){const a=m.analytics;a.offers[offer.id].served+=job.places;a.offers[offer.id].revenue+=job.paid;a.reputation=Math.floor(m.satisfaction/Math.max(1,m.served));}
  journal(m,{ref:'service-'+job.id,tick:s.tick,kind:'income',amount:job.paid,site:offer.site});
  next=releaseJob(c,next,job,adapter);m.jobs=m.jobs.filter(j=>j.id!==job.id);return next;
}
function advanceJobs(c:C,s:S,d:ManagementConfig,m:ManagementState,adapter:ManagementAdapter):StrategyState{
  let next:StrategyState=s;
  for(const job of [...m.jobs]){
    const offer=d.offers.find(o=>o.id===job.offer)!;
    const ride=offer.ride?adapter.rideStatus?.(next,jobOwner(job)):null;
    if(ride==='onboard'){job.paused=false;continue;} // passengers remain attached until destination
    if(offer.ride&&(ride==='cancelled'||ride===null)){next=cancelJob(c,next,d,m,job,adapter);continue;}
    const stationReady=active(next,offer)&&adapter.utilityReady(next,offer.site)&&m.offers[offer.id].open;
    const handoff=stationReady&&offer.role?adapter.handover?.(c,next,offer.site,offer.role,jobOwner(job)):undefined;
    if(handoff)next=handoff.state;
    const available=stationReady&&(!offer.role||(handoff?.ready??adapter.staffReady?.(c,next,jobOwner(job),1))!==false);
    if(!available){if(offer.interrupt==='refund'||!active(next,offer))next=cancelJob(c,next,d,m,job,adapter);else job.paused=true;continue;}
    if(ride==='waiting'){job.paused=false;continue;}
    job.paused=false;
    if(job.remaining>0)job.remaining--;
    if(job.remaining>0)continue;
    if(offer.process&&job.step<offer.process.length){
      job.materials=removeMaterials(job.materials,(offer.process[job.step].materials??[]).map(r=>({...r,amount:r.amount*(offer.material_scope==='batch'?1:job.places)})));
      job.step++;
      if(job.step<offer.process.length){job.remaining=stepTicks(offer,job.step);continue;}
    }
    const completed=completeJob(c,next,d,m,job,adapter);
    if(completed)next=completed;else job.paused=true;
  }
  const remainder:ManagementRefund[]=[];
  for(const refund of m.refunds){const restored=materialRefund(c,next,refund);if(restored)next=restored;else remainder.push(refund);}
  m.refunds=remainder;
  return next;
}
function priority(d:ManagementConfig,v:Visitor,o:ManagementOffer,tick:number):number{return (reservationFor(d,v,o,tick)?.priority??(reservationFor(d,v,o,tick)?1:0))*101+(profile(d,v).priority??0);}
function startJobs(c:C,s:S,d:ManagementConfig,m:ManagementState,adapter:ManagementAdapter):StrategyState{
  let next:StrategyState=s;
  for(const offer of d.offers){
    const live=m.offers[offer.id];live.blocked=null;
    if(!live.open||!active(next,offer)){live.blocked='closed';continue;}
    if(!adapter.utilityReady(next,offer.site)){live.blocked='utility';continue;}
    const separate=offer.queue_mode==='separate';
    const counters=separate?Array.from({length:offer.servers},(_,i)=>i).filter(i=>!m.jobs.some(j=>j.offer===offer.id&&j.counter===i)):Array.from({length:Math.max(0,offer.servers-m.jobs.filter(j=>j.offer===offer.id).length)},(_,i)=>i);
    for(const counter of counters){
      if(offer.role&&adapter.availability(c,next,offer.site,offer.role)<1){live.blocked='staff';break;}
      const queue=m.visitors.filter(v=>v.phase==='queue'&&v.target===offer.id&&(!separate||v.counter===counter)).sort((a,b)=>priority(d,b,offer,s.tick)-priority(d,a,offer,s.tick)||a.queuedAt-b.queuedAt||a.id-b.id);
      if(!queue.length){if(separate)continue;break;}
      const chosen:Visitor[]=[];let places=0,held=0;
      const ticket=d.tickets?.find(t=>t.id===offer.ticket_sale);
      const ticketHeld=ticket?m.jobs.filter(j=>d.offers.find(o=>o.id===j.offer)?.ticket_sale===ticket.id).reduce((n,j)=>n+j.places,0):0;
      for(const v of queue){
        // Already queued visitors are not re-rejected because their own place is counted in queueSize.
        const check=eligible(c,next,d,m,v,offer);if(check&&check!=='queue_full'){v.phase='seek';v.target=null;delete v.counter;v.avoidOffer=offer.id;v.reason=check;continue;}
        if(places+v.size>offer.capacity)break; // FIFO group cannot be split silently.
        if(ticket&&m.tickets[ticket.id].sold+ticketHeld+places+v.size>ticket.quota)break;
        chosen.push(v);places+=v.size;held+=priceOf(d,m,offer)*v.size;
      }
      if(!places||places<(offer.min_batch??1)&&s.tick-queue[0].queuedAt<(offer.departure_ticks??1)){if(separate)continue;break;}
      const reserved=materials(offer,places),paid=materialDebit(c,next,offer,reserved);
      if(!paid){live.blocked='materials';break;}
      const job:ServiceJob={id:m.nextJob,offer:offer.id,...(separate?{counter}:{}),visitors:chosen.map(v=>v.id),places,remaining:stepTicks(offer,0),step:0,paid:held,materials:reserved,paused:false};
      let staffed=offer.role?adapter.reserve(c,paid,offer.site,offer.role,1,jobOwner(job)):paid;
      if(!staffed){live.blocked='staff';break;}
      if(offer.interior_object){staffed=adapter.seatReserve?.(c,staffed,offer.site,offer.interior_object,jobOwner(job),places)??null;if(!staffed){live.blocked='seats';break;}}
      if(offer.ride){const passengers=chosen.flatMap(v=>Array.from({length:v.size},(_,i)=>'visitor-'+v.id+'-'+i));staffed=adapter.rideReserve?.(c,staffed,offer.ride.route,offer.ride.from,offer.ride.to,passengers,jobOwner(job))??null;if(!staffed){live.blocked='transport';break;}}
      // Commit all reservations and money (guest escrow) together.
      next=staffed;m.nextJob++;m.jobs.push(job);
      live.lastWait=Math.max(...chosen.map(v=>s.tick-v.queuedAt));
      for(const v of chosen){v.budget-=priceOf(d,m,offer)*v.size;v.phase='serving';v.reason='service';}
      journal(m,{ref:'reserve-'+job.id,tick:s.tick,kind:'obligation',amount:job.paid,site:offer.site});
    }
  }
  return next;
}
function contract(c:C,s:StrategyState,d:ManagementConfig,m:ManagementState,key:string):StrategyState|null{
  const row=d.contracts?.find(r=>r.id===key);if(!row||m.contracts[key]==='done'||s.tick<row.due_tick||m.served<(row.requires_served??0))return null;
  if(row.direction==='income'){
    if(!moneyRoom(c,s,d,row.amount)){m.contracts[key]='blocked';return null;}
    m.revenue+=row.amount;
  }else if((s.resources[d.currency]??0)<row.amount){m.contracts[key]='blocked';return null;}else m.expenses+=row.amount;
  m.contracts[key]='done';journal(m,{ref:'contract-'+key,tick:s.tick,kind:row.direction==='income'?'income':'expense',amount:row.amount,site:key});
  return {...s,resources:{...s.resources,[d.currency]:(s.resources[d.currency]??0)+(row.direction==='income'?row.amount:-row.amount)}};
}
function setOffer(m:ManagementState,o:ManagementOffer,open:boolean,price:number):boolean{
  if(m.jobs.some(j=>j.offer===o.id)&&price!==m.offers[o.id].price)return false;
  m.offers[o.id]={...m.offers[o.id],open,price:o.ticket_sale?o.price:price};return true;
}
function advanceMarket(s:S,d:ManagementConfig,m:ManagementState):StrategyState{
  const state=m.market,conf=d.market;if(!state||!conf)return s;
  let cash=s.resources[d.currency]??0;
  const period=Math.floor(s.tick/conf.period_ticks);
  if(period!==state.period){state.period=period;for(const x of Object.values(state.competitors))x.periodServed=0;}
  for(const agreement of conf.franchises??[]){
    const f=state.franchises[agreement.id];if(period>f.period){f.due+=(period-f.period)*agreement.period_fee;f.period=period;}
    const paid=Math.min(cash,f.due);if(paid){f.due-=paid;f.paid+=paid;cash-=paid;m.expenses+=paid;journal(m,{ref:'franchise-'+agreement.id+'-'+s.tick,tick:s.tick,kind:'expense',amount:paid,site:agreement.id});}
  }
  for(const manager of conf.managers??[]){
    const r=state.managers[manager.id];if(s.tick<r.next)continue;r.next=s.tick+manager.every_ticks;
    const o=d.offers.find(o=>o.id===manager.offer)!;const current=m.offers[o.id];
    if(!current.open||!active(s,o)||r.spent+manager.adjust_cost>manager.budget||cash<manager.adjust_cost)continue;
    const waiting=queueSize(m,o),price=Math.max(manager.min_price,Math.min(manager.max_price,current.price+(waiting>manager.target_queue?manager.step:waiting<manager.target_queue?-manager.step:0)));
    if(price===current.price||!setOffer(m,o,true,price))continue;
    r.spent+=manager.adjust_cost;r.changes++;cash-=manager.adjust_cost;m.expenses+=manager.adjust_cost;journal(m,{ref:'manager-'+manager.id+'-'+s.tick,tick:s.tick,kind:'expense',amount:manager.adjust_cost,site:o.site});
  }
  return cash===(s.resources[d.currency]??0)?s:{...s,resources:{...s.resources,[d.currency]:cash}};
}
export function advanceManagement(c:C,s:S,adapter:ManagementAdapter=defaultManagementAdapter):S{
  const d=c.management;if(!d||!s.management)return s;
  const m=clone(s.management);
  const period=m.analytics&&d.analytics?analyticsPeriod(m.analytics,d.analytics,s.tick):null;
  const before={served:m.served,revenue:m.revenue,expense:m.expenses,refund:m.refunded};
  let next:StrategyState=advanceJobs(c,s,d,m,adapter);
  spawn(c,s,d,m);advanceVisitors(c,{...next,management:m},d,m,adapter);
  next=startJobs(c,{...next,management:m},d,m,adapter);
  for(const row of d.contracts??[]){const result=contract(c,next,d,m,row.id);if(result)next=result;}
  next=advanceMarket(next,d,m);
  if(period){period.served+=m.served-before.served;period.revenue+=m.revenue-before.revenue;period.expense+=m.expenses-before.expense;period.refund+=m.refunded-before.refund;}
  return {...next,management:m};
}
export function managementCommand(c:C,s:S,cmd:ManagementCommand,adapter:ManagementAdapter=defaultManagementAdapter):{ok:true;state:S}|{ok:false;reason:string}{
  if(!c.management||!s.management||s.phase!=='active')return {ok:false,reason:'unavailable'};
  const d=c.management,m=clone(s.management);
  if(cmd.kind==='management_campaign'){
    const a=m.analytics,conf=d.analytics,campaign=conf?.campaigns?.find(c=>c.id===cmd.campaign);
    if(!a||!conf||!campaign||(a.active[campaign.id]??0)>s.tick||(s.resources[d.currency]??0)<campaign.cost)return {ok:false,reason:'unavailable'};
    a.active[campaign.id]=s.tick+campaign.duration_ticks;m.expenses+=campaign.cost;analyticsPeriod(a,conf,s.tick).expense+=campaign.cost;
    journal(m,{ref:'campaign-'+campaign.id+'-'+cmd.seq,tick:s.tick,kind:'expense',amount:campaign.cost,site:campaign.id});
    return {ok:true,state:{...s,resources:{...s.resources,[d.currency]:(s.resources[d.currency]??0)-campaign.cost},management:m}};
  }
  if(cmd.kind==='management_offer'){
    const o=d.offers.find(o=>o.id===cmd.offer);if(!o||typeof cmd.open!=='boolean'||!integer(cmd.price,0,100000))return {ok:false,reason:'unknown'};
    if(!setOffer(m,o,cmd.open,cmd.price))return {ok:false,reason:'service_active'};return {ok:true,state:{...s,management:m}};
  }
  if(cmd.kind==='management_cancel'){
    const job=m.jobs.find(j=>j.id===cmd.job);if(!job)return {ok:false,reason:'unknown'};
    if(adapter.rideStatus?.(s,jobOwner(job))==='onboard')return {ok:false,reason:'ride_in_progress'};
    const next=cancelJob(c,s,d,m,job,adapter);if(m.analytics&&d.analytics)analyticsPeriod(m.analytics,d.analytics,s.tick).refund+=job.paid;
    return {ok:true,state:{...next,management:m}};
  }
  const paid=contract(c,s,d,m,cmd.contract);
  if(paid&&m.analytics&&d.analytics){const p=analyticsPeriod(m.analytics,d.analytics,s.tick);p.revenue+=m.revenue-s.management.revenue;p.expense+=m.expenses-s.management.expenses;}
  return paid?{ok:true,state:{...paid,management:m}}:{ok:false,reason:'unavailable'};
}
export function managementMetric(s:S,metric:ManagementMetric):number{
  const m=s.management;if(!m)return 0;
  return metric==='contracts'?Object.values(m.contracts).filter(v=>v==='done').length:metric==='satisfaction'?(m.served?Math.floor(m.satisfaction/m.served):0):m[metric];
}
export function managementGoal(c:C,s:S):boolean {
  const g=c.goal as {kind:string;metric?:ManagementMetric;amount?:number};return g.kind==='management'&&managementMetric(s,g.metric??'served')>=(g.amount??Infinity);
}
export function managementWaits(c:C,s:S,adapter:ManagementAdapter=defaultManagementAdapter){return (c.management?.offers??[]).map(o=>({offer:o.id,waiting:s.management?queueSize(s.management,o):0,forecast:queueForecast(c,s,o.id,adapter)}));}

/** Strict bounded shape before the release-specific deterministic replay comparison. */
function readDecision(v:unknown):v is VisitorDecision{
  if(!object(v)||Object.keys(v).length!==11||!id(v['offer'])||!integer(v['score'],-1000000000,1000000000))return false;
  const keys=['needs','preference','reservation','ticket','quality','ambience','price','distance','wait'];
  if(!keys.every(k=>integer(v[k],0,1000000000)))return false;
  return v['score']===keys.slice(0,6).reduce((n,k)=>n+Number(v[k]),0)-keys.slice(6).reduce((n,k)=>n+Number(v[k]),0);
}
export function readManagement(value:unknown,c?:C):value is ManagementState{
  if(!object(value)||value['version']!==1)return false;
  const m=value as unknown as ManagementState;
  if(m.market?!readMarket(m.market,c?.management?.market)||!!c&&!c.management?.market:!!c?.management?.market)return false;
  if(m.analytics?!readAnalytics(m.analytics,c?.management?.arrivals.map(a=>a.id),c?.management?.offers.map(o=>o.id),c?.management?.analytics?.campaigns?.map(c=>c.id)):!!c?.management?.analytics)return false;
  const nat=(n:unknown,max=1000000000)=>integer(n,0,max);
  if(![m.nextId,m.nextGroup,m.nextJob].every(n=>integer(n,1,10000000))||
    ![m.arrived,m.departed,m.denied,m.served,m.revenue,m.expenses,m.refunded,m.satisfaction,m.ledgerCount].every(n=>nat(n))||m.departed>m.arrived)return false;
  const map=(v:unknown,max:number,check:(x:unknown)=>boolean)=>object(v)&&Object.keys(v).length<=max&&Object.entries(v).every(([key,row])=>id(key)&&check(row));
  if(!map(m.arrivals,24,n=>nat(n,10000))||!map(m.reservations,24,n=>nat(n,1000))||
    !map(m.offers,24,o=>object(o)&&typeof o['open']==='boolean'&&nat(o['price'],100000)&&nat(o['served'])&&nat(o['lastWait'],6000)&&(o['blocked']===null||typeof o['blocked']==='string'))||
    !map(m.tickets,24,t=>object(t)&&nat(t['sold'],10000)&&nat(t['used'],10000)&&(t['sold'] as number)>=(t['used'] as number))||
    !map(m.contracts,24,t=>t==='open'||t==='done'||t==='blocked'))return false;
  if(!rows<Visitor>(m.visitors,0,160,v=>integer(v.id,1,10000000)&&integer(v.group,1,10000000)&&id(v.profile)&&integer(v.size,1,20)&&integer(v.x,0,19)&&integer(v.y,0,19)&&nat(v.budget,20000000)&&Array.isArray(v.needs)&&v.needs.length<=6&&v.needs.every(n=>nat(n,1000))&&
      ['seek','walk','queue','serving','exit','reunion'].includes(v.phase)&&(v.target===null||id(v.target))&&[v.queuedAt,v.nextMove,v.nextDecision,v.boundUntil,v.idleSince].every(n=>nat(n,12000))&&integer(v.visits,0,30)&&
      rows<VisitorTicket>(v.tickets,0,24,t=>id(t.id)&&nat(t.expires,12000)&&typeof t.used==='boolean'&&(t.ref===undefined||/^ticket-[1-9]\d{0,7}-[1-9]\d{0,7}$/.test(t.ref)))&&unique(v.tickets)&&Array.isArray(v.zones)&&strings(v.zones,24)&&(v.reservation===null||id(v.reservation))&&(v.avoidOffer===null||id(v.avoidOffer))&&(v.counter===undefined||integer(v.counter,0,11))&&(v.decision===undefined||readDecision(v.decision))&&text(v.reason))||
      new Set(m.visitors.map(v=>v.id)).size!==m.visitors.length||!validCohorts(m,c?.management)||m.arrived-m.departed!==m.visitors.reduce((n,v)=>n+v.size,0)+cohortGuests(m))return false;
  if(!rows<ServiceJob>(m.jobs,0,160,j=>integer(j.id,1,10000000)&&id(j.offer)&&Array.isArray(j.visitors)&&j.visitors.length>0&&j.visitors.length<=100&&j.visitors.every(v=>integer(v,1,10000000))&&new Set(j.visitors).size===j.visitors.length&&integer(j.places,1,100)&&
      nat(j.remaining,6000)&&nat(j.step,12)&&nat(j.paid,10000000)&&rows<Material>(j.materials,0,6,r=>id(r.resource_id)&&integer(r.amount,1,10000000))&&typeof j.paused==='boolean'&&(j.counter===undefined||integer(j.counter,0,11)))||
      new Set(m.jobs.map(j=>j.id)).size!==m.jobs.length)return false;
  const booked=m.jobs.flatMap(j=>j.visitors);
  const ticketRefs=m.visitors.flatMap(v=>v.tickets.flatMap(t=>t.ref?[t.ref]:[]));
  const counters=m.jobs.filter(j=>j.counter!==undefined).map(j=>j.offer+':'+j.counter);
  if(new Set(counters).size!==counters.length||new Set(ticketRefs).size!==ticketRefs.length)return false;
  if(new Set(booked).size!==booked.length||m.jobs.some(j=>j.visitors.some(key=>!m.visitors.some(v=>v.id===key&&v.phase==='serving'&&v.target===j.offer))||j.places!==m.visitors.filter(v=>j.visitors.includes(v.id)).reduce((n,v)=>n+v.size,0))||
     m.visitors.some(v=>v.phase==='serving'&&!booked.includes(v.id)))return false;
  if(!rows<ManagementEntry>(m.ledger,0,120,r=>typeof r.ref==='string'&&r.ref.length<=100&&nat(r.tick,6000)&&['income','expense','refund','obligation','release'].includes(r.kind)&&nat(r.amount,10000000)&&id(r.site))||
    !rows<ManagementRefund>(m.refunds,0,160,r=>id(r.site)&&rows<Material>(r.materials,1,6,p=>id(p.resource_id)&&integer(p.amount,1,10000000)))||m.ledgerCount<m.ledger.length)return false;
  if(c&&m.analytics){const d=c.management!;const pending=m.analytics.pending.reduce((n,p)=>n+p.groups*(d.arrivals.find(a=>a.id===p.arrival)?.size??0),0);
    if(m.analytics.demand!==m.arrived+m.denied+pending+(m.market?.external??0)||m.analytics.pending.some(p=>d.arrivals.find(a=>a.id===p.arrival)?.reservation)||m.analytics.pending.reduce((n,p)=>n+p.groups,0)>(d.analytics?.backlog_groups??1000))return false;}
  if(c){const d=c.management;if(!d||m.visitors.length>(d.max_active??100)||
    m.visitors.some(v=>!d.profiles.some(p=>p.id===v.profile&&p.needs.length===v.needs.length&&p.needs.every((n,i)=>v.needs[i]<=n.max))||
      v.decision&&(!d.explain_choices||!d.offers.some(o=>o.id===v.decision?.offer))||v.target&&!d.offers.some(o=>o.id===v.target&&(o.queue_mode!=='separate'||v.counter!==undefined&&v.counter<o.servers))||v.tickets.some(t=>!d.tickets?.some(x=>x.id===t.id)||d.ticket_identity&&!t.ref))||
    m.jobs.some(j=>!d.offers.some(o=>o.id===j.offer&&j.places<=o.capacity&&j.step<=(o.process?.length??0)&&(o.queue_mode!=='separate'||j.counter!==undefined&&j.counter<o.servers)))||
    Object.keys(m.offers).length!==d.offers.length||d.offers.some(o=>!m.offers[o.id]))return false;}
  return true;
}
export function readManagementCommand(value:unknown):value is ManagementCommand{
  if(!object(value)||!integer(value['seq'],1,100000))return false;
  return value['kind']==='management_offer'?id(value['offer'])&&typeof value['open']==='boolean'&&integer(value['price'],0,100000):
    value['kind']==='management_campaign'?id(value['campaign']):
    value['kind']==='management_cancel'?integer(value['job'],1,10000000):
    value['kind']==='management_contract'&&id(value['contract']);
}
