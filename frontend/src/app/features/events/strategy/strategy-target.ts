import {isLarge,LargeNavigation} from '../../../services/strategy-core/large-battlefield';
import { terrainApproach, type NavCell } from '../../../services/strategy-core/terrain';
import { command, type StrategyConfig, type StrategyState, type Structure, type Troop } from '../../../services/strategy-core/simulation';
import type { Cell } from '../../../services/strategy-core/grid';

/** A tapped opponent becomes a normal, replayable Move to a legal firing
 * position. Combat still follows the authoritative automatic target rules. */
export function approachTarget(config:StrategyConfig,state:StrategyState,troop:Troop,target:Troop|Structure):NavCell|null {
  if(troop.side!=='player' || target.side===troop.side)return null;
  const unit=config.units.find(u=>u.id===troop.type);
  if(!unit)return null;
  if(config.terrain){const path=terrainApproach(config,state,troop,target,unit.range);return path===null?null:path.at(-1)??{x:troop.x,y:troop.y,level:troop.level??0};}
  const building='ready' in target?config.buildings.find(b=>b.id===target.type):undefined;
  const width=building?.width??1,height=building?.height??1;
  const range=unit.range;
  const cells:Cell[]=[];
  for(let y=Math.max(0,target.y-range);y<Math.min(config.rows,target.y+height+range);y++){
    for(let x=Math.max(0,target.x-range);x<Math.min(config.columns,target.x+width+range);x++){
      const d=Math.max(0,target.x-x,x-(target.x+width-1))+Math.max(0,target.y-y,y-(target.y+height-1));
      if(d>0&&d<=range)cells.push({x,y});
    }
  }
  cells.sort((a,b)=>Math.abs(a.x-troop.x)+Math.abs(a.y-troop.y)-Math.abs(b.x-troop.x)-Math.abs(b.y-troop.y)||a.y-b.y||a.x-b.x);
  if(isLarge(config)){const nav=new LargeNavigation(config,state);for(let i=0;i<Math.min(cells.length,96);i+=16){const route=nav.path(troop,cells.slice(i,i+16));if(route==='defer')break;if(route)return route.goal;}return null;}
  return cells.find(cell=>command(config,state,{kind:'move',seq:state.sequence+1,troop:troop.id,...cell}).ok)??null;
}

/** A tiny assist radius in board coordinates. Ambiguous neighbouring targets are not
 * guessed; the caller must first rule out an exact footprint hit and normal movement. */
export function assistedTarget<T>(point:Cell,candidates:readonly {entity:T;center:Cell}[],radius:number):T|null{
  const nearby=candidates.map(({entity,center})=>({entity,distance:Math.hypot(center.x-point.x,center.y-point.y)})).filter(c=>c.distance<=radius).sort((a,b)=>a.distance-b.distance);
  return nearby.length&&(!nearby[1]||nearby[1].distance-nearby[0].distance>=Math.min(.2,radius*.35))?nearby[0].entity:null;
}
