import { runnerPosition, type RunnerConfig, type RunnerState } from './runner.rules';

/** Render-only coordinates. Never consumed by collision or progress rules. */
export interface RunnerFrame {
  readonly distance:number; readonly lane:number; readonly altitude:number;
  readonly bank:number; readonly pitch:number; readonly jump:number; readonly slide:number; readonly stride:number;
}
export interface ProjectionPoint { readonly x:number; readonly y:number; readonly scale:number; readonly laneWidth:number }
const clamp=(n:number,lo:number,hi:number):number=>Math.max(lo,Math.min(hi,n));
const mix=(a:number,b:number,t:number):number=>a+(b-a)*t;
const ease=(t:number):number=>{const a=clamp(t,0,1);return a*a*(3-2*a)};

/** curves: [] explicitly straight; omitted gives continuous flowing bends. Lane-width offsets. */
export function curveOffset(config:RunnerConfig,at:number):number{
  if(config.curves===undefined)return 1.05*Math.sin(at/15)+.43*Math.sin(at/6.7);
  let previous={at:0,offset:0};
  for(const point of config.curves){
    if(at<=point.at)return point.at===previous.at?point.offset:mix(previous.offset,point.offset,ease((at-previous.at)/(point.at-previous.at)));
    previous=point;
  }
  return previous.offset;
}

export class RunnerProjection{
  readonly range:number; readonly nearLane:number; readonly bodyHeight:number;
  readonly compact:boolean;
  private readonly horizon:number; private readonly contact:number; private readonly focus:number;
  private readonly origin:number; private readonly curveWeight:number;
  constructor(readonly config:RunnerConfig,readonly distance:number,readonly width:number,readonly height:number,reduced=false){
    this.compact=config.camera_profile!=='wide';
    const flight=config.profile==='flight';
    // At every authored speed the complete visible corridor gives 5.2 s or more
    // of nominal reaction time (3.25 s at the flight boost multiplier 1.6).
    // Only the projection changes; world positions, collision and score do not.
    this.range=this.compact?Math.max(24,config.speed*5.2):Math.max(36,config.speed*7);
    this.focus=this.range*(this.compact?.28:.22);
    this.nearLane=Math.min(width*(this.compact?.29:.275),height*.84);
    this.bodyHeight=Math.max(30,Math.min(145,height*.205,this.nearLane*(this.compact?.83:.78)));
    this.horizon=height*(flight?.12:this.compact?.35:.34);
    this.contact=height*(flight?.61:this.compact?.83:.82);
    this.origin=curveOffset(config,distance);this.curveWeight=reduced?.30:1;
  }
  /** One projection for track, props, guide, player and objects. */
  at(worldDistance:number,lane=1,altitude=1):ProjectionPoint{
    const rel=worldDistance-this.distance,scale=this.focus/(this.focus+Math.max(-this.focus*.60,rel));
    const laneWidth=this.nearLane*scale,curve=(curveOffset(this.config,worldDistance)-this.origin)*this.curveWeight;
    return {x:this.width/2+(lane-1+curve)*laneWidth,
      y:this.horizon+(this.contact-this.horizon)*scale-(this.config.profile==='flight'?(altitude-1)*this.height*.19*scale:0),
      scale,laneWidth};
  }
  worldAtY(y:number):number{const scale=Math.max(.001,(y-this.horizon)/(this.contact-this.horizon));return this.distance+this.focus*(1/scale-1)}
  get rearDistance():number{return this.distance-this.focus*.58}
  get farDistance():number{return this.distance+this.range}
  /** Extend the raster ground beyond visible actors only enough to blend into the
   * distant authored image. Compact removes the very long empty runway. */
  get groundFarDistance():number{return this.distance+this.range*(this.compact?1.35:2.35)}
  /** At least 90% of the sight distance is fully opaque. New objects gently appear
   * over the outer tenth, rather than popping up as now-bigger distant sprites. */
  frontVisibility(worldDistance:number):number{return ease((this.farDistance-worldDistance)/(this.range*.10))}

}

/** The displayed pose follows the same swept fixed step used by the collision rules.
 * No independent visual tween can lag behind a logical lane and collect an unseen item. */
export class RunnerMotion{
  private value:RunnerFrame={distance:0,lane:1,altitude:1,bank:0,pitch:0,jump:0,slide:0,stride:0};
  reset(state:RunnerState):RunnerFrame{
    this.value={distance:state.distance/100,lane:state.lane,altitude:state.altitude,bank:0,pitch:0,
      jump:state.jump>0?Math.sin(Math.PI*(16-state.jump)/16):0,
      slide:state.slide>0?1:0,stride:state.distance/100*2.7};return this.value;
  }
  frame(state:RunnerState,previous:RunnerState,alpha:number):RunnerFrame{
    const t=clamp(alpha,0,1),distance=mix(previous.distance,state.distance,t)/100;
    const {lane,altitude}=runnerPosition(previous,state.lane,state.altitude,t);
    const phase=(now:number,before:number):number=>{
      if(!now&&!before)return 1;
      const start=now>before?16:before;
      return clamp((16-mix(start,now,t))/16,0,1);
    };
    const j=phase(state.jump,previous.jump),s=phase(state.slide,previous.slide);
    this.value={distance,lane,altitude,bank:clamp((state.lane-lane)*.9,-1,1),
      pitch:clamp((state.altitude-altitude)*.85,-1,1),jump:Math.sin(Math.PI*j),slide:ease(s/.19)*ease((1-s)/.19),
      stride:distance*2.7};return this.value;
  }
  frozen():RunnerFrame{return this.value}
}
