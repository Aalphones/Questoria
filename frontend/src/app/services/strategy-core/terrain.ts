import type { Material } from '../../models/economy.types';
import type { Cell } from './grid';
import { contains, footprintAt } from './grid';
import { debit } from './ledger';
import type { StrategyConfig, StrategyState, Structure, Troop, Decision } from './simulation';

export type Surface = 'land'|'water'|'rock';
export type Movement = 'land'|'water'|'air'|'underground';
export type Level = 0|1;
export interface NavCell extends Cell {level?:Level}
export interface TerrainTile extends Cell {surface:Surface;height:number;biome?:string;buildable?:boolean;tunnel?:boolean;sprite_asset_id?:string}
export interface MovementProfile {unit:string;kind:Movement;max_slope?:number;siege_bonus?:number}
export interface Fortification {building:string;kind:'wall'|'gate'|'ramp'|'tower'|'bridge';build_on?:Surface[];armor?:number;repair?:{amount:number;costs:Material[]};weapon?:{damage:number;range:number;attack_ticks:number;projectile_ticks:number;crew_required?:boolean}}
export interface Passage {from:NavCell;to:NavCell;profiles:Movement[]}
export interface StrategyTerrain {tiles:TerrainTile[];movement:MovementProfile[];fortifications:Fortification[];passages?:Passage[];collapse:'retreat'|'loss'}
export type TerrainCommand =
 | {kind:'fortify';seq:number;segments:{type:string;x:number;y:number}[]}
 | {kind:'gate';seq:number;structure:string;open:boolean}
 | {kind:'repair';seq:number;structure:string}
 | {kind:'formation';seq:number;troops:string[];x:number;y:number;level?:Level};
