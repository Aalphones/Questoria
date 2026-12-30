import type {Cell} from './grid';
import type {OpsVehicleRun} from './operations.types';
import type {StrategyConfig,StrategyState} from './simulation';

/** Catmull–Rom curve through authored and validated grid cells. Tight curves
 * are bounded to the reserved cell corridor, not an unconstrained nav path.
 * This only changes visual pose; vehicle occupancy remains the exact journal. */
export function routeCurvePoint(track:readonly Cell[],position:number):Cell|null{
  if(!track.length)return null;
  const at=Math.max(0,Math.min(track.length-1,position)),i=Math.floor(at),t=at-i;
  const a=track[Math.max(0,i-1)],b=track[i],c=track[Math.min(track.length-1,i+1)],d=track[Math.min(track.length-1,i+2)];
  const spline=(a:number,b:number,c:number,d:number)=>{
    const x=.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
    const padding=b===c?.22:0;return Math.max(Math.min(b,c)-padding,Math.min(Math.max(b,c)+padding,x));
  };
  return {x:spline(a.x,b.x,c.x,d.x),y:spline(a.y,b.y,c.y,d.y)};
}
export function transportPose(config:StrategyConfig,state:StrategyState,vehicle:OpsVehicleRun,offset=0):Cell{
  const fallback=offset?vehicle.trail?.[offset-1]??vehicle:vehicle,track=vehicle.track;
  if(!track?.length||vehicle.segment===undefined)return fallback;
  const d=config.operations?.vehicles?.find(v=>v.id===vehicle.id),route=config.operations?.routes?.find(r=>r.id===d?.route);
  if(!d||!route)return fallback;
  const speed=route.segments?.[vehicle.segment]?.speed_ticks??d.move_ticks;
  const index=Math.max(0,track.length-vehicle.path.length-1);
  // No extrapolation across a blocked section. The fraction advances only
  // inside the reserved next cell and is frozen at the simulation tick.
  const fraction=vehicle.phase==='moving'&&vehicle.path.length?Math.max(0,Math.min(1,1-(vehicle.nextMove-state.tick)/speed)):0;
  return routeCurvePoint(track,index+fraction-offset)??fallback;
}
