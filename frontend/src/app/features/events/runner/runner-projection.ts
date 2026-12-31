import type { RunnerConfig, RunnerState } from './runner.rules';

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
  private readonly horizon:number; private readonly contact:number; private readonly focus:number;
  private readonly origin:number; private readonly curveWeight:number;
  constructor(readonly config:RunnerConfig,readonly distance:number,readonly width:number,readonly height:number,reduced=false){
    this.range=Math.max(36,config.speed*7);this.focus=this.range*.22;
    this.nearLane=Math.min(width*.275,height*.84);
    this.bodyHeight=Math.max(30,Math.min(145,height*.205,this.nearLane*.78));
    this.horizon=height*(config.profile==='flight'?.12:.34);
    this.contact=height*(config.profile==='flight'?.61:.82);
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
}

class Tween{
  private from=1;private to=1;private elapsed=0;
  constructor(private readonly duration:number){}
  reset(n:number):void{this.from=this.to=n;this.elapsed=this.duration}
  value():number{return mix(this.from,this.to,ease(this.elapsed/this.duration))}
  step(target:number,ms:number):number{
    if(target!==this.to){this.from=this.value();this.to=target;this.elapsed=0}
    this.elapsed=Math.min(this.duration,this.elapsed+Math.max(0,ms));
    return this.value();
  }
}

/** Fixed simulation changes logical lane instantly. Renderer retargets from the actual visible pose. */
export class RunnerMotion{
  private readonly lateral=new Tween(185);
  private readonly vertical=new Tween(260);
  private value:RunnerFrame={distance:0,lane:1,altitude:1,bank:0,pitch:0,jump:0,slide:0,stride:0};
  reset(state:RunnerState):RunnerFrame{
    this.lateral.reset(state.lane);this.vertical.reset(state.altitude);
    this.value={distance:state.distance/100,lane:state.lane,altitude:state.altitude,bank:0,pitch:0,
      jump:state.jump>0?Math.sin(Math.PI*(16-state.jump)/16):0,
      slide:state.slide>0?1:0,stride:state.distance/100*2.7};return this.value;
  }
  frame(state:RunnerState,previous:RunnerState,alpha:number,ms:number):RunnerFrame{
    const t=clamp(alpha,0,1),distance=mix(previous.distance,state.distance,t)/100;
    const lane=this.lateral.step(state.lane,ms),altitude=this.vertical.step(state.altitude,ms);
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
