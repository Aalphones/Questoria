import type {Material} from '../../models/economy.types';
import {aggregate} from '../material.rules';
import {contains,footprintAt,placementProblem,pathTo,type Cell} from './grid';
import {debit} from './ledger';
import {buildingDimensions,combinedInvestment,isBuildingRotation,rotationAllowed,structureFootprint,type BuildingConstruction,type BuildingRotation,type BuildingUpgrade} from './structure-geometry';
import {buildGround,canOccupy,initialTerrainStructure,movementRoute,terrainTroopOccupies,type Level} from './terrain';
import {factionTypeAllowed,factionUnlocked,researchForSide} from './development';
import {reservedInbound} from './logistics';
import type {StrategyBuilding,StrategyConfig,StrategyState,Structure,Troop} from './simulation';

export type ConstructionCommand=
  | {kind:'building_rotate';seq:number;structure:string;rotation:BuildingRotation}
  | {kind:'building_demolish';seq:number;structure:string}
  | {kind:'building_upgrade';seq:number;structure:string;to:string}
  | {kind:'building_rally';seq:number;structure:string;point:(Cell&{level?:Level})|null};
const int=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(v)&&!['constructor','prototype'].includes(v);
const raster=(v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(png|webp|jpe?g|avif)$/i.test(v);
const keys=(v:object,allowed:string[])=>Object.keys(v).every(k=>allowed.includes(k));
export function isConstructionConfig(c:StrategyConfig):boolean{
  const catalog=c.buildings;
  const materials=(v:unknown):v is Material[]=>Array.isArray(v)&&v.length<=6&&v.every(m=>object(m)&&id(m['resource_id'])&&c.resources.some(r=>r.id===m['resource_id'])&&int(m['amount'],1,100000))&&aggregate(v as Material[])!==null;
  for(const d of catalog){
    const rules=d.construction;if(rules===undefined)continue;
    if(!object(rules as unknown)||!keys(rules,['orientations','demolish_refund_percent','upgrades','rally']))return false;
    if(rules.orientations!==undefined&&(!Array.isArray(rules.orientations)||rules.orientations.length>4||
      new Set(rules.orientations.map(o=>o?.angle)).size!==rules.orientations.length||!rules.orientations.every(o=>object(o as unknown)&&keys(o,['angle','sprite_asset_id'])&&isBuildingRotation(o.angle)&&
      (o.sprite_asset_id===undefined||raster(o.sprite_asset_id))&&(o.angle===0||!d.sprite_asset_id||raster(o.sprite_asset_id)))))return false;
    if(rules.demolish_refund_percent!==undefined&&!int(rules.demolish_refund_percent,0,100))return false;
    if(rules.rally!==undefined&&(typeof rules.rally!=='boolean'||rules.rally&&!d.trains?.length))return false;
    if(rules.upgrades!==undefined&&(!Array.isArray(rules.upgrades)||rules.upgrades.length>8||new Set(rules.upgrades.map(u=>u?.to)).size!==rules.upgrades.length||
      !rules.upgrades.every(u=>object(u as unknown)&&keys(u,['to','costs','duration_ticks'])&&id(u.to)&&u.to!==d.id&&catalog.some(b=>b.id===u.to)&&materials(u.costs)&&int(u.duration_ticks,1,1200))))return false;
  }
  const active=new Set<string>(),done=new Set<string>();
  const visit=(d:StrategyBuilding):boolean=>{if(active.has(d.id))return false;if(done.has(d.id))return true;active.add(d.id);
    if(!(d.construction?.upgrades??[]).every(u=>visit(catalog.find(b=>b.id===u.to)!)))return false;active.delete(d.id);done.add(d.id);return true;};
  return catalog.every(visit)&&c.starting_buildings.every(b=>rotationAllowed(catalog.find(d=>d.id===b.type),b.rotation))&&c.starting_units.every(u=>u.rotation===undefined);
}
export function validConstructionRecord(raw:unknown):raw is ConstructionCommand{
  if(!object(raw)||!id(raw['structure'])||!int(raw['seq'],1,100000))return false;
  const fields=(names:string[])=>keys(raw,['kind','seq','tick','structure',...names]);
  switch(raw['kind']){
    case 'building_rotate':return fields(['rotation'])&&isBuildingRotation(raw['rotation']);
    case 'building_demolish':return fields([]);
    case 'building_upgrade':return fields(['to'])&&id(raw['to']);
    case 'building_rally':{
      const p=raw['point'];return fields(['point'])&&(p===null||object(p)&&keys(p,['x','y','level'])&&int(p['x'],0,19)&&int(p['y'],0,19)&&(p['level']===undefined||p['level']===0||p['level']===1));
    }
    default:return false;
  }
}
export function validStructureConstruction(b:Structure,c?:StrategyConfig):boolean{
  if(b.rotation!==undefined&&(!isBuildingRotation(b.rotation)||c&&!rotationAllowed(c.buildings.find(d=>d.id===b.type),b.rotation)))return false;
  if(b.rally!==undefined&&(!object(b.rally as unknown)||!int(b.rally.x,0,c?c.columns-1:19)||!int(b.rally.y,0,c?c.rows-1:19)||(b.rally.level!==undefined&&b.rally.level!==0&&b.rally.level!==1)||c&&!c.buildings.find(d=>d.id===b.type)?.construction?.rally))return false;
  if(b.invested!==undefined&&(!Array.isArray(b.invested)||b.invested.length>6||!b.invested.every(m=>object(m)&&id(m.resource_id)&&int(m.amount,1,1200000)&&(!c||c.resources.some(r=>r.id===m.resource_id)))||
    new Set(b.invested.map(m=>m.resource_id)).size!==b.invested.length))return false;
  return true;
}
interface LocalCarrier{x:number;y:number;source:string;target:string}
function enemyCarriers(s:StrategyState):readonly LocalCarrier[]{
  const local=(s as unknown as {opponentLocal?:{logistics?:{carriers?:LocalCarrier[]};carriers?:LocalCarrier[]};opponent?:{local?:{logistics?:{carriers?:LocalCarrier[]};carriers?:LocalCarrier[]}}});
  return local.opponentLocal?.logistics?.carriers??local.opponentLocal?.carriers??local.opponent?.local?.logistics?.carriers??local.opponent?.local?.carriers??[];
}
const same=(a:Cell,b:Cell)=>a.x===b.x&&a.y===b.y;
export function civilianOccupied(s:StrategyState,p:Cell):boolean{
  return !!s.management?.visitors.some(v=>same(v,p))||!!s.operations?.workers.some(w=>same(w,p)&&!w.carriedBy)||
    !!s.operations?.vehicles.some(v=>same(v,p))||!!s.logistics?.carriers.some(v=>same(v,p))||enemyCarriers(s).some(v=>same(v,p));
}
function referencesBuilding(c:StrategyConfig,id:string,demolishing:boolean):boolean{
  // These instance-bound definitions do not have a safe relocation contract.
  // Leave them intact until the creator explicitly updates the definition.
  if(demolishing&&c.protect===id||c.goal.destination===id||c.scenario?.goals.some(g=>('entity' in g&&g.entity===id)||('site' in g&&g.site===id)))return true;
  if(c.logistics?.plans?.some(p=>p.stops.some(s=>s.site===id)))return true;
  if(c.management?.offers.some(o=>o.site===id||o.ride?.from===id||o.ride?.to===id))return true;
  const o=c.operations;
  return !!(o?.staff?.some(w=>w.home===id)||o?.tasks?.some(t=>t.site===id||t.source===id)||o?.calendar?.some(e=>e.site===id)||
    o?.utilities?.nodes.some(n=>n.building===id)||o?.sites?.some(s=>s.buildings.includes(id))||o?.routes?.some(r=>r.stations.includes(id))||
    o?.vehicles?.some(v=>v.home===id)||o?.interiors?.some(i=>i.building===id)||o?.products?.some(p=>p.site===id));
}
export function buildingEditReason(c:StrategyConfig,s:StrategyState,b:Structure,demolishing=true):string|null{
  if(b.side!=='player'||b.hp<=0||b.ready>s.tick)return 'unavailable';
  if(referencesBuilding(c,b.id,demolishing))return 'protected';
  if((s as unknown as {opponentLocal?:{logistics?:{sites?:Record<string,{stock:Record<string,number>}>}}}).opponentLocal?.logistics?.sites?.[b.id])return 'stock_reserved';
  if(b.training||s.bolts.some(p=>p.target===b.id||p.source===b.id))return 'active_reservation';
  const site=s.logistics?.sites[b.id];
  if(site?.remaining||site&&Object.values(site.stock).some(n=>n>0)||s.logistics&&c.resources.some(r=>reservedInbound(s.logistics!,b.id,r.id)>0))return 'stock_reserved';
  if(s.logistics?.routes.some(r=>r.source===b.id||r.target===b.id)||s.logistics?.carriers.some(p=>p.source===b.id||p.target===b.id)||enemyCarriers(s).some(p=>p.source===b.id||p.target===b.id))return 'active_reservation';
  if((s.civic?.homes[b.id]?.residents??0)>0||(s.economy?.jobs[b.id]?.workers??0)>0)return 'people_present';
  if(researchForSide(s,b.side)?.queue.some(job=>c.research?.find(t=>t.id===job.id)?.facility===b.type))return 'active_reservation';
  if(s.operations?.workers.some(w=>w.site===b.id||w.home===b.id)||s.operations?.vehicles.some(v=>v.station===b.id))return 'people_present';
  const area=structureFootprint(c,b);
  for(let y=area.y;y<area.y+area.rows;y++)for(let x=area.x;x<area.x+area.columns;x++){
    const p={x,y};if(s.troops.some(u=>u.hp>0&&terrainTroopOccupies(c,u,p))||civilianOccupied(s,p))return 'people_present';
  }
  return null;
}
export function placementForChange(c:StrategyConfig,s:StrategyState,b:Structure,type:StrategyBuilding,angle:BuildingRotation):string|null{
  const d=buildingDimensions(type,angle);
  return placementProblem(footprintAt(b,d.width,d.height),p=>buildGround(c,type.id,p,s,b.side)?null:'terrain',p=>s.structures.some(q=>q.id!==b.id&&q.hp>0&&contains(structureFootprint(c,q),p))||s.troops.some(u=>u.hp>0&&terrainTroopOccupies(c,u,p))||civilianOccupied(s,p));
}
function cleanedState(s:StrategyState,b:Structure):StrategyState{
  const next={...s};
  if(s.logistics){
    const sites={...s.logistics.sites};delete sites[b.id];
    next.logistics={...s.logistics,sites};
  }
  if(s.civic){const homes={...s.civic.homes};delete homes[b.id];next.civic={...s.civic,homes};}
  if(s.economy){const jobs={...s.economy.jobs},tiers={...s.economy.tiers},maintenance={...s.economy.maintenance};delete jobs[b.id];delete tiers[b.id];delete maintenance[b.id];next.economy={...s.economy,jobs,tiers,maintenance};}
  return next;
}
export function refundMaterials(c:StrategyConfig,s:StrategyState,b:Structure):Material[]{
  const rule=c.buildings.find(d=>d.id===b.type)?.construction?.demolish_refund_percent??0;
  return (b.invested??[]).flatMap(m=>{const cap=c.resources.find(r=>r.id===m.resource_id)?.capacity??0,amount=Math.min(Math.floor(m.amount*rule/100),cap-(s.resources[m.resource_id]??0));return amount>0?[{resource_id:m.resource_id,amount}]:[];});
}
function borders(c:StrategyConfig,b:Structure):Cell[]{
  const a=structureFootprint(c,b),points:Cell[]=[];
  for(let x=a.x;x<a.x+a.columns;x++)points.push({x,y:a.y-1},{x,y:a.y+a.rows});
  for(let y=a.y;y<a.y+a.rows;y++)points.push({x:a.x-1,y},{x:a.x+a.columns,y});return points;
}
const plainFree=(c:StrategyConfig,s:StrategyState,p:Cell,except?:string)=>buildGround(c,'',p,s)&&!s.structures.some(b=>contains(structureFootprint(c,b),p))&&!s.troops.some(u=>u.id!==except&&u.hp>0&&same(u,p));
export function rallyReachable(c:StrategyConfig,s:StrategyState,unit:Troop,spawn:Cell,target:Cell&{level?:Level}):boolean{
  const u={...unit,...spawn,level:0 as const};
  if(c.terrain)return canOccupy(c,s,u,spawn)&&movementRoute(c,s,u,target)!==null;
  return target.level===undefined&&plainFree(c,s,spawn,unit.id)&&pathTo(spawn,target,p=>plainFree(c,s,p,unit.id),c.columns*c.rows)!==null;
}
function rallyAllowed(c:StrategyConfig,s:StrategyState,b:Structure,p:Cell&{level?:Level}):boolean{
  const d=c.buildings.find(r=>r.id===b.type);
  return (d?.trains??[]).some(id=>{
    const unit=c.units.find(u=>u.id===id);if(!unit)return false;
    const dummy:Troop={id:'rally-test',type:id,side:b.side,x:b.x,y:b.y,hp:unit.health,moveReady:s.tick,attackReady:s.tick,targetX:b.x,targetY:b.y};
    return borders(c,b).some(spawn=>rallyReachable(c,s,dummy,spawn,p));
  });
}
export function constructionCommand(c:StrategyConfig,s:StrategyState,cmd:ConstructionCommand):{ok:true;state:StrategyState}|{ok:false;reason:string}{
  const deny=(reason:string)=>({ok:false as const,reason});
  if(!validConstructionRecord(cmd))return deny('invalid');
  const b=s.structures.find(b=>b.id===cmd.structure),d=b&&c.buildings.find(x=>x.id===b.type),rules=d?.construction;
  if(!b||!d||!rules||b.side!=='player')return deny('unavailable');
  if(cmd.kind==='building_rally'){
    if(!rules.rally||b.ready>s.tick)return deny('unavailable');
    if(cmd.point&&!rallyAllowed(c,s,b,cmd.point))return deny('route');
    const changed={...b};if(cmd.point)changed.rally={...cmd.point};else delete changed.rally;
    return {ok:true,state:{...s,structures:s.structures.map(x=>x===b?changed:x)}};
  }
  const blocked=buildingEditReason(c,s,b,cmd.kind==='building_demolish');if(blocked)return deny(blocked);
  if(cmd.kind==='building_rotate'){
    if(!rotationAllowed(d,cmd.rotation)||cmd.rotation===(b.rotation??0))return deny('rotation');
    const error=placementForChange(c,s,b,d,cmd.rotation);if(error)return deny(error);
    return {ok:true,state:{...s,structures:s.structures.map(x=>x===b?{...x,rotation:cmd.rotation}:x)}};
  }
  if(cmd.kind==='building_demolish'){
    if(rules.demolish_refund_percent===undefined)return deny('unavailable');
    const resources={...s.resources};for(const m of refundMaterials(c,s,b))resources[m.resource_id]=(resources[m.resource_id]??0)+m.amount;
    return {ok:true,state:{...cleanedState(s,b),resources,structures:s.structures.filter(x=>x!==b)}};
  }
  const upgrade=rules.upgrades?.find(u=>u.to===cmd.to),target=c.buildings.find(d=>d.id===cmd.to);
  if(!upgrade||!target||!factionTypeAllowed(c,b.side,'building',target.id)||!factionUnlocked(c,s,b.side,target.requires_research,target.requires_era))return deny('research_locked');
  if(!rotationAllowed(target,b.rotation))return deny('rotation');
  const error=placementForChange(c,s,b,target,b.rotation??0);if(error)return deny(error);
  const payment=debit(s.resources,upgrade.costs,key=>c.resources.some(r=>r.id===key));if(!payment.ok)return deny(payment.error);
  const ready=s.tick+upgrade.duration_ticks;
  // Target footprint is reserved immediately, with no production or training
  // until the construction timer expires. The stable instance ID remains.
  const next:Structure={id:b.id,type:target.id,side:b.side,x:b.x,y:b.y,hp:Math.max(1,Math.floor(b.hp*target.health/d.health)),ready,
    nextProduction:ready+(target.interval_ticks??0),training:null,trainReady:0,
    ...(b.rotation!==undefined?{rotation:b.rotation}:{}),invested:combinedInvestment(b.invested,upgrade.costs),...initialTerrainStructure(c,target.id)};
  if(target.construction?.rally&&b.rally)next.rally={...b.rally};
  return {ok:true,state:{...cleanedState(s,b),resources:payment.resources,structures:s.structures.map(x=>x===b?next:x)}};
}
export function upgradeOptions(c:StrategyConfig,b:Structure):readonly BuildingUpgrade[]{return c.buildings.find(d=>d.id===b.type)?.construction?.upgrades??[];}
export function constructionRules(c:StrategyConfig,b:Structure):BuildingConstruction|undefined{return c.buildings.find(d=>d.id===b.type)?.construction;}
