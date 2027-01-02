import type { QuantityAreaArt } from './math-workbench.types';
export interface Rect{x:number;y:number;w:number;h:number}
function packed(count:number,w:number,h:number,preferred:number){
  if(count===0)return {columns:1,cell:44,scroll:false};
  const n=Math.max(1,count),gap=4;
  const options=Array.from({length:Math.min(10,n)},(_,i)=>{const columns=i+1,rows=Math.ceil(n/columns);return {columns,cell:Math.min(200,(w-gap*(columns-1))/columns,(h-gap*(rows-1))/rows)};});
  const best=options.reduce((a,b)=>a.cell>=b.cell?a:b);
  const target=options[Math.min(n,Math.max(1,preferred))-1];
  const chosen=target.cell>=44&&(count>preferred||target.cell>=best.cell*.76)?target:best;
  return {columns:chosen.columns,cell:Math.max(44,Math.floor(chosen.cell)),scroll:chosen.cell<44};
}
export function quantityFieldLayout(count:number,width:number,height:number,preferred:number,area?:QuantityAreaArt){
  const w=Math.max(1,width),h=Math.max(1,height);
  let art:Rect={x:0,y:0,w,h},inside:Rect=art;
  if(area){
    const aw=Math.min(w,h*area.aspect),ah=aw/area.aspect;
    art={x:(w-aw)/2,y:(h-ah)/2,w:aw,h:ah};
    const r=area.inside;
    inside={x:art.x+r.x*aw,y:art.y+r.y*ah,w:r.w*aw,h:r.h*ah};
    if(area.open_front&&packed(count,inside.w,inside.h,preferred).scroll){
      art={...art,y:0};inside={...inside,y:r.y*ah,h:h-r.y*ah};
    }
  }
  return {art,inside,...packed(count,inside.w,inside.h,preferred)};
}
