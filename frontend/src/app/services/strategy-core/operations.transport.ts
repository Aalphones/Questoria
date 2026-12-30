import {freeSpace} from './logistics';
import type {StrategyConfig,StrategyState} from './simulation';
import type {OpsAction,OpsRide,OpsRoute,OpsVehicleRun} from './operations.types';
import {opConfig,opPassable,opPath,opState,ownBuilding,pay,siteFor,startPoint,storageCapacity,takeStock} from './operations.shared';
import {pathBetween,type Cell} from './grid';
import {cloneStrategyForOps} from './operations.shared';

export function initializeVehicles(c:StrategyConfig,s:StrategyState):OpsVehicleRun[]{
  return (opConfig(c)?.vehicles??[]).map(d=>{
    const route=opConfig(c)?.routes?.find(r=>r.id===d.route),index=route?.stations.indexOf(d.home)??0;
    return {id:d.id,...startPoint(c,s,d.home),station:d.home,stationIndex:Math.max(0,index),direction:1,
      phase:route?'dwell':'idle',reservedBy:null,path:[],nextMove:0,due:route?.departure_ticks??0,distance:0,cargo:[],rides:[],reason:null};
  });
}
function nextStation(route:OpsRoute,run:OpsVehicleRun):{index:number;direction:1|-1}{
  let direction=run.direction,index=run.stationIndex+direction;
  if(route.circular){if(index>=route.stations.length)index=0;if(index<0)index=route.stations.length-1;}
  else if(index>=route.stations.length||index<0){direction=direction===1?-1:1;index=run.stationIndex+direction;}
  return {index,direction};
}
function authoredPath(c:StrategyConfig,s:StrategyState,route:OpsRoute,run:OpsVehicleRun,target:string,index:number):Cell[]|null{
  if(!route.waypoints?.length)return opPath(c,s,run,target);
  const reverse=run.stationIndex>index&&!(route.circular&&run.stationIndex===route.stations.length-1&&index===0);
  const segment=reverse?route.waypoints[index]:route.waypoints[run.stationIndex];
  if(!segment?.length)return opPath(c,s,run,target);
  const ordered=reverse?[...segment].reverse():segment;
  // Include connectors from the actual vehicle position and to the station.
  let p:Cell=run;const path:Cell[]=[];
  for(const point of ordered){
    const leg=pathBetween([p],[point],q=>opPassable(c,s,q),c.columns*c.rows);
    if(!leg)return null;
    path.push(...leg.slice(1));p=point;
  }
  const last=opPath(c,s,p,target);return last?[...path,...last]:null;
}
function occupancy(o:NonNullable<ReturnType<typeof opState>>,v:OpsVehicleRun):number{
  return v.cargo.reduce((n,x)=>n+x.amount,0)+o.rides.filter(r=>r.vehicle===v.id&&r.state==='onboard').reduce((n,r)=>n+r.passengers.length,0);
}
export function reserveRideForService(c:StrategyConfig,s:StrategyState,route:string,from:string,to:string,passengers:string[],owner:string):StrategyState|null{
  const o=opState(s),d=opConfig(c)?.routes?.find(x=>x.id===route);
  if(!o||!d||!d.stations.includes(from)||!d.stations.includes(to)||from===to||!passengers.length||passengers.length>40||
    new Set(passengers).size!==passengers.length||o.rides.length>=128||o.rides.some(r=>r.owner===owner||r.state!=='arrived'&&r.state!=='cancelled'&&r.passengers.some(p=>passengers.includes(p))))return null;
  if(!(opConfig(c)?.vehicles??[]).some(v=>v.route===route&&v.capacity>=passengers.length))return null;
  const next=cloneStrategyForOps(s),state=opState(next)!;
  state.rides.push({id:'ride-'+state.nextId++,owner,route,from,to,passengers:[...passengers],vehicle:null,state:'waiting'});return next;
}
export function rideStatus(s:StrategyState,owner:string):OpsRide['state']|null{return opState(s)?.rides.find(r=>r.owner===owner)?.state??null;}
export function releaseRideForService(s:StrategyState,owner:string):StrategyState{
  const ride=opState(s)?.rides.find(r=>r.owner===owner);
  if(!ride||ride.state==='cancelled')return s;
  // An onboard rider remains uniquely attached until a station is reached.
  if(ride.state==='onboard')return s;
  const next=cloneStrategyForOps(s);opState(next)!.rides=opState(next)!.rides.filter(x=>x.owner!==owner);return next;
}
function unload(c:StrategyConfig,s:StrategyState,v:OpsVehicleRun):void{
  const o=opState(s)!;
  for(const ride of o.rides.filter(r=>r.vehicle===v.id&&r.state==='onboard'&&r.to===v.station)){
    ride.state='arrived';ride.vehicle=null;v.rides=v.rides.filter(x=>x!==ride.id);
  }
  for(const cargo of [...v.cargo]){
    if(cargo.target!==v.station)continue;
    const stock=s.logistics?.sites[v.station]?.stock;
    if(!stock||(stock[cargo.resource_id]??0)+cargo.amount>storageCapacity(c,s,v.station,cargo.resource_id)){v.reason='full';continue;}
    s.logistics!.sites[v.station].stock={...stock,[cargo.resource_id]:(stock[cargo.resource_id]??0)+cargo.amount};
    const delivered=s.logistics!.delivered[v.station]??{};
    s.logistics!.delivered[v.station]={...delivered,[cargo.resource_id]:Math.min(100000,(delivered[cargo.resource_id]??0)+cargo.amount)};
    v.cargo=v.cargo.filter(x=>x!==cargo);
  }
}
function load(c:StrategyConfig,s:StrategyState,v:OpsVehicleRun,r:OpsRoute):void{
  const o=opState(s)!,vehicle=opConfig(c)?.vehicles?.find(d=>d.id===v.id);if(!vehicle)return;
  for(const ride of o.rides.filter(x=>x.route===r.id&&x.state==='waiting'&&x.from===v.station).sort((a,b)=>a.id.localeCompare(b.id))){
    if(occupancy(o,v)+ride.passengers.length>vehicle.capacity)continue;
    ride.state='onboard';ride.vehicle=v.id;v.rides.push(ride.id);
  }
  for(const offer of r.cargo??[]){
    if(offer.source!==v.station||v.cargo.some(x=>x.source===offer.source&&x.target===offer.target&&x.resource_id===offer.resource_id))continue;
    const target=ownBuilding(s,offer.target),source=ownBuilding(s,offer.source);
    if(!target||!source||!s.logistics)continue;
    const room=freeSpace(c,s.logistics,target,offer.resource_id);
    const amount=Math.min(offer.amount,room,vehicle.capacity-occupancy(o,v),s.logistics.sites[source.id]?.stock[offer.resource_id]??0);
    if(amount<=0||!takeStock(s,source.id,[{resource_id:offer.resource_id,amount}]))continue;
    v.cargo.push({source:source.id,target:target.id,resource_id:offer.resource_id,amount});
    // Reserve capacity immediately, including another vehicle loading in this same tick.
    const l=s.logistics as typeof s.logistics&{operationsReserved?:Record<string,Record<string,number>>};
    const all=l.operationsReserved??(l.operationsReserved={}),slot=all[target.id]??(all[target.id]={});
    slot[offer.resource_id]=(slot[offer.resource_id]??0)+amount;
  }
}
export function advanceTransport(c:StrategyConfig,s:StrategyState):void{
  const o=opState(s);if(!o)return;
  for(const v of o.vehicles){
    const d=opConfig(c)?.vehicles?.find(x=>x.id===v.id);if(!d)continue;
    if(v.reservedBy)continue;
    const route=opConfig(c)?.routes?.find(r=>r.id===d.route);
    if(v.phase==='returning'){
      if(v.nextMove<=s.tick){
        const path=opPath(c,s,v,d.home);
        if(!path){v.reason='route';continue;}
        const step=path[0];if(step){v.x=step.x;v.y=step.y;v.path=path.slice(1);v.nextMove=s.tick+d.move_ticks;}
        else{v.path=[];v.phase='idle';v.reason=null;}
      }
      continue;
    }
    if(!route)continue;
    if(v.phase==='maintenance'){if(s.tick>=v.due){v.phase='dwell';v.distance=0;v.due=s.tick+route.dwell_ticks;}continue;}
    if(v.phase==='moving'||v.phase==='blocked'&&v.path.length){
      if(v.nextMove>s.tick)continue;
      const following=v.path[0];
      if(following&&!opPassable(c,s,following)){v.phase='blocked';v.reason='route';v.nextMove=s.tick+d.move_ticks;continue;}
      v.phase='moving';v.reason=null;
      if(following){v.x=following.x;v.y=following.y;v.path.shift();v.distance++;v.nextMove=s.tick+d.move_ticks;continue;}
      v.phase='dwell';v.due=s.tick+route.dwell_ticks;unload(c,s,v);continue;
    }
    if(v.phase==='idle'||v.due>s.tick)continue;
    unload(c,s,v);
    if(v.cargo.some(cargo=>cargo.target===v.station)){v.phase='blocked';v.reason='full';continue;}
    if(d.maintenance_after&&v.distance>=d.maintenance_after){v.phase='maintenance';v.due=s.tick+(d.maintenance_ticks??route.dwell_ticks);continue;}
    const target=nextStation(route,v);
    const station=route.stations[target.index],path=authoredPath(c,s,route,v,station,target.index);
    if(!path){v.phase='blocked';v.reason='route';continue;}
    // One section at a time: do not depart onto a path occupied by another
    // vehicle travelling the same section in either direction.
    const occupied=o.vehicles.some(other=>other!==v&&other.path.length&&other.path.some(p=>path.some(q=>p.x===q.x&&p.y===q.y)));
    if(occupied){v.phase='blocked';v.reason='occupied';continue;}
    load(c,s,v,route);
    v.station=station;v.stationIndex=target.index;v.direction=target.direction;v.path=path;v.phase='moving';v.reason=null;v.nextMove=s.tick+d.move_ticks;v.due=s.tick+route.departure_ticks;
  }
  // Rent is an actual once-per-period payment from the same world balance.
  for(const site of opConfig(c)?.sites??[]){
    if(site.rent&&site.rent_ticks&&s.tick%site.rent_ticks===0){
      const building=site.buildings.find(b=>ownBuilding(s,b));
      if(building)pay(c,s,building,site.rent);
    }
  }
}
export function transportAction(c:StrategyConfig,s:StrategyState,a:OpsAction):string|null|undefined{
  if(a.type!=='vehicle_hold')return undefined;
  const v=opState(s)?.vehicles.find(x=>x.id===a.vehicle),d=opConfig(c)?.vehicles?.find(x=>x.id===a.vehicle);
  if(!v||!d?.route||v.reservedBy||v.path.length||v.cargo.length||v.rides.length)return 'vehicle';
  v.phase=a.held?'idle':'dwell';v.due=s.tick+(opConfig(c)?.routes?.find(x=>x.id===d.route)?.dwell_ticks??1);return null;
}
export function recordSale(c:StrategyConfig,s:StrategyState,building:string,amount:number):void{
  const o=opState(s);if(!o)return;const site=siteFor(c,building);o.sales[site]=(o.sales[site]??0)+amount;
}
