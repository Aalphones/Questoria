import {cellKey,cellsOf,footprintAt,type Cell} from './grid';

/** A bounded, four-connected raster stroke. The limit is shared by the city
 * and strategy tools and survives skipped pointermove samples on touch. */
export const PAINT_BATCH_LIMIT=32;
const STROKE_LIMIT=512;
const MAX_COORD=999999;
const valid=(p:Cell)=>Number.isSafeInteger(p.x)&&Number.isSafeInteger(p.y)&&Math.abs(p.x)<=MAX_COORD&&Math.abs(p.y)<=MAX_COORD;
export function paintLine(from:Cell,to:Cell,limit=STROKE_LIMIT):Cell[]{
  if(!valid(from)||!valid(to))return [];
  let x=from.x,y=from.y;const dx=Math.abs(to.x-x),dy=Math.abs(to.y-y),sx=Math.sign(to.x-x),sy=Math.sign(to.y-y);
  let ix=0,iy=0;const out:Cell[]=[{x,y}];
  while((ix<dx||iy<dy)&&out.length<Math.min(STROKE_LIMIT,Math.max(1,limit))){
    // Compare the next grid boundary intersection. A tie takes the horizontal
    // step first, then vertical. No diagonal holes and no duplicated cells.
    if(ix<dx&&(iy>=dy||(1+2*ix)*dy<=(1+2*iy)*dx)){x+=sx;ix++;}else{y+=sy;iy++;}
    out.push({x,y});
  }return out;
}
export function appendPaintStroke(prior:readonly Cell[],from:Cell,to:Cell):Cell[]{
  const out=[...prior],seen=new Set(out.map(p=>cellKey(p.x,p.y)));
  for(const p of paintLine(from,to)){const k=cellKey(p.x,p.y);if(seen.has(k))continue;if(out.length>=STROKE_LIMIT)break;seen.add(k);out.push(p);}return out;
}
/** Greedy stable, non-overlapping rectangular anchors. A multi-tile building
 * advances exactly by its footprint along a row, not by an arbitrary pixel. */
export function paintAnchors(cells:readonly Cell[],columns:number,rows:number,limit=PAINT_BATCH_LIMIT):Cell[]{
  if(!Number.isSafeInteger(columns)||!Number.isSafeInteger(rows)||columns<1||rows<1||columns>32||rows>32)return [];
  const used=new Set<string>(),out:Cell[]=[];
  for(const p of cells){if(!valid(p)||out.length>=Math.min(PAINT_BATCH_LIMIT,limit))break;const area=cellsOf(footprintAt(p,columns,rows)).map(q=>cellKey(q.x,q.y));if(area.some(k=>used.has(k)))continue;out.push(p);for(const k of area)used.add(k);}return out;
}
/** Destructive brushes select each entity once even across its whole footprint. */
export function paintEntities(cells:readonly Cell[],at:(p:Cell)=>string|null|undefined,limit=PAINT_BATCH_LIMIT):string[]{
  const ids=new Set<string>();for(const p of cells){const id=at(p);if(id)ids.add(id);if(ids.size>=Math.min(PAINT_BATCH_LIMIT,limit))break;}return [...ids];
}
export type PaintDecision<S>={ok:true;state:S}|{ok:false;reason:string};
export interface PaintPreview<I,S>{state:S;accepted:I[];rejected:{item:I;reason:string}[]}
/** Preview only: apply exact reducer checks to a temporary state sequentially,
 * so overlapping footprints, total costs, capacity and inventory cannot pass
 * individually then fail at commit. A rejected item never changes the preview. */
export function previewPaintBatch<I,S>(state:S,items:readonly I[],apply:(s:S,item:I)=>PaintDecision<S>):PaintPreview<I,S>{
  let next=state;const accepted:I[]=[],rejected:{item:I;reason:string}[]=[];
  for(const item of items.slice(0,PAINT_BATCH_LIMIT)){const r=apply(next,item);if(r.ok){next=r.state;accepted.push(item);}else rejected.push({item,reason:r.reason});}return {state:next,accepted,rejected};
}
/** Commit only when every selected placement still succeeds. The reducer must
 * return immutable states. The first rejection returns no partial state. */
export function applyPaintBatch<I,S>(state:S,items:readonly I[],apply:(s:S,item:I)=>PaintDecision<S>):PaintDecision<S>{
  if(!items.length||items.length>PAINT_BATCH_LIMIT)return {ok:false,reason:'limit'};
  let next=state;for(const item of items){const r=apply(next,item);if(!r.ok)return r;next=r.state;}return {ok:true,state:next};
}
