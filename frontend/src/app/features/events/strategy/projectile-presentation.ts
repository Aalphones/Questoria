import {resolveMotion,sampleMotion,type MotionCatalog} from '../../../services/motion/motion';
import {signal} from '@angular/core';
import type {Bolt,StrategyConfig,StrategyState} from '../../../services/strategy-core/simulation';
import {projectileFrame,projectileVisual,type ProjectileVisual,type AreaVisual} from '../../../services/strategy-core/projectile-visuals';
import type {Cell} from '../../../services/strategy-core/grid';

export interface ProjectileBatch {from:number;to:number;shots:readonly Bolt[]}
export function collectProjectileBatch(s:StrategyState){
  const found=new Map(s.bolts.map(b=>[b.id,b]));
  return {observe:(next:StrategyState)=>{for(const b of next.bolts)found.set(b.id,b);},finish:(next:StrategyState):ProjectileBatch=>({from:s.tick,to:next.tick,shots:[...found.values()].slice(-400)})};
}
interface RenderShot {id:number;side:Bolt['side'];visual:ProjectileVisual;x:number;y:number;angle:number;spin:number;length:number;fromX:number;fromY:number;alpha:number;scale:number;brightness:number}
interface RenderImpact {id:number;side:Bolt['side'];visual:ProjectileVisual;x:number;y:number;alpha:number;scale:number}
interface AreaFrame {id:string;x:number;y:number;visual:AreaVisual;warning:boolean;alpha:number;scale:number;rotation?:number;brightness?:number}
interface Pose {x:number;y:number;angle:number}
const visibleAt=(visible:(p:Cell)=>boolean,x:number,y:number)=>visible({x:Math.floor(x),y:Math.floor(y)});
/** No fog leaks from a long beam: all crossed cells must be in sight. */
export function beamVisible(b:Bolt,visible:(p:Cell)=>boolean):boolean{
  const steps=Math.max(1,Math.ceil(Math.hypot(b.toX-b.fromX,b.toY-b.fromY)*4));
  for(let i=0;i<=steps;i++)if(!visibleAt(visible,b.fromX+.5+(b.toX-b.fromX)*i/steps,b.fromY+.5+(b.toY-b.fromY)*i/steps))return false;
  return true;
}
export class ProjectilePresentation {
  readonly shots=signal<RenderShot[]>([]);
  readonly impacts=signal<RenderImpact[]>([]);
  readonly areas=signal<AreaFrame[]>([]);
  readonly abilityAreas=signal<AreaFrame[]>([]);
  private abilityFrames=new Map<string,{point:Cell;visual:AreaVisual;at:number}>();
  private abilityFrame:number|null=null;
  readonly poses=signal<ReadonlyMap<string,Pose>>(new Map());
  private frame:number|null=null;
  private finishCurrent:(()=>void)|null=null;
  private impactTimes=new Map<number,{bolt:Bolt;at:number}>();
  private sounded=new Set<string>();
  private stops:(()=>void)[]=[];
  private lastTick=-1;
  private returning=new Map<number,{bolt:Bolt;at:number}>();
  constructor(private readonly config:()=>StrategyConfig,private readonly visible:(p:Cell)=>boolean,private readonly sound:(id:string)=>()=>void,private readonly actor:(id:string)=>Cell|undefined,private readonly catalog:()=>MotionCatalog|undefined=()=>undefined){}
  reset():void{this.clear();this.lastTick=-1;}
  clear():void{
    if(this.frame!==null)cancelAnimationFrame(this.frame);this.frame=null;this.finishCurrent=null;if(this.abilityFrame!==null)cancelAnimationFrame(this.abilityFrame);this.abilityFrame=null;this.abilityFrames.clear();this.abilityAreas.set([]);this.shots.set([]);this.impacts.set([]);this.areas.set([]);this.poses.set(new Map());
    this.impactTimes.clear();this.returning.clear();this.sounded.clear();for(const stop of this.stops)stop();this.stops=[];
  }
  private areaVisible(x:number,y:number,r:number):boolean{
    const c=this.config();
    for(let oy=-r;oy<=r;oy++)for(let ox=-r;ox<=r;ox++)if(Math.hypot(Math.max(0,Math.abs(ox)-.5),Math.max(0,Math.abs(oy)-.5))<=r+.5&&x+ox>=0&&x+ox<c.columns&&y+oy>=0&&y+oy<c.rows&&!this.visible({x:x+ox,y:y+oy}))return false;
    return true;
  }
  private areaPose(visual:AreaVisual,age:number,ms:number,reduced:boolean){
    const recipe=resolveMotion(visual.motion_id,this.catalog()),p=sampleMotion(recipe,ms,reduced);
    // Never translate the area or alter its gameplay radius/fog boundary. Only local artwork decoration.
    return {alpha:reduced?.5:(1-age)*p.opacity,scale:reduced?1:Math.min(1,(.8+age*.2)*p.scale),rotation:p.rotation,brightness:p.brightness};
  }
  castArea(id:string,point:Cell,visual:AreaVisual,soundId?:string):void{
    if(!this.areaVisible(point.x,point.y,visual.radius))return;
    this.abilityFrames.set(id,{point,visual,at:performance.now()});
    if(soundId){this.stops.push(this.sound(soundId));if(this.stops.length>64)this.stops.shift()?.();}
    const reduced=typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(this.abilityFrame!==null)return;
    const render=(now:number)=>{
      const frames:AreaFrame[]=[];
      for(const [id,e] of this.abilityFrames){
        const age=(now-e.at)/(e.visual.duration_ms??450);
        if(age>=1){this.abilityFrames.delete(id);continue;}
        if(this.areaVisible(e.point.x,e.point.y,e.visual.radius))frames.push({id:'ability:'+id,x:e.point.x+.5,y:e.point.y+.5,visual:e.visual,warning:false,...this.areaPose(e.visual,age,now-e.at,reduced)});
      }
      this.abilityAreas.set(frames);
      this.abilityFrame=this.abilityFrames.size?requestAnimationFrame(render):null;
    };
    this.abilityFrame=requestAnimationFrame(render);
  }
  play(batch:ProjectileBatch):void{
    if(batch.to<=batch.from)return;
    if(batch.from<this.lastTick)this.reset();
    this.lastTick=batch.to;
    if(this.frame!==null)cancelAnimationFrame(this.frame);
    this.finishCurrent?.();
    if(this.frame!==null)cancelAnimationFrame(this.frame);
    const started=performance.now(),duration=Math.min(250,(batch.to-batch.from)*50);
    const reduced=typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
    const c=this.config();
    const arrived=new Set<number>();
    const rows=batch.shots.map(b=>({b,visual:projectileVisual(c,b)}));
    const audio=(key:string,id?:string)=>{if(!id||this.sounded.has(key))return;this.sounded.add(key);this.stops.push(this.sound(id));if(this.stops.length>24)this.stops.shift()?.();};
    const render=(now:number)=>{
      const time=batch.from+(batch.to-batch.from)*Math.min(1,(now-started)/Math.max(1,duration));
      const shots:RenderShot[]=[],areas:AreaFrame[]=[],poses=new Map<string,Pose>();
      for(const {b,visual} of rows){
        if(time<b.launched)continue;
        if(visual.area&&time<b.arrives&&time>=b.arrives-(visual.area.warning_ticks??0)&&this.areaVisible(b.toX,b.toY,visual.area.radius)){
          areas.push({id:'warning:'+b.id,x:b.toX+.5,y:b.toY+.5,visual:visual.area,warning:true,alpha:.6,scale:1});
        }
        if(!reduced&&time<b.arrives){
          const p=projectileFrame(b,visual.style,time),motion=sampleMotion(resolveMotion(visual.motion_id,this.catalog()),(time-b.launched)*50,reduced);
          const originVisible=this.visible({x:b.fromX,y:b.fromY});
          if(originVisible&&b.launched>batch.from)audio('start:'+b.id,visual.sound_asset_id);
          if(visual.style==='melee'){
            if(b.visualActor&&originVisible){const dx=b.toX-b.fromX,dy=b.toY-b.fromY;const span=Math.hypot(dx,dy)||1;const lunge=Math.sin(p.progress*Math.PI);poses.set(b.visualActor,{x:dx/span*lunge*24,y:dy/span*lunge*24,angle:(dx<0?-1:1)*12*lunge});}
          }else if(visibleAt(this.visible,p.groundX,p.groundY)&&(visual.style!=='beam'||beamVisible(b,this.visible))){
            shots.push({id:b.id,side:b.side,visual:visual.trail&&!beamVisible(b,this.visible)?{...visual,trail:undefined}:visual,x:p.x,y:p.y,angle:visual.style==='beam'?Math.atan2(b.toY-b.fromY,b.toX-b.fromX)*180/Math.PI:p.angle,spin:(visual.spin?p.progress*720:0)+motion.rotation,length:p.length,fromX:b.fromX+.5,fromY:b.fromY+.5,alpha:Math.max(.35,(visual.style==='beam'?Math.max(.35,Math.sin(p.progress*Math.PI)):1)*motion.opacity),scale:visual.style==='beam'?1:Math.min(1.3,motion.scale),brightness:motion.brightness});
          }
        }
        if(time>=b.arrives&&b.arrives>batch.from&&b.arrives<=batch.to&&!arrived.has(b.id)){
          arrived.add(b.id);if(!this.visible({x:b.toX,y:b.toY}))continue;this.impactTimes.set(b.id,{bolt:b,at:now});if(!reduced&&visual.returns&&b.visualActor)this.returning.set(b.id,{bolt:b,at:now});audio('impact:'+b.id,visual.impact_sound_asset_id);
        }
      }
      for(const [id,event] of this.returning){
        const age=(now-event.at)/400,b=event.bolt,actor=b.visualActor&&this.actor(b.visualActor),visual=projectileVisual(c,b);
        if(age>=1||!actor){this.returning.delete(id);continue;}
        const dx=actor.x-b.toX,dy=actor.y-b.toY,x=b.toX+.5+dx*age,y=b.toY+.5+dy*age;
        if(visibleAt(this.visible,x,y))shots.push({id:-id,side:b.side,visual:visual.trail&&!beamVisible({...b,fromX:b.toX,fromY:b.toY,toX:actor.x,toY:actor.y},this.visible)?{...visual,trail:undefined}:visual,x,y,angle:Math.atan2(dy,dx)*180/Math.PI,spin:visual.spin?age*720:0,length:Math.hypot(dx,dy),fromX:b.toX+.5,fromY:b.toY+.5,alpha:1,scale:1,brightness:1});
      }
      const impacts:RenderImpact[]=[];
      for(const [id,event] of this.impactTimes){
        const age=(now-event.at)/280;
        const b=event.bolt,visual=projectileVisual(c,b),area=visual.area;
        const areaAge=(now-event.at)/(area?.duration_ms??280);
        if(age>=1&&areaAge>=1){this.impactTimes.delete(id);continue;}
        if(area&&areaAge<1&&this.areaVisible(b.toX,b.toY,area.radius))areas.push({id:'area:'+id,x:b.toX+.5,y:b.toY+.5,visual:area,warning:false,...this.areaPose(area,areaAge,now-event.at,reduced)});
        if(age<1&&this.visible({x:b.toX,y:b.toY}))impacts.push({id,side:b.side,visual:projectileVisual(c,b),x:b.toX+.5,y:b.toY+.5,alpha:reduced?.5:1-age,scale:reduced?1:.6+age*1.5});
      }
      this.shots.set(shots);this.poses.set(poses);this.impacts.set(impacts);this.areas.set(areas);
      if(time>=batch.to)this.finishCurrent=null;
      if(time<batch.to||this.impactTimes.size||this.returning.size)this.frame=requestAnimationFrame(render);else this.frame=null;
    };
    this.finishCurrent=()=>render(Math.max(started+duration,performance.now()));
    this.frame=requestAnimationFrame(render);
    if(this.sounded.size>2200)this.sounded=new Set([...this.sounded].slice(-800));
  }
}
