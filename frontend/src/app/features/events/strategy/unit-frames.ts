import type { StrategyConfig, StrategyState, Troop, Bolt } from '../../../services/strategy-core/simulation';

import type {Facing,UnitMotion,UnitFrames} from '../../../services/strategy-core/unit-art';
export type {Facing,UnitMotion,UnitFrames} from '../../../services/strategy-core/unit-art';
export interface UnitPose {type:string;facing:Facing;motion:UnitMotion;since:number}
export interface DeathPose extends UnitPose {id:string;x:number;y:number;size:number;}
export interface PoseState {live:Readonly<Record<string,UnitPose>>;deaths:readonly DeathPose[]}
export const EMPTY_POSES:PoseState={live:{},deaths:[]};

export function unitFrames(c:StrategyConfig,type:string):UnitFrames|undefined{
  const d=c.units.find(u=>u.id===type) as {sprite_animation?:UnitFrames}|undefined;return d?.sprite_animation; // the strategy configuration validator has already checked the complete frame contract
}
function sequence(config:UnitFrames,motion:UnitMotion,facing:Facing):readonly string[]{
  const state=config[motion],other=facing==='left'?'right':'left';return state?.[facing]??state?.[other]??[];
}
export function poseDuration(config:UnitFrames,motion:UnitMotion,facing:Facing):number{return sequence(config,motion,facing).length*config.frame_ticks;}
export function poseFrame(config:UnitFrames,pose:UnitPose,clock:number):string|null{
  const frames=sequence(config,pose.motion,pose.facing);if(!frames.length)return null;
  const n=Math.max(0,Math.floor((clock-pose.since)/Math.max(1,config.frame_ticks)));
  return frames[pose.motion==='idle'||pose.motion==='run'?n%frames.length:Math.min(n,frames.length-1)];
}
/** Only visual presentation, computed after committed state transitions. No saved state is changed. */
export function updatePoses(c:StrategyConfig,previous:StrategyState,next:StrategyState,old:PoseState,clock:number,shots:readonly Bolt[],seen:(u:Troop)=>boolean,size:(u:Troop)=>number):PoseState{
  const live:Record<string,UnitPose>={},ids=new Set(next.troops.map(u=>u.id)),prior=new Map(previous.troops.map(u=>[u.id,u]));
  const deaths=old.deaths.filter(d=>{const animation=unitFrames(c,d.type);return !ids.has(d.id)&&!!animation&&clock-d.since<poseDuration(animation,d.motion,d.facing);});
  const latest=next.sequence>previous.sequence?next.history.at(-1):undefined;
  for(const u of next.troops){const animation=unitFrames(c,u.type);if(!animation||u.embarkedOn)continue;
    const before=prior.get(u.id),pose=old.live[u.id];const shot=shots.find(b=>b.launched>previous.tick&&b.launched<=next.tick&&(b.source===u.id||b.visualActor===u.id));
    const dx=u.x-(before?.x??u.x);let facing:Facing=dx>0?'right':dx<0?'left':pose?.facing??(u.side==='player'?'right':'left');
    if(!dx&&shot&&shot.toX!==shot.fromX)facing=shot.toX>shot.fromX?'right':'left';
    const cast=next.development?.casts?.some(a=>a.caster===u.id)||!!latest&&'troop' in latest&&latest.troop===u.id&&(latest.kind==='ability'||latest.kind==='ability_area');
    const attack=!!shot||!!before&&u.attackReady>before.attackReady;
    const moving=!!before&&(before.x!==u.x||before.y!==u.y)||u.moveReady>next.tick&&(u.targetX!==u.x||u.targetY!==u.y);
    let motion:UnitMotion=cast&&poseDuration(animation,'cast',facing)>0?'cast':attack&&poseDuration(animation,'attack',facing)>0?'attack':moving?'run':'idle';
    if(!cast&&!attack&&pose?.type===u.type&&(pose.motion==='attack'||pose.motion==='cast')&&clock-pose.since<poseDuration(animation,pose.motion,pose.facing))motion=pose.motion;
    if(!poseDuration(animation,motion,facing))motion='idle';
    const restart=attack&&motion==='attack'||cast&&motion==='cast'&&pose?.motion!=='cast';
    live[u.id]={type:u.type,facing,motion,since:pose?.type===u.type&&pose.motion===motion&&!restart?pose.since:clock};
  }
  for(const u of previous.troops){if(ids.has(u.id)||!seen(u))continue;const animation=unitFrames(c,u.type),facing=old.live[u.id]?.facing??(u.side==='player'?'right':'left');if(animation&&poseDuration(animation,'death',facing))deaths.push({id:u.id,type:u.type,facing,motion:'death',since:clock,x:u.x,y:u.y,size:size(u)});}
  return {live,deaths:deaths.slice(-40)};
}
