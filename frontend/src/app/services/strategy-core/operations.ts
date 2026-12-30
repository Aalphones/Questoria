import {initialBranches,validBranches,advanceBranches,readBranches} from './operations.branch';
import type {Material} from '../../models/economy.types';
import {aggregate} from '../material.rules';
import { validBoardConfig,isProjectSlot } from '../../features/events/assembly/assembly.rules';
import type {StrategyConfig,StrategyState} from './simulation';
import type { OperationsState,OperationsCommand,OpsAction,OpsNeed,OpsPlacement,OpsFloor,OpsRole,OpsStaff,OpsTask,OpsCalendar,OpsUtilityNode,OpsUtilityLink,OpsSite,OpsRoute,OpsVehicle,OpsInterior,OpsFurniture,OpsProduct,OpsTraining } from './operations.types';
import {cloneStrategyForOps,opAsset,opConfig,opId,opInteger,opObject,opRefs,opRows,opState,opText,opUnique} from './operations.shared';
import {advanceCalendar,advanceStaff,advanceTasks,initializeCalendar,initializeStaff,initializeTasks,staffAction} from './operations.staff';
import {advanceUtility,initUtility,utilityAction} from './operations.utility';
import {advanceTransport,initializeVehicles,transportAction,vehicleCapacity} from './operations.transport';
import {advanceProduction,initialInteriors,initialProducts,interiorAction,validateInteriorLayout} from './operations.interior';
export type {OperationsConfig,OperationsState,OperationsCommand,OpsAction} from './operations.types';
export {availableStaffForService,reserveStaffForService,releaseStaffForService,staffReservationReady,onShift,workerReady} from './operations.staff';
export {opsUtilityReady} from './operations.utility';
export {reserveInteriorForService,releaseInteriorForService,furnitureArea,validateInteriorLayout} from './operations.interior';
export {reserveRideForService,releaseRideForService,rideStatus} from './operations.transport';

