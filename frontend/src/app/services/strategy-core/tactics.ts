import {partyRelation,validFactionSide} from './factions';
import type {DataObject} from '../../models/dynamic-data.types';
import type {Command,Decision,StrategyConfig,StrategyState,Structure,Troop} from './simulation';
import {isLarge} from './large-battlefield';
import {canOccupy,effectiveTerrain,isEmbarked,movementRouteToGoals,terrainDestination,terrainDistance,type NavCell} from './terrain';
import {allowedCombatTarget,terrainCanAttack} from './terrain-combat';
import {canSee,hostile,type StrategySide} from './development';
import {structureFootprint} from './structure-geometry';
export type Stance='normal'|'hold'|'defend'|'retreat';
export type TacticalKind=Exclude<Stance,'normal'>|'escort';
export interface SafePoint {side:StrategySide;x:number;y:number;level?:0|1}
export interface TacticsConfig {defend_radius:number;escort_radius:number;replan_ticks:number;allow_disband:boolean;safe_points:SafePoint[];bot_retreat_hp_percent?:number;cover_weight?:number}
interface TacticalPoint extends DataObject {x:number;y:number;level:0|1}
export type TacticalOrder=DataObject & {kind:TacticalKind;anchor:TacticalPoint;target?:string;nextPlan:number;status:'holding'|'moving'|'blocked'};
export interface TacticsState extends DataObject {orders:Record<string,TacticalOrder>}
export type TacticalCommand =
 | {kind:'stance';seq:number;troops:string[];stance:Stance}
 | {kind:'escort';seq:number;troops:string[];target:string}
 | {kind:'disband';seq:number;troops:string[]};
