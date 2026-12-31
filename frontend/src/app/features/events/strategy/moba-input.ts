import type { Cell } from '../../../services/strategy-core/grid';
export const STOP:Cell={x:0,y:0};
/** Intent is quantized once, not every animation frame, so the existing command
 * journal stays bounded. A dead-zone avoids drift and ambiguous centre taps. */
export function stickDirection(x:number,y:number,dead=.23):Cell{
  if(!Number.isFinite(x)||!Number.isFinite(y)||Math.hypot(x,y)<dead)return STOP;
  const angle=Math.atan2(y,x),octant=Math.round(angle/(Math.PI/4));
  return {x:Math.round(Math.cos(octant*Math.PI/4)),y:Math.round(Math.sin(octant*Math.PI/4))};
}
export function keyDirection(keys:ReadonlySet<string>):Cell{
  const key=(a:string,b:string)=>keys.has(a)||keys.has(b);
  return {x:Number(key('d','arrowright'))-Number(key('a','arrowleft')),y:Number(key('s','arrowdown'))-Number(key('w','arrowup'))};
}
export const equalDirection=(a:Cell,b:Cell):boolean=>a.x===b.x&&a.y===b.y;
