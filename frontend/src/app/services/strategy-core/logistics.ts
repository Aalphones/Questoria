import {scenarioCellBlocked} from './scenario';
import type { Material } from '../../models/economy.types';
import type { DataObject } from '../../models/dynamic-data.types';
import { aggregate } from '../material.rules';
import { debit, type Balances } from './ledger';
import { contains, footprintAt, pathBetween, type Cell } from './grid';
import type { StrategyConfig, StrategyState, Structure } from './simulation';

export interface LocalStorage {resource_id:string;capacity:number}
export interface LocalRecipe {inputs:Material[];outputs:Material[];duration_ticks:number}
export interface RouteDefinition {source:string;target:string;resource_id:string;amount:number}
export interface LogisticsConfig {step_ticks:number;max_carriers:number;carrier_sprite_asset_id?:string;starting_routes?:RouteDefinition[]}
export interface SiteStock extends DataObject {stock:Balances;remaining:number}
export interface DeliveryRoute extends DataObject {id:string;source:string;target:string;resource_id:string;amount:number}
export interface Carrier extends DataObject {
  id:number;route:string;source:string;target:string;resource_id:string;amount:number;
  x:number;y:number;nextMove:number;returning:boolean;stalled:boolean;
}
export interface LogisticsState extends DataObject {
  sites:Record<string,SiteStock>;routes:DeliveryRoute[];carriers:Carrier[];
  delivered:Record<string,Balances>;nextCarrier:number;
}
export type LogisticsCommand =
  | {kind:'route';seq:number;source:string;target:string;resource_id:string;amount:number}
  | {kind:'cancel_route';seq:number;route:string};
export const MAX_ROUTES=12;
export const MAX_CARRIERS=12;
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(v)&&!['constructor','prototype'].includes(v);
const rows=<T>(v:unknown,min:number,max:number,check:(x:T)=>boolean):v is T[]=>Array.isArray(v)&&v.length>=min&&v.length<=max&&v.every(x=>object(x)&&check(x as T));
const known=(c:StrategyConfig,key:string)=>c.resources.some(r=>r.id===key);
const materials=(c:StrategyConfig,v:unknown,min=0):v is Material[]=>rows<Material>(v,min,6,m=>known(c,m.resource_id)&&integer(m.amount,1,100000))&&aggregate(v)!==null;
const own=(s:StrategyState,key:string)=>s.structures.find(b=>b.id===key&&b.side==='player'&&b.hp>0);
const storage=(c:StrategyConfig,b:Structure)=>c.buildings.find(d=>d.id===b.type)?.storage??[];
const capacity=(c:StrategyConfig,b:Structure,key:string)=>storage(c,b).find(r=>r.resource_id===key)?.capacity??0;
const recipe=(c:StrategyConfig,b:Structure)=>c.buildings.find(d=>d.id===b.type)?.recipe;
const area=(c:StrategyConfig,b:Structure)=>{const d=c.buildings.find(d=>d.id===b.type)!;return footprintAt(b,d.width,d.height);};
const emptyStock=():SiteStock=>({stock:{},remaining:0});
const ready=(s:StrategyState,b:Structure|undefined):b is Structure=>!!b&&b.ready<=s.tick;