const MAX_GROUP=12;
const int=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(v)&&!['constructor','prototype'].includes(v);
const side=(v:unknown):v is StrategySide=>validFactionSide(v);
const point=(p:NavCell):TacticalPoint=>({x:p.x,y:p.y,level:p.level??0});
const same=(a:NavCell,b:NavCell)=>a.x===b.x&&a.y===b.y&&(a.level??0)===(b.level??0);
const dist=(a:NavCell,b:NavCell)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y)+Math.abs((a.level??0)-(b.level??0));
const key=(p:NavCell)=>p.x+':'+p.y+':'+(p.level??0);
const inside=(c:StrategyConfig,p:NavCell)=>int(p.x,0,c.columns-1)&&int(p.y,0,c.rows-1)&&(p.level===undefined||p.level===0||p.level===1);
const ally=(s:StrategyState,actor:StrategySide,e:Troop|Structure)=>e.side===actor||(s.factions?partyRelation(s,actor,e.side)==='allied':s.development?.relation==='allied');
const alive=(e:Troop|Structure)=>e.hp>0&&('ready' in e||!isEmbarked(e));
export function isTacticsConfig(c:StrategyConfig):boolean{
  const t=c.tactics;if(t===undefined)return true;if(!obj(t as unknown))return false;
  if(!int(t.defend_radius,1,8)||!int(t.escort_radius,1,4)||!int(t.replan_ticks,5,120)||typeof t.allow_disband!=='boolean'||(t.bot_retreat_hp_percent!==undefined&&!int(t.bot_retreat_hp_percent,0,90))||(t.cover_weight!==undefined&&!int(t.cover_weight,0,10))||!Array.isArray(t.safe_points)||t.safe_points.length>12)return false;
  return t.safe_points.every(p=>obj(p as unknown)&&side(p.side)&&(c.factions?c.factions.parties.some(f=>f.side===p.side):p.side==='player'||p.side==='enemy')&&inside(c,p)&&!c.blocked.some(b=>b.x===p.x&&b.y===p.y)&&(c.terrain||p.level!==1)&&(!effectiveTerrain(c,undefined,p).owner||effectiveTerrain(c,undefined,p).owner==='neutral'||effectiveTerrain(c,undefined,p).owner===p.side))&&new Set(t.safe_points.map(p=>p.side+':'+key(p))).size===t.safe_points.length;
}
export const initialTactics=():TacticsState=>({orders:{}});
export function tacticalOrder(s:StrategyState,u:Troop):TacticalOrder|undefined{return s.tactics?.orders[u.id];}
export function isTacticalCommand(cmd:unknown):cmd is TacticalCommand{
  if(!obj(cmd)||!['stance','escort','disband'].includes(String(cmd['kind']))||!Array.isArray(cmd['troops'])||cmd['troops'].length<1||cmd['troops'].length>MAX_GROUP||!cmd['troops'].every(id)||new Set(cmd['troops']).size!==cmd['troops'].length)return false;
  const allowed=['kind','seq','troops','tick',...(cmd['kind']==='stance'?['stance']:cmd['kind']==='escort'?['target']:[])];if(Object.keys(cmd).some(k=>!allowed.includes(k)))return false;
  return cmd['kind']==='stance'?['normal','hold','defend','retreat'].includes(String(cmd['stance'])):cmd['kind']==='escort'?id(cmd['target']):true;
}
function candidates(c:StrategyConfig,u:Troop,target:Troop|Structure,radius:number):NavCell[]{
  const bounds='ready' in target?structureFootprint(c,target):{x:target.x,y:target.y,columns:1,rows:1};const points:NavCell[]=[];
  for(let y=Math.max(0,bounds.y-radius-2);y<Math.min(c.rows,bounds.y+bounds.rows+radius);y++)for(let x=Math.max(0,bounds.x-radius-2);x<Math.min(c.columns,bounds.x+bounds.columns+radius);x++)for(const level of (c.terrain?[0,1] as const:[0] as const)){
    const p={x,y,level};if(terrainDistance(c,{...u,...p},target)<=radius)points.push(p);
  }
  return points;
}
function cover(c:StrategyConfig,s:StrategyState,p:NavCell):number{return Math.min(100,effectiveTerrain(c,s,p).cover??0);}
function safeTiles(c:StrategyConfig,s:StrategyState,u:Troop):NavCell[]{
  const allowed=(p:NavCell)=>{const owner=effectiveTerrain(c,s,p).owner;return !owner||owner==='neutral'||owner===u.side;};
  const authored=c.tactics!.safe_points.filter(p=>p.side===u.side&&allowed(p));
  const own=s.structures.filter(b=>b.side===u.side&&b.hp>0&&b.ready<=s.tick).flatMap(b=>candidates(c,u,b,1));
  return [...new Map([...authored,...own].filter(allowed).map(p=>[key(p),p])).values()];
}
export function tacticalSafeHere(c:StrategyConfig,s:StrategyState,u:Troop):boolean{return !!c.tactics&&safeTiles(c,s,u).some(p=>same(p,u));}
function safeGoal(c:StrategyConfig,s:StrategyState,u:Troop,exclude:ReadonlySet<string>=new Set()):NavCell|null{
  const options=safeTiles(c,s,u).filter(p=>!exclude.has(key(p)));if(!options.length)return null;
  const threats=[...s.troops,...s.structures].filter(e=>alive(e)&&hostile(s,u.side,e.side)&&canSee(c,s,u.side,e));
  const weight=c.tactics?.cover_weight??0;
  const route=movementRouteToGoals(c,s,u,options,p=>-cover(c,s,p)*weight-(threats.length?Math.min(10,...threats.map(e=>dist(p,e)))*25:0));
  return route?.goal??null;
}
function followGoal(c:StrategyConfig,s:StrategyState,u:Troop,allyTarget:Troop|Structure,exclude:ReadonlySet<string>=new Set()):NavCell|null{
  const radius=c.tactics!.escort_radius;
  if(terrainDistance(c,u,allyTarget)<=radius&&!exclude.has(key(u)))return point(u);
  const options=candidates(c,u,allyTarget,radius).filter(p=>!exclude.has(key(p)));
  return movementRouteToGoals(c,s,u,options,p=>-cover(c,s,p)*(c.tactics?.cover_weight??0))?.goal??null;
}
/** Choose a reachable, legal actual firing cell; cover competes with travel distance.
 * No enemy outside the currently visible set enters this planner. */
