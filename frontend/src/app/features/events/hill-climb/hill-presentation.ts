/** The simulation always consumes whole 60Hz ticks. The presentation may
 * render fewer frames or fewer pixels without altering solver/replay inputs. */
export const HILL_MAX_FRAME_DEBT_MS=250;
export const HILL_MAX_TICKS_PER_FRAME=5;
export function hillFrameDebt(debt:number,elapsed:number):number{
  return Math.min(HILL_MAX_FRAME_DEBT_MS,Math.max(0,debt)+Math.max(0,elapsed));
}
export function hillTickAllowed(processed:number,workMs:number,economy:boolean):boolean{
  return processed<HILL_MAX_TICKS_PER_FRAME&&(processed===0||workMs<(economy?9:13));
}
export function hillBackingRatio(width:number,height:number,deviceRatio:number,economy:boolean):number{
  const area=Math.max(1,width*height);
  return Math.min(Math.max(1,deviceRatio),economy?1:2,Math.sqrt((economy?650_000:1_500_000)/area));
}
export class HillPresentation{
  private slow=0;private lastPaint=-Infinity;private low=false;
  constructor(lowEnd=false){this.low=lowEnd;}
  get economy():boolean{return this.low;}
  observe(elapsed:number,workMs:number,driving:boolean):void{
    if(this.low||!driving||elapsed<=0)return;
    this.slow=elapsed>24||workMs>10?Math.min(24,this.slow+1):Math.max(0,this.slow-2);
    // One quality downgrade per round, no frame-to-frame oscillation.
    if(this.slow>=12)this.low=true;
  }
  shouldPaint(time:number,driving:boolean,changed:boolean,dirty:boolean):boolean{
    if(!driving)return changed||dirty;
    return dirty||time-this.lastPaint>=(this.low?1000/30-1:0);
  }
  painted(time:number):void{this.lastPaint=time;}
}