const optionalInt=(v:unknown,min:number,max:number)=>v===undefined||opInteger(v,min,max);
const optionalBool=(v:unknown)=>v===undefined||typeof v==='boolean';
const ids=(rows:{id:string}[]|undefined)=>new Set(Array.isArray(rows)?rows.filter(r=>opObject(r)&&typeof r.id==='string').map(r=>r.id):[]);
const acyclic=(rows:{id:string;requires?:string[]}[]):boolean=>{
  const active=new Set<string>(),done=new Set<string>();
  const visit=(r:typeof rows[number]):boolean=>{
    if(active.has(r.id))return false;if(done.has(r.id))return true;active.add(r.id);
    if(!(r.requires??[]).every(k=>{const target=rows.find(x=>x.id===k);return !!target&&visit(target);}))return false;
    active.delete(r.id);done.add(r.id);return true;
  };return rows.every(visit);
};
const rotation=(v:unknown):v is OpsPlacement['rotation']=>v===0||v===90||v===180||v===270;
export function isOperationsConfig(c:StrategyConfig):boolean{
  const o=opConfig(c);if(o===undefined)return true;if(!opObject(o as unknown))return false;
  const houses=new Set(c.starting_buildings.filter(b=>b.side==='player'&&opId(b.id)).map(b=>b.id));
  const resource=new Set(c.resources.map(r=>r.id)),day=o.day_ticks??1200;
  if(!optionalBool(o.calendar_plan)||!optionalInt(o.handover_ticks,0,600)||!opInteger(day,100,100000)||o.currency!==undefined&&!resource.has(o.currency))return false;
  const materials=(v:unknown,site?:string):v is Material[]=>opRows<Material>(v,12,m=>{
    if(!resource.has(m.resource_id)||!opInteger(m.amount,1,100000))return false;
    if(!site)return true;const spawn=c.starting_buildings.find(b=>b.id===site);
    return !!c.logistics&&!!spawn&&(c.buildings.find(b=>b.id===spawn.type)?.storage?.find(s=>s.resource_id===m.resource_id)?.capacity??0)>=m.amount;
  })&&aggregate(v)!==null;
  const roleKeys=ids(o.roles),qualifications=new Set(Array.isArray(o.qualifications)?o.qualifications:[]);
  if(o.roles!==undefined&&(!opRows<OpsRole>(o.roles,24,r=>opId(r.id)&&opText(r.label))||!opUnique(o.roles)))return false;
  if(o.qualifications!==undefined&&(!Array.isArray(o.qualifications)||o.qualifications.length>32||!o.qualifications.every(opId)||qualifications.size!==o.qualifications.length))return false;
  if(o.training!==undefined&&(!opRows<OpsTraining>(o.training,32,t=>qualifications.has(t.qualification)&&opInteger(t.duration_ticks,1,100000)&&opInteger(t.cost,0,100000)&&(!t.cost||!!o.currency)&&(t.roles===undefined||opRefs(t.roles,roleKeys,24)))||new Set(o.training.map(t=>t.qualification)).size!==o.training.length))return false;
  const need=(v:unknown):v is OpsNeed[]=>opRows<OpsNeed>(v,8,n=>roleKeys.has(n.role)&&opInteger(n.count,1,16)&&(n.qualification===undefined||qualifications.has(n.qualification)));
  if(o.staff!==undefined&&(!opRows<OpsStaff>(o.staff,64,r=>opId(r.id)&&opText(r.label)&&roleKeys.has(r.role)&&houses.has(r.home)&&
    (r.qualifications===undefined||opRefs(r.qualifications,qualifications,16))&&optionalInt(r.wage,0,100000)&&optionalInt(r.pay_ticks,1,100000)&&optionalInt(r.move_ticks,1,200)&&optionalInt(r.max_fatigue,1,1000)&&opAsset(r.sprite_asset_id)&&
    opRows<{start:number;end:number;breaks?:{start:number;end:number}[]}>(r.shifts,8,t=>opInteger(t.start,0,day-1)&&opInteger(t.end,t.start+1,day)&&
      (t.breaks===undefined||opRows<{start:number;end:number}>(t.breaks,8,b=>opInteger(b.start,t.start,t.end-1)&&opInteger(b.end,b.start+1,t.end))))&&r.shifts.length>0&&
    r.shifts.every((a,i)=>!r.shifts.some((b,j)=>i!==j&&a.start<b.end&&a.end>b.start)))||!opUnique(o.staff)))return false;
  if((o.staff??[]).some(w=>(w.wage??0)>0)&&!o.currency)return false;
  const taskKeys=ids(o.tasks),vehicleKeys=ids(o.vehicles),calKeys=ids(o.calendar);
  if(o.tasks!==undefined&&(!opRows<OpsTask>(o.tasks,48,t=>opId(t.id)&&opText(t.label)&&houses.has(t.site)&&(t.source===undefined||houses.has(t.source))&&
      opInteger(t.release_tick,0,c.duration_ticks)&&optionalInt(t.deadline_tick,t.release_tick+1,c.duration_ticks)&&opInteger(t.priority,0,100)&&opInteger(t.duration_ticks,1,100000)&&
      (t.requires===undefined||opRefs(t.requires,taskKeys,32))&&need(t.staff)&&(t.materials===undefined||materials(t.materials,t.source??t.site))&&
      (t.vehicle===undefined||vehicleKeys.has(t.vehicle))&&optionalBool(t.auto)&&optionalBool(t.utility)&&optionalBool(t.replace_staff)&&optionalInt(t.escalate_after_ticks,1,6000)&&optionalInt(t.escalated_priority,t.priority,100)&&(t.escalated_priority===undefined||t.escalate_after_ticks!==undefined))||!opUnique(o.tasks)||!acyclic(o.tasks)))return false;
  if(o.calendar!==undefined&&(!opRows<OpsCalendar>(o.calendar,32,e=>opId(e.id)&&opText(e.label)&&houses.has(e.site)&&opInteger(e.start_tick,0,c.duration_ticks)&&
      optionalInt(e.repeat_ticks,1,c.duration_ticks)&&optionalInt(e.occurrences,1,32)&&(e.occurrences===undefined||e.occurrences===1||!!e.repeat_ticks)&&
      opInteger(e.setup_ticks,0,100000)&&opInteger(e.open_ticks,1,100000)&&opInteger(e.teardown_ticks,0,100000)&&optionalInt(e.followup_ticks,0,100000)&&optionalInt(e.lead_ticks,0,6000)&&(e.lead_ticks===undefined||!!o.calendar_plan)&&
      (e.requires===undefined||opRefs(e.requires,calKeys,32))&&optionalInt(e.buffer_ticks,0,100000)&&optionalBool(e.fixed)&&optionalBool(e.replace_staff)&&(e.staff===undefined||need(e.staff))&&
      (e.materials===undefined||materials(e.materials,e.site))&&optionalInt(e.budget,0,100000))||!opUnique(o.calendar)||!acyclic(o.calendar)))return false;
  if((o.calendar??[]).some(e=>(e.budget??0)>0)&&!o.currency)return false;
  if(o.utilities!==undefined){
    const u=o.utilities;if(!opObject(u as unknown)||!opRows<OpsUtilityNode>(u.nodes,64,n=>opId(n.id)&&houses.has(n.building)&&opId(n.medium)&&optionalInt(n.production,0,100000)&&
      optionalInt(n.demand,0,100000)&&optionalInt(n.priority,0,100)&&optionalInt(n.storage,1,100000)&&optionalInt(n.initial,0,n.storage??0)&&optionalBool(n.required)&&
      ((n.production??0)+(n.demand??0)+(n.storage??0)>0))||!opUnique(u.nodes))return false;
    if(!opRows<OpsUtilityLink>(u.links,96,l=>opId(l.id)&&l.from!==l.to&&u.nodes.some(n=>n.id===l.from)&&u.nodes.some(n=>n.id===l.to)&&
        u.nodes.find(n=>n.id===l.from)?.medium===u.nodes.find(n=>n.id===l.to)?.medium&&opInteger(l.capacity,1,100000)&&optionalBool(l.bidirectional)&&optionalBool(l.enabled))||!opUnique(u.links))return false;
  }
  if(o.sites!==undefined&&(!opRows<OpsSite>(o.sites,16,r=>opId(r.id)&&opText(r.label)&&opRefs(r.buildings,houses,40)&&r.buildings.length>0&&
    optionalInt(r.rent,0,100000)&&optionalInt(r.rent_ticks,1,100000)&&(!r.rent||!!r.rent_ticks&&!!o.currency)&&optionalInt(r.demand,0,1000)&&optionalInt(r.budget,0,100000))||!opUnique(o.sites)||
    new Set(o.sites.flatMap(x=>x.buildings)).size!==o.sites.flatMap(x=>x.buildings).length))return false;
  const routeKeys=ids(o.routes);
  if(o.routes!==undefined&&(!opRows<OpsRoute>(o.routes,24,r=>opId(r.id)&&opText(r.label)&&opRefs(r.stations,houses,20)&&r.stations.length>=2&&optionalBool(r.circular)&&optionalBool(r.scheduled)&&(r.segments===undefined||Array.isArray(r.segments)&&r.segments.length===(r.circular?r.stations.length:r.stations.length-1)&&r.segments.every((p,i)=>opObject(p)&&optionalInt(p['speed_ticks'],1,200)&&optionalInt(p['clearance_ticks'],0,600)&&optionalInt(p['max_grade'],0,9)&&optionalBool(p['rail'])&&(!p['rail']||Array.isArray(r.waypoints?.[i])&&!!r.waypoints[i].length&&r.waypoints[i].every((q,j)=>!j||Math.abs(q.x-r.waypoints![i][j-1].x)+Math.abs(q.y-r.waypoints![i][j-1].y)===1))))&&opInteger(r.dwell_ticks,1,100000)&&opInteger(r.departure_ticks,1,100000)&&
    (r.waypoints===undefined||Array.isArray(r.waypoints)&&r.waypoints.length===(r.circular?r.stations.length:r.stations.length-1)&&r.waypoints.every(x=>opRows<{x:number;y:number}>(x,64,p=>opInteger(p.x,0,c.columns-1)&&opInteger(p.y,0,c.rows-1))))&&
    (r.cargo===undefined||opRows<NonNullable<OpsRoute['cargo']>[number]>(r.cargo,16,x=>x.source!==x.target&&r.stations.includes(x.source)&&r.stations.includes(x.target)&&materials([{resource_id:x.resource_id,amount:x.amount}],x.source)&&materials([{resource_id:x.resource_id,amount:x.amount}],x.target))))||!opUnique(o.routes)))return false;
  if(o.vehicles!==undefined&&(!opRows<OpsVehicle>(o.vehicles,24,v=>opId(v.id)&&opText(v.label)&&houses.has(v.home)&&(v.route===undefined||routeKeys.has(v.route)&&o.routes!.find(r=>r.id===v.route)!.stations.includes(v.home))&&opInteger(v.capacity,1,100000)&&opInteger(v.move_ticks,1,200)&&optionalInt(v.maintenance_after,1,100000)&&optionalInt(v.maintenance_ticks,1,100000)&&optionalInt(v.departure_offset_ticks,0,6000)&&(v.departure_offset_ticks===undefined||!!o.routes?.find(r=>r.id===v.route)?.scheduled)&&(v.carriages===undefined||opRows<NonNullable<OpsVehicle['carriages']>[number]>(v.carriages,6,r=>opInteger(r.capacity,1,100000)&&opAsset(r.sprite_asset_id))&&vehicleCapacity(v)<=100000&&!!v.route)&&opAsset(v.sprite_asset_id))||!opUnique(o.vehicles)))return false;
  if((o.tasks??[]).some(t=>t.vehicle&&(o.vehicles?.find(v=>v.id===t.vehicle)?.route||((o.vehicles?.find(v=>v.id===t.vehicle)?.capacity??0)<t.staff.reduce((n,x)=>n+x.count,0)))))return false;
  const point=(p:{x:number;y:number},f:OpsFloor)=>opInteger(p.x,0,f.columns-1)&&opInteger(p.y,0,f.rows-1);
  if(o.interiors!==undefined){
    if(!opRows<OpsInterior>(o.interiors,12,i=>{
      if(!houses.has(i.building)||!opRows<OpsFloor>(i.floors,6,f=>opId(f.id)&&opInteger(f.columns,2,20)&&opInteger(f.rows,2,20)&&opRows(f.entry,12,(p:{x:number;y:number})=>point(p,f))&&
        (f.walls===undefined||opRows(f.walls,400,(p:{x:number;y:number})=>point(p,f)))&&(f.doors===undefined||opRows(f.doors,24,(p:{x:number;y:number})=>point(p,f)))&&opAsset(f.surface_asset_id))||!i.floors.length||!opUnique(i.floors)||
        !i.floors.some(f=>f.entry.length>0)||!opRows<OpsFurniture>(i.furniture,32,d=>opId(d.id)&&opText(d.label)&&opInteger(d.width,1,10)&&opInteger(d.height,1,10)&&opInteger(d.capacity,0,100)&&['north','east','south','west'].includes(d.access)&&
          (d.costs===undefined||materials(d.costs))&&optionalInt(d.clean_ticks,0,100000)&&optionalBool(d.utility)&&opAsset(d.sprite_asset_id))||!opUnique(i.furniture))return false;
      const floor=(id:string)=>i.floors.find(f=>f.id===id);
      if(i.stairs!==undefined&&!opRows<NonNullable<OpsInterior['stairs']>[number]>(i.stairs,16,x=>opObject(x.from as unknown)&&opObject(x.to as unknown)&&x.from.floor!==x.to.floor&&!!floor(x.from.floor)&&!!floor(x.to.floor)&&opObject(x.from.cell as unknown)&&opObject(x.to.cell as unknown)&&point(x.from.cell,floor(x.from.floor)!)&&point(x.to.cell,floor(x.to.floor)!)))return false;
      return opRows<OpsPlacement>(i.initial,48,p=>opId(p.id)&&i.furniture.some(d=>d.id===p.type)&&!!floor(p.floor)&&point(p,floor(p.floor)!)&&rotation(p.rotation)&&(p.group===undefined||opId(p.group)))&&opUnique(i.initial)&&validateInteriorLayout(i,i.initial)===null;
    })||new Set(o.interiors.map(i=>i.building)).size!==o.interiors.length)return false;
  }
  if(o.products!==undefined&&(!opRows<OpsProduct>(o.products,12,p=>opId(p.id)&&opText(p.label)&&houses.has(p.site)&&validBoardConfig(p.board)&&['free_design','assembly','configuration','guided_assembly'].includes(p.board.mode)&&
    opId(p.board.definition_id)&&opInteger(p.board.definition_revision,1,100000)&&!p.board.store_slot&&!p.board.restore_slot&&(p.project_slot===undefined||isProjectSlot(p.project_slot))&&!!p.board.parts?.length&&p.board.parts.length<=48&&
    opRows<OpsProduct['ingredients'][number]>(p.ingredients,96,x=>p.board.parts!.some(part=>part.id===x.part)&&materials([{resource_id:x.resource_id,amount:x.amount}],p.site)&&opInteger(x.cost,0,100000))&&
    p.board.parts.every(part=>p.ingredients.some(i=>i.part===part.id))&&opObject(p.output as unknown)&&materials([p.output],p.site)&&opInteger(p.duration_ticks,1,100000)&&
    (p.staff===undefined||need(p.staff))&&optionalBool(p.replace_staff)&&opInteger(p.price,0,100000)&&optionalInt(p.price_limit,p.price,100000)&&!!(p.currency??o.currency)&&resource.has(p.currency??o.currency!))||!opUnique(o.products)))return false;
  return validBranches(c);
}
export function initialOperations(c:StrategyConfig,s:StrategyState):OperationsState{
  return {...(opConfig(c)?.handover_ticks?{handovers:[]}:{}),...(opConfig(c)?.branches?{branches:initialBranches(c)!}:{}),workers:initializeStaff(c,s),tasks:initializeTasks(c),calendar:initializeCalendar(c),utility:initUtility(c),vehicles:initializeVehicles(c,s),rides:[],
    furniture:initialInteriors(c),revision:initialProducts(),production:[],expenses:{},sales:{},receipts:[],drafts:{},nextId:1};
}
function addReservation(out:Record<string,Record<string,number>>,site:string,m:Material):void{
  const row=out[site]??(out[site]={});row[m.resource_id]=(row[m.resource_id]??0)+m.amount;
}
export function operationReservations(c:StrategyConfig,s:StrategyState):Record<string,Record<string,number>>{
  const o=opState(s),d=opConfig(c),out:Record<string,Record<string,number>>={};if(!o||!d)return out;
  for(const t of o.tasks){
    const def=d.tasks?.find(x=>x.id===t.id);if(!def)continue;for(const m of t.materials)addReservation(out,def.source??def.site,m);
  }
  for(const t of o.calendar){const def=d.calendar?.find(x=>x.id===t.id);if(def)for(const m of t.materials)addReservation(out,def.site,m);}
  for(const p of o.production.filter(p=>p.state==='running')){
    const def=d.products?.find(x=>x.id===p.product);if(!def)continue;
    const held=new Map(aggregate(p.materials)??[]);held.set(def.output.resource_id,Math.max(held.get(def.output.resource_id)??0,def.output.amount));
    for(const [resource_id,amount] of held)addReservation(out,def.site,{resource_id,amount});
  }
  for(const v of o.vehicles)for(const cargo of v.cargo)addReservation(out,cargo.target,{resource_id:cargo.resource_id,amount:cargo.amount});
  return out;
}
export function syncOperationReservations(c:StrategyConfig,s:StrategyState):void{
  if(!s.logistics||!opState(s))return;const l=s.logistics as typeof s.logistics&{operationsReserved?:Record<string,Record<string,number>>};l.operationsReserved=operationReservations(c,s);
}
export function opsReservedInbound(s:StrategyState,site:string,key:string):number{
  return (s.logistics as (typeof s.logistics&{operationsReserved?:Record<string,Record<string,number>>})|undefined)?.operationsReserved?.[site]?.[key]??0;
}
export function advanceOperations(c:StrategyConfig,s:StrategyState):{state:StrategyState}{
  if(!opConfig(c)||!opState(s))return {state:s};
  const next=cloneStrategyForOps(s);advanceUtility(c,next);advanceStaff(c,next);advanceTasks(c,next);advanceCalendar(c,next);advanceBranches(c,next);
  syncOperationReservations(c,next);advanceTransport(c,next);advanceProduction(c,next);syncOperationReservations(c,next);
  return {state:next};
}
export function isOperationsCommand(raw:unknown):raw is OperationsCommand{
  if(!opObject(raw)||raw['kind']!=='operations'||!opInteger(raw['seq'],1,100000)||!opObject(raw['action']))return false;
  const a=raw['action'] as unknown as OpsAction,number=(n:unknown,min=0,max=100000)=>opInteger(n,min,max);
  switch(a.type){
    case 'dispatch':return opId(a.task)&&(a.workers===undefined||Array.isArray(a.workers)&&a.workers.length<=64&&a.workers.every(opId)&&new Set(a.workers).size===a.workers.length);
    case 'cancel_task':return opId(a.task);
    case 'staff_site':return opId(a.worker)&&opId(a.site);
    case 'train':return opId(a.worker)&&opId(a.qualification);
    case 'calendar_delay':return opId(a.event)&&number(a.tick);
    case 'calendar_cancel':return opId(a.event);
    case 'utility_link':return opId(a.link)&&typeof a.enabled==='boolean';
    case 'utility_source':return opId(a.node)&&typeof a.enabled==='boolean';
    case 'vehicle_hold':return opId(a.vehicle)&&typeof a.held==='boolean';
    case 'furniture_place':case 'furniture_move':return opId(a.building)&&opId(a.part)&&opId(a.floor)&&number(a.x,0,19)&&number(a.y,0,19)&&rotation(a.rotation);
    case 'furniture_remove':return opId(a.building)&&opId(a.part);
    case 'product_draft':return opId(a.product)&&typeof a.result==='string'&&a.result.length<=16000;
    case 'product_revision':return opId(a.product)&&typeof a.result==='string'&&a.result.length<=16000&&number(a.price);
    case 'product_import':return opId(a.product)&&isProjectSlot(a.slot)&&number(a.revision,1,1000000000)&&typeof a.result==='string'&&a.result.length<=16000&&number(a.price);
    case 'produce':return opId(a.product)&&number(a.revision,1,24);
    case 'cancel_production':case 'sell':return opId(a.id);
    default:return false;
  }
}
export function operationsCommand(c:StrategyConfig,s:StrategyState,cmd:OperationsCommand):{ok:true;state:StrategyState}|{ok:false;reason:string}{
  if(!opConfig(c)||!opState(s)||!isOperationsCommand(cmd))return {ok:false,reason:'operations'};
  const next=cloneStrategyForOps(s);const a=cmd.action;
  let result=staffAction(c,next,a);
  if(result===undefined)result=utilityAction(c,next,a);if(result===undefined)result=transportAction(c,next,a);if(result===undefined)result=interiorAction(c,next,a);
  if(result!==null)return {ok:false,reason:result??'operations'};
  syncOperationReservations(c,next);
  if(JSON.stringify({...next,history:[...s.history,cmd]}).length>180000)return {ok:false,reason:'limit'};
  return {ok:true,state:next};
}
/** A snapshot is only used after full deterministic replay; reject malformed
 * containers and excessive cardinality before that comparison. */