const surfaces:Surface[]=['land','water','rock'];
const kinds:Movement[]=['land','water','air','underground'];
const forts:Fortification['kind'][]=['wall','gate','ramp','tower','bridge'];
const int=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=min&&v<=max;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const inside=(c:StrategyConfig,p:Cell)=>int(p.x,0,c.columns-1)&&int(p.y,0,c.rows-1);
const same=(a:Cell,b:Cell)=>a.x===b.x&&a.y===b.y;
const level=(p:NavCell):Level=>p.level??0;
const key=(p:NavCell)=>p.x+':'+p.y+':'+level(p);
const adjacent=(a:Cell,b:Cell)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y)===1;
const levelValid=(p:NavCell)=>p.level===undefined||p.level===0||p.level===1;
const material=(c:StrategyConfig,m:Material)=>object(m)&&c.resources.some(r=>r.id===m.resource_id)&&int(m.amount,1,100000);
const keys=(o:object,allowed:string[])=>Object.keys(o).every(k=>allowed.includes(k));
const tileIndices=new WeakMap<StrategyConfig,ReadonlyMap<string,TerrainTile>>();
export const terrainAt=(c:StrategyConfig,p:Cell):TerrainTile=>{
  let tiles=tileIndices.get(c);
  if(!tiles){tiles=new Map((c.terrain?.tiles??[]).map(t=>[key(t),t]));tileIndices.set(c,tiles);}
  return tiles.get(p.x+':'+p.y+':0')??{x:p.x,y:p.y,surface:'land',height:0};
};
export const profileFor=(c:StrategyConfig,unit:string):MovementProfile=>c.terrain?.movement.find(m=>m.unit===unit)??{unit,kind:'land',max_slope:1};
export const fortFor=(c:StrategyConfig,building:string):Fortification|undefined=>c.terrain?.fortifications.find(f=>f.building===building);
const groundBlocked=(c:StrategyConfig,p:Cell)=>!inside(c,p)||c.blocked.some(b=>same(b,p));
export function scenarioCellBlocked(s:Pick<StrategyState,'tick'>,p:Cell):boolean{
  const scenario=(s as Pick<StrategyState,'tick'>&{scenario?:{blocked?:{x:number;y:number;until:number}[]}}).scenario;
  return scenario?.blocked?.some(b=>same(b,p)&&b.until>s.tick)??false;
}
const structureAt=(c:StrategyConfig,s:Pick<StrategyState,'structures'>,p:Cell)=>s.structures.find(b=>{
  const d=c.buildings.find(d=>d.id===b.type);return b.hp>0&&d&&contains(footprintAt(b,d.width,d.height),p);
});
const readyFort=(c:StrategyConfig,s:Pick<StrategyState,'structures'|'tick'>,p:Cell)=>{
  const b=structureAt(c,s,p);return b&&b.ready<=s.tick?fortFor(c,b.type):undefined;
};
export function buildGround(c:StrategyConfig,type:string,p:Cell,s?:StrategyState):boolean{
  if(groundBlocked(c,p)||s&&scenarioCellBlocked(s,p))return false;
  if(!c.terrain)return true;
  const tile=terrainAt(c,p),fort=fortFor(c,type);
  return tile.buildable!==false&&(fort?.build_on??(fort?.kind==='bridge'?['water']:['land'])).includes(tile.surface);
}
export function initialTerrainStructure(c:StrategyConfig,type:string):{open?:boolean;fortReady?:number}{
  const f=fortFor(c,type);return f?.kind==='gate'?{open:false}:f?.weapon?{fortReady:0}:{};
}
export function isTerrainConfig(c:StrategyConfig):boolean{
  const t=c.terrain;if(t===undefined)return true;
  if(!object(t)||!keys(t,['tiles','movement','fortifications','passages','collapse'])||
    !['retreat','loss'].includes(t.collapse)||!Array.isArray(t.tiles)||t.tiles.length>400||
    !Array.isArray(t.movement)||t.movement.length>12||!Array.isArray(t.fortifications)||t.fortifications.length>12||
    (t.passages!==undefined&&(!Array.isArray(t.passages)||t.passages.length>64)))return false;
  if(!t.tiles.every(p=>object(p)&&keys(p,['x','y','surface','height','biome','buildable','tunnel','sprite_asset_id'])&&inside(c,p)&&
    surfaces.includes(p.surface)&&int(p.height,0,9)&&(p.biome===undefined||typeof p.biome==='string'&&p.biome.trim().length>0&&p.biome.length<=80)&&
    (p.buildable===undefined||typeof p.buildable==='boolean')&&(p.tunnel===undefined||typeof p.tunnel==='boolean')&&
    (p.sprite_asset_id===undefined||typeof p.sprite_asset_id==='string'&&/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(png|webp|jpe?g|avif)$/i.test(p.sprite_asset_id)))||
    new Set(t.tiles.map(p=>key(p))).size!==t.tiles.length)return false;
  if(!t.movement.every(m=>object(m)&&keys(m,['unit','kind','max_slope','siege_bonus'])&&c.units.some(u=>u.id===m.unit)&&kinds.includes(m.kind)&&
    (m.max_slope===undefined||int(m.max_slope,0,9))&&(m.siege_bonus===undefined||int(m.siege_bonus,0,900)))||
    new Set(t.movement.map(m=>m.unit)).size!==t.movement.length)return false;
  if(!t.fortifications.every(f=>{
    if(!object(f)||!keys(f,['building','kind','build_on','armor','repair','weapon'])||!forts.includes(f.kind)||
      !c.buildings.some(b=>b.id===f.building&&b.width===1&&b.height===1)||
      (f.build_on!==undefined&&(!Array.isArray(f.build_on)||!f.build_on.length||new Set(f.build_on).size!==f.build_on.length||f.build_on.some(p=>!surfaces.includes(p))))||
      (f.armor!==undefined&&!int(f.armor,0,999)))return false;
    if(f.repair!==undefined&&(!object(f.repair)||!keys(f.repair,['amount','costs'])||!int(f.repair.amount,1,10000)||!Array.isArray(f.repair.costs)||f.repair.costs.length>6||!f.repair.costs.every(m=>material(c,m))))return false;
    return f.weapon===undefined||(f.kind==='tower'&&object(f.weapon)&&keys(f.weapon,['damage','range','attack_ticks','projectile_ticks','crew_required'])&&
      int(f.weapon.damage,1,1000)&&int(f.weapon.range,1,8)&&int(f.weapon.attack_ticks,1,200)&&int(f.weapon.projectile_ticks,1,100)&&
      (f.weapon.crew_required===undefined||typeof f.weapon.crew_required==='boolean'));
  })||new Set(t.fortifications.map(f=>f.building)).size!==t.fortifications.length)return false;
  if(!(t.passages??[]).every(p=>object(p)&&keys(p,['from','to','profiles'])&&object(p.from)&&object(p.to)&&keys(p.from,['x','y','level'])&&keys(p.to,['x','y','level'])&&
    inside(c,p.from)&&inside(c,p.to)&&levelValid(p.from)&&levelValid(p.to)&&key(p.from)!==key(p.to)&&Array.isArray(p.profiles)&&p.profiles.length>0&&p.profiles.length<=4&&
    new Set(p.profiles).size===p.profiles.length&&p.profiles.every(k=>kinds.includes(k))))return false;
  return true;
}
export function validTerrainSpawn(c:StrategyConfig,unit:string,p:Cell):boolean{
  if(groundBlocked(c,p))return false;
  if(!c.terrain)return true;
  return surfacePassable(c,{structures:[],tick:0},profileFor(c,unit),p);
}
function surfacePassable(c:StrategyConfig,s:Pick<StrategyState,'structures'|'tick'>,profile:MovementProfile,p:NavCell,respectOverlay=true):boolean{
  if(!inside(c,p)||respectOverlay&&scenarioCellBlocked(s,p))return false;
  const tile=terrainAt(c,p),kind=profile.kind,b=structureAt(c,s,p),fort=readyFort(c,s,p);
  if(level(p)===1)return kind==='land'&&!!fort&&['wall','gate','ramp','tower'].includes(fort.kind);
  if(kind==='air')return true;
  if(kind==='underground')return !!tile.tunnel;
  if(groundBlocked(c,p))return false;
  if(kind==='water')return tile.surface==='water'&&(!b||fort?.kind==='bridge');
  if(fort?.kind==='bridge')return true;
  if(tile.surface!=='land')return false;
  if(!b)return true;
  return fort?.kind==='ramp'||fort?.kind==='gate'&&b.open===true;
}
/** Ground carriers keep their existing independent occupancy but obey ready passages/bridges/gates. */
export function terrainCarrierPassable(c:StrategyConfig,s:StrategyState,p:Cell):boolean{
  return surfacePassable(c,s,{unit:'',kind:'land',max_slope:1},p);
}
function layerKind(c:StrategyConfig,u:Troop):string{
  const kind=profileFor(c,u.type).kind;
  return kind==='air'||kind==='underground'?kind:level(u)===1?'upper':'ground';
}
export function canOccupy(c:StrategyConfig,s:StrategyState,u:Troop,p:NavCell):boolean{
  const profile=profileFor(c,u.type);
  if(!surfacePassable(c,s,profile,p))return false;
  const occupancy=profile.kind==='air'||profile.kind==='underground'?profile.kind:level(p)===1?'upper':'ground';
  return !s.troops.some(q=>q.id!==u.id&&q.hp>0&&same(q,p)&&layerKind(c,q)===occupancy);
}
function edges(c:StrategyConfig,s:StrategyState,u:Troop,p:NavCell):NavCell[]{
  const profile=profileFor(c,u.type),l=level(p),source=terrainAt(c,p);
  const next:NavCell[]=[];
  for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]){
    const to={x:p.x+dx,y:p.y+dy,level:l};
    if(profile.kind==='land'&&l===0&&Math.abs(source.height-terrainAt(c,to).height)>(profile.max_slope??1)&&
      !['bridge','ramp'].includes(readyFort(c,s,p)?.kind??'')&&!['bridge','ramp'].includes(readyFort(c,s,to)?.kind??''))continue;
    next.push(to);
  }
  if(profile.kind==='land'&&readyFort(c,s,p)?.kind==='ramp')next.push({...p,level:l===0?1:0});
  for(const link of c.terrain?.passages??[]){
    if(!link.profiles.includes(profile.kind))continue;
    if(key(link.from)===key(p))next.push(link.to);
    if(key(link.to)===key(p))next.push(link.from);
  }
  return next;
}
/** Deterministic breadth-first route over bounded map/layer nodes. Recomputed after each move,
 * so gate closures, bridge demolitions, and short-lived occupancy do not leave cached stale paths. */
