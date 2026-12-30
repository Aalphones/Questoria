import type { Cell } from '../../../services/strategy-core/grid';
import type { StrategyConfig, Troop } from '../../../services/strategy-core/simulation';
import { isEmbarked, troopWidth } from '../../../services/strategy-core/terrain';
export const MAX_GROUP=12;
export interface UnitRectangle {from:Cell;to:Cell}
/** Caller passes currently visible troops only. Board-space intersection also
 * selects a large unit if a corner of its footprint is inside the band. */
export function rectangleSelection(c:StrategyConfig,units:readonly Troop[],box:UnitRectangle):string[]{
 const l=Math.min(box.from.x,box.to.x),r=Math.max(box.from.x,box.to.x),t=Math.min(box.from.y,box.to.y),b=Math.max(box.from.y,box.to.y);
 return units.filter(u=>u.side==='player'&&u.hp>0&&!isEmbarked(u)&&u.x<r&&u.x+troopWidth(c,u.type)>l&&u.y<b&&u.y+troopWidth(c,u.type)>t)
   .sort((a,b)=>a.y-b.y||a.x-b.x||a.id.localeCompare(b.id)).map(u=>u.id);
}
export function extendSelection(previous:readonly string[],next:readonly string[],extend:boolean):string[]{return [...new Set([...(extend?previous:[]),...next])].slice(0,MAX_GROUP);}
export function toggleSelection(previous:readonly string[],id:string):string[]{return previous.includes(id)?previous.filter(x=>x!==id):extendSelection(previous,[id],true);}

/** Liang-Barsky segment/AABB collision; finger brush covers whole unit footprint,
 * and no units in the rectangle corners that the finger never touched. */
export function brushSelection(c:StrategyConfig,units:readonly Troop[],from:Cell,to:Cell):string[]{
 return units.filter(u=>{
   if(u.side!=='player'||u.hp<=0||isEmbarked(u))return false;
   const w=troopWidth(c,u.type),dx=to.x-from.x,dy=to.y-from.y;let a=0,b=1;
   for(const [p,q] of [[-dx,from.x-u.x],[dx,u.x+w-from.x],[-dy,from.y-u.y],[dy,u.y+w-from.y]]){
     if(p===0){if(q<0)return false;continue;}
     const n=q/p;if(p<0)a=Math.max(a,n);else b=Math.min(b,n);if(a>b)return false;
   }
   return true;
 }).sort((a,b)=>a.y-b.y||a.x-b.x||a.id.localeCompare(b.id)).map(u=>u.id);
}
export function cleanControlGroups(groups:Readonly<Record<string,readonly string[]>>,eligible:ReadonlySet<string>):Record<string,string[]>{
 return Object.fromEntries(Object.entries(groups).filter(([slot])=>/^[1-9]$/.test(slot)).map(([slot,ids])=>[slot,extendSelection([],ids.filter(id=>eligible.has(id)),false)]).filter(([,ids])=>ids.length>0));
}
