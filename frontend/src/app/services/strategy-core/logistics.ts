import {isLarge} from './large-battlefield';
import {structureFootprint} from './structure-geometry';
import {opsUtilityReady} from './operations.utility';
import { terrainCarrierPassable, terrainCarrierPath, scenarioCellBlocked } from './terrain';
import {prepareRecipe, remainingCapacity} from './economic-primitives';
import {canWork, carrierCapacity, economyWorkStatus, effectiveHousing, marketPrice} from './economy';
import {housingFor,tradeCommand} from './civic';
import type { Material } from '../../models/economy.types';
import type { DataObject } from '../../models/dynamic-data.types';
import { aggregate } from '../material.rules';
import { debit, type Balances } from './ledger';
import { contains,  pathBetween, type Cell } from './grid';
import type { StrategyConfig, StrategyState, Structure } from './simulation';

export interface LocalStorage {resource_id:string;capacity:number}
export interface LocalRecipe {inputs:Material[];outputs:Material[];duration_ticks:number}
export interface RouteDefinition {source:string;target:string;resource_id:string;amount:number;reserve?:number;fallbacks?:string[]}
export interface PlanStop {site:string;resource_id:string;amount:number;reserve:number;wait_ticks:number}
export interface RoutePlan {id:string;active:boolean;stops:PlanStop[]}
export interface PlanProgress extends DataObject {id:string;leg:number;readyAt:number;x:number|null;y:number|null}
export interface LogisticsConfig {automation?:'automatic'|'manual';trade_automation?:'automatic'|'manual';trade_reserve?:number;step_ticks:number;max_carriers:number;carrier_sprite_asset_id?:string;starting_routes?:RouteDefinition[];plans?:RoutePlan[];track_production?:boolean}
export interface SiteStock extends DataObject {stock:Balances;remaining:number}
export type DeliveryRoute = DataObject & {id:string;source:string;target:string;resource_id:string;amount:number;plan?:PlanProgress;reserve?:number;fallbacks?:string[]};
export type Carrier = DataObject & {
  id:number;route:string;source:string;target:string;resource_id:string;amount:number;
  x:number;y:number;nextMove:number;returning:boolean;stalled:boolean;fallbacks?:string[];
};
export type LogisticsState = DataObject & {
  automation?:'automatic';sites:Record<string,SiteStock>;routes:DeliveryRoute[];carriers:Carrier[];
  delivered:Record<string,Balances>;nextCarrier:number;produced?:Record<string,Balances>;routeCursor?:number;
};
export type LogisticsCommand =
  | {kind:'route';seq:number;source:string;target:string;resource_id:string;amount:number;reserve?:number;fallbacks?:string[]}
  | {kind:'cancel_route';seq:number;route:string}
  | {kind:'itinerary';seq:number;plan:string};
export const MAX_ROUTES=12;
export const MAX_CARRIERS=12;
const operationsReserved=(l:LogisticsState):Record<string,Balances>|undefined=>(l as unknown as {operationsReserved?:Record<string,Balances>}).operationsReserved;
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(v)&&!['constructor','prototype'].includes(v);
const fallbacks=(v:unknown,source:string,target:string):v is string[]=>Array.isArray(v)&&v.length<=3&&v.every(k=>id(k)&&k!==source&&k!==target)&&new Set(v).size===v.length;
const rows=<T>(v:unknown,min:number,max:number,check:(x:T)=>boolean):v is T[]=>Array.isArray(v)&&v.length>=min&&v.length<=max&&v.every(x=>object(x)&&check(x as T));
const known=(c:StrategyConfig,key:string)=>c.resources.some(r=>r.id===key);
const materials=(c:StrategyConfig,v:unknown,min=0):v is Material[]=>rows<Material>(v,min,6,m=>known(c,m.resource_id)&&integer(m.amount,1,100000))&&aggregate(v)!==null;
const own=(s:StrategyState,key:string)=>s.structures.find(b=>b.id===key&&b.side==='player'&&b.hp>0);
const storage=(c:StrategyConfig,b:Structure)=>c.buildings.find(d=>d.id===b.type)?.storage??[];
const capacity=(c:StrategyConfig,b:Structure,key:string)=>storage(c,b).find(r=>r.resource_id===key)?.capacity??0;
const recipe=(c:StrategyConfig,b:Structure)=>c.buildings.find(d=>d.id===b.type)?.recipe;
const area=structureFootprint;
const emptyStock=():SiteStock=>({stock:{},remaining:0});
const ready=(s:StrategyState,b:Structure|undefined):b is Structure=>!!b&&b.ready<=s.tick;

