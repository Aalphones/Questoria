import {motionId} from '../motion/motion';
import type {Bolt,StrategyConfig} from './simulation';

export type ProjectileStyle='arrow'|'lob'|'straight'|'beam'|'pulse'|'melee';
/** Presentation only: never changes hit tests, damage, cooldowns or arrival ticks. */
export interface AreaVisual {
  style:'ring'|'lightning'|'burst';
  motion_id?:string;
  radius:number;
  warning_ticks?:number;
  duration_ms?:number;
  sprite_asset_id?:string;
}
export type AbilityAreaVisual=Omit<AreaVisual,'radius'|'warning_ticks'>&{sound_asset_id?:string};
export interface ProjectileVisual {
  style:ProjectileStyle;
  motion_id?:string;
  sprite_asset_id?:string;
  impact_sprite_asset_id?:string;
  sound_asset_id?:string;
  impact_sound_asset_id?:string;
  trail?:'glow'|'lightning';
  spin?:boolean;
  returns?:boolean;
  area?:AreaVisual;
}
const image=(x:unknown)=>x===undefined||typeof x==='string'&&/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(png|webp|jpe?g|avif)$/i.test(x);
const sound=(x:unknown)=>x===undefined||typeof x==='string'&&/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(mp3|wav|ogg)$/i.test(x);
export function validAreaVisual(v:unknown):v is AreaVisual|undefined{
  if(v===undefined)return true;
  if(!v||typeof v!=='object'||Array.isArray(v))return false;
  const a=v as AreaVisual;
  const n=(x:number|undefined,min:number,max:number)=>x===undefined||Number.isInteger(x)&&x>=min&&x<=max;
  return Object.keys(a).every(k=>['style','radius','warning_ticks','duration_ms','sprite_asset_id','motion_id'].includes(k))&&(a.motion_id===undefined||motionId(a.motion_id))&&['ring','lightning','burst'].includes(a.style)&&Number.isInteger(a.radius)&&n(a.radius,1,4)&&n(a.warning_ticks,0,100)&&n(a.duration_ms,100,1500)&&image(a.sprite_asset_id);
}
export function validAbilityAreaVisual(v:unknown):v is AbilityAreaVisual|undefined{
  return v===undefined||!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>['style','duration_ms','sprite_asset_id','sound_asset_id','motion_id'].includes(k))&&sound((v as AbilityAreaVisual).sound_asset_id)&&validAreaVisual({style:(v as AbilityAreaVisual).style,duration_ms:(v as AbilityAreaVisual).duration_ms,sprite_asset_id:(v as AbilityAreaVisual).sprite_asset_id,motion_id:(v as AbilityAreaVisual).motion_id,radius:1});
}
export function validProjectileVisual(v:unknown):v is ProjectileVisual|undefined{
  if(v===undefined)return true;
  if(!v||typeof v!=='object'||Array.isArray(v))return false;
  const p=v as ProjectileVisual;
  return Object.keys(p).every(k=>['style','sprite_asset_id','impact_sprite_asset_id','sound_asset_id','impact_sound_asset_id','trail','spin','returns','area','motion_id'].includes(k))&&(p.motion_id===undefined||motionId(p.motion_id))&&
    ['arrow','lob','straight','beam','pulse','melee'].includes(p.style)&&validAreaVisual(p.area)&&image(p.sprite_asset_id)&&image(p.impact_sprite_asset_id)&&sound(p.sound_asset_id)&&sound(p.impact_sound_asset_id)&&
    (p.trail===undefined||['glow','lightning'].includes(p.trail))&&(p.spin===undefined||typeof p.spin==='boolean')&&(p.returns===undefined||typeof p.returns==='boolean')&&
    (p.style!=='melee'||p.sprite_asset_id===undefined&&p.trail===undefined&&p.motion_id===undefined&&!p.spin&&!p.returns)&&(p.style!=='beam'||!p.returns&&!p.spin);
}
export function shotVisual(p:ProjectileVisual|undefined,kind:'unit'|'tower',type:string,actor:string):Pick<Bolt,'visualType'|'visualActor'>{
  return p?{visualType:kind+':'+type,visualActor:actor}:{};
}
export function projectileVisual(c:StrategyConfig,b:Bolt):ProjectileVisual{
  const [kind,type]=b.visualType?.split(':')??[];
  return (kind==='unit'?c.units.find(u=>u.id===type)?.projectile_visual:kind==='tower'?c.terrain?.fortifications.find(f=>f.building===type)?.weapon?.projectile_visual:undefined)??{style:'pulse'};
}
export function validShotVisual(c:StrategyConfig|undefined,b:Bolt):boolean{
  if(b.visualType===undefined)return b.visualActor===undefined;
  if(typeof b.visualType!=='string'||!/^(unit|tower):[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(b.visualType)||typeof b.visualActor!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(b.visualActor))return false;
  if(!c)return true;
  const [kind,type]=b.visualType.split(':');
  return !!(kind==='unit'?c.units.find(u=>u.id===type)?.projectile_visual:c.terrain?.fortifications.find(f=>f.building===type)?.weapon?.projectile_visual);
}
export interface ProjectileFrame {x:number;y:number;groundX:number;groundY:number;angle:number;progress:number;length:number}
export function projectileFrame(b:Bolt,style:ProjectileStyle,tick:number):ProjectileFrame{
  const progress=Math.max(0,Math.min(1,(tick-b.launched)/Math.max(1,b.arrives-b.launched)));
  const dx=b.toX-b.fromX,dy=b.toY-b.fromY,distance=Math.hypot(dx,dy);
  const height=style==='arrow'?Math.min(1.3,distance*.25):style==='lob'?Math.min(2.4,distance*.6):0;
  // Half ellipse in screen space; the point on the ground is separately used for visibility.
  const groundX=b.fromX+.5+dx*progress,groundY=b.fromY+.5+dy*progress;
  const ellipse=Math.sqrt(Math.max(0,1-(2*progress-1)**2));
  const y=groundY-height*ellipse;
  return {x:groundX,y,groundX,groundY,angle:Math.atan2(dy+height*2*(2*progress-1)/Math.max(.05,ellipse),dx)*180/Math.PI,progress,length:distance};
}
