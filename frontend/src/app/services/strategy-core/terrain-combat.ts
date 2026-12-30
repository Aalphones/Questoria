import {structureFootprint} from './structure-geometry';
import type { Cell } from './grid';
import { contains, footprintAt } from './grid';
import { effectiveTerrain, profileFor, fortFor, troopWidth, isEmbarked, type Movement } from './terrain';
import type { StrategyConfig, StrategyState, Structure, Troop, Bolt } from './simulation';

export interface Magazine {capacity:number;shot_cost:number;reload_ticks:number;supply?:string[];supply_range?:number}
export interface Splash {radius:number;damage:number;friendly_fire?:boolean}
export interface CombatProfile {unit:string;armor?:number;targets?:Movement[];structures?:boolean;magazine?:Magazine;splash?:Splash}
export interface TerrainCombat {line_of_sight:boolean;high_ground_bonus?:number;profiles:CombatProfile[]}
const movements:Movement[]=['land','water','air','underground'];
const int=(n:unknown,min:number,max:number):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=min&&n<=max;
const object=(n:unknown):n is Record<string,unknown>=>!!n&&typeof n==='object'&&!Array.isArray(n);
const keys=(o:object,allowed:string[])=>Object.keys(o).every(k=>allowed.includes(k));
export const combatProfile=(c:StrategyConfig,type:string)=>c.terrain?.combat?.profiles.find(p=>p.unit===type);
export function isCombatConfig(c:StrategyConfig):boolean{
  const combat=c.terrain?.combat;if(combat===undefined)return true;
  return object(combat)&&keys(combat,['line_of_sight','high_ground_bonus','profiles'])&&typeof combat.line_of_sight==='boolean'&&
    (combat.high_ground_bonus===undefined||int(combat.high_ground_bonus,0,100))&&Array.isArray(combat.profiles)&&combat.profiles.length<=12&&
    new Set(combat.profiles.map(p=>p?.unit)).size===combat.profiles.length&&combat.profiles.every(p=>{
      if(!object(p)||!keys(p,['unit','armor','targets','structures','magazine','splash'])||!c.units.some(u=>u.id===p.unit)||
        (p.armor!==undefined&&!int(p.armor,0,999))||(p.structures!==undefined&&typeof p.structures!=='boolean')||
        (p.targets!==undefined&&(!Array.isArray(p.targets)||!p.targets.length||p.targets.length>4||new Set(p.targets).size!==p.targets.length||p.targets.some(t=>!movements.includes(t)))))return false;
      const m=p.magazine,f=p.splash;
      return (m===undefined||(object(m)&&keys(m,['capacity','shot_cost','reload_ticks','supply','supply_range'])&&int(m.capacity,1,100)&&
        int(m.shot_cost,1,m.capacity)&&int(m.reload_ticks,1,1200)&&(m.supply_range===undefined||int(m.supply_range,1,4))&&
        (m.supply===undefined||Array.isArray(m.supply)&&m.supply.length>0&&m.supply.length<=12&&new Set(m.supply).size===m.supply.length&&m.supply.every(key=>c.buildings.some(b=>b.id===key)))))&&
        (f===undefined||(object(f)&&keys(f,['radius','damage','friendly_fire'])&&int(f.radius,1,3)&&int(f.damage,1,1000)&&
          (f.friendly_fire===undefined||typeof f.friendly_fire==='boolean')));
    });
}
export function allowedCombatTarget(c:StrategyConfig,u:Troop,target:Troop|Structure):boolean{
  const p=combatProfile(c,u.type);
  if('ready' in target)return p?.structures!==false;
  return !isEmbarked(target)&&(!p?.targets||p.targets.includes(profileFor(c,target.type).kind));
}
function footprint(c:StrategyConfig,e:Troop|Structure){
  const b='ready' in e?c.buildings.find(b=>b.id===e.type):undefined;
  return b?structureFootprint(c,e):footprintAt(e,troopWidth(c,e.type),troopWidth(c,e.type));
}
function eye(c:StrategyConfig,s:StrategyState,e:Troop|Structure):number{
  const h=effectiveTerrain(c,s,e).height;
  if('ready' in e)return h+1;
  const kind=profileFor(c,e.type).kind;
  return h+(e.level??0)+(kind==='air'?4:kind==='underground'?0:1);
}
/** Integer cell line with conservative height test. Same-height opaque terrain
 * and closed fortifications interrupt fire; open gates and raised positions
 * may expose a legal firing line. No vector or external geometry required. */
