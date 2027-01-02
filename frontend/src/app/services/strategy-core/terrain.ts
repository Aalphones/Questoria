import {mobaHero,mobaTargetAllowed} from './moba';
import type {FactionSide} from './factions';
import {complexSurface,complexCanOccupy,complexMove,complexRoute,complexGoalRoute,complexCarrierRoute} from './complex-navigation';
import {validProjectileVisual,shotVisual,type ProjectileVisual} from './projectile-visuals';
import {isLarge,LargeNavigation} from './large-battlefield';
import { canSee, hostile, factionUnlocked, factionTypeAllowed } from './development';
import {constructionInvestment,structureFootprint,structureDimensions} from './structure-geometry';
import { isCombatConfig, allowedCombatTarget, terrainCanAttack, lineOfSight, combatReduction, combatHeightBonus, type TerrainCombat } from './terrain-combat';
import type { Material } from '../../models/economy.types';
import type { Cell } from './grid';
import { contains } from './grid';
import { debit } from './ledger';
import type { StrategyConfig, StrategyState, Structure, Troop, Decision } from './simulation';

export type Surface = 'land'|'water'|'rock';
/** Optional art only; terrain geometry, blocked cells and pathfinding stay authoritative. */
export type TerrainArt = Partial<Record<Surface|'blocked'|'board',string>>;
export function isTerrainArt(value:unknown):value is TerrainArt|undefined {
  if(value===undefined)return true;
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const entries=Object.entries(value);
  return entries.length>0&&entries.every(([key,id])=>['land','water','rock','blocked','board'].includes(key)&&typeof id==='string'&&/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(png|webp|jpe?g|avif)$/i.test(id));
}
export function terrainArtAsset(art:TerrainArt|undefined,tile:Pick<TerrainTile,'surface'|'sprite_asset_id'>,blocked:boolean):string|undefined {
  return tile.sprite_asset_id??(blocked?art?.blocked??art?.rock:art?.[tile.surface]);
}

export type Movement = 'land'|'water'|'air'|'underground';
export type Level = 0|1;
export interface NavCell extends Cell {level?:Level}
export type Territory=FactionSide|'neutral';
export interface TerrainTile extends Cell {surface:Surface;height:number;biome?:string;buildable?:boolean;tunnel?:boolean;sprite_asset_id?:string;owner?:Territory;cover?:number;blocks_sight?:boolean}
export interface TerrainChange {surface?:Surface;height?:number;buildable?:boolean;tunnel?:boolean;owner?:Territory;sprite_asset_id?:string;cover?:number;blocks_sight?:boolean}
export interface TerrainOperation {id:string;label:string;units:string[];costs:Material[];range:number;from:Surface[];change:TerrainChange;temporary_ticks?:number}
export interface TerrainPatch extends Cell {change:TerrainChange;until?:number}
export interface TerrainRuntime {permanent:TerrainPatch[];temporary:TerrainPatch[]}
export interface MovementProfile {unit:string;kind:Movement;max_slope?:number;siege_bonus?:number;width?:number;seat_cost?:number;
  transport?:{capacity:number;profiles:Movement[];range:number;loss:'retreat'|'loss'}}
export type FormationPattern='spread'|'line'|'column'|'wedge'|'square';
export type Heading='north'|'east'|'south'|'west';
export interface WaypointOrder {points:NavCell[];loop:boolean;next:number}
export interface Fortification {building:string;kind:'wall'|'gate'|'ramp'|'tower'|'bridge';build_on?:Surface[];armor?:number;blocks_sight?:boolean;repair?:{amount:number;costs:Material[]};weapon?:{damage:number;range:number;attack_ticks:number;projectile_ticks:number;crew_required?:boolean;projectile_visual?:ProjectileVisual}}
export interface Passage {from:NavCell;to:NavCell;profiles:Movement[]}
export interface StrategyTerrain {tiles:TerrainTile[];movement:MovementProfile[];fortifications:Fortification[];passages?:Passage[];formations?:FormationPattern[];operations?:TerrainOperation[];combat?:TerrainCombat;collapse:'retreat'|'loss'}
export type TerrainCommand =
 | {kind:'fortify';seq:number;segments:{type:string;x:number;y:number}[]}
 | {kind:'gate';seq:number;structure:string;open:boolean}
 | {kind:'repair';seq:number;structure:string}
 | {kind:'formation';seq:number;troops:string[];x:number;y:number;level?:Level;pattern?:FormationPattern;heading?:Heading;target?:string}
 | {kind:'embark';seq:number;carrier:string;passengers:string[]}
 | {kind:'disembark';seq:number;carrier:string;passengers:string[]}
 | {kind:'waypoints';seq:number;troop:string;points:NavCell[];loop:boolean}
 | {kind:'terrain_action';seq:number;troop:string;operation:string;x:number;y:number};
