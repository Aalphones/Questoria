import type {Vec2} from '../../../services/physics/physics-types';
export interface HillRigidArt {
  readonly body_asset_id:string;readonly rear_tire_asset_id:string;readonly front_tire_asset_id:string;readonly suspension_asset_id:string;
  readonly body_width:number;readonly body_pivot:Vec2;
  readonly mount_extension?:Readonly<{rear:number;front:number}>;
}
export interface HillRigidTuning {
  readonly mass?:number;readonly center_x?:number;readonly center_y?:number;readonly inertia?:number;
  readonly suspension_travel?:number;readonly spring?:number;readonly damping?:number;readonly traction?:number;readonly motor_torque?:number;
  readonly wheel_halfbase?:number;readonly wheel_radius?:number;readonly wheel_attach_y?:number;
  readonly idle_brake?:number;readonly max_speed?:number;
}
export interface HillRigidWheel {
  readonly x:number;readonly y:number;readonly angle:number;readonly radius:number;readonly grounded:boolean;readonly load:number;
  readonly slip:number;readonly omega:number;readonly anchor:Vec2;readonly axle:Vec2;readonly suspensionLength:number;readonly landingImpulse:number;
}
export interface HillTrailerRig {
  readonly body_asset_id:string;readonly tire_asset_id:string;readonly suspension_asset_id:string;
  readonly body_width:number;readonly body_pivot:Vec2;readonly mass?:number;
  readonly spring?:number;readonly damping?:number;readonly mount_extension?:number;
}
export interface HillRigidRider {readonly sprite:string;readonly anchor:Vec2;readonly pivot:Vec2;readonly width:number;}
export interface HillTrailerFrame {readonly x:number;readonly y:number;readonly angle:number;readonly wheel:HillRigidWheel;readonly hitchA:Vec2;readonly hitchB:Vec2;}
export interface HillRigidFrame {readonly rear:HillRigidWheel;readonly front:HillRigidWheel;readonly trailer?:HillTrailerFrame;}
export const HILL_RIGID_PROFILE='hill-rigid-v1' as const;
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const num=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const art=(v:unknown)=>typeof v==='string'&&v.length<=200&&/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:png|webp)$/.test(v);
export function isHillRigidArt(v:unknown):v is HillRigidArt {
  if(!record(v)||!Object.keys(v).every(k=>['body_asset_id','rear_tire_asset_id','front_tire_asset_id','suspension_asset_id','body_width','body_pivot','mount_extension'].includes(k)))return false;
  const p=v['body_pivot'];
  if([v['rear_tire_asset_id'],v['front_tire_asset_id'],v['suspension_asset_id']].includes(v['body_asset_id'])||[v['rear_tire_asset_id'],v['front_tire_asset_id']].includes(v['suspension_asset_id']))return false;
  return art(v['body_asset_id'])&&art(v['rear_tire_asset_id'])&&art(v['front_tire_asset_id'])&&art(v['suspension_asset_id'])&&num(v['body_width'],2.4,4)&&record(p)&&Object.keys(p).length===2&&num(p['x'],0,1)&&num(p['y'],0,1)&&(v['mount_extension']===undefined||record(v['mount_extension'])&&Object.keys(v['mount_extension']).length===2&&num(v['mount_extension']['rear'],0,.35)&&num(v['mount_extension']['front'],0,.35));
}
export function isHillRigidTuning(v:unknown):v is HillRigidTuning {
  if(v===undefined)return true;if(!record(v))return false;
  const bounds:Record<string,readonly [number,number]>={mass:[8,25],center_x:[-.35,.35],center_y:[-.2,.15],inertia:[5,35],suspension_travel:[.66,1.20],spring:[150,450],damping:[8,40],traction:[.35,1.3],motor_torque:[100,500],wheel_halfbase:[.70,1.20],wheel_radius:[.22,.65],wheel_attach_y:[-.75,-.20],idle_brake:[0,180],max_speed:[3,16]};
  return Object.entries(v).every(([k,n])=>!!bounds[k]&&num(n,bounds[k][0],bounds[k][1]));
}

const point=(p:unknown,min:number,max:number):p is Vec2=>record(p)&&Object.keys(p).length===2&&num(p['x'],min,max)&&num(p['y'],min,max);
export function isHillTrailerRig(v:unknown):v is HillTrailerRig {
  if(!record(v)||!Object.keys(v).every(k=>['body_asset_id','tire_asset_id','suspension_asset_id','body_width','body_pivot','mass','spring','damping','mount_extension'].includes(k)))return false;
  return art(v['body_asset_id'])&&art(v['tire_asset_id'])&&art(v['suspension_asset_id'])&&new Set([v['body_asset_id'],v['tire_asset_id'],v['suspension_asset_id']]).size===3&&
    num(v['body_width'],2.4,4)&&point(v['body_pivot'],0,1)&&
    (v['mass']===undefined||num(v['mass'],3,12))&&(v['spring']===undefined||num(v['spring'],100,400))&&(v['damping']===undefined||num(v['damping'],6,35))&&(v['mount_extension']===undefined||num(v['mount_extension'],0,.35));
}
export function isHillRigidRider(v:unknown):v is HillRigidRider {
  return record(v)&&Object.keys(v).length===4&&art(v['sprite'])&&point(v['anchor'],-1.7,1.7)&&point(v['pivot'],0,1)&&num(v['width'],.35,1.45);
}
export interface MountArtPart {readonly sprite:string;readonly width:number;readonly pivot:Vec2;readonly anchor?:Vec2;}
export interface MountSegmentArt {readonly sprite:string;readonly top:Vec2;readonly bottom:Vec2;}
export interface HillMountArt {
 readonly body:MountArtPart;readonly head:MountArtPart;readonly tail:MountArtPart;readonly rider:MountArtPart;
 readonly fore_upper:MountSegmentArt;readonly fore_lower:MountSegmentArt;readonly fore_hoof:MountSegmentArt;
 readonly hind_upper:MountSegmentArt;readonly hind_lower:MountSegmentArt;readonly hind_hoof:MountSegmentArt;
}
export function isHillMountArt(v:unknown):v is HillMountArt {
 if(!record(v)||Object.keys(v).length!==10)return false;
 const part=(x:unknown,key:string)=>record(x)&&Object.keys(x).every(k=>['sprite','width','pivot',...(key==='rider'?['anchor']:[])].includes(k))&&art(x['sprite'])&&num(x['width'],.3,3.8)&&point(x['pivot'],0,1)&&(x['anchor']===undefined||key==='rider'&&point(x['anchor'],-1.7,1.7));
 const segment=(x:unknown)=>record(x)&&Object.keys(x).length===3&&art(x['sprite'])&&point(x['top'],0,1)&&point(x['bottom'],0,1)&&x['bottom'].y-x['top'].y>=.35&&Math.abs(x['bottom'].x-x['top'].x)<=.4;
 const parts=['body','head','tail','rider'],segments=['fore_upper','fore_lower','fore_hoof','hind_upper','hind_lower','hind_hoof'];
 return parts.every(k=>part(v[k],k))&&segments.every(k=>segment(v[k]))&&new Set(Object.values(v).map(x=>(x as MountArtPart).sprite)).size===10;
}