export function lineOfSight(c:StrategyConfig,s:StrategyState,from:Troop|Structure,to:Troop|Structure):boolean{
  if(!c.terrain?.combat?.line_of_sight)return true;
  const fromArea=footprint(c,from),toArea=footprint(c,to);
  const a={x:Math.floor(fromArea.x+fromArea.columns/2),y:Math.floor(fromArea.y+fromArea.rows/2)};
  const b={x:Math.floor(toArea.x+toArea.columns/2),y:Math.floor(toArea.y+toArea.rows/2)};
  const dx=Math.abs(b.x-a.x),dy=Math.abs(b.y-a.y),steps=Math.max(dx,dy),sx=a.x<b.x?1:-1,sy=a.y<b.y?1:-1;
  const startEye=eye(c,s,from),endEye=eye(c,s,to);
  let x=a.x,y=a.y,error=dx-dy,i=0;
  while(x!==b.x||y!==b.y){
    const twice=2*error;if(twice>-dy){error-=dy;x+=sx;}if(twice<dx){error+=dx;y+=sy;}
    i++;const cell={x,y};if(contains(fromArea,cell)||contains(toArea,cell))continue;
    const t=effectiveTerrain(c,s,cell),fort=s.structures.find(q=>q.hp>0&&q.ready<=s.tick&&contains(footprint(c,q),cell));
    const f=fort&&fortFor(c,fort.type);
    const blocks=f&&(f.kind==='gate'&&fort?.open?false:f.blocks_sight??['wall','gate','tower'].includes(f.kind));
    const top=t.height+(t.blocks_sight?1:0)+(blocks?1:0);
    if(top>=(startEye+(endEye-startEye)*i/Math.max(1,steps)))return false;
  }
  return true;
}
export function terrainCanAttack(c:StrategyConfig,s:StrategyState,u:Troop,target:Troop|Structure):boolean{
  return allowedCombatTarget(c,u,target)&&lineOfSight(c,s,u,target);
}
export function initialCombatUnit(c:StrategyConfig,type:string):{ammo?:number;reloadReady?:number}{
  const m=combatProfile(c,type)?.magazine;return m?{ammo:m.capacity,reloadReady:0}:{};
}
function atSupply(c:StrategyConfig,s:StrategyState,u:Troop,m:Magazine):boolean{
  if(!m.supply)return true;
  const a=footprint(c,u);
  return s.structures.some(b=>{
    if(b.side!==u.side||b.ready>s.tick||!m.supply!.includes(b.type))return false;
    const p=footprint(c,b);
    return Math.max(0,p.x-(a.x+a.columns-1),a.x-(p.x+p.columns-1))+
      Math.max(0,p.y-(a.y+a.rows-1),a.y-(p.y+p.rows-1))<=(m.supply_range??1);
  });
}
export function magazineReady(c:StrategyConfig,s:StrategyState,u:Troop):boolean{
  const m=combatProfile(c,u.type)?.magazine;if(!m)return true;
  if((u.ammo??0)>=m.shot_cost)return true;
  if(!atSupply(c,s,u,m)){u.reloadReady=0;return false;}
  if(!u.reloadReady){u.reloadReady=s.tick+m.reload_ticks;return false;}
  if(u.reloadReady>s.tick)return false;
  u.ammo=m.capacity;u.reloadReady=0;return true;
}
export function shotAmmo(c:StrategyConfig,u:Troop,bolt:Bolt):void{
  const p=combatProfile(c,u.type);
  if(p?.magazine)u.ammo=Math.max(0,(u.ammo??0)-p.magazine.shot_cost);
  if(p?.splash){bolt.splashRadius=p.splash.radius;bolt.splashDamage=p.splash.damage;bolt.friendlyFire=p.splash.friendly_fire??false;}
}
export function combatReduction(c:StrategyConfig,s:StrategyState|undefined,e:Troop|Structure):number{
  const armor='ready' in e?fortFor(c,e.type)?.armor??0:combatProfile(c,e.type)?.armor??0;
  return armor+(s?effectiveTerrain(c,s,e).cover??0:0);
}
export function combatHeightBonus(c:StrategyConfig,s:StrategyState|undefined,u:Troop,e:Troop|Structure):number{
  if(!s||!c.terrain?.combat)return (u.level??0)===1&&('ready' in e||(e.level??0)===0)?1:0;
  return eye(c,s,u)>eye(c,s,e)?c.terrain.combat.high_ground_bonus??1:0;
}
export function splashTargets(c:StrategyConfig,s:StrategyState,bolt:Bolt):{id:string;damage:number}[]{
  if(!bolt.splashRadius||!bolt.splashDamage)return [];
  const center:Cell={x:bolt.toX,y:bolt.toY};
  return [...s.structures,...s.troops].filter(e=>e.id!==bolt.target&&('ready' in e||!isEmbarked(e))&&
    (bolt.friendlyFire||e.side!==bolt.side)&&Math.abs(e.x-center.x)+Math.abs(e.y-center.y)<=bolt.splashRadius!)
    .map(e=>({id:e.id,damage:Math.max(1,bolt.splashDamage!-combatReduction(c,s,e))}));
}