const surfaces:Surface[]=['land','water','rock'];
const kinds:Movement[]=['land','water','air','underground'];
const territories:Territory[]=['player','enemy','ai2','ai3','ai4','ai5','ai6','ai7','neutral'];
const validOwner=(c:StrategyConfig,owner:Territory|undefined)=>owner===undefined||owner==='neutral'||(c.factions?c.factions.parties.some(p=>p.side===owner):owner==='player'||owner==='enemy');
const patterns:FormationPattern[]=['spread','line','column','wedge','square'];
const headings:Heading[]=['north','east','south','west'];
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
const tileIndices=new WeakMap<readonly TerrainTile[],ReadonlyMap<string,TerrainTile>>();
export const terrainAt=(c:StrategyConfig,p:Cell):TerrainTile=>{
  const authored=c.terrain?.tiles;
  if(!authored)return {x:p.x,y:p.y,surface:'land',height:0};
  let tiles=tileIndices.get(authored);
  if(!tiles||tiles.size!==authored.length){tiles=new Map(authored.map(t=>[key(t),t]));tileIndices.set(authored,tiles);}
  return tiles.get(p.x+':'+p.y+':0')??{x:p.x,y:p.y,surface:'land',height:0};
};
function applyChange(tile:TerrainTile,change:TerrainChange):TerrainTile{
  const result={...tile,...change};
  if(change.surface!==undefined&&change.surface!==tile.surface&&change.sprite_asset_id===undefined)delete result.sprite_asset_id;
  return result;
}
type TerrainView = Pick<StrategyState,'tick'> & {terrainRuntime?:TerrainRuntime};
function terrainAfterPermanent(c:StrategyConfig,s:TerrainView|undefined,p:Cell):TerrainTile{
  const base=terrainAt(c,p),patch=s?.terrainRuntime?.permanent.find(q=>same(q,p));
  return patch?applyChange(base,patch.change):base;
}
export function effectiveTerrain(c:StrategyConfig,s:TerrainView|undefined,p:Cell):TerrainTile{
  const base=terrainAfterPermanent(c,s,p),patch=s?.terrainRuntime?.temporary.find(q=>same(q,p)&&(q.until??0)>s.tick);
  return patch?applyChange(base,patch.change):base;
}
export function initialTerrainRuntime():TerrainRuntime{return {permanent:[],temporary:[]};}
export function advanceTerrain(s:StrategyState):void{
  if(s.terrainRuntime)s.terrainRuntime={...s.terrainRuntime,temporary:s.terrainRuntime.temporary.filter(p=>(p.until??0)>s.tick)};
}
export const profileFor=(c:StrategyConfig,unit:string):MovementProfile=>c.terrain?.movement.find(m=>m.unit===unit)??{unit,kind:'land',max_slope:1};
export const fortFor=(c:StrategyConfig,building:string):Fortification|undefined=>c.terrain?.fortifications.find(f=>f.building===building);
const groundBlocked=(c:StrategyConfig,p:Cell)=>!inside(c,p)||c.blocked.some(b=>same(b,p));
export function scenarioCellBlocked(s:Pick<StrategyState,'tick'>,p:Cell):boolean{
  const scenario=(s as Pick<StrategyState,'tick'>&{scenario?:{blocked?:{x:number;y:number;until:number}[]}}).scenario;
  return scenario?.blocked?.some(b=>same(b,p)&&b.until>s.tick)??false;
}
const structureAt=(c:StrategyConfig,s:Pick<StrategyState,'structures'>,p:Cell)=>s.structures.find(b=>{
  const d=c.buildings.find(d=>d.id===b.type);return b.hp>0&&d&&contains(structureFootprint(c,b),p);
});
const readyFort=(c:StrategyConfig,s:Pick<StrategyState,'structures'|'tick'>,p:Cell)=>{
  const b=structureAt(c,s,p);return b&&b.ready<=s.tick?fortFor(c,b.type):undefined;
};
export function buildGround(c:StrategyConfig,type:string,p:Cell,s?:StrategyState,side:import('./development').StrategySide='player'):boolean{
  if(groundBlocked(c,p)||s&&scenarioCellBlocked(s,p))return false;
  if(!c.terrain)return true;
  const fort=fortFor(c,type);
  const legal=(tile:TerrainTile)=>tile.buildable!==false&&(tile.owner===undefined||tile.owner==='neutral'||tile.owner===side)&&
    (fort?.build_on??(fort?.kind==='bridge'?['water']:['land'])).includes(tile.surface);
  // A temporary portable crossing is not valid foundation for a permanent
  // structure unless the underlying site is valid even after its expiry.
  return legal(effectiveTerrain(c,s,p))&&legal(terrainAfterPermanent(c,s,p));
}
export function initialTerrainStructure(c:StrategyConfig,type:string):{open?:boolean;fortReady?:number}{
  const f=fortFor(c,type);return f?.kind==='gate'?{open:false}:f?.weapon?{fortReady:0}:{};
}
const shortId=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(v)&&!['constructor','prototype'].includes(v);
const image=(v:unknown):boolean=>typeof v==='string'&&/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(png|webp|jpe?g|avif)$/i.test(v);
function validChange(v:unknown):v is TerrainChange{
  if(!object(v)||!Object.keys(v).length||!keys(v,['surface','height','buildable','tunnel','owner','sprite_asset_id','cover','blocks_sight']))return false;
  const change=v as TerrainChange;
  return (change.surface===undefined||surfaces.includes(change.surface))&&(change.height===undefined||int(change.height,0,9))&&
    (change.buildable===undefined||typeof change.buildable==='boolean')&&(change.tunnel===undefined||typeof change.tunnel==='boolean')&&
    (change.cover===undefined||int(change.cover,0,999))&&(change.blocks_sight===undefined||typeof change.blocks_sight==='boolean')&&(change.owner===undefined||territories.includes(change.owner))&&(change.sprite_asset_id===undefined||image(change.sprite_asset_id));
}
export function isTerrainConfig(c:StrategyConfig):boolean{
  const t=c.terrain;if(t===undefined)return true;
  if(!object(t)||!keys(t,['tiles','movement','fortifications','passages','formations','operations','combat','collapse'])||
    !['retreat','loss'].includes(t.collapse)||!Array.isArray(t.tiles)||t.tiles.length>(isLarge(c)?c.columns*c.rows:400)||
    !Array.isArray(t.movement)||t.movement.length>12||!Array.isArray(t.fortifications)||t.fortifications.length>12||
    (t.passages!==undefined&&(!Array.isArray(t.passages)||t.passages.length>64))||
    (t.formations!==undefined&&(!Array.isArray(t.formations)||!t.formations.length||new Set(t.formations).size!==t.formations.length||t.formations.some(p=>!patterns.includes(p))))||
    (t.operations!==undefined&&(!Array.isArray(t.operations)||t.operations.length>12)))return false;
  if(!t.tiles.every(p=>object(p)&&keys(p,['x','y','surface','height','biome','buildable','tunnel','sprite_asset_id','owner','cover','blocks_sight'])&&inside(c,p)&&
    surfaces.includes(p.surface)&&int(p.height,0,9)&&(p.biome===undefined||typeof p.biome==='string'&&p.biome.trim().length>0&&p.biome.length<=80)&&
    (p.cover===undefined||int(p.cover,0,999))&&(p.blocks_sight===undefined||typeof p.blocks_sight==='boolean')&&validOwner(c,p.owner)&&(p.buildable===undefined||typeof p.buildable==='boolean')&&(p.tunnel===undefined||typeof p.tunnel==='boolean')&&
    (p.sprite_asset_id===undefined||typeof p.sprite_asset_id==='string'&&/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(png|webp|jpe?g|avif)$/i.test(p.sprite_asset_id)))||
    new Set(t.tiles.map(p=>key(p))).size!==t.tiles.length)return false;
  if(!t.movement.every(m=>object(m)&&keys(m,['unit','kind','max_slope','siege_bonus','width','seat_cost','transport'])&&c.units.some(u=>u.id===m.unit)&&kinds.includes(m.kind)&&
    (m.max_slope===undefined||int(m.max_slope,0,9))&&(m.siege_bonus===undefined||int(m.siege_bonus,0,900))&&
    (m.width===undefined||int(m.width,1,3))&&(m.seat_cost===undefined||int(m.seat_cost,1,12))&&
    (m.transport===undefined||(object(m.transport)&&keys(m.transport,['capacity','profiles','range','loss'])&&int(m.transport.capacity,1,12)&&
      Array.isArray(m.transport.profiles)&&m.transport.profiles.length>0&&m.transport.profiles.length<=4&&new Set(m.transport.profiles).size===m.transport.profiles.length&&
      m.transport.profiles.every(k=>kinds.includes(k))&&int(m.transport.range,1,3)&&['retreat','loss'].includes(m.transport.loss))))||
    new Set(t.movement.map(m=>m.unit)).size!==t.movement.length)return false;
  if(!t.fortifications.every(f=>{
    if(!object(f)||!keys(f,['building','kind','build_on','armor','blocks_sight','repair','weapon'])||!forts.includes(f.kind)||
      !c.buildings.some(b=>b.id===f.building&&b.width===1&&b.height===1)||
      (f.build_on!==undefined&&(!Array.isArray(f.build_on)||!f.build_on.length||new Set(f.build_on).size!==f.build_on.length||f.build_on.some(p=>!surfaces.includes(p))))||
      (f.armor!==undefined&&!int(f.armor,0,999))||(f.blocks_sight!==undefined&&typeof f.blocks_sight!=='boolean'))return false;
    if(f.repair!==undefined&&(!object(f.repair)||!keys(f.repair,['amount','costs'])||!int(f.repair.amount,1,10000)||!Array.isArray(f.repair.costs)||f.repair.costs.length>6||!f.repair.costs.every(m=>material(c,m))))return false;
    return f.weapon===undefined||(f.kind==='tower'&&object(f.weapon)&&keys(f.weapon,['damage','range','attack_ticks','projectile_ticks','crew_required','projectile_visual'])&&
      int(f.weapon.damage,1,1000)&&int(f.weapon.range,1,8)&&int(f.weapon.attack_ticks,1,200)&&int(f.weapon.projectile_ticks,1,100)&&validProjectileVisual(f.weapon.projectile_visual)&&
      (f.weapon.crew_required===undefined||typeof f.weapon.crew_required==='boolean'));
  })||new Set(t.fortifications.map(f=>f.building)).size!==t.fortifications.length)return false;
  if(!(t.passages??[]).every(p=>object(p)&&keys(p,['from','to','profiles'])&&object(p.from)&&object(p.to)&&keys(p.from,['x','y','level'])&&keys(p.to,['x','y','level'])&&
    inside(c,p.from)&&inside(c,p.to)&&levelValid(p.from)&&levelValid(p.to)&&key(p.from)!==key(p.to)&&Array.isArray(p.profiles)&&p.profiles.length>0&&p.profiles.length<=4&&
    new Set(p.profiles).size===p.profiles.length&&p.profiles.every(k=>kinds.includes(k))))return false;
  if(!(t.operations??[]).every(o=>object(o)&&keys(o,['id','label','units','costs','range','from','change','temporary_ticks'])&&shortId(o.id)&&
    typeof o.label==='string'&&!!o.label.trim()&&o.label.length<=160&&Array.isArray(o.units)&&o.units.length>0&&o.units.length<=12&&
    new Set(o.units).size===o.units.length&&o.units.every(key=>c.units.some(u=>u.id===key))&&Array.isArray(o.costs)&&o.costs.length<=6&&o.costs.every(m=>material(c,m))&&
    int(o.range,1,3)&&Array.isArray(o.from)&&o.from.length>0&&o.from.length<=3&&new Set(o.from).size===o.from.length&&o.from.every(x=>surfaces.includes(x))&&
    validChange(o.change)&&(o.temporary_ticks===undefined||int(o.temporary_ticks,1,1200)))||
    new Set((t.operations??[]).map(o=>o.id)).size!==(t.operations??[]).length||!isCombatConfig(c)||!(t.operations??[]).every(o=>validOwner(c,o.change.owner)))return false;
  return true;
}
export function troopWidth(c:StrategyConfig,type:string):number{return c.terrain?profileFor(c,type).width??1:1;}
export function troopFootprint(c:StrategyConfig,type:string,p:NavCell):NavCell[]{
  const width=troopWidth(c,type),out:NavCell[]=[];
  for(let dy=0;dy<width;dy++)for(let dx=0;dx<width;dx++)out.push({x:p.x+dx,y:p.y+dy,level:level(p)});
  return out;
}
export function isEmbarked(u:Troop):boolean{return !!u.embarkedOn;}
export function terrainTroopOccupies(c:StrategyConfig,u:Troop,p:Cell):boolean{
  return !isEmbarked(u)&&troopFootprint(c,u.type,u).some(q=>same(q,p));
}
export function validTerrainSpawn(c:StrategyConfig,unit:string,p:Cell):boolean{
  return troopFootprint(c,unit,p).every(q=>!groundBlocked(c,q)&&(!c.terrain||surfacePassable(c,{structures:[],tick:0},profileFor(c,unit),q)));
}
function surfacePassable(c:StrategyConfig,s:Pick<StrategyState,'structures'|'tick'> & {terrainRuntime?:TerrainRuntime},profile:MovementProfile,p:NavCell,respectOverlay=true):boolean{
  if(isLarge(c))return complexSurface(c,s,profile,p,respectOverlay);
  if(!inside(c,p)||respectOverlay&&scenarioCellBlocked(s,p))return false;
  const tile=effectiveTerrain(c,s,p),kind=profile.kind,b=structureAt(c,s,p),fort=readyFort(c,s,p);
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
export function terrainCarrierPath(c:StrategyConfig,s:StrategyState,starts:readonly Cell[],targets:readonly Cell[]):Cell[]|null{
  if(isLarge(c))return complexCarrierRoute(c,s,starts,targets);
  const goals=new Set(targets.filter(p=>terrainCarrierPassable(c,s,p)).map(p=>key(p)));
  if(!goals.size)return null;
  const queue:NavCell[]=[],parents=new Map<string,NavCell|null>();
  for(const p of starts){const k=key(p);if(!inside(c,p)||parents.has(k))continue;queue.push(p);parents.set(k,null);}
  const dummy:Troop={id:'',type:'',side:'player',hp:1,x:0,y:0,moveReady:0,attackReady:0,targetX:0,targetY:0};
  for(let i=0;i<queue.length&&i<c.columns*c.rows;i++){
    const p=queue[i];if(goals.has(key(p))){
      const path:Cell[]=[];let at:NavCell|null=p;
      while(at){path.push({x:at.x,y:at.y});at=parents.get(key(at))??null;}
      return path.reverse();
    }
    for(const n of edges(c,s,dummy,p))if(level(n)===0&&!parents.has(key(n))&&terrainCarrierPassable(c,s,n)){parents.set(key(n),p);queue.push(n);}
  }
  return null;
}
export function resolveCarrierCollapse(c:StrategyConfig,s:StrategyState):void{
  if(!c.terrain||!s.logistics)return;
  const safe=(p:Cell)=>surfacePassable(c,s,{unit:'',kind:'land',max_slope:1},p,false);
  const carriers=s.logistics.carriers.flatMap(carrier=>{
    if(safe(carrier))return [carrier];
    if(c.terrain?.collapse==='loss')return [];
    const points:Cell[]=[];
    for(let y=0;y<c.rows;y++)for(let x=0;x<c.columns;x++)points.push({x,y});
    points.sort((a,b)=>Math.abs(a.x-carrier.x)+Math.abs(a.y-carrier.y)-Math.abs(b.x-carrier.x)-Math.abs(b.y-carrier.y)||a.y-b.y||a.x-b.x);
    const p=points.find(safe);
    return p?[{...carrier,...p}]:[];
  });
  s.logistics={...s.logistics,carriers};
}
function layerKind(c:StrategyConfig,u:Troop):string{
  const kind=profileFor(c,u.type).kind;
  return kind==='air'||kind==='underground'?kind:level(u)===1?'upper':'ground';
}
export function canOccupy(c:StrategyConfig,s:StrategyState,u:Troop,p:NavCell):boolean{
  const profile=profileFor(c,u.type);
  if(isLarge(c))return complexCanOccupy(c,s,profile,u,p);
  const area=troopFootprint(c,u.type,p);
  if(!area.every(q=>surfacePassable(c,s,profile,q)))return false;
  const occupancy=profile.kind==='air'||profile.kind==='underground'?profile.kind:level(p)===1?'upper':'ground';
  return !s.troops.some(q=>q.id!==u.id&&q.hp>0&&!isEmbarked(q)&&layerKind(c,q)===occupancy&&
    area.some(cell=>terrainTroopOccupies(c,q,cell)));
}
function edges(c:StrategyConfig,s:StrategyState,u:Troop,p:NavCell):NavCell[]{
  const profile=profileFor(c,u.type),l=level(p);
  const next:NavCell[]=[];
  for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]){
    const to={x:p.x+dx,y:p.y+dy,level:l};
    if(profile.kind==='land'&&l===0&&troopFootprint(c,u.type,p).some(from=>{
      const dest={x:from.x+dx,y:from.y+dy};
      return Math.abs(effectiveTerrain(c,s,from).height-effectiveTerrain(c,s,dest).height)>(profile.max_slope??1)&&
        !['bridge','ramp'].includes(readyFort(c,s,from)?.kind??'')&&!['bridge','ramp'].includes(readyFort(c,s,dest)?.kind??'');
    }))continue;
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
export function movementRoute(c:StrategyConfig,s:StrategyState,u:Troop,target:NavCell,firstOnly=false):NavCell[]|null{
  if(isLarge(c))return complexRoute(c,s,profileFor(c,u.type),u,[target],firstOnly);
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
/** One bounded BFS over existing movement edges, evaluating all reachable candidates.
 * The biased score only chooses a destination; it never alters legal occupancy. */
export function movementRouteToGoals(c:StrategyConfig,s:StrategyState,u:Troop,targets:readonly NavCell[],bias:(p:NavCell)=>number):{goal:NavCell;path:NavCell[]}|null{
  if(isLarge(c))return complexGoalRoute(c,s,profileFor(c,u.type),u,targets,bias);
  const goals=new Map(targets.filter(p=>canOccupy(c,s,u,p)).map(p=>[key(p),p]));if(!goals.size)return null;
  const start:NavCell={x:u.x,y:u.y,level:level(u)},queue=[{p:start,depth:0}],parents=new Map<string,NavCell|null>([[key(start),null]]);let best:NavCell|null=null,bestScore=Infinity;
  for(let i=0;i<queue.length&&i<2*c.columns*c.rows;i++){
    const {p,depth}=queue[i];if(goals.has(key(p))){const score=depth*100+bias(p);if(score<bestScore){best=p;bestScore=score;}}
    for(const n of edges(c,s,u,p))if(!parents.has(key(n))&&canOccupy(c,s,u,n)){parents.set(key(n),p);queue.push({p:n,depth:depth+1});}
  }
  if(!best)return null;const path:NavCell[]=[];let at:NavCell|null=best;
  while(at&&key(at)!==key(start)){path.push(at);at=parents.get(key(at))??null;}
  return {goal:best,path:path.reverse()};
}
export function terrainMove(u:Troop,p:NavCell,c?:StrategyConfig,s?:StrategyState):void{if(c&&s&&isLarge(c))complexMove(c,s,u,p);u.x=p.x;u.y=p.y;u.level=level(p);}
export function terrainDestination(u:Troop,p:NavCell):Troop{
  const {waypointOrder,navAside,navWait,...rest}=u;void waypointOrder;void navAside;void navWait;
  return {...rest,targetX:p.x,targetY:p.y,targetLevel:level(p)};
}
export function nextWaypoint(u:Troop):void{
  const order=u.waypointOrder;if(!order||needsTerrainMove(u))return;
  const next=order.next+1;
  if(next>=order.points.length&&!order.loop){delete u.waypointOrder;return;}
  const index=next%order.points.length,p=order.points[index];
  delete u.navAside;delete u.navWait;u.waypointOrder={...order,next:index};u.targetX=p.x;u.targetY=p.y;u.targetLevel=level(p);
}
export function terrainDistance(c:StrategyConfig,u:Troop,target:Structure|Troop):number{
  const source=troopWidth(c,u.type),b='ready' in target?structureDimensions(c,target):undefined;
  const w=b?.width??troopWidth(c,target.type),h=b?.height??troopWidth(c,target.type);
  return Math.max(0,target.x-u.x-source+1,u.x-(target.x+w-1))+
    Math.max(0,target.y-u.y-source+1,u.y-(target.y+h-1))+
    Math.abs(level(u)-('ready' in target?0:level(target)));
}
export function needsTerrainMove(u:Troop):boolean{return u.x!==u.targetX||u.y!==u.targetY||level(u)!==(u.targetLevel??0);}
export function terrainApproach(c:StrategyConfig,s:StrategyState,u:Troop,target:Structure|Troop,range:number):NavCell[]|null{
  return terrainApproachTargets(c,s,u,[target],range);
}
export function terrainApproachTargets(c:StrategyConfig,s:StrategyState,u:Troop,targets:readonly (Structure|Troop)[],range:number):NavCell[]|null{
  const candidates:NavCell[]=[];
  for(const target of (isLarge(c)?targets.slice(0,8):targets)){
    if(!allowedCombatTarget(c,u,target))continue;
    const definition='ready' in target?structureDimensions(c,target):undefined;
    const w=definition?.width??troopWidth(c,target.type),h=definition?.height??troopWidth(c,target.type),width=troopWidth(c,u.type);
    for(let y=Math.max(0,target.y-range-width+1);y<Math.min(c.rows,target.y+h+range);y++)for(let x=Math.max(0,target.x-range-width+1);x<Math.min(c.columns,target.x+w+range);x++){
      const d=Math.max(0,target.x-x-width+1,x-(target.x+w-1))+Math.max(0,target.y-y-width+1,y-(target.y+h-1));
      if(d<=range)for(const l of [0,1] as const)if((!isLarge(c)||canOccupy(c,s,u,{x,y,level:l}))&&d+Math.abs(l-('ready' in target?0:level(target)))<=range&&terrainCanAttack(c,s,{...u,x,y,level:l},target))candidates.push({x,y,level:l});
    }
  }
  // One BFS for the nearest reachable firing node rather than searching from scratch for each candidate.
  const uniqueCandidates=new Map(candidates.map(p=>[key(p),p]));
  if(isLarge(c))return complexRoute(c,s,profileFor(c,u.type),u,[...uniqueCandidates.values()],true);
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
export function terrainDamage(c:StrategyConfig,u:Troop,target:Structure|Troop,base:number,s?:StrategyState):number{
  const siege='ready' in target?(profileFor(c,u.type).siege_bonus??0):0;
  return Math.min(1000,Math.max(1,base+siege+combatHeightBonus(c,s,u,target)-combatReduction(c,s,target)));
}
/** Remove or relocate occupants of an upper/bridge node which disappeared. Never leave a unit floating. */
export function resolveCollapse(c:StrategyConfig,s:StrategyState):void{
  if(!c.terrain)return;
  for(const u of s.troops){
    if(isEmbarked(u)||troopFootprint(c,u.type,u).every(q=>surfacePassable(c,s,profileFor(c,u.type),q,false)))continue;
    if(c.terrain.collapse==='loss'){u.hp=0;continue;}
    const points:Cell[]=[];
    for(let y=0;y<c.rows;y++)for(let x=0;x<c.columns;x++)points.push({x,y});
    points.sort((a,b)=>Math.abs(a.x-u.x)+Math.abs(a.y-u.y)-Math.abs(b.x-u.x)-Math.abs(b.y-u.y)||a.y-b.y||a.x-b.x);
    const safe=points.find(p=>canOccupy(c,s,u,p));
    if(!safe){u.hp=0;continue;}
    terrainMove(u,safe,c,s);u.targetX=safe.x;u.targetY=safe.y;u.targetLevel=0;delete u.waypointOrder;delete u.navAside;delete u.navWait;
  }
  s.troops=s.troops.filter(u=>u.hp>0);
}
export function towerFire(c:StrategyConfig,s:StrategyState):void{
  for(const b of s.structures){
    const f=fortFor(c,b.type),weapon=f?.weapon;
    if(!weapon||b.ready>s.tick||(b.fortReady??0)>s.tick||s.bolts.length>=(isLarge(c)?300:100))continue;
    if(weapon.crew_required&&!s.troops.some(u=>!isEmbarked(u)&&u.side===b.side&&same(u,b)&&level(u)===1))continue;
    const rangeTo=(e:Structure|Troop)=>{if('ready' in e&&e.rotation!==undefined){const a=structureFootprint(c,e);return Math.max(0,a.x-b.x,b.x-(a.x+a.columns-1))+Math.max(0,a.y-b.y,b.y-(a.y+a.rows-1));}return Math.abs(e.x-b.x)+Math.abs(e.y-b.y);};
    const target=[...s.troops,...s.structures].filter(e=>hostile(s,b.side,e.side)&&mobaTargetAllowed(c,s,b,e)&&canSee(c,s,b.side,e)&&('ready' in e||!isEmbarked(e))&&rangeTo(e)<=weapon.range&&lineOfSight(c,s,b,e))
      .sort((a,z)=>(c.moba?Number('ready' in a||mobaHero(c,a.id))-Number('ready' in z||mobaHero(c,z.id)):0)||rangeTo(a)-rangeTo(z)||(a.id<z.id?-1:a.id>z.id?1:0))[0];
    if(!target)continue;
    const damage=Math.max(1,weapon.damage-combatReduction(c,s,target));
    s.bolts.push({id:s.nextId++,side:b.side,...shotVisual(weapon.projectile_visual,'tower',b.type,b.id),fromX:b.x,fromY:b.y,toX:target.x,toY:target.y,target:target.id,damage,launched:s.tick,arrives:s.tick+weapon.projectile_ticks});
    b.fortReady=s.tick+weapon.attack_ticks;
  }
}

export function passengerIds(s:StrategyState,carrier:string):string[]{return s.troops.filter(u=>u.embarkedOn===carrier).map(u=>u.id);}
export function usedSeats(c:StrategyConfig,s:StrategyState,carrier:string):number{
  return s.troops.filter(u=>u.embarkedOn===carrier).reduce((n,u)=>n+(profileFor(c,u.type).seat_cost??1),0);
}
function landingPoints(c:StrategyConfig,at:Troop,range:number):NavCell[]{
  const width=troopWidth(c,at.type),points:NavCell[]=[];
  const distance=(p:Cell)=>Math.max(0,at.x-p.x,p.x-(at.x+width-1))+Math.max(0,at.y-p.y,p.y-(at.y+width-1));
  for(let y=Math.max(0,at.y-range);y<=Math.min(c.rows-1,at.y+width-1+range);y++)for(let x=Math.max(0,at.x-range);x<=Math.min(c.columns-1,at.x+width-1+range);x++)
    if(distance({x,y})<=range)points.push({x,y,level:0});
  return points.sort((a,b)=>distance(a)-distance(b)||a.y-b.y||a.x-b.x);
}
export function embarkReason(c:StrategyConfig,s:StrategyState,carrier:Troop,passenger:Troop):string|null{
  const transport=profileFor(c,carrier.type).transport,profile=profileFor(c,passenger.type);
  if(!transport||isEmbarked(carrier)||isEmbarked(passenger)||carrier.id===passenger.id||passenger.side!==carrier.side||level(carrier)!==0||level(passenger)!==0||
    profile.transport||!transport.profiles.includes(profile.kind))return 'unavailable';
  if(terrainDistance(c,carrier,passenger)>transport.range)return 'route';
  if(usedSeats(c,s,carrier.id)+(profile.seat_cost??1)>transport.capacity)return 'limit';
  return null;
}
function boardPassenger(u:Troop,carrier:Troop):Troop{
  return {...terrainDestination(u,carrier),x:carrier.x,y:carrier.y,level:0,embarkedOn:carrier.id};
}
function landPassenger(u:Troop,p:NavCell):Troop{
  const {embarkedOn,...rest}=u;void embarkedOn;
  return {...terrainDestination(rest,p),x:p.x,y:p.y,level:level(p)};
}
export function syncPassengers(c:StrategyConfig,s:StrategyState,previous:readonly Troop[]):void{
  if(!c.terrain)return;
  // A passenger is never an independent combatant while aboard, and a destroyed
  // carrier either loses the manifest or evacuates lawful ground per its profile.
  for(const u of [...s.troops]){
    if(!u.embarkedOn)continue;
    const carrier=s.troops.find(v=>v.id===u.embarkedOn&&v.hp>0);
    if(carrier){u.x=carrier.x;u.y=carrier.y;u.targetX=carrier.x;u.targetY=carrier.y;continue;}
    const removed=previous.find(v=>v.id===u.embarkedOn),transport=removed&&profileFor(c,removed.type).transport;
    if(!removed||!transport||transport.loss==='loss'){u.hp=0;continue;}
    const p=landingPoints(c,removed,transport.range).find(p=>canOccupy(c,s,u,p));
    if(!p){u.hp=0;continue;}
    const landed=landPassenger(u,p);s.troops=s.troops.map(v=>v.id===u.id?landed:v);
  }
  s.troops=s.troops.filter(u=>u.hp>0);
}
function formationOffset(index:number,pattern:FormationPattern,heading:Heading):Cell{
  const lateral=index===0?0:Math.ceil(index/2)*(index%2?1:-1);
  let x=0,y=0;
  if(pattern==='line')x=lateral;
  else if(pattern==='column')y=index;
  else if(pattern==='wedge'){x=lateral;y=Math.ceil(index/2);}
  else if(pattern==='square'){x=index%3-1;y=Math.floor(index/3);}
  const rotated=heading==='east'?{x:-y,y:x}:heading==='south'?{x:-x,y:-y}:heading==='west'?{x:y,y:-x}:{x,y};
  return rotated;
}
export function terrainOperationReason(c:StrategyConfig,s:StrategyState,u:Troop,action:TerrainOperation,p:Cell,actor:import('./development').StrategySide='player'):string|null{
  if(!inside(c,p)||c.blocked.some(b=>same(b,p))||scenarioCellBlocked(s,p)||isEmbarked(u)||u.side!==actor||!action.units.includes(u.type)||!s.terrainRuntime)return 'terrain';
  const w=troopWidth(c,u.type),distance=Math.max(0,u.x-p.x,p.x-(u.x+w-1))+Math.max(0,u.y-p.y,p.y-(u.y+w-1));
  if(distance>action.range)return 'route';
  const current=effectiveTerrain(c,s,p);
  if(!action.from.includes(current.surface))return 'terrain';
  if(Object.entries(action.change).every(([k,v])=>current[k as keyof TerrainTile]===v))return 'already';
  if(s.terrainRuntime.temporary.some(q=>same(q,p)&&(q.until??0)>s.tick))return 'occupied';
  if(structureAt(c,s,p)||s.troops.some(q=>terrainTroopOccupies(c,q,p))||[...(s.logistics?.carriers??[]),...(s.opponentLocal?.logistics.carriers??[])].some(q=>same(q,p)))return 'occupied';
  const paid=debit(s.resources,action.costs,k=>c.resources.some(r=>r.id===k));
  return paid.ok?null:paid.error;
}
export function readTerrainRuntime(value:unknown,tick:number,c?:StrategyConfig,large=false):value is TerrainRuntime{
  if(!object(value)||!keys(value,['permanent','temporary']))return false;
  const runtime=value as unknown as TerrainRuntime;
  for(const [kind,patches] of [['permanent',runtime.permanent],['temporary',runtime.temporary]] as const){
    if(!Array.isArray(patches)||patches.length>400||!patches.every(p=>object(p)&&keys(p,['x','y','change','until'])&&int(p.x,0,large?127:19)&&int(p.y,0,large?127:19)&&(!c||inside(c,p))&&
      validChange(p.change)&&(kind==='temporary'?int(p.until,tick+1,tick+1200):p.until===undefined))||new Set(patches.map(p=>key(p))).size!==patches.length)return false;
  }
  return !c||!!c.terrain?.operations?.length;
}
export function terrainCommand(c:StrategyConfig,s:StrategyState,cmd:TerrainCommand,actor:import('./development').StrategySide='player'):Decision {
  const deny=(reason:string):Decision=>({ok:false,reason});
  if(cmd.kind==='formation'){
    const allowed=c.terrain?.formations??patterns;
    if(!Array.isArray(cmd.troops)||cmd.troops.length<1||cmd.troops.length>12||new Set(cmd.troops).size!==cmd.troops.length||!inside(c,cmd)||!levelValid(cmd)||(!c.terrain&&level(cmd)!==0)||(cmd.pattern!==undefined&&!allowed.includes(cmd.pattern))||(cmd.heading!==undefined&&!headings.includes(cmd.heading)))return deny('route');
    const units=cmd.troops.map(id=>s.troops.find(u=>u.id===id&&u.side===actor&&u.hp>0&&!isEmbarked(u)));
    if(units.some(u=>!u))return deny('unavailable');
    const enemy=cmd.target===undefined?undefined:[...s.troops,...s.structures].find(e=>e.id===cmd.target&&e.hp>0&&hostile(s,actor,e.side)&&canSee(c,s,actor,e)&&('ready' in e||!isEmbarked(e)));
    if(cmd.target!==undefined&&!enemy)return deny('target');
    if(isLarge(c)&&!c.terrain){
      // Large flat battlefields must not flood-fill/sort all 16,384 cells per unit.
      // A bounded set of preferred slots, indexed multi-goal A* and unique targets.
      const assigned=new Map<string,Cell>(),used=new Set<string>();
      for(const [index,u] of (units as Troop[]).entries()){
        const offset=formationOffset(index,cmd.pattern??'spread',cmd.heading??'north');
        const preferred={x:(enemy?.x??cmd.x)+offset.x,y:(enemy?.y??cmd.y)+offset.y};
        const range=c.units.find(d=>d.id===u.type)?.range??1;
        const r=enemy?range+5:6,center=enemy??cmd;
        const candidates:Cell[]=[];
        for(let y=Math.max(0,center.y-r);y<Math.min(c.rows,center.y+r+1);y++)for(let x=Math.max(0,center.x-r);x<Math.min(c.columns,center.x+r+1);x++)if(!used.has(`${x},${y}`))candidates.push({x,y});
        const enemyRange=(p:Cell)=>enemy?terrainDistance(c,{...u,...p},enemy):0;
        candidates.sort((a,b)=>{if(enemy){const da=enemyRange(a),db=enemyRange(b);const inA=da<=range,inB=db<=range;if(inA!==inB)return inA?-1:1;if(!inA&&da!==db)return da-db;}return Math.abs(a.x-preferred.x)+Math.abs(a.y-preferred.y)-Math.abs(b.x-preferred.x)-Math.abs(b.y-preferred.y)||a.y-b.y||a.x-b.x;});
        const planned={...s,troops:s.troops.filter(q=>q.id===u.id||!cmd.troops.includes(q.id))};
        const nav=new LargeNavigation(c,planned);let destination:Cell|null=null;
        // Bounded local fallback, preserve a meaningful formation preference.
        for(let i=0;i<Math.min(96,candidates.length);i+=16){const route=nav.path(u,candidates.slice(i,i+16));if(route==='defer')break;if(route){destination=route.goal;break;}}
        if(!destination)return deny('route');assigned.set(u.id,destination);used.add(`${destination.x},${destination.y}`);
      }
      return {ok:true,state:{...s,troops:s.troops.map(u=>{const p=assigned.get(u.id);return p?{...u,targetX:p.x,targetY:p.y}:u;})}};
    }
    if(isLarge(c)&&c.terrain){
      const assigned=new Map<string,NavCell>(),used=new Set<string>();
      for(const [index,u] of (units as Troop[]).entries()){
        const planned={...s,troops:s.troops.filter(q=>q.id===u.id||!cmd.troops.includes(q.id))};
        const offset=formationOffset(index,cmd.pattern??allowed[0]??'spread',cmd.heading??'north');
        const center=enemy??cmd,preferred={x:center.x+offset.x,y:center.y+offset.y};
        const range=c.units.find(d=>d.id===u.type)?.range??1,r=enemy?range+5:8,candidates:NavCell[]=[];
        for(let y=Math.max(0,center.y-r);y<Math.min(c.rows,center.y+r+1);y++)for(let x=Math.max(0,center.x-r);x<Math.min(c.columns,center.x+r+1);x++)for(const l of enemy?[0,1] as const:[level(cmd)])
          if(canOccupy(c,planned,u,{x,y,level:l})&&troopFootprint(c,u.type,{x,y,level:l}).every(p=>!used.has(key(p))))candidates.push({x,y,level:l});
        candidates.sort((a,b)=>{
          if(enemy){const da=terrainDistance(c,{...u,...a},enemy),db=terrainDistance(c,{...u,...b},enemy);if((da<=range)!==(db<=range))return da<=range?-1:1;if(da>range&&da!==db)return da-db;}
          return Math.abs(a.x-preferred.x)+Math.abs(a.y-preferred.y)-Math.abs(b.x-preferred.x)-Math.abs(b.y-preferred.y)||a.y-b.y||a.x-b.x||level(a)-level(b);
        });
        let destination:NavCell|null=null;
        for(let start=0;start<Math.min(128,candidates.length);start+=16){const path=complexRoute(c,planned,profileFor(c,u.type),u,candidates.slice(start,start+16));if(path){destination=path.at(-1)??{x:u.x,y:u.y,level:level(u)};break;}}
        if(!destination)return deny('route');assigned.set(u.id,destination);for(const q of troopFootprint(c,u.type,destination))used.add(key(q));
      }
      return {ok:true,state:{...s,troops:s.troops.map(u=>assigned.has(u.id)?terrainDestination(u,assigned.get(u.id)!):u)}};
    }
    const points:NavCell[]=[];
    for(let y=0;y<c.rows;y++)for(let x=0;x<c.columns;x++)for(const l of (enemy&&c.terrain?[0,1] as const:[level(cmd)]))points.push({x,y,level:l});
    const assigned=new Map<string,NavCell>(),used=new Set<string>();
    for(const [index,u] of (units as Troop[]).entries()){
      const planned={...s,troops:s.troops.filter(q=>q.id===u.id||!cmd.troops.includes(q.id))};
      const offset=formationOffset(index,cmd.pattern??allowed[0]??'spread',cmd.heading??'north');
      const preferred={x:(enemy?.x??cmd.x)+offset.x,y:(enemy?.y??cmd.y)+offset.y};
      const range=c.units.find(d=>d.id===u.type)?.range??0;
      const enemyRange=(p:NavCell)=>enemy?terrainDistance(c,{...u,...p},enemy):0;
      const candidates=[...points].sort((a,b)=>{
        if(enemy){const da=enemyRange(a),db=enemyRange(b);const inA=da<=range,inB=db<=range;if(inA!==inB)return inA?-1:1;if(!inA&&da!==db)return da-db;}
        return Math.abs(a.x-preferred.x)+Math.abs(a.y-preferred.y)-Math.abs(b.x-preferred.x)-Math.abs(b.y-preferred.y)||a.y-b.y||a.x-b.x||level(a)-level(b);
      });
      // Single bounded flood-fill; choose distinct reachable destinations. Prefer
      // a firing position for a visible hostile target, else stage nearby.
      const start={x:u.x,y:u.y,level:level(u)},queue:NavCell[]=[start],reachable=new Set<string>([key(start)]);
      for(let i=0;i<queue.length&&i<2*c.columns*c.rows;i++)for(const n of edges(c,planned,u,queue[i]))if(!reachable.has(key(n))&&canOccupy(c,planned,u,n)){reachable.add(key(n));queue.push(n);}
      const p=candidates.find(p=>reachable.has(key(p))&&canOccupy(c,planned,u,p)&&troopFootprint(c,u.type,p).every(q=>!used.has(key(q))));
      if(!p)return deny('route');assigned.set(u.id,p);
      for(const q of troopFootprint(c,u.type,p))used.add(key(q));
    }
    return {ok:true,state:{...s,troops:s.troops.map(u=>{const p=assigned.get(u.id);return p?(c.terrain?terrainDestination(u,p):{...u,targetX:p.x,targetY:p.y}):u;})}};
  }
  if(!c.terrain)return deny('unavailable');
  if(cmd.kind==='terrain_action'){
    const engineer=s.troops.find(u=>u.id===cmd.troop&&u.side===actor),action=c.terrain.operations?.find(o=>o.id===cmd.operation),runtime=s.terrainRuntime;
    if(!engineer||!action||!runtime)return deny('unavailable');
    const problem=terrainOperationReason(c,s,engineer,action,cmd,actor);if(problem)return deny(problem);
    const paid=debit(s.resources,action.costs,k=>c.resources.some(r=>r.id===k));if(!paid.ok)return deny(paid.error);
    const previous=runtime.permanent.find(p=>same(p,cmd));
    const patch:TerrainPatch={x:cmd.x,y:cmd.y,change:{...action.change}};
    if(action.temporary_ticks){
      const temporary=[...runtime.temporary.filter(p=>!same(p,cmd)),{...patch,until:s.tick+action.temporary_ticks}];
      return {ok:true,state:{...s,resources:paid.resources,terrainRuntime:{...runtime,temporary}}};
    }
    patch.change={...previous?.change,...patch.change};
    if(action.change.surface!==undefined&&action.change.surface!==terrainAfterPermanent(c,s,cmd).surface&&action.change.sprite_asset_id===undefined)delete patch.change.sprite_asset_id;
    return {ok:true,state:{...s,resources:paid.resources,terrainRuntime:{...runtime,permanent:[...runtime.permanent.filter(p=>!same(p,cmd)),patch]}}};
  }
  if(cmd.kind==='embark'||cmd.kind==='disembark'){
    if(!Array.isArray(cmd.passengers)||!cmd.passengers.length||cmd.passengers.length>12||new Set(cmd.passengers).size!==cmd.passengers.length)return deny('limit');
    const carrier=s.troops.find(u=>u.id===cmd.carrier&&u.side===actor),transport=carrier&&profileFor(c,carrier.type).transport;
    if(!carrier||!transport||isEmbarked(carrier))return deny('unavailable');
    let next={...s,troops:[...s.troops]};
    for(const id of cmd.passengers){
      const u=next.troops.find(v=>v.id===id&&v.side===carrier.side);if(!u)return deny('unavailable');
      if(cmd.kind==='embark'){
        const problem=embarkReason(c,next,carrier,u);if(problem)return deny(problem);
        next={...next,troops:next.troops.map(v=>v===u?boardPassenger(u,carrier):v)};
      }else{
        if(u.embarkedOn!==carrier.id)return deny('unavailable');
        const point=landingPoints(c,carrier,transport.range).find(p=>canOccupy(c,next,u,p));
        if(!point)return deny('route');
        next={...next,troops:next.troops.map(v=>v===u?landPassenger(u,point):v)};
      }
    }
    return {ok:true,state:next};
  }
  if(cmd.kind==='waypoints'){
    const u=s.troops.find(u=>u.id===cmd.troop&&u.side===actor&&!isEmbarked(u));
    if(!u||!Array.isArray(cmd.points)||!cmd.points.length||cmd.points.length>8||typeof cmd.loop!=='boolean'||!cmd.points.every(p=>inside(c,p)&&levelValid(p)))return deny('route');
    let from=u;
    for(const point of [...cmd.points,...(cmd.loop?[cmd.points[0]]:[])]){
      if(movementRoute(c,s,from,point)===null)return deny('route');
      from={...from,x:point.x,y:point.y,level:level(point)};
    }
    const route={points:cmd.points.map(p=>({x:p.x,y:p.y,level:level(p)})),loop:cmd.loop,next:0};
    const first=terrainDestination(u,route.points[0]);
    return {ok:true,state:{...s,troops:s.troops.map(v=>v===u?{...first,waypointOrder:route}:v)}};
  }
  if(cmd.kind==='gate'||cmd.kind==='repair'){
    const b=s.structures.find(b=>b.id===cmd.structure&&b.side===actor&&b.ready<=s.tick);if(!b)return deny('unavailable');
    const f=fortFor(c,b.type);if(!f)return deny('unavailable');
    if(cmd.kind==='gate'){
      if(f.kind!=='gate'||typeof cmd.open!=='boolean'||b.open===cmd.open)return deny('unavailable');
      if(!cmd.open&&s.troops.some(u=>terrainTroopOccupies(c,u,b)&&level(u)===0&&profileFor(c,u.type).kind==='land'))return deny('occupied');
      if(!cmd.open&&[...(s.logistics?.carriers??[]),...(s.opponentLocal?.logistics.carriers??[])].some(u=>same(u,b)))return deny('occupied');
      return {ok:true,state:{...s,structures:s.structures.map(x=>x===b?{...x,open:cmd.open}:x)}};
    }
    const repair=f.repair,max=c.buildings.find(x=>x.id===b.type)!.health;
    if(!repair||b.hp>=max)return deny('unavailable');
    const paid=debit(s.resources,repair.costs,k=>c.resources.some(r=>r.id===k));
    if(!paid.ok)return deny(paid.error);
    return {ok:true,state:{...s,resources:paid.resources,structures:s.structures.map(x=>x===b?{...x,hp:Math.min(max,b.hp+repair.amount)}:x)}};
  }
  const segments=cmd.segments;
  if(!Array.isArray(segments)||segments.length<1||segments.length>20||
    (isLarge(c)?s.structures.length+segments.length>100:s.structures.length+s.troops.length+segments.length>40))return deny('limit');
  if(!segments.every(p=>object(p)&&typeof p.type==='string'&&inside(c,p))||new Set(segments.map(p=>key(p))).size!==segments.length||segments.some((p,i)=>i>0&&!adjacent(segments[i-1],p)))return deny('route');
  const costs:Material[]=[],structures:Structure[]=[];
  for(const p of segments){
    const d=c.buildings.find(b=>b.id===p.type),f=fortFor(c,p.type);
    if(!d||!f||!['wall','gate'].includes(f.kind)||!factionTypeAllowed(c,actor,'building',d.id)||!factionUnlocked(c,s,actor,d.requires_research,d.requires_era))return deny('unavailable');
    if(!buildGround(c,p.type,p,s))return deny('terrain');
    if(structureAt(c,s,p)||s.troops.some(u=>terrainTroopOccupies(c,u,p)))return deny('occupied');
    costs.push(...d.costs);
    const id='spawn-'+(s.nextId+structures.length);
    if([...s.structures,...s.troops].some(e=>e.id===id))return deny('limit');
    structures.push({id,type:d.id,side:actor,x:p.x,y:p.y,hp:d.health,ready:s.tick+d.build_ticks,nextProduction:s.tick+d.build_ticks+(d.interval_ticks??0),training:null,trainReady:0,...constructionInvestment(d,d.costs),...initialTerrainStructure(c,d.id)});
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
export function validTerrainRecord(cmd:TerrainCommand,large=false):boolean{
  const cell=(p:NavCell)=>int(p.x,0,large?127:19)&&int(p.y,0,large?127:19)&&levelValid(p);
  const fields=(names:string[])=>keys(cmd,['kind','seq','tick',...names]);
  const ids=(list:unknown):list is string[]=>Array.isArray(list)&&list.length>0&&list.length<=12&&list.every(shortId)&&new Set(list).size===list.length;
  switch(cmd.kind){
    case 'gate':return fields(['structure','open'])&&shortId(cmd.structure)&&typeof cmd.open==='boolean';
    case 'repair':return fields(['structure'])&&shortId(cmd.structure);
    case 'terrain_action':return fields(['troop','operation','x','y'])&&cell(cmd)&&shortId(cmd.troop)&&shortId(cmd.operation);
    case 'embark':case 'disembark':return fields(['carrier','passengers'])&&shortId(cmd.carrier)&&ids(cmd.passengers)&&!cmd.passengers.includes(cmd.carrier);
    case 'waypoints':return fields(['troop','points','loop'])&&shortId(cmd.troop)&&typeof cmd.loop==='boolean'&&Array.isArray(cmd.points)&&cmd.points.length>0&&cmd.points.length<=8&&cmd.points.every(p=>object(p)&&keys(p,['x','y','level'])&&cell(p));
    case 'formation':{
      const target=(cmd as TerrainCommand&{target?:unknown}).target;
      return fields(['troops','x','y','level','pattern','heading','target'])&&cell(cmd)&&(target===undefined||shortId(target))&&
        (cmd.pattern===undefined||patterns.includes(cmd.pattern))&&(cmd.heading===undefined||headings.includes(cmd.heading))&&ids(cmd.troops);
    }
    case 'fortify':return fields(['segments'])&&Array.isArray(cmd.segments)&&cmd.segments.length>0&&cmd.segments.length<=20&&
      cmd.segments.every((p,i)=>object(p)&&keys(p,['type','x','y'])&&cell(p)&&shortId(p.type)&&(i===0||adjacent(p,cmd.segments[i-1])))&&
      new Set(cmd.segments.map(p=>key(p))).size===cmd.segments.length;
  }
}