export function movementRoute(c:StrategyConfig,s:StrategyState,u:Troop,target:NavCell):NavCell[]|null{
  if(!canOccupy(c,s,u,target))return null;
  const start={x:u.x,y:u.y,level:level(u)},goal=key(target);
  const queue:NavCell[]=[start],parents=new Map<string,NavCell|null>([[key(start),null]]);
  for(let i=0;i<queue.length&&i<2*c.columns*c.rows;i++){
    const p=queue[i];if(key(p)===goal){
      const path:NavCell[]=[];let step:NavCell|null=p;
      while(step&&key(step)!==key(start)){path.push({x:step.x,y:step.y,level:level(step)});step=parents.get(key(step))??null;}
      return path.reverse();
    }
    for(const n of edges(c,s,u,p))if(!parents.has(key(n))&&canOccupy(c,s,u,n)){parents.set(key(n),p);queue.push(n);}
  }
  return null;
}
export function terrainMove(u:Troop,p:NavCell):void{u.x=p.x;u.y=p.y;u.level=level(p);}
export function terrainDestination(u:Troop,p:NavCell):Troop{return {...u,targetX:p.x,targetY:p.y,targetLevel:level(p)};}
export function needsTerrainMove(u:Troop):boolean{return u.x!==u.targetX||u.y!==u.targetY||level(u)!==(u.targetLevel??0);}
export function terrainApproach(c:StrategyConfig,s:StrategyState,u:Troop,target:Structure|Troop,range:number):NavCell[]|null{
  return terrainApproachTargets(c,s,u,[target],range);
}
export function terrainApproachTargets(c:StrategyConfig,s:StrategyState,u:Troop,targets:readonly (Structure|Troop)[],range:number):NavCell[]|null{
  const candidates:NavCell[]=[];
  for(const target of targets){
    const definition='ready' in target?c.buildings.find(b=>b.id===target.type):undefined;
    const w=definition?.width??1,h=definition?.height??1;
    for(let y=Math.max(0,target.y-range);y<Math.min(c.rows,target.y+h+range);y++)for(let x=Math.max(0,target.x-range);x<Math.min(c.columns,target.x+w+range);x++){
      const d=Math.max(0,target.x-x,x-(target.x+w-1))+Math.max(0,target.y-y,y-(target.y+h-1));
      if(d<=range)for(const l of [0,1] as const)if(d+Math.abs(l-('ready' in target?0:level(target)))<=range)candidates.push({x,y,level:l});
    }
  }
  // One BFS for the nearest reachable firing node rather than searching from scratch for each candidate.
  const uniqueCandidates=new Map(candidates.map(p=>[key(p),p]));
  const goalKeys=new Set([...uniqueCandidates.values()].filter(p=>canOccupy(c,s,u,p)).map(key));
  if(!goalKeys.size)return null;
  const start:NavCell={x:u.x,y:u.y,level:level(u)},queue=[start],parents=new Map<string,NavCell|null>([[key(start),null]]);
  for(let i=0;i<queue.length&&i<2*c.columns*c.rows;i++){
    const p=queue[i];if(goalKeys.has(key(p))){
      const path:NavCell[]=[];let step:NavCell|null=p;
      while(step&&key(step)!==key(start)){path.push(step);step=parents.get(key(step))??null;}
      return path.reverse();
    }
    for(const n of edges(c,s,u,p))if(!parents.has(key(n))&&canOccupy(c,s,u,n)){parents.set(key(n),p);queue.push(n);}
  }
  return null;
}
export function terrainDamage(c:StrategyConfig,u:Troop,target:Structure|Troop,base:number):number{
  const siege='ready' in target?(profileFor(c,u.type).siege_bonus??0):0;
  const armor='ready' in target?(fortFor(c,target.type)?.armor??0):0;
  const height=level(u)===1&&(!('level' in target)||level(target as Troop)===0)?1:0;
  return Math.min(1000,Math.max(1,base+siege+height-armor));
}
/** Remove or relocate occupants of an upper/bridge node which disappeared. Never leave a unit floating. */
export function resolveCollapse(c:StrategyConfig,s:StrategyState):void{
  if(!c.terrain)return;
  for(const u of s.troops){
    if(surfacePassable(c,s,profileFor(c,u.type),u,false))continue;
    if(c.terrain.collapse==='loss'){u.hp=0;continue;}
    const points:Cell[]=[];
    for(let y=0;y<c.rows;y++)for(let x=0;x<c.columns;x++)points.push({x,y});
    points.sort((a,b)=>Math.abs(a.x-u.x)+Math.abs(a.y-u.y)-Math.abs(b.x-u.x)-Math.abs(b.y-u.y)||a.y-b.y||a.x-b.x);
    const safe=points.find(p=>canOccupy(c,s,u,p));
    if(!safe){u.hp=0;continue;}
    terrainMove(u,safe);u.targetX=safe.x;u.targetY=safe.y;u.targetLevel=0;
  }
  s.troops=s.troops.filter(u=>u.hp>0);
}
export function towerFire(c:StrategyConfig,s:StrategyState):void{
  for(const b of s.structures){
    const f=fortFor(c,b.type),weapon=f?.weapon;
    if(!weapon||b.ready>s.tick||(b.fortReady??0)>s.tick||s.bolts.length>=100)continue;
    if(weapon.crew_required&&!s.troops.some(u=>u.side===b.side&&same(u,b)&&level(u)===1))continue;
    const target=[...s.troops,...s.structures].filter(e=>e.side!==b.side&&Math.abs(e.x-b.x)+Math.abs(e.y-b.y)<=weapon.range)
      .sort((a,z)=>(Math.abs(a.x-b.x)+Math.abs(a.y-b.y))-(Math.abs(z.x-b.x)+Math.abs(z.y-b.y))||(a.id<z.id?-1:a.id>z.id?1:0))[0];
    if(!target)continue;
    const damage=Math.max(1,weapon.damage-('ready' in target?(fortFor(c,target.type)?.armor??0):0));
    s.bolts.push({id:s.nextId++,side:b.side,fromX:b.x,fromY:b.y,toX:target.x,toY:target.y,target:target.id,damage,launched:s.tick,arrives:s.tick+weapon.projectile_ticks});
    b.fortReady=s.tick+weapon.attack_ticks;
  }
}
export function terrainCommand(c:StrategyConfig,s:StrategyState,cmd:TerrainCommand):Decision {
  const deny=(reason:string):Decision=>({ok:false,reason});
  if(!c.terrain)return deny('unavailable');
  if(cmd.kind==='gate'||cmd.kind==='repair'){
    const b=s.structures.find(b=>b.id===cmd.structure&&b.side==='player'&&b.ready<=s.tick);if(!b)return deny('unavailable');
    const f=fortFor(c,b.type);if(!f)return deny('unavailable');
    if(cmd.kind==='gate'){
      if(f.kind!=='gate'||typeof cmd.open!=='boolean'||b.open===cmd.open)return deny('unavailable');
      if(!cmd.open&&s.troops.some(u=>same(u,b)&&level(u)===0&&profileFor(c,u.type).kind==='land'))return deny('occupied');
      if(!cmd.open&&s.logistics?.carriers.some(u=>same(u,b)))return deny('occupied');
      return {ok:true,state:{...s,structures:s.structures.map(x=>x===b?{...x,open:cmd.open}:x)}};
    }
    const repair=f.repair,max=c.buildings.find(x=>x.id===b.type)!.health;
    if(!repair||b.hp>=max)return deny('unavailable');
    const paid=debit(s.resources,repair.costs,k=>c.resources.some(r=>r.id===k));
    if(!paid.ok)return deny(paid.error);
    return {ok:true,state:{...s,resources:paid.resources,structures:s.structures.map(x=>x===b?{...x,hp:Math.min(max,b.hp+repair.amount)}:x)}};
  }
  if(cmd.kind==='formation'){
    if(!Array.isArray(cmd.troops)||cmd.troops.length<1||cmd.troops.length>12||new Set(cmd.troops).size!==cmd.troops.length||!inside(c,cmd)||!levelValid(cmd))return deny('route');
    const units=cmd.troops.map(id=>s.troops.find(u=>u.id===id&&u.side==='player'));
    if(units.some(u=>!u))return deny('unavailable');
    const points:NavCell[]=[];
    for(let y=0;y<c.rows;y++)for(let x=0;x<c.columns;x++)points.push({x,y,level:level(cmd)});
    points.sort((a,b)=>Math.abs(a.x-cmd.x)+Math.abs(a.y-cmd.y)-Math.abs(b.x-cmd.x)-Math.abs(b.y-cmd.y)||a.y-b.y||a.x-b.x);
    const assigned=new Map<string,NavCell>(),used=new Set<string>();
    for(const u of units as Troop[]){
      const planned={...s,troops:s.troops.filter(q=>q.id===u.id||!cmd.troops.includes(q.id))};
      const p=points.find(p=>!used.has(key(p))&&movementRoute(c,planned,u,p)!==null);
      if(!p)return deny('route');assigned.set(u.id,p);used.add(key(p));
    }
    return {ok:true,state:{...s,troops:s.troops.map(u=>assigned.has(u.id)?terrainDestination(u,assigned.get(u.id)!):u)}};
  }
  const segments=cmd.segments;
  if(!Array.isArray(segments)||segments.length<1||segments.length>20||
    s.structures.length+s.troops.length+segments.length>40)return deny('limit');
  if(!segments.every(p=>object(p)&&typeof p.type==='string'&&inside(c,p))||new Set(segments.map(p=>key(p))).size!==segments.length||segments.some((p,i)=>i>0&&!adjacent(segments[i-1],p)))return deny('route');
  const costs:Material[]=[],structures:Structure[]=[];
  for(const p of segments){
    const d=c.buildings.find(b=>b.id===p.type),f=fortFor(c,p.type);
    if(!d||!f||!['wall','gate'].includes(f.kind)||!(d.requires_research??[]).every(r=>s.research?.completed.includes(r)))return deny('unavailable');
    if(!buildGround(c,p.type,p,s))return deny('terrain');
    if(structureAt(c,s,p)||s.troops.some(u=>same(u,p)))return deny('occupied');
    costs.push(...d.costs);
    const id='spawn-'+(s.nextId+structures.length);
    if([...s.structures,...s.troops].some(e=>e.id===id))return deny('limit');
    structures.push({id,type:d.id,side:'player',x:p.x,y:p.y,hp:d.health,ready:s.tick+d.build_ticks,nextProduction:s.tick+d.build_ticks+(d.interval_ticks??0),training:null,trainReady:0,...initialTerrainStructure(c,d.id)});
  }
  const paid=debit(s.resources,costs,k=>c.resources.some(r=>r.id===k));if(!paid.ok)return deny(paid.error);
  return {ok:true,state:{...s,structures:[...s.structures,...structures],resources:paid.resources,nextId:s.nextId+structures.length}};
}
export function wallLine(a:Cell,b:Cell):Cell[]{
  const out:Cell[]=[{...a}];let x=a.x,y=a.y;
  while(x!==b.x){x+=Math.sign(b.x-x);out.push({x,y});}
  while(y!==b.y){y+=Math.sign(b.y-y);out.push({x,y});}
  return out;
}
/** Snapshot shape restrictions apply before deterministic replay checks all values. */
export function validTerrainRecord(cmd:TerrainCommand):boolean{
  const shortId=(v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(v);
  const cell=(p:NavCell)=>int(p.x,0,19)&&int(p.y,0,19)&&levelValid(p);
  switch(cmd.kind){
    case 'gate':return shortId(cmd.structure)&&typeof cmd.open==='boolean';
    case 'repair':return shortId(cmd.structure);
    case 'formation':return cell(cmd)&&Array.isArray(cmd.troops)&&cmd.troops.length>0&&cmd.troops.length<=12&&cmd.troops.every(shortId)&&new Set(cmd.troops).size===cmd.troops.length;
    case 'fortify':return Array.isArray(cmd.segments)&&cmd.segments.length>0&&cmd.segments.length<=20&&cmd.segments.every(p=>object(p)&&cell(p)&&shortId(p.type));
  }
}
