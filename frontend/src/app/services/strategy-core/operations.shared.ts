import {structureFootprint,type BuildingRotation} from './structure-geometry';
import {effectiveTerrain,scenarioCellBlocked,fortFor} from './terrain';
import type {Material} from '../../models/economy.types';
import { aggregate } from '../material.rules';
import { contains,pathBetween,type Cell } from './grid';
import {debit} from './ledger';
import type {StrategyConfig,StrategyState,Structure} from './simulation';
import type {OperationsConfig,OperationsState} from './operations.types';

export type OpsConfig=StrategyConfig&{operations?:OperationsConfig};
export type OpsState=StrategyState&{operations?:OperationsState};
export const opConfig=(c:StrategyConfig)=>(c as OpsConfig).operations;
export const opState=(s:StrategyState)=>(s as OpsState).operations;
export const opInteger=(n:unknown,min:number,max:number):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=min&&n<=max;
export const opId=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z_][a-zA-Z0-9_-]{0,47}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v);
export const opText=(v:unknown):v is string=>typeof v==='string'&&!!v.trim()&&v.length<=120;
export const opObject=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export const opAsset=(v:unknown)=>v===undefined||typeof v==='string'&&/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(png|webp|jpe?g|avif)$/i.test(v);
export const opRows=<T>(v:unknown,max:number,guard:(v:T)=>boolean):v is T[]=>Array.isArray(v)&&v.length<=max&&v.every(x=>opObject(x)&&guard(x as T));
export const opUnique=(rows:{id:string}[])=>new Set(rows.map(r=>r.id)).size===rows.length;
export const opRefs=(v:unknown,ids:ReadonlySet<string>,max=64):v is string[]=>Array.isArray(v)&&v.length<=max&&new Set(v).size===v.length&&v.every(x=>typeof x==='string'&&ids.has(x));
export function ownBuilding(s:StrategyState,id:string):Structure|undefined{return s.structures.find(b=>b.id===id&&b.side==='player'&&b.hp>0&&b.ready<=s.tick);}
export function buildingBorders(c:StrategyConfig,b:Cell&{type:string;rotation?:BuildingRotation}):Cell[]{
  const d=c.buildings.find(r=>r.id===b.type);if(!d)return [];
  const area=structureFootprint(c,b),result:Cell[]=[];
  for(let x=area.x;x<area.x+area.columns;x++)result.push({x,y:area.y-1},{x,y:area.y+area.rows});
  for(let y=area.y;y<area.y+area.rows;y++)result.push({x:area.x-1,y},{x:area.x+area.columns,y});
  return result.filter(p=>p.x>=0&&p.x<c.columns&&p.y>=0&&p.y<c.rows);
}
export function civilGround(c:StrategyConfig,s:Pick<StrategyState,'tick'|'structures'|'terrainRuntime'>,p:Cell):boolean{
  if(p.x<0||p.x>=c.columns||p.y<0||p.y>=c.rows||c.blocked.some(b=>b.x===p.x&&b.y===p.y)||scenarioCellBlocked(s,p))return false;
  const b=s.structures.find(b=>{const d=c.buildings.find(x=>x.id===b.type);return !!d&&b.hp>0&&contains(structureFootprint(c,b),p);});
  const fort=b&&b.ready<=s.tick?fortFor(c,b.type):undefined;
  if(fort?.kind==='bridge')return true;
  return effectiveTerrain(c,s,p).surface==='land'&&(!b||fort?.kind==='ramp'||fort?.kind==='gate'&&!!b.open);
}
export function opPassable(c:StrategyConfig,s:StrategyState,p:Cell):boolean{return civilGround(c,s,p);}
export function opPath(c:StrategyConfig,s:StrategyState,from:Cell,to:string):Cell[]|null{
  const target=ownBuilding(s,to);if(!target)return null;
  const points=buildingBorders(c,target);
  return pathBetween([from],points,p=>opPassable(c,s,p),c.columns*c.rows)?.slice(1)??null;
}
export function startPoint(c:StrategyConfig,s:StrategyState,site:string):Cell{
  const b=ownBuilding(s,site);return b?buildingBorders(c,b).find(p=>opPassable(c,s,p))??{x:b.x,y:b.y}:{x:0,y:0};
}
export function siteFor(c:StrategyConfig,building:string):string{return opConfig(c)?.sites?.find(x=>x.buildings.includes(building))?.id??building;}
export const cloneOps=(s:OperationsState):OperationsState=>structuredClone(s);
export function cloneStrategyForOps(s:StrategyState):OpsState{
  return {...s,resources:{...s.resources},...(s.logistics?{logistics:structuredClone(s.logistics)}:{}),...(opState(s)?{operations:cloneOps(opState(s)!)}:{})};
}
export function pay(c:StrategyConfig,s:StrategyState,building:string,cost:number,currency=opConfig(c)?.currency):boolean{
  if(cost===0)return true;if(!currency||!s.resources[currency]||s.resources[currency]<cost)return false;
  const site=opConfig(c)?.sites?.find(x=>x.buildings.includes(building)),state=opState(s);
  if(site?.budget!==undefined&&((state?.expenses[site.id]??0)+cost)>site.budget)return false;
  const paid=debit(s.resources,[{resource_id:currency,amount:cost}],key=>c.resources.some(r=>r.id===key));if(!paid.ok)return false;
  s.resources=paid.resources;const o=opState(s);if(o){const id=siteFor(c,building);o.expenses[id]=(o.expenses[id]??0)+cost;}return true;
}
export function storageCapacity(c:StrategyConfig,s:StrategyState,site:string,key:string):number{
  const b=ownBuilding(s,site);return b?(c.buildings.find(d=>d.id===b.type)?.storage?.find(r=>r.resource_id===key)?.capacity??0):0;
}
export function canTakeStock(s:StrategyState,site:string,materials:readonly Material[]):boolean{
  const totals=aggregate([...materials]);if(!totals)return false;const stock=s.logistics?.sites[site]?.stock;
  return totals.size===0||!!stock&&[...totals].every(([key,n])=>(stock[key]??0)>=n);
}
export function takeStock(s:StrategyState,site:string,materials:readonly Material[]):boolean{
  if(!canTakeStock(s,site,materials))return false;
  const row=s.logistics?.sites[site];
  if(row){const stock={...row.stock};for(const [key,n] of aggregate([...materials])!)stock[key]=(stock[key]??0)-n;row.stock=stock;}return true;
}
export function returnStock(c:StrategyConfig,s:StrategyState,site:string,materials:readonly Material[]):boolean{
  const totals=aggregate([...materials]);if(!totals)return false;const row=s.logistics?.sites[site],stock=row?.stock;
  if(!totals.size)return true;
  if(!stock||[...totals].some(([key,n])=>(stock[key]??0)+n>storageCapacity(c,s,site,key)))return false;
  const next={...stock};for(const [key,n] of totals)next[key]=(next[key]??0)+n;row!.stock=next;return true;
}
