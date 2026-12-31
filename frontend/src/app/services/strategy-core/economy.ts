import {automaticLogistics,automaticTransportNeeded} from './logistics';
import { populationPool } from './housing';
import {outageAt} from './scenario-hazards';
import {isLarge} from './large-battlefield';
import {allocateShortage} from './economic-primitives';
import type {Material} from '../../models/economy.types';
import type {DataObject} from '../../models/dynamic-data.types';
import {aggregate} from '../material.rules';
import {debit,type Balances} from './ledger';
import type {StrategyConfig,StrategyState,Structure} from './simulation';
import type {Household,Housing,TradeOffer} from './civic';
export const JOB_ROLES=['construction','recipe','production','training','research','transport','service'] as const;
export type JobRole=typeof JOB_ROLES[number];
export interface JobDefinition {building:string;slots:number;minimum:number;initial:number;roles:JobRole[]}
export interface NeedTier {label:string;capacity:number;needs:Material[];tax:number;services?:string[]}
export interface HousingTiers {building:string;promotion_cycles:number;demotion_cycles:number;levels:NeedTier[]}
export interface ServiceDefinition {id:string;building:string;radius:number}
export interface Maintenance {building:string;interval_ticks:number;costs:Material[]}
export interface SupplierDefinition {id:string;label:string;cash:number;cash_capacity:number;stock:{resource_id:string;amount:number;capacity:number}[]}
export interface OfferPricing {offer:string;supplier:string;min_price:number;max_price:number}
export interface EconomyConfig {jobs?:JobDefinition[];tiers?:HousingTiers[];services?:ServiceDefinition[];maintenance?:Maintenance[];suppliers?:SupplierDefinition[];prices?:OfferPricing[]}
export interface JobState extends DataObject {workers:number}
export interface TierState extends DataObject {level:number;good:number;bad:number}
export interface MaintenanceState extends DataObject {next:number;paid:boolean}
export interface SupplierState extends DataObject {cash:number;stock:Balances}
export interface EconomyState extends DataObject {jobs:Record<string,JobState>;tiers:Record<string,TierState>;maintenance:Record<string,MaintenanceState>;suppliers:Record<string,SupplierState>}
export interface WorkforceCommand extends DataObject {kind:'workforce';seq:number;site:string;workers:number}
const int=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(v)&&!['constructor','prototype'].includes(v);
const list=<T>(v:unknown,min:number,max:number,check:(x:T)=>boolean):v is T[]=>Array.isArray(v)&&v.length>=min&&v.length<=max&&v.every(x=>obj(x)&&check(x as T));
const unique=(v:readonly string[])=>new Set(v).size===v.length;
const known=(c:StrategyConfig,key:string)=>c.resources.some(r=>r.id===key);
const def=(c:StrategyConfig,type:string)=>c.buildings.find(b=>b.id===type);
const own=(s:StrategyState,b:Structure)=>b.side==='player'&&b.hp>0&&s.structures.some(x=>x.id===b.id);
const materials=(c:StrategyConfig,v:unknown,min=0)=>list<Material>(v,min,6,m=>known(c,m.resource_id)&&int(m.amount,1,100000))&&aggregate(v)!==null;
export function isEconomyConfig(c:StrategyConfig):boolean{
  if(c.economy===undefined)return true;if(!obj(c.economy as unknown)||!c.civic||!c.logistics)return false;const e=c.economy;
  if(e.jobs!==undefined&&(!list<JobDefinition>(e.jobs,1,12,j=>!!def(c,j.building)&&int(j.slots,1,100)&&int(j.minimum,1,j.slots)&&int(j.initial,0,j.slots)&&Array.isArray(j.roles)&&j.roles.length>0&&j.roles.length<=JOB_ROLES.length&&unique(j.roles)&&j.roles.every(r=>JOB_ROLES.includes(r)))||!unique(e.jobs.map(j=>j.building))))return false;
  if(e.services!==undefined&&(!list<ServiceDefinition>(e.services,1,12,v=>id(v.id)&&!!def(c,v.building)&&int(v.radius,1,20))||!unique(e.services.map(v=>v.id))))return false;
  if(e.tiers!==undefined&&(!list<HousingTiers>(e.tiers,1,12,t=>{
    const home=c.civic!.housing.find(h=>h.building===t.building),b=def(c,t.building);return !!home&&!!b&&int(t.promotion_cycles,1,20)&&int(t.demotion_cycles,1,20)&&list<NeedTier>(t.levels,1,5,l=>typeof l.label==='string'&&l.label.trim().length>0&&l.label.length<=80&&int(l.capacity,1,home.capacity)&&int(l.tax,0,10000)&&materials(c,l.needs,1)&&[...aggregate(l.needs)!].every(([key,n])=>n*l.capacity<=(b.storage?.find(q=>q.resource_id===key)?.capacity??0))&&(l.services===undefined||Array.isArray(l.services)&&l.services.length<=12&&unique(l.services)&&l.services.every(k=>e.services?.some(v=>v.id===k))))&&t.levels[0].capacity>=home.initial;
  })||!unique(e.tiers.map(t=>t.building))))return false;
  if(e.maintenance!==undefined&&(!list<Maintenance>(e.maintenance,1,12,m=>!!def(c,m.building)&&int(m.interval_ticks,1,1200)&&materials(c,m.costs,1))||!unique(e.maintenance.map(m=>m.building))))return false;
  if(e.suppliers!==undefined&&(!list<SupplierDefinition>(e.suppliers,1,12,v=>id(v.id)&&typeof v.label==='string'&&v.label.trim().length>0&&v.label.length<=80&&int(v.cash_capacity,1,100000)&&int(v.cash,0,v.cash_capacity)&&list<SupplierDefinition['stock'][number]>(v.stock,1,6,r=>known(c,r.resource_id)&&r.resource_id!==c.civic!.currency&&int(r.capacity,1,100000)&&int(r.amount,0,r.capacity))&&unique(v.stock.map(r=>r.resource_id)))||!unique(e.suppliers.map(v=>v.id))))return false;
  if(e.prices!==undefined&&(!list<OfferPricing>(e.prices,1,12,p=>{const o=c.civic!.offers.find(o=>o.id===p.offer),supplier=e.suppliers?.find(v=>v.id===p.supplier);return !!o&&!!supplier?.stock.find(r=>r.resource_id===o.resource_id&&r.capacity>=o.amount)&&int(p.min_price,1,o.price)&&int(p.max_price,o.price,c.resources.find(r=>r.id===c.civic!.currency)!.capacity);})||!unique(e.prices.map(p=>p.offer))))return false;
  return true;
}
export function jobFor(c:StrategyConfig,b:Structure):JobDefinition|undefined{return b.side==='player'||c.opponent?.local||c.factions?.parties.some(p=>p.side===b.side&&p.profile?.local)?c.economy?.jobs?.find(j=>j.building===b.type):undefined;}
export function workforce(s:StrategyState):{total:number;assigned:number;free:number}{const {total,assigned,free}=populationPool(Object.values(s.civic?.homes??{}).map(h=>h.residents),Object.values(s.economy?.jobs??{}).map(j=>j.workers));return {total,assigned,free};}
export function initialEconomy(c:StrategyConfig,s:StrategyState):EconomyState{
  let free=workforce(s).total;const jobs:Record<string,JobState>={},tiers:Record<string,TierState>={},maintenance:Record<string,MaintenanceState>={};
  for(const b of s.structures){const j=b.side==='player'?jobFor(c,b):undefined;if(j){const workers=Math.min(free,j.initial);jobs[b.id]={workers};free-=workers;}if(b.side==='player'&&c.economy?.tiers?.some(t=>t.building===b.type))tiers[b.id]={level:0,good:0,bad:0};const m=c.economy?.maintenance?.find(m=>m.building===b.type);if(b.side==='player'&&m)maintenance[b.id]={next:m.interval_ticks,paid:true};}
  const initial={jobs,tiers,maintenance,suppliers:Object.fromEntries((c.economy?.suppliers??[]).map(v=>[v.id,{cash:v.cash,stock:Object.fromEntries(v.stock.map(r=>[r.resource_id,r.amount]))}]))};
  return automaticLogistics(s)?reconcileEconomy(c,{...s,economy:initial})!:initial;
}
export function assignWorkforce(c:StrategyConfig,s:StrategyState,cmd:WorkforceCommand):{ok:true;economy:EconomyState}|{ok:false;reason:string}{
  const b=s.structures.find(b=>b.id===cmd.site&&b.side==='player'),j=b&&jobFor(c,b);if(!s.economy||!j||!int(cmd.workers,0,j.slots))return {ok:false,reason:'unavailable'};
  const before=s.economy.jobs[cmd.site]?.workers??0;if(cmd.workers-before>workforce(s).free)return {ok:false,reason:'workforce'};
  return {ok:true,economy:{...s.economy,jobs:{...s.economy.jobs,[cmd.site]:{workers:cmd.workers}}}};
}
export function economyWorkStatus(c:StrategyConfig,s:StrategyState,b:Structure,role:JobRole):'ready'|'workers'|'maintenance'{
  if(role!=='construction'&&outageAt(c,s,b))return 'maintenance';
  const e=b.side==='player'?s.economy:s.factions?.bots[b.side]?.local?.economy??s.opponentLocal?.economy;if(!e)return 'ready';
  const j=jobFor(c,b);if(j?.roles.includes(role)&&(e.jobs[b.id]?.workers??0)<j.minimum)return 'workers';
  if(role!=='construction'&&e.maintenance[b.id]?.paid===false)return 'maintenance';return 'ready';
}
export const canWork=(c:StrategyConfig,s:StrategyState,b:Structure,role:JobRole)=>economyWorkStatus(c,s,b,role)==='ready';
export function carrierCapacity(c:StrategyConfig,s:StrategyState):number{
  const cap=c.logistics?.max_carriers??0;if(!s.economy||!c.economy?.jobs?.some(j=>j.roles.includes('transport')))return cap;
  return Math.min(cap,s.structures.filter(b=>b.side==='player'&&b.ready<=s.tick&&jobFor(c,b)?.roles.includes('transport')&&canWork(c,s,b,'transport')).reduce((n,b)=>n+(s.economy!.jobs[b.id]?.workers??0),0));
}
/** Remove lost households/sites, release their jobs, and lay off deterministically if population fell. */
export function reconcileEconomy(c:StrategyConfig,s:StrategyState):EconomyState|undefined{
  if(!s.economy)return undefined;const jobs:Record<string,JobState>={},tiers:Record<string,TierState>={},maintenance:Record<string,MaintenanceState>={};
  const free=Object.entries(s.civic?.homes??{}).filter(([id])=>s.structures.some(b=>b.id===id&&b.hp>0&&b.side==='player')).reduce((n,[,h])=>n+h.residents,0);
  const live=s.structures.filter(b=>own(s,b)&&!!jobFor(c,b)).map(b=>({id:b.id,needed:s.economy!.jobs[b.id]?.workers??0}));const missing=allocateShortage([...live].reverse(),live.reduce((n,j)=>n+j.needed,0)-free);
  for(const b of s.structures){if(!own(s,b))continue;const j=jobFor(c,b);if(j){const workers=(s.economy.jobs[b.id]?.workers??0)-(missing.get(b.id)??0);jobs[b.id]={workers};}if(c.economy?.tiers?.some(t=>t.building===b.type)&&b.ready<=s.tick)tiers[b.id]=s.economy.tiers[b.id]??{level:0,good:0,bad:0};const m=c.economy?.maintenance?.find(m=>m.building===b.type);if(m&&b.ready<=s.tick)maintenance[b.id]=s.economy.maintenance[b.id]??{next:s.tick+m.interval_ticks,paid:true};}
  if(automaticLogistics(s)){
    let available=free;const transportNeeded=automaticTransportNeeded(c,s);
    const ordered=s.structures.filter(b=>own(s,b)&&!!jobFor(c,b)).map(b=>{
      const job=jobFor(c,b)!;
      const building=def(c,b.type),construct=b.ready>s.tick;
      const rank=construct?(job.roles.includes('construction')?110:0):
        job.roles.includes('transport')&&transportNeeded?100:job.roles.includes('recipe')&&building?.recipe?90:
        job.roles.includes('service')?80:job.roles.includes('production')?70:job.roles.includes('training')&&b.training?65:job.roles.includes('research')?60:job.roles.includes('transport')?50:40;
      return {b,job,rank};
    }).sort((a,b)=>b.rank-a.rank||a.b.id.localeCompare(b.b.id));
    for(const {b,job,rank} of ordered){const workers=rank>0&&available>=job.minimum?job.minimum:0;jobs[b.id]={workers};available-=workers;}
    for(const {b,job,rank} of ordered){if(rank===0||!jobs[b.id]?.workers)continue;const desired=job.roles.includes('transport')&&transportNeeded?Math.min(job.slots,c.logistics?.max_carriers??job.slots):Math.min(job.slots,Math.max(job.initial,job.minimum));const add=Math.min(available,Math.max(0,desired-jobs[b.id].workers));jobs[b.id]={workers:jobs[b.id].workers+add};available-=add;}
  }
  return {...s.economy,jobs,tiers,maintenance};
}
export function advanceEconomy(c:StrategyConfig,s:StrategyState):Pick<StrategyState,'economy'|'resources'>{
  const e=reconcileEconomy(c,s);if(!e)return {economy:e,resources:s.resources};let resources=s.resources;const maintenance={...e.maintenance};
  for(const b of s.structures){const d=c.economy?.maintenance?.find(m=>m.building===b.type),m=maintenance[b.id];if(!d||!m||m.next>s.tick)continue;const payment=debit(resources,d.costs,k=>known(c,k));if(payment.ok)resources=payment.resources;maintenance[b.id]={next:s.tick+d.interval_ticks,paid:payment.ok};}
  return {economy:{...e,maintenance},resources};
}
export function effectiveHousing(c:StrategyConfig,s:StrategyState,b:Structure,base:Housing):Housing{
  const t=c.economy?.tiers?.find(t=>t.building===b.type),level=s.economy?.tiers[b.id]?.level??0,l=t?.levels[level];return l?{...base,capacity:l.capacity,needs:l.needs}:base;
}
export function tierLabel(c:StrategyConfig,s:StrategyState,b:Structure):string{return c.economy?.tiers?.find(t=>t.building===b.type)?.levels[s.economy?.tiers[b.id]?.level??0]?.label??'';}
function servicesReady(c:StrategyConfig,s:StrategyState,b:Structure,l:NeedTier):boolean{return (l.services??[]).every(k=>{const d=c.economy?.services?.find(v=>v.id===k);return !!d&&s.structures.some(v=>v.type===d.building&&own(s,v)&&v.ready<=s.tick&&canWork(c,s,v,'service')&&Math.abs(v.x-b.x)+Math.abs(v.y-b.y)<=d.radius);});}
export function housingServicesReady(c:StrategyConfig,s:StrategyState,b:Structure):boolean {const t=c.economy?.tiers?.find(t=>t.building===b.type),l=t?.levels[s.economy?.tiers[b.id]?.level??0];return !l||servicesReady(c,s,b,l);}
export function processHousingTier(c:StrategyConfig,s:StrategyState,b:Structure,home:Household,supplied:boolean,consumedResidents:number):Pick<StrategyState,'economy'|'resources'> {
  const t=c.economy?.tiers?.find(t=>t.building===b.type),e=s.economy;if(!t||!e)return {economy:e,resources:s.resources};
  const stage={...(e.tiers[b.id]??{level:0,good:0,bad:0})},current=t.levels[stage.level];let resources=s.resources;
  if(supplied){const key=c.civic!.currency,cap=c.resources.find(r=>r.id===key)!.capacity;resources={...resources,[key]:Math.min(cap,(resources[key]??0)+current.tax*consumedResidents)};stage.bad=0;
    if(stage.level<t.levels.length-1&&home.happiness>=75&&home.residents>=current.capacity&&servicesReady(c,s,b,t.levels[stage.level+1])){stage.good++;if(stage.good>=t.promotion_cycles){stage.level++;stage.good=0;}}else stage.good=0;
  }else{stage.good=0;stage.bad++;if(stage.bad>=t.demotion_cycles){stage.level=Math.max(0,stage.level-1);stage.bad=0;home.residents=Math.min(home.residents,t.levels[stage.level].capacity);}}
  return {economy:{...e,tiers:{...e.tiers,[b.id]:stage}},resources};
}
function priceConfig(c:StrategyConfig,o:TradeOffer){return c.economy?.prices?.find(p=>p.offer===o.id);}
export function supplierLabel(c:StrategyConfig,o:TradeOffer):string{return c.economy?.suppliers?.find(v=>v.id===priceConfig(c,o)?.supplier)?.label??'';}
export function marketPrice(c:StrategyConfig,s:StrategyState,o:TradeOffer):number{
  const p=priceConfig(c,o);if(!p||!s.economy)return o.price;const v=s.economy.suppliers[p.supplier],d=c.economy?.suppliers?.find(v=>v.id===p.supplier)?.stock.find(v=>v.resource_id===o.resource_id);if(!v||!d)return o.price;
  return p.max_price-Math.floor((p.max_price-p.min_price)*(v.stock[o.resource_id]??0)/d.capacity);
}
export function supplierTradeReason(c:StrategyConfig,s:StrategyState,o:TradeOffer):string|null{
  const p=priceConfig(c,o);if(!p)return null;const v=s.economy?.suppliers[p.supplier],d=c.economy?.suppliers?.find(v=>v.id===p.supplier),cap=d?.stock.find(r=>r.resource_id===o.resource_id)?.capacity??0;if(!v||!d)return 'unavailable';const price=marketPrice(c,s,o),stock=v.stock[o.resource_id]??0;
  return o.direction==='import'?(stock<o.amount?'supplier_stock':v.cash+price>d.cash_capacity?'supplier_cash':null):(stock+o.amount>cap?'supplier_storage':v.cash<price?'supplier_cash':null);
}
export function settleSupplier(c:StrategyConfig,s:StrategyState,o:TradeOffer):EconomyState|undefined{
  const p=priceConfig(c,o),e=s.economy;if(!p||!e)return e;const v=e.suppliers[p.supplier],sign=o.direction==='import'?1:-1;return {...e,suppliers:{...e.suppliers,[p.supplier]:{cash:v.cash+sign*marketPrice(c,s,o),stock:{...v.stock,[o.resource_id]:(v.stock[o.resource_id]??0)-sign*o.amount}}}};
}
export function readEconomy(value:unknown,c?:StrategyConfig,large=false):value is EconomyState{
  if(!obj(value))return false;const e=value as unknown as EconomyState;const map=(v:unknown,max:number,check:(v:Record<string,unknown>)=>boolean)=>obj(v)&&Object.keys(v).length<=max&&Object.entries(v).every(([k,r])=>id(k)&&obj(r)&&check(r));
  return map(e.jobs,large||c&&isLarge(c)?100:40,v=>int(v['workers'],0,100))&&map(e.tiers,large||c&&isLarge(c)?100:40,v=>int(v['level'],0,4)&&int(v['good'],0,20)&&int(v['bad'],0,20))&&map(e.maintenance,large||c&&isLarge(c)?100:40,v=>int(v['next'],0,large||c&&isLarge(c)?13200:7200)&&typeof v['paid']==='boolean')&&map(e.suppliers,12,v=>int(v['cash'],0,100000)&&obj(v['stock'])&&Object.keys(v['stock']).length<=6&&Object.entries(v['stock']).every(([k,n])=>id(k)&&int(n,0,100000)))&&(!c||!!c.economy);
}