export function isLogisticsConfig(c:StrategyConfig):boolean {
  const hasSites=c.buildings.some(b=>b.storage!==undefined||b.recipe!==undefined)||c.starting_buildings.some(b=>b.stock!==undefined);
  if(!c.logistics)return !hasSites&&c.goal.kind!=='delivery'&&c.goal.destination===undefined;
  const l=c.logistics;
  if(!object(l)||(l.automation!==undefined&&l.automation!=='automatic'&&l.automation!=='manual')||(l.trade_automation!==undefined&&!['automatic','manual'].includes(l.trade_automation))||(l.trade_reserve!==undefined&&(!c.civic||!integer(l.trade_reserve,0,c.resources.find(r=>r.id===c.civic?.currency)?.capacity??0)))||(l.track_production!==undefined&&typeof l.track_production!=='boolean')||!integer(l.step_ticks,1,200)||!integer(l.max_carriers,1,MAX_CARRIERS)||
    (l.carrier_sprite_asset_id!==undefined&&(typeof l.carrier_sprite_asset_id!=='string'||!/^[-a-zA-Z0-9_][a-zA-Z0-9_.-]*\.(png|webp|svg|jpe?g|avif)$/i.test(l.carrier_sprite_asset_id))))return false;
  for(const b of c.buildings){
    if(b.storage!==undefined&&(!rows<LocalStorage>(b.storage,1,6,r=>known(c,r.resource_id)&&integer(r.capacity,1,100000))||new Set(b.storage.map(r=>r.resource_id)).size!==b.storage.length))return false;
    if(b.recipe!==undefined){
      const r=b.recipe;
      if(!object(r)||!materials(c,r.inputs)||!materials(c,r.outputs,1)||!integer(r.duration_ticks,1,1200))return false;
      for(const [key,n] of [...aggregate(r.inputs)!,...aggregate(r.outputs)!])if(n>(b.storage?.find(x=>x.resource_id===key)?.capacity??0))return false;
    }
  }
  for(const b of c.starting_buildings)if(b.stock!==undefined){
    if(b.side!=='player'){if(c.opponent?.local||c.factions?.parties.some(p=>p.side===b.side&&p.profile?.local))continue;return false;}if(!materials(c,b.stock))return false;
    for(const [key,n] of aggregate(b.stock)!)if(n>(c.buildings.find(d=>d.id===b.type)?.storage?.find(r=>r.resource_id===key)?.capacity??0))return false;
  }
  const routeValid=(r:RouteDefinition):boolean=>{
    const a=c.starting_buildings.find(b=>b.id===r.source&&b.side==='player'),b=c.starting_buildings.find(b=>b.id===r.target&&b.side==='player');
    const cap=(type:string)=>c.buildings.find(d=>d.id===type)?.storage?.find(x=>x.resource_id===r.resource_id)?.capacity??0;
    return !!a&&!!b&&a.id!==b.id&&known(c,r.resource_id)&&integer(r.amount,1,Math.min(cap(a.type),cap(b.type)))&&(r.reserve===undefined||integer(r.reserve,0,cap(a.type)-r.amount))&&(r.fallbacks===undefined||fallbacks(r.fallbacks,r.source,r.target)&&r.fallbacks.every(k=>{const f=c.starting_buildings.find(v=>v.id===k&&v.side==='player');return !!f&&cap(f.type)>=r.amount;}));
  };
  if(l.starting_routes!==undefined&&(!rows<RouteDefinition>(l.starting_routes,0,MAX_ROUTES,routeValid)||new Set(l.starting_routes.map(r=>JSON.stringify([r.source,r.target,r.resource_id]))).size!==l.starting_routes.length))return false;
  if(l.plans!==undefined&&(!rows<RoutePlan>(l.plans,1,MAX_ROUTES,p=>id(p.id)&&typeof p.active==='boolean'&&rows<PlanStop>(p.stops,2,8,stop=>id(stop.site)&&integer(stop.reserve,0,100000)&&integer(stop.wait_ticks,0,1200))&&p.stops.every((stop,i)=>{const target=p.stops[(i+1)%p.stops.length].site;const source=c.starting_buildings.find(b=>b.id===stop.site&&b.side==='player');return routeValid({source:stop.site,target,resource_id:stop.resource_id,amount:stop.amount})&&!!source&&stop.amount+stop.reserve<=(c.buildings.find(b=>b.id===source.type)?.storage?.find(r=>r.resource_id===stop.resource_id)?.capacity??0);}))||new Set(l.plans.map(p=>p.id)).size!==l.plans.length||(l.starting_routes?.length??0)+l.plans.filter(p=>p.active).length>MAX_ROUTES))return false;
  if(c.goal.kind==='delivery'){
    const target=c.starting_buildings.find(b=>b.id===c.goal.destination&&b.side==='player');
    return !!target&&known(c,c.goal.resource??'')&&integer(c.goal.amount,1,100000)&&!!c.buildings.find(d=>d.id===target.type)?.storage?.some(r=>r.resource_id===c.goal.resource);
  }
  return c.goal.destination===undefined;
}
export function initialLogistics(c:StrategyConfig):LogisticsState {
  return {...(c.logistics?.automation!=='manual'?{automation:'automatic' as const}:{}),sites:Object.fromEntries(c.starting_buildings.filter(b=>b.side==='player'&&c.buildings.find(d=>d.id===b.type)?.storage).map(b=>[b.id,{stock:Object.fromEntries(aggregate(b.stock??[])!),remaining:0}])),
    routes:[...(c.logistics?.starting_routes??[]).map((r,i)=>({...r,id:'start-'+i})),...(c.logistics?.plans??[]).filter(p=>p.active).map((p,i)=>planRoute(p,'plan-'+i,0,p.stops[0].wait_ticks))],carriers:[],delivered:{},nextCarrier:1,...(c.economy||c.logistics?.track_production?{produced:{}}:{}),...(c.economy||c.logistics?.plans?.length?{routeCursor:0}:{})};
}
function planRoute(p:RoutePlan,id:string,leg=0,readyAt=0,x:number|null=null,y:number|null=null):DeliveryRoute{const a=p.stops[leg],b=p.stops[(leg+1)%p.stops.length];return {id,source:a.site,target:b.site,resource_id:a.resource_id,amount:a.amount,plan:{id:p.id,leg,readyAt,x,y}};}
function planStop(c:StrategyConfig,r:DeliveryRoute):PlanStop|undefined{return r.plan?c.logistics?.plans?.find(p=>p.id===r.plan!.id)?.stops[r.plan.leg]:undefined;}
function clone(l:LogisticsState):LogisticsState {
  return {...l,sites:Object.fromEntries(Object.entries(l.sites).map(([k,v])=>[k,{...v,stock:{...v.stock}}])),routes:l.routes.map(r=>({...r,...(r.plan?{plan:{...r.plan}}:{}),...(r.fallbacks?{fallbacks:[...r.fallbacks]}:{})})),carriers:l.carriers.map(p=>({...p,...(p.fallbacks?{fallbacks:[...p.fallbacks]}:{})})),delivered:Object.fromEntries(Object.entries(l.delivered).map(([k,v])=>[k,{...v}])),...(l.produced?{produced:Object.fromEntries(Object.entries(l.produced).map(([k,v])=>[k,{...v}]))}:{})};
}
export function recordProduction(l:LogisticsState,site:string,key:string,amount:number):LogisticsState{if(!l.produced||amount<=0)return l;const current=l.produced[site]??{};return {...l,produced:{...l.produced,[site]:{...current,[key]:Math.min(100000,(current[key]??0)+amount)}}};}
export function reservedInbound(l:LogisticsState,site:string,key:string):number{
  return (operationsReserved(l)?.[site]?.[key]??0)+l.carriers.filter(p=>(p.returning?p.source:p.target)===site&&p.resource_id===key).reduce((n,p)=>n+p.amount,0);
}
function reservedOutput(c:StrategyConfig,b:Structure,site:SiteStock,key:string):number{
  return site.remaining>0?(aggregate(recipe(c,b)?.outputs??[])?.get(key)??0):0;
}
export function freeSpace(c:StrategyConfig,l:LogisticsState,b:Structure,key:string):number{
  const site=l.sites[b.id]??emptyStock();
  return remainingCapacity(capacity(c,b,key),site.stock[key]??0,reservedInbound(l,b.id,key)+reservedOutput(c,b,site,key));
}
export function siteRecipeStatus(c:StrategyConfig,s:StrategyState,b:Structure):'running'|'ingredients'|'full'|'ready'|'none'|'workers'|'maintenance'{
  const r=recipe(c,b),l=s.logistics,site=l?.sites[b.id];
  if(!r||!site||!l||b.ready>s.tick)return 'none';
  if(!opsUtilityReady(s,b.id))return site.remaining>0?'running':'none';
  const work=economyWorkStatus(c,s,b,'recipe');if(work!=='ready')return work;
  if(site.remaining>0)return 'running';
  const prepared=prepareRecipe(site.stock,r.inputs,r.outputs,key=>capacity(c,b,key),key=>reservedInbound(l,b.id,key),key=>known(c,key));
  if(!prepared.ok)return prepared.reason==='full'?'full':'ingredients';
  return 'ready';
}
export function logisticsCommand(c:StrategyConfig,s:StrategyState,cmd:LogisticsCommand):{ok:true;logistics:LogisticsState}|{ok:false;reason:string}{
  if(!s.logistics||!c.logistics)return {ok:false,reason:'unavailable'};
  const l=clone(s.logistics);
  if(cmd.kind==='cancel_route'){
    if(!l.routes.some(r=>r.id===cmd.route))return {ok:false,reason:'route'};
    l.routes=l.routes.filter(r=>r.id!==cmd.route);
    for(const p of l.carriers)if(p.route===cmd.route)p.returning=true;
  }else if(cmd.kind==='itinerary'){
    const plan=c.logistics.plans?.find(p=>p.id===cmd.plan);if(!plan||l.routes.some(r=>r.plan?.id===plan.id)||l.routes.length>=MAX_ROUTES||!plan.stops.every(stop=>ready(s,own(s,stop.site))))return {ok:false,reason:'route'};l.routes.push(planRoute(plan,'route-'+cmd.seq,0,s.tick+plan.stops[0].wait_ticks));
  }else{
    const a=own(s,cmd.source),b=own(s,cmd.target);
    if(!ready(s,a)||!ready(s,b)||a.id===b.id||!known(c,cmd.resource_id)||!integer(cmd.amount,1,Math.min(capacity(c,a,cmd.resource_id),capacity(c,b,cmd.resource_id)))||(cmd.reserve!==undefined&&!integer(cmd.reserve,0,capacity(c,a,cmd.resource_id)-cmd.amount))||(cmd.fallbacks!==undefined&&(!fallbacks(cmd.fallbacks,cmd.source,cmd.target)||!cmd.fallbacks.every(key=>{const f=own(s,key);return ready(s,f)&&capacity(c,f,cmd.resource_id)>=cmd.amount;}))))return {ok:false,reason:'route'};
    if(l.routes.length>=MAX_ROUTES)return {ok:false,reason:'limit'};
    if(l.routes.some(r=>r.source===a.id&&r.target===b.id&&r.resource_id===cmd.resource_id))return {ok:false,reason:'already'};
    l.routes.push({id:'route-'+cmd.seq,source:a.id,target:b.id,resource_id:cmd.resource_id,amount:cmd.amount,...(cmd.reserve!==undefined?{reserve:cmd.reserve}:{}),...(cmd.fallbacks?.length?{fallbacks:[...cmd.fallbacks]}:{})});
  }
  return {ok:true,logistics:l};
}
function passable(c:StrategyConfig,s:StrategyState,p:Cell):boolean{
  if(scenarioCellBlocked(s,p))return false;
  if(c.terrain)return terrainCarrierPassable(c,s,p);
  return p.x>=0&&p.x<c.columns&&p.y>=0&&p.y<c.rows&&!c.blocked.some(b=>b.x===p.x&&b.y===p.y)&&!s.structures.some(b=>contains(area(c,b),p));
}
function borders(c:StrategyConfig,s:StrategyState,b:Structure):Cell[]{
  const a=area(c,b),points:Cell[]=[];
  for(let x=a.x;x<a.x+a.columns;x++)points.push({x,y:a.y-1},{x,y:a.y+a.rows});
  for(let y=a.y;y<a.y+a.rows;y++)points.push({x:a.x-1,y},{x:a.x+a.columns,y});
  return points.filter(p=>passable(c,s,p));
}
function routeTo(c:StrategyConfig,s:StrategyState,start:Cell,target:Structure):Cell[]|null{
  return (c.terrain?terrainCarrierPath(c,s,[start],borders(c,s,target)):pathBetween([start],borders(c,s,target),p=>passable(c,s,p),c.columns*c.rows))?.slice(1)??null;
}
function departure(c:StrategyConfig,s:StrategyState,a:Structure,b:Structure,route?:DeliveryRoute):Cell|null{
  const start=borders(c,s,a),p=route?.plan;
  const prior=p&&p.x!==null&&p.y!==null?start.find(cell=>cell.x===p.x&&cell.y===p.y):undefined;
  if(p&&p.x!==null&&p.y!==null&&!prior)return null;
  return (c.terrain?terrainCarrierPath(c,s,prior?[prior]:start,borders(c,s,b)):pathBetween(prior?[prior]:start,borders(c,s,b),p=>passable(c,s,p),c.columns*c.rows))?.[0]??null;
}
function routeDestinations(s:StrategyState,r:DeliveryRoute):Structure[]{return [r.target,...(r.fallbacks??[])].map(k=>own(s,k)).filter(b=>ready(s,b));}
function sourceReserve(c:StrategyConfig,r:DeliveryRoute):number{return planStop(c,r)?.reserve??r.reserve??0;}
function departureTarget(c:StrategyConfig,s:StrategyState,l:LogisticsState,r:DeliveryRoute,a:Structure):{dest:Structure;start:Cell}|null{
  for(const dest of routeDestinations(s,r)){if(freeSpace(c,l,dest,r.resource_id)<r.amount)continue;const start=departure(c,s,a,dest,r);if(start)return {dest,start};}return null;
}
export function logisticsRouteStatus(c:StrategyConfig,s:StrategyState,r:DeliveryRoute):'moving'|'returning'|'blocked'|'source'|'full'|'waiting'|'ready' {
  const l=s.logistics!;
  const cargo=l.carriers.find(p=>p.route===r.id);
  if(cargo)return cargo.stalled?'blocked':cargo.returning?'returning':'moving';
  const a=own(s,r.source),destinations=routeDestinations(s,r);
  if(!ready(s,a)||!destinations.length)return 'waiting';
  if(r.plan&&r.plan.readyAt>s.tick)return 'waiting';
  if((l.sites[a.id]?.stock[r.resource_id]??0)<r.amount+sourceReserve(c,r))return 'source';
  if(destinations.every(b=>freeSpace(c,l,b,r.resource_id)<r.amount))return 'full';
  if(l.carriers.length>=carrierCapacity(c,s))return 'waiting';
  return departureTarget(c,s,l,r,a)?'ready':'blocked';
}
/** No extra warehouse queue: real consumption determines demand and reserves stock. */
export const automaticLogistics=(s:StrategyState):boolean=>s.logistics?.automation==='automatic';
interface AutomaticNeed {site:string;key:string;amount:number;priority:number;goal?:number}
export function automaticNeeds(c:StrategyConfig,s:StrategyState,l:LogisticsState):AutomaticNeed[]{
  const result=new Map<string,AutomaticNeed>();
  const add=(b:Structure,key:string,amount:number,priority:number,goal?:number)=>{
    amount=Math.min(capacity(c,b,key),amount);if(amount<=0)return;
    const k=`${b.id}/${key}`,old=result.get(k);
    result.set(k,{site:b.id,key,amount:Math.max(old?.amount??0,amount),priority:Math.max(old?.priority??0,priority),...(goal!==undefined||old?.goal!==undefined?{goal:Math.max(goal??0,old?.goal??0)}:{})});
  };
  for(const b of s.structures){
    if(b.side!=='player'||b.hp<=0||b.ready>s.tick||!l.sites[b.id])continue;
    const home=housingFor(c,b),h=s.civic?.homes[b.id];
    if(home){const effective=effectiveHousing(c,s,b,home),residents=Math.max(1,h?.residents??0);for(const [key,n] of aggregate(effective.needs)!)add(b,key,n*residents*2,3);}
    const r=recipe(c,b);
    if(r)for(const [key,n] of aggregate(r.inputs)!)add(b,key,n*2,2);
    // Export stock is useful, but never repeatedly import/sell on the player's behalf.
    for(const o of c.civic?.offers??[])if(o.market===b.type&&o.direction==='export'&&(s.civic?.trades[o.id]??0)<o.lots)add(b,o.resource_id,o.amount,1);
    // Existing management services consume actual local materials. Refill one full service batch, never debit guests or supplier money here.
    for(const o of c.management?.offers??[])if(o.site===b.id&&s.management?.offers[o.id]?.open!==false){
      for(const [key,n] of aggregate([...(o.materials??[]),...(o.process??[]).flatMap(p=>p.materials??[])])??[])add(b,key,n*(o.material_scope==='batch'?1:o.capacity),2);
    }
    for(const task of c.operations?.tasks??[])if((task.source??task.site)===b.id&&task.auto!==false&&s.tick>=task.release_tick&&(task.deadline_tick===undefined||s.tick<=task.deadline_tick)&&s.operations?.tasks.some(t=>t.id===task.id&&['pending','open','blocked'].includes(t.phase))){for(const [key,n] of aggregate(task.materials??[])??[])add(b,key,n,2);}
  }
  const goal=(site:string|undefined,key:string|undefined,n:number|undefined)=>{if(!site||!key||!n)return;const b=own(s,site);if(!ready(s,b))return;const left=n-(l.delivered[site]?.[key]??0)-reservedInbound(l,site,key);if(left>0)add(b,key,left,2,n);};
  if(c.goal.kind==='delivery')goal(c.goal.destination,c.goal.resource,c.goal.amount);
  for(const g of c.scenario?.goals??[])if(g.kind==='delivery')goal(g.site,g.resource,g.amount);
  // Branch inventory policies own their budgets, reserve and explicit transport source. Do not bypass them.
  const governed=new Set((c.operations?.branches??[]).flatMap(b=>(b.inventory??[]).map(r=>`${r.target}/${r.resource_id}`)));
  return [...result.entries()].filter(([k])=>!governed.has(k)).map(([,v])=>v);
}
function automaticShortage(c:StrategyConfig,l:LogisticsState,b:Structure,n:AutomaticNeed):number{
  const reserved=reservedInbound(l,b.id,n.key),stock=l.sites[b.id]?.stock[n.key]??0;
  const missing=Math.max(0,n.amount-stock-reserved);
  return Math.min(freeSpace(c,l,b,n.key),n.goal===undefined?missing:Math.max(missing,n.goal-(l.delivered[b.id]?.[n.key]??0)-reserved));
}
function automaticReserve(c:StrategyConfig,l:LogisticsState,needs:readonly AutomaticNeed[],b:Structure,key:string):number{
  // Consumers may give away genuine surplus, never their own buffer or a manually protected reserve.
  const explicit=l.routes.filter(r=>r.source===b.id&&r.resource_id===key).map(r=>sourceReserve(c,r));
  const branch=(c.operations?.branches??[]).flatMap(x=>(x.inventory??[]).filter(r=>r.source===b.id&&r.resource_id===key).map(r=>r.reserve));
  return Math.max(0,...explicit,...branch,...needs.filter(n=>n.site===b.id&&n.key===key&&n.priority>1).map(n=>n.amount));
}
export function automaticTransportNeeded(c:StrategyConfig,s:StrategyState):boolean{
  const l=s.logistics;if(!l)return false;if(l.carriers.length)return true;
  const needs=automaticNeeds(c,s,l);
  return needs.some(n=>{const target=own(s,n.site);return !!target&&automaticShortage(c,l,target,n)>0&&s.structures.some(a=>a.side==='player'&&a.id!==target.id&&a.ready<=s.tick&&(l.sites[a.id]?.stock[n.key]??0)>automaticReserve(c,l,needs,a,n.key));});
}
function automaticDispatch(c:StrategyConfig,s:StrategyState,l:LogisticsState,maxNew=MAX_CARRIERS):void{
  if(!automaticLogistics(s)||!c.logistics||s.tick%Math.min(8,c.logistics.step_ticks)!==0)return;
  const needs=automaticNeeds(c,s,l),limit=Math.min(carrierCapacity(c,s),l.carriers.length+maxNew);if(l.carriers.length>=limit||!needs.length)return;
  // Rotate equal-priority destinations on every departure. Smaller shortages are not starved by one large home.
  const ordered=[...needs].sort((a,b)=>a.site.localeCompare(b.site)||a.key.localeCompare(b.key));
  const offset=(l.nextCarrier-1+Math.floor(s.tick/Math.min(8,c.logistics.step_ticks)))%ordered.length;
  const rank=[...ordered.slice(offset),...ordered.slice(0,offset)];
  if(l.nextCarrier%3!==0)rank.sort((a,b)=>b.priority-a.priority);
  // Do not repeatedly search blocked routes every tick when no geometry/stock changes. Limit failed route probes per tick.
  let probes=0;
  for(const n of rank){
    if(l.carriers.length>=limit||probes>=24)break;
    const b=own(s,n.site);if(!ready(s,b))continue;
    const missing=automaticShortage(c,l,b,n);if(missing<=0)continue;
    const sources=s.structures.filter(a=>a.side==='player'&&a.hp>0&&a.ready<=s.tick&&a.id!==b.id&&!!l.sites[a.id]&&
      (l.sites[a.id].stock[n.key]??0)>automaticReserve(c,l,needs,a,n.key)).sort((a,z)=>(Math.abs(a.x-b.x)+Math.abs(a.y-b.y))-(Math.abs(z.x-b.x)+Math.abs(z.y-b.y))||a.id.localeCompare(z.id));
    for(const a of sources){
      if(probes++>=24)break;
      const start=departure(c,s,a,b);if(!start)continue;
      const site=l.sites[a.id],amount=Math.min(missing,(site.stock[n.key]??0)-automaticReserve(c,l,needs,a,n.key));if(amount<=0)continue;
      const paid=debit(site.stock,[{resource_id:n.key,amount}],key=>known(c,key));if(!paid.ok)continue;
      site.stock=paid.resources;const id=l.nextCarrier++;
      l.carriers.push({id,route:'auto-'+id,source:a.id,target:b.id,resource_id:n.key,amount,...start,nextMove:s.tick+c.logistics.step_ticks,returning:false,stalled:false});break;
    }
  }
}
/** One bounded market transaction per interval: authorized authored offers only.
 * Buy missing consumables, or sell actual surplus to fund that purchase/currency goal.
 * Existing trade reducer checks supplier, lot, money, storage and worker availability.
 * This is called only for the player, never a projected opponent or explicit branch policy. */
