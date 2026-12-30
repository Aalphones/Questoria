/** One-shot timer measured in active, visible milliseconds, rather than wall time.
 * An invalidated callback may still have been queued by the browser: the generation
 * check ensures a paused or replaced stage can never emit through it. */
export interface DelayClock {
  now():number;
  schedule(callback:()=>void,delay:number):unknown;
  cancel(handle:unknown):void;
}
const browserClock:DelayClock={now:()=>performance.now(),schedule:(callback,delay)=>setTimeout(callback,delay),cancel:handle=>clearTimeout(handle as ReturnType<typeof setTimeout>)};
export class VisibleDelay {
  private remaining=0;
  private generation=0;
  private started:number|null=null;
  private handle:unknown;
  private completed=false;
  constructor(private readonly callback:()=>void|boolean,private readonly clock:DelayClock=browserClock){}
  reset(ms:number):void{this.pause();this.remaining=Math.max(0,ms);this.completed=false;}
  resume():void{
    if(this.completed||this.started!==null)return;
    const generation=++this.generation;this.started=this.clock.now();
    this.handle=this.clock.schedule(()=>{
      if(generation!==this.generation||this.started===null||this.completed)return;
      this.started=null;this.remaining=0;this.completed=true;
      if(this.callback()===false)this.completed=false;
    },this.remaining);
  }
  pause():void{
    if(this.started===null)return;
    this.remaining=Math.max(0,this.remaining-(this.clock.now()-this.started));this.started=null;
    this.generation++;this.clock.cancel(this.handle);
  }
  destroy():void{this.pause();this.completed=true;}
}

/** Opening and revealing remain player actions. Only a genuinely visible
 * summary may trigger the automatic transition. */
export function rewardSummaryReady(open:boolean,ready:boolean,presentation:'chest'|'booster'|'spotlight',all:boolean,cards:number):boolean{
  return open&&ready&&(presentation!=='booster'||all||cards===0);
}
export function rewardDwellMs(minimum:number,tileCount:number):number{return Math.max(1800,minimum,Math.min(4500,1200+350*tileCount));}