export function bestTacticalAttackPoint(c:StrategyConfig,s:StrategyState,u:Troop,targets:readonly (Troop|Structure)[],anchor?:NavCell):NavCell|null{
  if(!c.tactics)return null;const range=c.units.find(d=>d.id===u.type)?.range??1;
  const allowed=targets.filter(e=>alive(e)&&hostile(s,u.side,e.side)&&canSee(c,s,u.side,e)&&allowedCombatTarget(c,u,e)).sort((a,b)=>terrainDistance(c,u,a)-terrainDistance(c,u,b)||(a.id<b.id?-1:a.id>b.id?1:0));
  const within=(p:NavCell)=>!anchor||dist(p,anchor)<=c.tactics!.defend_radius;
  if(within(u)&&allowed.some(e=>terrainDistance(c,u,e)<=range&&terrainCanAttack(c,s,u,e)))return point(u);
  const options=new Map<string,NavCell>();
  for(const target of allowed.slice(0,8))for(const p of candidates(c,u,target,range))if(within(p)&&!options.has(key(p))&&terrainCanAttack(c,s,{...u,...p},target))options.set(key(p),p);
  const weight=c.tactics.cover_weight??0;
  return movementRouteToGoals(c,s,u,[...options.values()],p=>-cover(c,s,p)*weight)?.goal??null;
}
function returnToAnchor(c:StrategyConfig,s:StrategyState,u:Troop,anchor:NavCell):NavCell|null{
  if(same(u,anchor))return point(u);
  if(canOccupy(c,s,u,anchor)){const exact=movementRouteToGoals(c,s,u,[anchor],()=>0);if(exact)return exact.goal;}
  const radius=c.tactics!.defend_radius,points:NavCell[]=[];
  for(let y=Math.max(0,anchor.y-radius);y<=Math.min(c.rows-1,anchor.y+radius);y++)for(let x=Math.max(0,anchor.x-radius);x<=Math.min(c.columns-1,anchor.x+radius);x++){const p={x,y,level:anchor.level??0};if(dist(p,anchor)<=radius)points.push(p);}
  return movementRouteToGoals(c,s,u,points,p=>dist(p,anchor)*150)?.goal??null;
}
function stop(c:StrategyConfig,u:Troop):Troop{return c.terrain?terrainDestination(u,u):{...u,targetX:u.x,targetY:u.y};}
function send(c:StrategyConfig,u:Troop,p:NavCell):Troop{return c.terrain?terrainDestination(u,p):{...u,targetX:p.x,targetY:p.y};}
function wouldCycle(s:StrategyState,units:readonly string[],target:string):boolean{
  let id:string|undefined=target;const seen=new Set<string>();while(id){if(units.includes(id)||seen.has(id))return true;seen.add(id);const next:TacticalOrder|undefined=s.tactics?.orders[id];id=next?.kind==='escort'?next.target:undefined;}return false;
}
export function tacticsCommand(c:StrategyConfig,s:StrategyState,cmd:TacticalCommand,actor:StrategySide):Decision{
  const deny=(reason:string):Decision=>({ok:false,reason});if(!c.tactics||!s.tactics||!isTacticalCommand(cmd))return deny('unavailable');
  const units=cmd.troops.map(id=>s.troops.find(u=>u.id===id&&u.side===actor&&u.hp>0&&!isEmbarked(u)));
  if(units.some(u=>!u))return deny('unavailable');const owned=units as Troop[],orders={...s.tactics.orders};
  if(cmd.kind==='disband'){
    if(!c.tactics.allow_disband||owned.some(u=>s.troops.some(p=>p.embarkedOn===u.id)))return deny('occupied');
    const removed=new Set(cmd.troops);for(const id of removed)delete orders[id];
    for(const [id,o] of Object.entries(orders))if(o.kind==='escort'&&removed.has(o.target!)){const u=s.troops.find(u=>u.id===id);if(u)orders[id]={kind:'hold',anchor:point(u),nextPlan:s.tick,status:'holding'};}
    return {ok:true,state:{...s,tactics:{orders},troops:s.troops.filter(u=>!removed.has(u.id)).map(u=>orders[u.id]?.kind==='hold'?stop(c,u):u)}};
  }
  const target=cmd.kind==='escort'?[...s.troops,...s.structures].find(e=>e.id===cmd.target&&alive(e)&&ally(s,actor,e)&&canSee(c,s,actor,e)):undefined;
  if(cmd.kind==='escort'&&(!target||wouldCycle(s,cmd.troops,target.id)))return deny('unavailable');
  const next=new Map<string,Troop>(),reserved=new Set<string>();
  for(const u of owned){
    if(cmd.kind==='stance'&&cmd.stance==='normal'){delete orders[u.id];next.set(u.id,stop(c,u));continue;}
    const kind=cmd.kind==='escort'?'escort':cmd.stance as TacticalKind;
    const destination=kind==='retreat'?safeGoal(c,s,u,reserved):kind==='escort'?followGoal(c,s,u,target!,reserved):point(u);
    if(!destination)return deny('route');reserved.add(key(destination));
    const anchor=kind==='retreat'?point(destination):point(u),at=same(u,destination);
    const actualKind=kind==='retreat'&&at?'hold':kind;
    orders[u.id]={kind:actualKind,anchor,...(target?{target:target.id}:{}),nextPlan:s.tick+c.tactics.replan_ticks,status:at?'holding':'moving'};
    next.set(u.id,at?stop(c,u):send(c,u,destination));
  }
  return {ok:true,state:{...s,tactics:{orders},troops:s.troops.map(u=>next.get(u.id)??u)}};
}
/** Explicit manual navigation replaces persistent conduct for exactly its addressed units. */
export function clearTacticsOnCommand(s:StrategyState,cmd:Command):StrategyState{
  if(!s.tactics)return s;let ids:readonly string[]=[];
  if(cmd.kind==='move'||cmd.kind==='waypoints')ids=[cmd.troop];else if(cmd.kind==='formation')ids=cmd.troops;else if(cmd.kind==='embark'||cmd.kind==='disembark')ids=cmd.passengers;
  if(!ids.some(id=>s.tactics?.orders[id]))return s;const orders={...s.tactics.orders};for(const id of ids)delete orders[id];return {...s,tactics:{orders}};
}
export function pruneTactics(s:StrategyState):void{
  if(!s.tactics)return;const live=new Set(s.troops.map(u=>u.id));const orders=Object.fromEntries(Object.entries(s.tactics.orders).filter(([id])=>live.has(id)));s.tactics={orders};
}
function saveOrder(s:StrategyState,u:Troop,o:TacticalOrder):void{s.tactics={orders:{...s.tactics!.orders,[u.id]:o}};}
function setDestination(c:StrategyConfig,u:Troop,p:NavCell):void{const v=send(c,u,p);u.targetX=v.targetX;u.targetY=v.targetY;if(c.terrain)u.targetLevel=v.targetLevel;delete u.waypointOrder;}
/** Updates only this order's existing target. Movement, ammunition, attack,
 * terrain and damage remain in the common simulation tick. */
