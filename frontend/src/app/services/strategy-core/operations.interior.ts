import {handoverCrew} from './operations.staff';
import {aggregate} from '../material.rules';
import {debit} from './ledger';
import {contains,footprintAt,placementProblem,cellKey,type Cell} from './grid';
import {freeSpace} from './logistics';
import {assemblyResult,checkBoard,restoredBoard} from '../../features/events/assembly/assembly.rules';
import type {StrategyConfig,StrategyState} from './simulation';
import type {OpsAction,OpsFurniture,OpsFurnitureRun,OpsInterior,OpsPlacement,OpsProduct} from './operations.types';
import {canTakeStock,cloneStrategyForOps,opConfig,opState,ownBuilding,returnStock,storageCapacity,takeStock} from './operations.shared';
import {opsUtilityReady} from './operations.utility';
import {releaseWorkers,staffReservationReady,bindProductionStaff,replaceCrew} from './operations.staff';
import {recordSale} from './operations.transport';

function definition(c:StrategyConfig,building:string):OpsInterior|undefined{return opConfig(c)?.interiors?.find(i=>i.building===building);}
export function furnitureArea(p:OpsPlacement,d:OpsFurniture){
  return footprintAt(p,p.rotation%180===0?d.width:d.height,p.rotation%180===0?d.height:d.width);
}
function accessPoints(p:OpsPlacement,d:OpsFurniture):Cell[]{
  const a=furnitureArea(p,d),dirs=['north','east','south','west'],side=dirs[(dirs.indexOf(d.access)+p.rotation/90)%4],result:Cell[]=[];
  if(side==='north'||side==='south')for(let x=a.x;x<a.x+a.columns;x++)result.push({x,y:side==='north'?a.y-1:a.y+a.rows});
  else for(let y=a.y;y<a.y+a.rows;y++)result.push({x:side==='west'?a.x-1:a.x+a.columns,y});
  return result;
}
const includes=(cells:readonly Cell[]|undefined,p:Cell)=>cells?.some(q=>q.x===p.x&&q.y===p.y)??false;
export function validateInteriorLayout(i:OpsInterior,placed:readonly OpsPlacement[]):string|null{
  const catalog=new Map(i.furniture.map(d=>[d.id,d])),levels=new Map(i.floors.map(f=>[f.id,f]));
  const onFloor=(floor:string,p:Cell)=>{const f=levels.get(floor);return !!f&&p.x>=0&&p.x<f.columns&&p.y>=0&&p.y<f.rows;};
  const fixed=(floor:string,p:Cell)=>{const f=levels.get(floor)!;return includes(f.entry,p)||includes(f.doors,p)||(i.stairs??[]).some(a=>(a.from.floor===floor&&includes([a.from.cell],p))||(a.to.floor===floor&&includes([a.to.cell],p)));};
  const walkable=(floor:string,p:Cell)=>onFloor(floor,p)&&(!includes(levels.get(floor)!.walls,p)||includes(levels.get(floor)!.doors,p))&&
    !placed.some(row=>row.floor===floor&&catalog.has(row.type)&&contains(furnitureArea(row,catalog.get(row.type)!),p));
  for(const p of placed){
    const d=catalog.get(p.type);if(!d||!levels.has(p.floor))return 'furniture';
    const problem=placementProblem(furnitureArea(p,d),q=>!onFloor(p.floor,q)||fixed(p.floor,q)||includes(levels.get(p.floor)!.walls,q)?'terrain':null,
      q=>placed.some(row=>row!==p&&row.floor===p.floor&&catalog.has(row.type)&&contains(furnitureArea(row,catalog.get(row.type)!),q)));
    if(problem)return problem;
  }
  const queue:{floor:string;cell:Cell}[]=[],seen=new Set<string>();
  const push=(floor:string,cell:Cell)=>{const key=floor+':'+cellKey(cell.x,cell.y);if(!seen.has(key)&&walkable(floor,cell)){seen.add(key);queue.push({floor,cell});}};
  for(const f of i.floors)for(const entry of f.entry)push(f.id,entry);
  for(const {floor,cell} of queue){for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]])push(floor,{x:cell.x+dx,y:cell.y+dy});
    for(const stair of i.stairs??[]){
      if(stair.from.floor===floor&&includes([stair.from.cell],cell))push(stair.to.floor,stair.to.cell);
      if(stair.to.floor===floor&&includes([stair.to.cell],cell))push(stair.from.floor,stair.from.cell);
    }
  }
  if(!queue.length)return 'entry';
  for(const f of i.floors)for(const door of f.doors??[])if(!seen.has(f.id+':'+cellKey(door.x,door.y)))return 'door';
  for(const p of placed){const d=catalog.get(p.type)!;if(!accessPoints(p,d).some(q=>seen.has(p.floor+':'+cellKey(q.x,q.y))))return 'access';}
  return null;
}
export function initialInteriors(c:StrategyConfig):Record<string,OpsFurnitureRun[]>{
  return Object.fromEntries((opConfig(c)?.interiors??[]).map(i=>[i.building,i.initial.map(p=>({...p,uses:[],cleanUntil:0}))]));
}
export function reserveInteriorForService(c:StrategyConfig,s:StrategyState,site:string,object:string,owner:string,count:number):StrategyState|null{
  const o=opState(s),d=definition(c,site),item=o?.furniture[site]?.find(x=>x.id===object),part=d?.furniture.find(x=>x.id===item?.type);
  if(!o||!item||!part||!ownBuilding(s,site)||!Number.isSafeInteger(count)||count<1)return null;
  const group=(o.furniture[site]??[]).filter(x=>x.id===item.id||!!item.group&&x.group===item.group);
  const available=group.filter(x=>x.cleanUntil<=s.tick&&!x.uses.some(u=>u.owner===owner)).map(x=>{
    const def=d!.furniture.find(p=>p.id===x.type)!;
    return {item:x,room:def.utility!==false&&!opsUtilityReady(s,site)?0:Math.max(0,def.capacity-x.uses.reduce((n,u)=>n+u.count,0))};
  });
  if(group.some(x=>x.uses.some(u=>u.owner===owner))||available.reduce((n,x)=>n+x.room,0)<count)return null;
  const next=cloneStrategyForOps(s);let remaining=count;
  for(const entry of available){const n=Math.min(remaining,entry.room);if(n){opState(next)!.furniture[site].find(x=>x.id===entry.item.id)!.uses.push({owner,count:n});remaining-=n;}if(!remaining)break;}
  return next;
}
export function releaseInteriorForService(c:StrategyConfig,s:StrategyState,owner:string):StrategyState{
  const o=opState(s);if(!o||!Object.values(o.furniture).some(rows=>rows.some(p=>p.uses.some(u=>u.owner===owner))))return s;
  const next=cloneStrategyForOps(s);
  for(const [building,rows] of Object.entries(opState(next)!.furniture))for(const item of rows){
    if(!item.uses.some(u=>u.owner===owner))continue;item.uses=item.uses.filter(u=>u.owner!==owner);
    if(!item.uses.length)item.cleanUntil=s.tick+(definition(c,building)?.furniture.find(d=>d.id===item.type)?.clean_ticks??0);
  }
  return next;
}
function furnitureAction(c:StrategyConfig,s:StrategyState,a:OpsAction):string|null|undefined{
  if(!['furniture_place','furniture_move','furniture_remove'].includes(a.type))return undefined;
  if(a.type!=='furniture_place'&&a.type!=='furniture_move'&&a.type!=='furniture_remove')return 'furniture';
  const o=opState(s)!,d=definition(c,a.building),list=o.furniture[a.building];if(!d||!list||!ownBuilding(s,a.building))return 'building';
  if(a.type==='furniture_remove'){
    const item=list.find(p=>p.id===a.part);if(!item||item.uses.length||item.cleanUntil>s.tick)return 'busy';
    const remaining=list.filter(x=>x!==item);const error=validateInteriorLayout(d,remaining);if(error)return error;o.furniture[a.building]=remaining;return null;
  }
  const prior=a.type==='furniture_move'?list.find(p=>p.id===a.part):undefined;
  const part=d.furniture.find(x=>x.id===(prior?.type??a.part));
  if(!part||a.type==='furniture_move'&&(!prior||prior.uses.length>0||prior.cleanUntil>s.tick)||list.length>=48&&a.type==='furniture_place')return 'busy';
  const next:OpsFurnitureRun={id:prior?.id??'furn-'+o.nextId,type:part.id,x:a.x,y:a.y,floor:a.floor,rotation:a.rotation,...(prior?.group?{group:prior.group}:{}),uses:[],cleanUntil:0};
  const placed=[...list.filter(x=>x!==prior),next];const error=validateInteriorLayout(d,placed);if(error)return error;
  if(a.type==='furniture_place'){
    const paid=debit(s.resources,part.costs??[],key=>c.resources.some(x=>x.id===key));if(!paid.ok)return paid.error;
    s.resources=paid.resources;o.nextId++;
  }
  o.furniture[a.building]=placed;return null;
}
export function initialProducts():NonNullable<ReturnType<typeof opState>>['revision']{
  return []; // No material is consumed merely by defining or editing a recipe.
}
function parseProduct(c:StrategyConfig,id:string,result:string,price:number){
  const d=opConfig(c)?.products?.find(p=>p.id===id);if(!d||result.length>16000||price>(d.price_limit??d.price))return null;
  const restored=restoredBoard({...d.board,restore:result});
  if(!restored||!checkBoard(d.board,restored))return null;
  const materials=[] as {resource_id:string;amount:number}[];let unitCost=0;
  for(const item of restored){
    const recipe=d.ingredients.filter(i=>i.part===item.part);if(!recipe.length)return null;
    for(const i of recipe){materials.push({resource_id:i.resource_id,amount:i.amount});unitCost+=i.cost;}
  }
  const totals=aggregate(materials);if(!totals||unitCost>1000000||!restored.length)return null;
  return {d,result:assemblyResult(d.board,restored),materials:[...totals].map(([resource_id,amount])=>({resource_id,amount})),unitCost,price};
}
function productDef(c:StrategyConfig,id:string):OpsProduct|undefined{return opConfig(c)?.products?.find(p=>p.id===id);}
function productionAction(c:StrategyConfig,s:StrategyState,a:OpsAction):string|null|undefined{
  const o=opState(s)!;
  switch(a.type){
    case 'product_draft':{
      const d=productDef(c,a.product);if(!d||a.result.length>16000)return 'recipe';
      const restored=restoredBoard({...d.board,restore:a.result});if(!restored)return 'recipe';
      o.drafts[d.id]=assemblyResult(d.board,restored);return null;
    }
    case 'product_revision':{
      const p=parseProduct(c,a.product,a.result,a.price);if(!p||o.revision.length>=24)return 'recipe';
      const {d,result,materials,unitCost,price}=p;
      const previous=o.revision.filter(x=>x.product===d.id).at(-1);
      if(previous?.result===result&&previous.price===price)return null;
      o.revision.push({product:d.id,revision:(previous?.revision??0)+1,result,materials,unitCost,price});delete o.drafts[d.id];return null;
    }
    case 'product_import':{
      const p=parseProduct(c,a.product,a.result,a.price);
      if(!p||p.d.project_slot!==a.slot||o.revision.length>=24)return 'recipe';
      // A receipt is unique to an authored receiver and source revision.
      // Reusing the same blueprint never creates inventory or another revision.
      const prior=o.revision.find(x=>x.product===a.product&&x.source?.slot===a.slot&&x.source.revision===a.revision);
      if(prior)return 'imported';
      const newest=o.revision.filter(x=>x.product===a.product&&x.source?.slot===a.slot).at(-1);
      if(newest?.source&&newest.source.revision>=a.revision)return 'stale_project';
      const previous=o.revision.filter(x=>x.product===a.product).at(-1);
      o.revision.push({product:a.product,revision:(previous?.revision??0)+1,result:p.result,materials:p.materials,unitCost:p.unitCost,price:p.price,source:{slot:a.slot,revision:a.revision}});
      return null;
    }
    case 'produce':{
      const d=productDef(c,a.product),r=o.revision.find(x=>x.product===a.product&&x.revision===a.revision);
      if(!d||!r||!ownBuilding(s,d.site)||!opsUtilityReady(s,d.site)||!s.logistics||o.production.length>=48||!canTakeStock(s,d.site,r.materials))return 'materials';
      const building=ownBuilding(s,d.site)!;
      // Input escrow retains refund room and the output has its own reservation.
      const same=aggregate(r.materials)?.get(d.output.resource_id)??0;
      if(freeSpace(c,s.logistics,building,d.output.resource_id)+same<Math.max(same,d.output.amount))return 'full';
      const id='prod-'+o.nextId,crew=bindProductionStaff(c,s,d.site,d.staff??[],id);
      if(!crew)return 'staff';
      if(!takeStock(s,d.site,r.materials)){releaseWorkers(c,s,id);return 'materials';}
      o.nextId++;o.production.push({id,product:d.id,revision:r.revision,remaining:d.duration_ticks,materials:r.materials.map(m=>({...m})),price:r.price,state:'running',reason:null});return null;
    }
    case 'cancel_production':{
      const p=o.production.find(x=>x.id===a.id&&x.state==='running'),d=p&&productDef(c,p.product);
      if(!p||!d)return 'production';if(ownBuilding(s,d.site)&&!returnStock(c,s,d.site,p.materials))return 'full';
      releaseWorkers(c,s,p.id);p.materials=[];p.state='cancelled';return null;
    }
    case 'sell':{
      const p=o.production.find(x=>x.id===a.id&&x.state==='done'),d=p&&productDef(c,p.product),currency=d?.currency??opConfig(c)?.currency;
      if(!p||!d||!currency||!canTakeStock(s,d.site,[d.output]))return 'sale';
      const cap=c.resources.find(r=>r.id===currency)?.capacity??0;if((s.resources[currency]??0)+p.price>cap)return 'full';
      takeStock(s,d.site,[d.output]);s.resources={...s.resources,[currency]:(s.resources[currency]??0)+p.price};
      p.state='sold';recordSale(c,s,d.site,p.price);return null;
    }
    default:return undefined;
  }
}
export function advanceProduction(c:StrategyConfig,s:StrategyState):void{
  const o=opState(s);if(!o)return;
  for(const p of o.production.filter(x=>x.state==='running')){
    const d=productDef(c,p.product)!;
    const expected=(d.staff??[]).reduce((n,r)=>n+r.count,0);
    let ready=staffReservationReady(c,s,p.id,expected);
    if(d.replace_staff&&opConfig(c)?.handover_ticks)ready=handoverCrew(c,s,d.site,d.staff??[],p.id,true).ready;
    else if(!ready&&d.replace_staff){replaceCrew(c,s,d.site,d.staff??[],p.id,false);ready=staffReservationReady(c,s,p.id,expected);}
    if(!ownBuilding(s,d.site)||!opsUtilityReady(s,d.site)||!ready){p.reason='staff_or_utility';continue;}
    p.reason=null;if(p.remaining>0)p.remaining--;
    if(p.remaining>0)continue;
    const stock=s.logistics?.sites[d.site]?.stock;
    if(!stock||(stock[d.output.resource_id]??0)+d.output.amount>storageCapacity(c,s,d.site,d.output.resource_id)){p.reason='full';continue;}
    s.logistics!.sites[d.site].stock={...stock,[d.output.resource_id]:(stock[d.output.resource_id]??0)+d.output.amount};
    p.state='done';p.materials=[];releaseWorkers(c,s,p.id);
  }
}
export function interiorAction(c:StrategyConfig,s:StrategyState,a:OpsAction):string|null|undefined{
  const f=furnitureAction(c,s,a);return f===undefined?productionAction(c,s,a):f;
}
