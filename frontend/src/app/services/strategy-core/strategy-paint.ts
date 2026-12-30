import {cellKey,type Cell} from './grid';
import {PAINT_BATCH_LIMIT} from './grid-paint';
import type {BuildingRotation} from './structure-geometry';
export type StrategyPaintCommand=
 | {kind:'build_batch';seq:number;type:string;points:Cell[];rotation?:BuildingRotation}
 | {kind:'building_demolish_batch';seq:number;structures:string[]};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(v)&&!['constructor','prototype'].includes(v);
const int=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
export function validPaintRecord(v:unknown,large=false):v is StrategyPaintCommand{
 if(!obj(v)||!int(v['seq'],1,100000))return false;
 const keys=(...fields:string[])=>Object.keys(v).every(k=>['kind','seq','tick',...fields].includes(k));
 if(v['kind']==='build_batch'){
  const p=v['points'];return keys('type','points','rotation')&&id(v['type'])&&(v['rotation']===undefined||[0,90,180,270].includes(v['rotation'] as number))&&Array.isArray(p)&&p.length>=1&&p.length<=PAINT_BATCH_LIMIT&&p.every(q=>obj(q)&&Object.keys(q).length===2&&int(q['x'],0,large?127:19)&&int(q['y'],0,large?127:19))&&new Set(p.map(q=>cellKey(q.x,q.y))).size===p.length;
 }
 if(v['kind']==='building_demolish_batch'){
  const ids=v['structures'];return keys('structures')&&Array.isArray(ids)&&ids.length>=1&&ids.length<=PAINT_BATCH_LIMIT&&ids.every(id)&&new Set(ids).size===ids.length;
 }
 return false;
}