export function advanceTacticalOrder(c:StrategyConfig,s:StrategyState,u:Troop):{controlled:boolean;retreating:boolean}{
  const previous=tacticalOrder(s,u),cfg=c.tactics;if(!cfg||!previous)return {controlled:false,retreating:false};
  if(previous.kind==='hold'){setDestination(c,u,u);return {controlled:true,retreating:false};}
  const retreating=previous.kind==='retreat';const target=previous.kind==='escort'?[...s.troops,...s.structures].find(e=>e.id===previous.target&&alive(e)&&ally(s,u.side,e)&&canSee(c,s,u.side,e)):undefined;
  if(previous.kind==='escort'&&!target){setDestination(c,u,u);saveOrder(s,u,{kind:'hold',anchor:point(u),nextPlan:s.tick,status:'holding'});return {controlled:true,retreating:false};}
  if(retreating&&same(u,previous.anchor)&&safeTiles(c,s,u).some(p=>same(p,u))){setDestination(c,u,u);saveOrder(s,u,{kind:'hold',anchor:point(u),nextPlan:s.tick,status:'holding'});return {controlled:true,retreating:false};}
  if(target&&terrainDistance(c,u,target)<=cfg.escort_radius){setDestination(c,u,u);if(previous.status!=='holding')saveOrder(s,u,{...previous,status:'holding',nextPlan:s.tick+cfg.replan_ticks});return {controlled:true,retreating:false};}
  if(previous.nextPlan>s.tick)return {controlled:true,retreating};
  let p:NavCell|null;
  if(retreating)p=safeGoal(c,s,u);
  else if(target)p=followGoal(c,s,u,target);
  else{
    const foes=[...s.troops,...s.structures].filter(e=>alive(e)&&hostile(s,u.side,e.side)&&canSee(c,s,u.side,e)&&terrainDistance(c,{...u,...previous.anchor},e)<=cfg.defend_radius);
    p=bestTacticalAttackPoint(c,s,u,foes,previous.anchor)??returnToAnchor(c,s,u,previous.anchor);
  }
  setDestination(c,u,p??u);saveOrder(s,u,{...previous,...(retreating&&p?{anchor:point(p)}:{}),nextPlan:s.tick+cfg.replan_ticks,status:p?same(u,p)?'holding':'moving':'blocked'});
  return {controlled:true,retreating};
}
export function readTactics(value:unknown,c?:StrategyConfig,large=false):value is TacticsState{
  if(!obj(value)||!obj(value['orders'])||Object.keys(value['orders']).length>(large||c&&isLarge(c)?200:40)||(c&&!c.tactics))return false;
  return Object.entries(value['orders']).every(([unit,o])=>id(unit)&&obj(o)&&['hold','defend','retreat','escort'].includes(String(o['kind']))&&obj(o['anchor'])&&int(o['anchor']['x'],0,c?c.columns-1:large?127:19)&&int(o['anchor']['y'],0,c?c.rows-1:large?127:19)&&(o['anchor']['level']===0||o['anchor']['level']===1)&&int(o['nextPlan'],0,large||c&&isLarge(c)?12120:6120)&&['holding','moving','blocked'].includes(String(o['status']))&&(o['kind']==='escort'?id(o['target']):o['target']===undefined));
}