export function isLogisticsConfig(c:StrategyConfig):boolean {
  const hasSites=c.buildings.some(b=>b.storage!==undefined||b.recipe!==undefined)||c.starting_buildings.some(b=>b.stock!==undefined);
  if(!c.logistics)return !hasSites&&c.goal.kind!=='delivery'&&c.goal.destination===undefined;
  const l=c.logistics;
  if(!object(l)||!integer(l.step_ticks,1,200)||!integer(l.max_carriers,1,MAX_CARRIERS)||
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
    if(b.side!=='player'||!materials(c,b.stock))return false;
    for(const [key,n] of aggregate(b.stock)!)if(n>(c.buildings.find(d=>d.id===b.type)?.storage?.find(r=>r.resource_id===key)?.capacity??0))return false;
  }
  const routeValid=(r:RouteDefinition):boolean=>{
    const a=c.starting_buildings.find(b=>b.id===r.source&&b.side==='player'),b=c.starting_buildings.find(b=>b.id===r.target&&b.side==='player');
    const cap=(type:string)=>c.buildings.find(d=>d.id===type)?.storage?.find(x=>x.resource_id===r.resource_id)?.capacity??0;
    return !!a&&!!b&&a.id!==b.id&&known(c,r.resource_id)&&integer(r.amount,1,Math.min(cap(a.type),cap(b.type)));
  };
  if(l.starting_routes!==undefined&&(!rows<RouteDefinition>(l.starting_routes,0,MAX_ROUTES,routeValid)||new Set(l.starting_routes.map(r=>JSON.stringify([r.source,r.target,r.resource_id]))).size!==l.starting_routes.length))return false;
  if(c.goal.kind==='delivery'){
    const target=c.starting_buildings.find(b=>b.id===c.goal.destination&&b.side==='player');
    return !!target&&known(c,c.goal.resource??'')&&integer(c.goal.amount,1,100000)&&!!c.buildings.find(d=>d.id===target.type)?.storage?.some(r=>r.resource_id===c.goal.resource);
  }
  return c.goal.destination===undefined;
}
export function initialLogistics(c:StrategyConfig):LogisticsState {
  return {sites:Object.fromEntries(c.starting_buildings.filter(b=>b.side==='player'&&c.buildings.find(d=>d.id===b.type)?.storage).map(b=>[b.id,{stock:Object.fromEntries(aggregate(b.stock??[])!),remaining:0}])),
    routes:(c.logistics?.starting_routes??[]).map((r,i)=>({...r,id:'start-'+i})),carriers:[],delivered:{},nextCarrier:1};
}
function clone(l:LogisticsState):LogisticsState {
  return {...l,sites:Object.fromEntries(Object.entries(l.sites).map(([k,v])=>[k,{...v,stock:{...v.stock}}])),routes:l.routes.map(r=>({...r})),carriers:l.carriers.map(p=>({...p})),delivered:Object.fromEntries(Object.entries(l.delivered).map(([k,v])=>[k,{...v}]))};
}
export function reservedInbound(l:LogisticsState,site:string,key:string):number{
  return l.carriers.filter(p=>(p.returning?p.source:p.target)===site&&p.resource_id===key).reduce((n,p)=>n+p.amount,0);
}
function reservedOutput(c:StrategyConfig,b:Structure,site:SiteStock,key:string):number{
  return site.remaining>0?(aggregate(recipe(c,b)?.outputs??[])?.get(key)??0):0;
}
export function freeSpace(c:StrategyConfig,l:LogisticsState,b:Structure,key:string):number{
  const site=l.sites[b.id]??emptyStock();
  return capacity(c,b,key)-(site.stock[key]??0)-reservedInbound(l,b.id,key)-reservedOutput(c,b,site,key);
}
export function siteRecipeStatus(c:StrategyConfig,s:StrategyState,b:Structure):'running'|'ingredients'|'full'|'ready'|'none'{
  const r=recipe(c,b),l=s.logistics,site=l?.sites[b.id];
  if(!r||!site||!l||b.ready>s.tick)return 'none';
  if(site.remaining>0)return 'running';
  const paid=debit(site.stock,r.inputs,key=>known(c,key));
  if(!paid.ok)return 'ingredients';
  for(const [key,amount] of aggregate(r.outputs)!){
    if(capacity(c,b,key)-(paid.resources[key]??0)-reservedInbound(l,b.id,key)<amount)return 'full';
  }
  return 'ready';
}
export function logisticsCommand(c:StrategyConfig,s:StrategyState,cmd:LogisticsCommand):{ok:true;logistics:LogisticsState}|{ok:false;reason:string}{
  if(!s.logistics||!c.logistics)return {ok:false,reason:'unavailable'};
  const l=clone(s.logistics);
  if(cmd.kind==='cancel_route'){
    if(!l.routes.some(r=>r.id===cmd.route))return {ok:false,reason:'route'};
    l.routes=l.routes.filter(r=>r.id!==cmd.route);
    for(const p of l.carriers)if(p.route===cmd.route)p.returning=true;
  }else{
    const a=own(s,cmd.source),b=own(s,cmd.target);
    if(!ready(s,a)||!ready(s,b)||a.id===b.id||!known(c,cmd.resource_id)||!integer(cmd.amount,1,Math.min(capacity(c,a,cmd.resource_id),capacity(c,b,cmd.resource_id))))return {ok:false,reason:'route'};
    if(l.routes.length>=MAX_ROUTES)return {ok:false,reason:'limit'};
    if(l.routes.some(r=>r.source===a.id&&r.target===b.id&&r.resource_id===cmd.resource_id))return {ok:false,reason:'already'};
    l.routes.push({id:'route-'+cmd.seq,source:a.id,target:b.id,resource_id:cmd.resource_id,amount:cmd.amount});
  }
  return {ok:true,logistics:l};
}
function passable(c:StrategyConfig,s:StrategyState,p:Cell):boolean{
  return p.x>=0&&p.x<c.columns&&p.y>=0&&p.y<c.rows&&!c.blocked.some(b=>b.x===p.x&&b.y===p.y)&&!scenarioCellBlocked(s,p)&&!s.structures.some(b=>contains(area(c,b),p));
}
function borders(c:StrategyConfig,s:StrategyState,b:Structure):Cell[]{
  const a=area(c,b),points:Cell[]=[];
  for(let x=a.x;x<a.x+a.columns;x++)points.push({x,y:a.y-1},{x,y:a.y+a.rows});
  for(let y=a.y;y<a.y+a.rows;y++)points.push({x:a.x-1,y},{x:a.x+a.columns,y});
  return points.filter(p=>passable(c,s,p));
}
function routeTo(c:StrategyConfig,s:StrategyState,start:Cell,target:Structure):Cell[]|null{
  return pathBetween([start],borders(c,s,target),p=>passable(c,s,p),c.columns*c.rows)?.slice(1)??null;
}
function departure(c:StrategyConfig,s:StrategyState,a:Structure,b:Structure):Cell|null{
  return pathBetween(borders(c,s,a),borders(c,s,b),p=>passable(c,s,p),c.columns*c.rows)?.[0]??null;
}
export function logisticsRouteStatus(c:StrategyConfig,s:StrategyState,r:DeliveryRoute):'moving'|'returning'|'blocked'|'source'|'full'|'waiting'|'ready' {
  const l=s.logistics!;
  const cargo=l.carriers.find(p=>p.route===r.id);
  if(cargo)return cargo.stalled?'blocked':cargo.returning?'returning':'moving';
  const a=own(s,r.source),b=own(s,r.target);
  if(!ready(s,a)||!ready(s,b))return 'waiting';
  if((l.sites[a.id]?.stock[r.resource_id]??0)<r.amount)return 'source';
  if(freeSpace(c,l,b,r.resource_id)<r.amount)return 'full';
  if(l.carriers.length>=c.logistics!.max_carriers)return 'waiting';
  return departure(c,s,a,b)?'ready':'blocked';
}
/** One deterministic simulation tick. Loading consumes source stock and
 * reserves destination space in the same transaction. Cargo belongs to the
 * visible carrier until deposit or destruction; it is never credited twice. */