export function readOperations(raw:unknown,c?:StrategyConfig):raw is OperationsState{
  if(!opObject(raw))return false;const o=raw as unknown as OperationsState;
  if(!opRows(o.workers,64,x=>opObject(x))||!opRows(o.tasks,48,x=>opObject(x))||!opRows(o.calendar,32,x=>opObject(x))||
    !opRows(o.vehicles,24,x=>opObject(x))||!opRows(o.rides,128,x=>opObject(x))||!opRows(o.revision,24,x=>opObject(x))||!opRows(o.production,48,x=>opObject(x))||
    !opObject(o.utility)||!opObject(o.furniture)||Object.keys(o.furniture).length>12||!Object.values(o.furniture).every(x=>opRows(x,48,y=>opObject(y)))||
    !opObject(o.expenses)||!opObject(o.sales)||!opObject(o.drafts)||Object.keys(o.drafts).length>12||!Object.values(o.drafts).every(x=>typeof x==='string'&&x.length<=16000)||
    !Array.isArray(o.receipts)||o.receipts.length>128||!opInteger(o.nextId,1,100000))return false;
  if(o.branches!==undefined?!readBranches(o.branches,c):!!c&&!!opConfig(c)?.branches)return false;
  if(o.handovers!==undefined){
    if(!opRows<NonNullable<OperationsState['handovers']>[number]>(o.handovers,64,h=>typeof h.owner==='string'&&h.owner.length<=128&&opId(h.site)&&opInteger(h.remaining,1,600)&&Array.isArray(h.outgoing)&&Array.isArray(h.incoming)&&h.outgoing.length<=64&&h.incoming.length<=64&&new Set(h.outgoing).size===h.outgoing.length&&new Set(h.incoming).size===h.incoming.length&&[...h.outgoing,...h.incoming].every(id=>o.workers.some(w=>w.id===id&&w.reservedBy===h.owner)))||new Set(o.handovers.map(h=>h.owner)).size!==o.handovers.length||c&&!opConfig(c)?.handover_ticks)return false;
  }else if(c&&opConfig(c)?.handover_ticks)return false;
  const point=(p:{x:number;y:number})=>opInteger(p.x,0,c?c.columns-1:127)&&opInteger(p.y,0,c?c.rows-1:127);
  if(o.vehicles.some(v=>!optionalInt(v.segment,0,19)||!optionalInt(v.clearanceUntil,0,1000000)||(v.track!==undefined&&!opRows(v.track,16384,point))||(v.trail!==undefined&&!opRows(v.trail,6,point))||v.segment!==undefined&&!v.track?.length))return false;
  if(o.tasks.some(t=>!optionalInt(t.waitSince,0,100000)||!optionalBool(t.escalated)))return false;
  if(o.calendar.some(e=>!optionalBool(e.prepared)||e.completedRuns!==undefined&&(!opRows(e.completedRuns,32,(r:{occurrence:number;end:number})=>opInteger(r.occurrence,0,31)&&opInteger(r.end,0,100000))||new Set(e.completedRuns.map(r=>r.occurrence)).size!==e.completedRuns.length)))return false;
  return !c||!!opConfig(c);
}
export function isOperationsGoal(c:StrategyConfig):boolean{
  const g=c.goal as typeof c.goal&{kind:string;task?:string;event?:string;product?:string};
  if(g.kind!=='operations')return true;
  const o=opConfig(c);if(!o)return false;
  const keys=[g.task,g.event,g.product].filter(x=>x!==undefined);
  if(keys.length!==1)return keys.length===0&&!!o.tasks?.length;
  return g.task!==undefined?!!o.tasks?.some(t=>t.id===g.task):g.event!==undefined?!!o.calendar?.some(t=>t.id===g.event):!!o.products?.some(t=>t.id===g.product)&&opInteger(g.amount,1,48);
}
export function operationsGoalReached(c:StrategyConfig,s:StrategyState):boolean{
  const o=opState(s),g=c.goal as typeof c.goal&{task?:string;event?:string;product?:string};if(!o)return false;
  if(g.task)return o.tasks.some(t=>t.id===g.task&&t.phase==='done');
  if(g.event)return o.calendar.some(t=>t.id===g.event&&t.phase==='done');
  if(g.product)return o.production.filter(p=>p.product===g.product&&(p.state==='done'||p.state==='sold')).length>=(g.amount??1);
  return !!o.tasks.length&&o.tasks.every(t=>t.phase==='done');
}