export function advanceAutomaticTrade(c:StrategyConfig,s:StrategyState):StrategyState{
  const l=s.logistics,market=c.civic;
  if(!l||!market||!s.civic||!automaticLogistics(s)||c.logistics?.trade_automation==='manual'||s.tick%20!==0)return s;
  const needs=automaticNeeds(c,s,l).filter(n=>n.priority>1),currency=market.currency,money=s.resources[currency]??0,reserve=c.logistics?.trade_reserve??0;
  const live=s.structures.filter(b=>b.side==='player'&&b.hp>0&&b.ready<=s.tick&&l.sites[b.id]);
  const total=(key:string)=>live.reduce((n,b)=>n+(l.sites[b.id]?.stock[key]??0),0)+l.carriers.filter(p=>p.resource_id===key).reduce((n,p)=>n+p.amount,0);
  const demand=(key:string)=>needs.filter(n=>n.key===key).reduce((n,d)=>n+d.amount,0);
  const governed=(site:string,offer:string)=>(c.operations?.branches??[]).some(b=>b.purchases?.some(p=>p.building===site&&p.offer===offer));
  const offers=market.offers.filter(o=>(s.civic!.trades[o.id]??0)<o.lots);
  const possibleImports=offers.filter(o=>o.direction==='import'&&demand(o.resource_id)>total(o.resource_id)).flatMap(o=>live.filter(b=>b.type===o.market&&!governed(b.id,o.id)&&freeSpace(c,l,b,o.resource_id)>=o.amount&&needs.some(n=>n.key===o.resource_id&&n.site!==b.id&&(()=>{const target=own(s,n.site);return !!target&&automaticShortage(c,l,target,n)>0&&!!departure(c,s,b,target);})()||n.key===o.resource_id&&n.site===b.id)).map(b=>({o,b,price:marketPrice(c,s,o)}))).sort((a,b)=>a.price-b.price||a.o.id.localeCompare(b.o.id)||a.b.id.localeCompare(b.b.id));
  for(const {o,b,price} of possibleImports){if(money-price<reserve)continue;const result=tradeCommand(c,s,{kind:'trade',seq:s.sequence+1,offer:o.id,site:b.id});if(result.ok)return result.state;}
  const needFunds=possibleImports.some(p=>money-p.price<reserve),currencyGoal=c.goal.kind==='stockpile'&&c.goal.resource===currency&&(c.goal.amount??0)>money||c.scenario?.goals.some(g=>g.kind==='stockpile'&&g.resource===currency&&g.amount>money);
  if(!needFunds&&!currencyGoal)return s;
  for(const o of offers.filter(o=>o.direction==='export'&&!market.offers.some(i=>i.direction==='import'&&i.resource_id===o.resource_id)).sort((a,b)=>a.id.localeCompare(b.id))){
    if(total(o.resource_id)-demand(o.resource_id)<o.amount)continue;
    for(const b of live.filter(b=>b.type===o.market).sort((a,b)=>a.id.localeCompare(b.id))){
      if((l.sites[b.id]?.stock[o.resource_id]??0)-automaticReserve(c,l,needs,b,o.resource_id)<o.amount)continue;
      const result=tradeCommand(c,s,{kind:'trade',seq:s.sequence+1,offer:o.id,site:b.id});if(result.ok)return result.state;
    }
  }
  return s;
}
/** One deterministic simulation tick. Loading consumes source stock and
 * reserves destination space in the same transaction. Cargo belongs to the
 * visible carrier until deposit or destruction; it is never credited twice. */