export function advanceLogistics(c:StrategyConfig,s:StrategyState):LogisticsState|undefined{
  if(!s.logistics||!c.logistics)return undefined;
  const l=clone(s.logistics);
  for(const key of Object.keys(l.sites))if(!own(s,key))delete l.sites[key];
  for(const key of Object.keys(l.delivered))if(!own(s,key)&&key!==c.goal.destination)delete l.delivered[key];
  for(const b of s.structures)if(b.side==='player'&&storage(c,b).length&&!l.sites[b.id])l.sites[b.id]=emptyStock();
  l.routes=l.routes.filter(r=>own(s,r.source)&&own(s,r.target));
  for(const p of l.carriers){
    if(!p.returning&&!own(s,p.target))p.returning=true;
    const dest=own(s,p.returning?p.source:p.target);
    if(!dest){p.amount=0;continue;} // both sites destroyed, cargo lost
    if(p.nextMove>s.tick)continue;
    p.nextMove=s.tick+c.logistics.step_ticks;
    const path=routeTo(c,s,p,dest);
    if(path===null){p.stalled=true;continue;}
    p.stalled=false;
    if(path.length){p.x=path[0].x;p.y=path[0].y;continue;}
    const site=l.sites[dest.id];
    if(!site){p.amount=0;continue;}
    const room=capacity(c,dest,p.resource_id)-(site.stock[p.resource_id]??0)-reservedOutput(c,dest,site,p.resource_id);
    if(room<p.amount){p.stalled=true;continue;}
    site.stock={...site.stock,[p.resource_id]:(site.stock[p.resource_id]??0)+p.amount};
    if(!p.returning){
      const delivered=l.delivered[dest.id]??{};
      l.delivered[dest.id]={...delivered,[p.resource_id]:Math.min(100000,(delivered[p.resource_id]??0)+p.amount)};
    }
    p.amount=0;
  }
  l.carriers=l.carriers.filter(p=>p.amount>0);
  for(const b of s.structures){
    const r=recipe(c,b),site=l.sites[b.id];
    if(!r||!site||b.ready>s.tick)continue;
    if(site.remaining>0){
      site.remaining--;
      if(site.remaining===0){
        const stock={...site.stock};
        for(const [key,n] of aggregate(r.outputs)!)stock[key]=(stock[key]??0)+n;
        site.stock=stock;
      }
    }else if(siteRecipeStatus(c,{...s,logistics:l},b)==='ready'){
      const paid=debit(site.stock,r.inputs,key=>known(c,key));
      if(paid.ok){site.stock=paid.resources;site.remaining=r.duration_ticks;}
    }
  }
  for(const r of l.routes){
    if(l.carriers.length>=c.logistics.max_carriers)break;
    if(l.carriers.some(p=>p.route===r.id))continue;
    const a=own(s,r.source),b=own(s,r.target);
    if(!ready(s,a)||!ready(s,b)||freeSpace(c,l,b,r.resource_id)<r.amount)continue;
    const site=l.sites[a.id];if(!site||(site.stock[r.resource_id]??0)<r.amount)continue;
    const start=departure(c,s,a,b);if(!start)continue;
    const paid=debit(site.stock,[{resource_id:r.resource_id,amount:r.amount}],key=>known(c,key));
    if(!paid.ok)continue;
    site.stock=paid.resources;
    l.carriers.push({id:l.nextCarrier++,route:r.id,source:a.id,target:b.id,resource_id:r.resource_id,amount:r.amount,...start,nextMove:s.tick+c.logistics.step_ticks,returning:false,stalled:false});
  }
  return l;
}
export function readLogistics(value:unknown,c?:StrategyConfig):value is LogisticsState{
  if(!object(value))return false;
  const l=value as unknown as LogisticsState;
  const balances=(x:unknown)=>object(x)&&Object.keys(x).length<=6&&Object.entries(x).every(([k,n])=>id(k)&&integer(n,0,100000)&&(!c||known(c,k)));
  if(!object(l.sites)||Object.keys(l.sites).length>40||!Object.entries(l.sites).every(([key,v])=>id(key)&&object(v)&&balances(v.stock)&&integer(v.remaining,0,1200))||
    !object(l.delivered)||Object.keys(l.delivered).length>40||!Object.entries(l.delivered).every(([key,v])=>id(key)&&balances(v))||
    !rows<DeliveryRoute>(l.routes,0,MAX_ROUTES,r=>id(r.id)&&id(r.source)&&id(r.target)&&r.source!==r.target&&id(r.resource_id)&&integer(r.amount,1,100000))||
    !rows<Carrier>(l.carriers,0,MAX_CARRIERS,p=>integer(p.id,1,1000000)&&id(p.route)&&id(p.source)&&id(p.target)&&id(p.resource_id)&&integer(p.amount,1,100000)&&integer(p.x,0,19)&&integer(p.y,0,19)&&integer(p.nextMove,0,6200)&&typeof p.returning==='boolean'&&typeof p.stalled==='boolean')||
    !integer(l.nextCarrier,1,1000000)||new Set(l.routes.map(r=>r.id)).size!==l.routes.length||new Set(l.carriers.map(p=>p.id)).size!==l.carriers.length||
    l.carriers.some(p=>p.id>=l.nextCarrier)||new Set(l.carriers.map(p=>p.route)).size!==l.carriers.length)return false;
  return !c||!!c.logistics&&l.carriers.length<=c.logistics.max_carriers;
}
