import type {Vec2} from '../../../services/physics/physics-types';
export interface HillRigidArt {
  readonly body_asset_id:string;readonly rear_tire_asset_id:string;readonly front_tire_asset_id:string;readonly suspension_asset_id:string;
  readonly body_width:number;readonly body_pivot:Vec2;
}
export interface HillRigidTuning {
  readonly mass?:number;readonly center_x?:number;readonly center_y?:number;readonly inertia?:number;
  readonly spring?:number;readonly damping?:number;readonly traction?:number;readonly motor_torque?:number;
}
export interface HillRigidWheel {
  readonly x:number;readonly y:number;readonly angle:number;readonly radius:number;readonly grounded:boolean;readonly load:number;
  readonly slip:number;readonly omega:number;readonly anchor:Vec2;readonly axle:Vec2;readonly suspensionLength:number;readonly landingImpulse:number;
}
export interface HillRigidFrame {readonly rear:HillRigidWheel;readonly front:HillRigidWheel;}
export const HILL_RIGID_PROFILE='hill-rigid-v1' as const;
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const num=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const art=(v:unknown)=>typeof v==='string'&&v.length<=200&&/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:png|webp)$/.test(v);
export function isHillRigidArt(v:unknown):v is HillRigidArt {
  if(!record(v)||Object.keys(v).length!==6||!Object.keys(v).every(k=>['body_asset_id','rear_tire_asset_id','front_tire_asset_id','suspension_asset_id','body_width','body_pivot'].includes(k)))return false;
  const p=v['body_pivot'];
  if([v['rear_tire_asset_id'],v['front_tire_asset_id'],v['suspension_asset_id']].includes(v['body_asset_id'])||[v['rear_tire_asset_id'],v['front_tire_asset_id']].includes(v['suspension_asset_id']))return false;
  return art(v['body_asset_id'])&&art(v['rear_tire_asset_id'])&&art(v['front_tire_asset_id'])&&art(v['suspension_asset_id'])&&num(v['body_width'],2.4,4)&&record(p)&&Object.keys(p).length===2&&num(p['x'],0,1)&&num(p['y'],0,1);
}
export function isHillRigidTuning(v:unknown):v is HillRigidTuning {
  if(v===undefined)return true;if(!record(v))return false;
  const bounds:Record<string,readonly [number,number]>={mass:[8,25],center_x:[-.35,.35],center_y:[-.2,.15],inertia:[5,35],spring:[150,450],damping:[8,40],traction:[.35,1.3],motor_torque:[100,500]};
  return Object.entries(v).every(([k,n])=>!!bounds[k]&&num(n,bounds[k][0],bounds[k][1]));
}