export function advanceLogistics(c:StrategyConfig,s:StrategyState):LogisticsState|undefined{
  if(!s.logistics||!c.logistics)return undefined;
  let l=clone(s.logistics);
  for(const key of Object.keys(l.sites))if(!own(s,key))delete l.sites[key];
  for(const key of Object.keys(l.delivered))if(!own(s,key)&&key!==c.goal.destination)delete l.delivered[key];
  for(const b of s.structures)if(b.side==='player'&&storage(c,b).length&&!l.sites[b.id])l.sites[b.id]=emptyStock();
  l.routes=l.routes.filter(r=>own(s,r.source)&&(own(s,r.target)||r.fallbacks?.some(k=>own(s,k))));
  for(const [index,p] of l.carriers.entries()){
    if(!p.returning&&!own(s,p.target)&&!(p.fallbacks??[]).some(k=>own(s,k)))p.returning=true;
    if(p.returning&&!own(s,p.source)){p.amount=0;continue;}
    if(index>=carrierCapacity(c,s)){p.stalled=true;continue;}
    if(p.nextMove>s.tick)continue;
    p.nextMove=s.tick+c.logistics.step_ticks;
    let dest=own(s,p.returning?p.source:p.target),path=dest?routeTo(c,s,p,dest):null;
    if(!p.returning&&path===null){
      // Capacity check before changing destination transfers the one live reservation.
      // Fallbacks remain on the parcel even if its route's source is later destroyed.
      for(const key of p.fallbacks??[]){const candidate=own(s,key);if(key===p.target||!ready(s,candidate)||freeSpace(c,l,candidate,p.resource_id)<p.amount)continue;const alternative=routeTo(c,s,p,candidate);if(alternative===null)continue;const prior=p.target;p.target=candidate.id;p.fallbacks=[...new Set([prior,...p.fallbacks??[]])].filter(k=>k!==p.target).slice(0,3);dest=candidate;path=alternative;break;}
      if(!dest){p.returning=true;dest=own(s,p.source);path=dest?routeTo(c,s,p,dest):null;}
    }
    if(!dest){p.amount=0;continue;} // source and all destinations destroyed
    if(path===null){p.stalled=true;continue;}
    p.stalled=false;
    if(path.length){p.x=path[0].x;p.y=path[0].y;continue;}
    const site=l.sites[dest.id];
    if(!site){p.amount=0;continue;}
    const room=capacity(c,dest,p.resource_id)-(site.stock[p.resource_id]??0)-reservedOutput(c,dest,site,p.resource_id)-(operationsReserved(l)?.[dest.id]?.[p.resource_id]??0);
    if(room<p.amount){p.stalled=true;continue;}
    site.stock={...site.stock,[p.resource_id]:(site.stock[p.resource_id]??0)+p.amount};
    if(!p.returning){
      const delivered=l.delivered[dest.id]??{};
      l.delivered[dest.id]={...delivered,[p.resource_id]:Math.min(100000,(delivered[p.resource_id]??0)+p.amount)};
      const route=l.routes.find(r=>r.id===p.route),plan=c.logistics?.plans?.find(v=>v.id===route?.plan?.id);
      if(route?.plan&&plan){const leg=(route.plan.leg+1)%plan.stops.length;const next=planRoute(plan,route.id,leg,s.tick+plan.stops[leg].wait_ticks,p.x,p.y);l.routes=l.routes.map(r=>r.id===route.id?next:r);}
    }
    p.amount=0;
  }
  l.carriers=l.carriers.filter(p=>p.amount>0);
  for(const b of s.structures){
    const r=recipe(c,b),site=l.sites[b.id];
    if(!r||!site||b.ready>s.tick||!canWork(c,s,b,'recipe')||!opsUtilityReady(s,b.id))continue;
    if(site.remaining>0){
      site.remaining--;
      if(site.remaining===0){
        const stock={...site.stock};
        for(const [key,n] of aggregate(r.outputs)!){stock[key]=(stock[key]??0)+n;l=recordProduction(l,b.id,key,n);}
        site.stock=stock;
      }
    }else if(siteRecipeStatus(c,{...s,logistics:l},b)==='ready'){
      const paid=prepareRecipe(site.stock,r.inputs,r.outputs,key=>capacity(c,b,key),key=>reservedInbound(l,b.id,key),key=>known(c,key));
      if(paid.ok){site.stock=paid.resources;site.remaining=r.duration_ticks;}
    }
  }
  // Alternate a single priority departure with explicitly authored routes. Remaining capacity is automatic.
  if(l.routes.length&&l.nextCarrier%2===0)automaticDispatch(c,s,l,1);
  const ordered=l.routeCursor===undefined?l.routes:[...l.routes.slice(l.routeCursor%Math.max(1,l.routes.length)),...l.routes.slice(0,l.routeCursor%Math.max(1,l.routes.length))];
  for(const r of ordered){
    if(l.carriers.length>=carrierCapacity(c,s))break;
    if(l.carriers.some(p=>p.route===r.id)||r.plan&&r.plan.readyAt>s.tick)continue;
    const a=own(s,r.source);
    if(!ready(s,a))continue;
    const site=l.sites[a.id];if(!site||(site.stock[r.resource_id]??0)<r.amount+sourceReserve(c,r))continue;
    const trip=departureTarget(c,s,l,r,a);if(!trip)continue;const {dest:b,start}=trip;
    const paid=debit(site.stock,[{resource_id:r.resource_id,amount:r.amount}],key=>known(c,key));
    if(!paid.ok)continue;
    site.stock=paid.resources;
    l.carriers.push({id:l.nextCarrier++,route:r.id,source:a.id,target:b.id,resource_id:r.resource_id,amount:r.amount,...start,nextMove:s.tick+c.logistics.step_ticks,returning:false,stalled:false,...(r.fallbacks?.length?{fallbacks:[r.target,...r.fallbacks].filter(k=>k!==b.id)}:{})});if(l.routeCursor!==undefined)l.routeCursor=(l.routes.indexOf(r)+1)%Math.max(1,l.routes.length);
  }
  automaticDispatch(c,s,l);
  return l;
}
export function validRouteOptions(v:{source:string;target:string;reserve?:number;fallbacks?:string[]}):boolean{return (v.reserve===undefined||integer(v.reserve,0,100000))&&(v.fallbacks===undefined||fallbacks(v.fallbacks,v.source,v.target));}
export function readLogistics(value:unknown,c?:StrategyConfig,large=false):value is LogisticsState{
  if(!object(value))return false;
  const l=value as unknown as LogisticsState;
  const balances=(x:unknown)=>object(x)&&Object.keys(x).length<=6&&Object.entries(x).every(([k,n])=>id(k)&&integer(n,0,100000)&&(!c||known(c,k)));
  const reserved=operationsReserved(l);if(reserved!==undefined&&(!object(reserved)||Object.keys(reserved).length>40||!Object.entries(reserved).every(([key,v])=>id(key)&&balances(v))))return false;
  if(!object(l.sites)||Object.keys(l.sites).length>(large||c&&isLarge(c)?100:40)||!Object.entries(l.sites).every(([key,v])=>id(key)&&object(v)&&balances(v.stock)&&integer(v.remaining,0,1200))||
    !object(l.delivered)||Object.keys(l.delivered).length>(large||c&&isLarge(c)?100:40)||!Object.entries(l.delivered).every(([key,v])=>id(key)&&balances(v))||
    !rows<DeliveryRoute>(l.routes,0,MAX_ROUTES,r=>id(r.id)&&id(r.source)&&id(r.target)&&r.source!==r.target&&id(r.resource_id)&&integer(r.amount,1,100000)&&(r.reserve===undefined||integer(r.reserve,0,100000))&&(r.fallbacks===undefined||fallbacks(r.fallbacks,r.source,r.target))&&(r.plan===undefined||object(r.plan)&&id(r.plan.id)&&integer(r.plan.leg,0,7)&&integer(r.plan.readyAt,0,large||c&&isLarge(c)?13200:7200)&&(r.plan.x===null&&r.plan.y===null||integer(r.plan.x,0,large||c&&isLarge(c)?127:19)&&integer(r.plan.y,0,large||c&&isLarge(c)?127:19))))||
    !rows<Carrier>(l.carriers,0,MAX_CARRIERS,p=>integer(p.id,1,1000000)&&id(p.route)&&id(p.source)&&id(p.target)&&id(p.resource_id)&&integer(p.amount,1,100000)&&integer(p.x,0,large||c&&isLarge(c)?127:19)&&integer(p.y,0,large||c&&isLarge(c)?127:19)&&integer(p.nextMove,0,large||c&&isLarge(c)?12200:6200)&&typeof p.returning==='boolean'&&typeof p.stalled==='boolean'&&(p.fallbacks===undefined||Array.isArray(p.fallbacks)&&p.fallbacks.length<=3&&p.fallbacks.every(k=>id(k)&&k!==p.source)&&new Set(p.fallbacks).size===p.fallbacks.length))||
    !integer(l.nextCarrier,1,1000000)||new Set(l.routes.map(r=>r.id)).size!==l.routes.length||new Set(l.carriers.map(p=>p.id)).size!==l.carriers.length||
    l.carriers.some(p=>p.id>=l.nextCarrier)||new Set(l.carriers.map(p=>p.route)).size!==l.carriers.length)return false;
  if(l.automation!==undefined&&l.automation!=='automatic')return false;
  if(l.routeCursor!==undefined&&!integer(l.routeCursor,0,MAX_ROUTES))return false;
  if(l.produced!==undefined&&(!object(l.produced)||Object.keys(l.produced).length>148||!Object.entries(l.produced).every(([key,v])=>id(key)&&balances(v))))return false;
  return !c||!!c.logistics&&l.carriers.length<=c.logistics.max_carriers;
}
