import {HILL_RIGID_PROFILE,isHillRigidArt,isHillRigidTuning,isHillTrailerRig,isHillRigidRider,isHillMountArt,type HillMountArt,type HillTrailerRig,type HillRigidRider,type HillRigidArt,type HillRigidFrame,type HillRigidTuning} from './hill-rigid.types';
import {replayHillRigid} from './hill-rigid';
import {replayHillSailing} from './hill-sailing';
import {HILL_MOUNT_PROFILE,type MountFrame} from './hill-mount';
import {isControlArt,type ControlArt} from '../../../services/control-art';
import {isVehicleSoundProfile,type VehicleSoundProfile} from '../../../services/vehicle-audio.rules';
/** Deterministic side-view hill driving; all persistent rewards come from
 * replaying the recorded inputs, never from a browser-provided wallet. */
export interface HillPoint { readonly x:number; readonly y:number; }
export interface HillCoin extends HillPoint { readonly value:number; }
export const HILL_SAILING_PROFILE='hill-sailing-v1' as const;
export interface SailingWaveShare { readonly amplitude:number; readonly wavelength:number; readonly direction:number; readonly period:number; readonly phase?:number; }
export interface SailingWaveTrain { readonly id:string; readonly physical:boolean; readonly baseline:number; readonly shares:readonly SailingWaveShare[]; }
export interface SailingFlow { readonly id:string; readonly from_x:number; readonly to_x:number; readonly vx:number; readonly vy?:number; }
export interface SailingWater { readonly baseline:number; readonly waves:readonly SailingWaveTrain[]; readonly flows?:readonly SailingFlow[]; }
export interface SailingSupportPoint { readonly id:'bow'|'stern'; readonly x:number; readonly y:number; }
export interface SailingSafeMark extends HillPoint { readonly id:string; }
export interface SailingPaddle { readonly boost_ticks:number; readonly charge_ticks:number; readonly thrust_factor:number; }
export interface SailingPursuit { readonly start_gap:number; readonly speed:number; readonly catch_gap:number; readonly acceleration:number; }
export interface SailingVolley { readonly id:string; readonly at_x:number; readonly warn_ticks:number; readonly flight_ticks:number; readonly from:HillPoint; readonly to:HillPoint; readonly radius:number; }
export interface SailingObstacle { readonly id:string; readonly from_x:number; readonly to_x:number; readonly slow:number; }
export interface SailingSettings {
  readonly hull_asset_id:string;
  readonly hull_half_length:number;
  readonly hull_half_height:number;
  readonly mass:number;
  readonly support_points:readonly SailingSupportPoint[];
  readonly spring:number;
  readonly damping:number;
  readonly max_buoyancy_force:number;
  readonly sail_force:number;
  readonly wind_direction:-1|1;
  readonly crosswind?:number;
  readonly water_drag:number;
  readonly sail_response:number;
  readonly sail_decay:number;
  readonly water:SailingWater;
  readonly safe_marks:readonly SailingSafeMark[];
  readonly paddle?:SailingPaddle;
  readonly track_start_x?:number;
  readonly finish?:'arrival'|'breakthrough';
  readonly breakthrough?:{readonly x:number;readonly min_speed:number};
  readonly pursuit?:SailingPursuit;
  readonly projectiles?:readonly SailingVolley[];
  readonly obstacles?:readonly SailingObstacle[];
  readonly routes?:readonly string[];
  readonly tilt_limit:number;
}
export interface SailingVolleyFrame { readonly id:string; readonly phase:'warning'|'flight'|'spent'; readonly phaseTick:number; readonly impact:HillPoint; readonly radius:number; readonly projectile?:HillPoint; }
export interface SailingPursuitFrame { readonly x:number; readonly gap:number; readonly closing:'closing'|'falling'|'even'; }
export interface SailingFrame {
  readonly x:number; readonly y:number; readonly angle:number; readonly vx:number; readonly vy:number; readonly omega:number;
  readonly pressure:number; readonly charge:number; readonly boostLeft:number; readonly waterTick:number;
  readonly safeMarkId:string; readonly safeMarkX:number; readonly resets:number;
  readonly bow:HillPoint; readonly stern:HillPoint; readonly bowSubmerged:boolean; readonly sternSubmerged:boolean;
  readonly trainBow:string|null; readonly trainStern:string|null; readonly waveHeight:number;
  readonly route:string|null; readonly breakthroughPassed:boolean;
  readonly pursuit?:SailingPursuitFrame; readonly volley?:SailingVolleyFrame;
}
export interface HillConfig {
  readonly control_art?:ControlArt;
  readonly question:string;
  readonly garage_id:string;
  readonly track:readonly HillPoint[];
  readonly coins?:readonly HillCoin[];
  readonly goal:number;
  readonly initial_coins?:number;
  readonly max_ticks?:number;
  readonly vehicle_asset_id?:string;
  readonly vehicle_animation?:{readonly run:readonly {readonly sprite:string}[];readonly jump?:{readonly sprite:string};readonly ground_anchor?:number;};
  readonly background_asset_id?:string;
  readonly terrain_texture?:{readonly texture_asset_id:string;readonly role?:'texture'|'background';readonly meters:number};
  readonly coin_sprite_asset_id?:string;
  readonly goal_sprite_asset_id?:string;
  readonly vehicle_label?:string;
  readonly sound_profile?:VehicleSoundProfile;
  readonly music_asset_id?:string;
  readonly vehicle_kind?:'wheeled'|'mount';
  readonly stability?:'balanced'|'challenging'|'forgiving';
  readonly physics_profile?:typeof HILL_RIGID_PROFILE|typeof HILL_MOUNT_PROFILE|typeof HILL_SAILING_PROFILE;
  readonly sailing?:SailingSettings;
  readonly rigid_mount_art?:HillMountArt;
  readonly rigid_vehicle_art?:HillRigidArt;
  readonly rigid_tuning?:HillRigidTuning;
  readonly rigid_trailer?:HillTrailerRig;
  readonly rigid_rider?:HillRigidRider;
  readonly upgrade_labels?:Readonly<Partial<Record<HillPart,string>>>;
  readonly gas_label?:string;
  readonly boost_label?:string;
  readonly mode?:'distance'|'endless';
  readonly initial_upgrades?:Readonly<Partial<Record<HillPart,number>>>;
  readonly allow_upgrades?:boolean;
  readonly brake_control?:boolean;
}
export interface HillGarage { readonly coins:number;readonly engine:number;readonly tires:number;readonly nitro:number; }
export type HillPart='engine'|'tires'|'nitro';
export interface HillInput {readonly gas:boolean;readonly brake:boolean;readonly nitro:boolean;}
export type HillAction =
 | {readonly type:'start'|'retry'}
 | {readonly type:'upgrade';readonly part:HillPart}
 | ({readonly type:'drive';readonly ticks:number}&HillInput);
export type HillPhase='ready'|'driving'|'crashed'|'won';
export interface HillState {
  readonly phase:HillPhase;readonly distance:number;readonly x:number;readonly y:number;readonly vx:number;readonly vy:number;
  readonly angle:number;readonly omega:number;readonly wheel:number;readonly grounded:boolean;
  readonly nitroLeft:number;readonly boost:boolean;readonly ticks:number;readonly attempt:number;
  readonly claimed:readonly number[];readonly earned:number;readonly tipping:number;
  readonly rigid?:HillRigidFrame;
  readonly mount?:MountFrame;
  readonly sailing?:SailingFrame;
}
export interface HillReplay { readonly garage:HillGarage;readonly won:boolean;readonly state:HillState;readonly actions:readonly HillAction[]; }

export const HILL_TICK_MS=1000/60;
export const HILL_MAX_LEVEL=5;
export const HILL_MAX_COINS=1_000_000;
export const HILL_MAX_ACTIONS=4000;
export const HILL_MAX_DRIVE_TICKS=54000;
export const HILL_MAX_BATCH=600;
export const HILL_MAX_RAW=100_000;
export const HILL_MAX_CLAIMED=4096;
export const HILL_DEFAULT_TICKS=3600;
const DT=1/60;
const CLEARANCE=.94;
const WHEELBASE=2.2;
const GRAVITY=9.81;
const clamp=(v:number,min:number,max:number):number=>Math.max(min,Math.min(max,v));
const finite=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const int=(v:unknown,min:number,max:number):v is number=>finite(v,min,max)&&Number.isInteger(v);
function record(v:unknown):v is Record<string,unknown>{return !!v&&typeof v==='object'&&!Array.isArray(v);}
function part(v:unknown):v is HillPart{return v==='engine'||v==='tires'||v==='nitro';}
function asset(v:unknown):boolean{return v===undefined||typeof v==='string'&&v.length>0&&v.length<=200;}
const raster=(v:unknown):boolean=>typeof v==='string'&&v.length<=255&&/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:png|webp|jpe?g)$/.test(v);
function terrainArt(v:unknown):boolean{return v===undefined||record(v)&&Object.keys(v).every(k=>['texture_asset_id','role','meters'].includes(k))&&raster(v['texture_asset_id'])&&finite(v['meters'],.5,24)&&(v['role']===undefined||v['role']==='texture'||v['role']==='background');}
function animation(v:unknown):boolean {
  if(v===undefined)return true;
  const frame=(f:unknown):boolean=>record(f)&&typeof f['sprite']==='string'&&asset(f['sprite'])&&Object.keys(f).length===1;
  return record(v)&&Object.keys(v).every(k=>['run','jump','ground_anchor'].includes(k))&&Array.isArray(v['run'])&&v['run'].length>=1&&v['run'].length<=12&&v['run'].every(frame)&&
    (v['jump']===undefined||frame(v['jump']))&&(v['ground_anchor']===undefined||finite(v['ground_anchor'],.5,1));
}
export function isHillGarage(raw:unknown):raw is HillGarage {
  return record(raw)&&Object.keys(raw).length===4&&Object.keys(raw).every(k=>['coins','engine','tires','nitro'].includes(k))&&int(raw['coins'],0,HILL_MAX_COINS)&&int(raw['engine'],0,HILL_MAX_LEVEL)&&int(raw['tires'],0,HILL_MAX_LEVEL)&&int(raw['nitro'],0,HILL_MAX_LEVEL);
}
const optionalLabel=(v:unknown):boolean=>v===undefined||typeof v==='string'&&!!v.trim()&&v.length<=80;
export function isHillConfig(raw:unknown):raw is HillConfig {
  if(!record(raw)||!isControlArt(raw['control_art'])||typeof raw['question']!=='string'||!raw['question'].trim()||raw['question'].length>180||
    typeof raw['garage_id']!=='string'||!/^[a-zA-Z_][a-zA-Z0-9_-]{0,63}$/.test(raw['garage_id'])||['__proto__','constructor','prototype'].includes(raw['garage_id'])||
    !finite(raw['goal'],20,2000)||!Array.isArray(raw['track'])||raw['track'].length<2||raw['track'].length>128||
    (raw['initial_coins']!==undefined&&!int(raw['initial_coins'],0,HILL_MAX_COINS))||
    (raw['max_ticks']!==undefined&&!int(raw['max_ticks'],600,10800))||
    !asset(raw['music_asset_id'])||!asset(raw['vehicle_asset_id'])||!asset(raw['background_asset_id'])||!animation(raw['vehicle_animation'])||
    !terrainArt(raw['terrain_texture'])||raw['coin_sprite_asset_id']!==undefined&&!raster(raw['coin_sprite_asset_id'])||raw['goal_sprite_asset_id']!==undefined&&!raster(raw['goal_sprite_asset_id'])||
    !optionalLabel(raw['vehicle_label'])||!optionalLabel(raw['gas_label'])||!optionalLabel(raw['boost_label'])||
    raw['mode']!==undefined&&raw['mode']!=='distance'&&raw['mode']!=='endless'||
    raw['sound_profile']!==undefined&&!isVehicleSoundProfile(raw['sound_profile'])||
    raw['stability']!==undefined&&raw['stability']!=='balanced'&&raw['stability']!=='challenging'&&raw['stability']!=='forgiving'||
    raw['vehicle_kind']!==undefined&&raw['vehicle_kind']!=='wheeled'&&raw['vehicle_kind']!=='mount'||
    raw['allow_upgrades']!==undefined&&typeof raw['allow_upgrades']!=='boolean'||
    raw['brake_control']!==undefined&&typeof raw['brake_control']!=='boolean'||
    raw['initial_upgrades']!==undefined&&(!record(raw['initial_upgrades'])||!['engine','tires','nitro'].every(key=>{const n=(raw['initial_upgrades'] as Record<string,unknown>)[key];return n===undefined||int(n,0,HILL_MAX_LEVEL);}))||
    raw['upgrade_labels']!==undefined&&(!record(raw['upgrade_labels'])||!['engine','tires','nitro'].every(key=>optionalLabel((raw['upgrade_labels'] as Record<string,unknown>)[key]))))return false;
  const track=raw['track'];
  for(let i=0;i<track.length;i++){
    const p:unknown=track[i];
    if(!record(p)||!finite(p['x'],0,2000)||!finite(p['y'],-100,100)||i===0&&p['x']!==0)return false;
    if(i>0){const prev=track[i-1] as HillPoint,dx=p['x']-prev.x;if(dx<1||Math.abs(p['y']-prev.y)>1.4*dx)return false;}
  }
  if((track.at(-1) as HillPoint).x<raw['goal'])return false;
  if(raw['physics_profile']!==undefined){
    const t=track as HillPoint[],last=t[t.length-1];
    if(raw['mode']==='endless'||raw['brake_control']!==true||last.x>450||t[1].x<4||Math.abs((t[1].y-t[0].y)/t[1].x)>.12)return false;
    if(raw['physics_profile']===HILL_MOUNT_PROFILE){
      if(raw['vehicle_kind']!=='mount'||!isHillMountArt(raw['rigid_mount_art'])||raw['rigid_vehicle_art']!==undefined||raw['rigid_tuning']!==undefined||raw['rigid_trailer']!==undefined||raw['rigid_rider']!==undefined||raw['allow_upgrades']!==false||raw['sailing']!==undefined)return false;
    }else if(raw['physics_profile']===HILL_SAILING_PROFILE){
      if(raw['vehicle_kind']==='mount'||raw['rigid_mount_art']!==undefined||raw['rigid_vehicle_art']!==undefined||raw['rigid_tuning']!==undefined||raw['rigid_trailer']!==undefined||raw['rigid_rider']!==undefined||
        raw['allow_upgrades']!==false||raw['initial_upgrades']!==undefined&&Object.values(raw['initial_upgrades'] as Record<string,unknown>).some(value=>value!==0)||
        raw['vehicle_animation']!==undefined||raw['coins']!==undefined&&(raw['coins'] as unknown[]).length>0||!validSailing(raw))return false;
    }else{
      if(raw['physics_profile']!==HILL_RIGID_PROFILE||raw['sailing']!==undefined||raw['vehicle_kind']==='mount'||raw['rigid_mount_art']!==undefined||
        !isHillRigidArt(raw['rigid_vehicle_art'])||!isHillRigidTuning(raw['rigid_tuning'])||raw['rigid_trailer']!==undefined&&!isHillTrailerRig(raw['rigid_trailer'])||raw['rigid_rider']!==undefined&&!isHillRigidRider(raw['rigid_rider']))return false;
      const tArt=raw['rigid_trailer'] as HillTrailerRig|undefined,art=raw['rigid_vehicle_art'];
      if(tArt&&[art.body_asset_id,art.rear_tire_asset_id,art.front_tire_asset_id,art.suspension_asset_id].includes(tArt.body_asset_id))return false;
    }
  }else if(raw['rigid_vehicle_art']!==undefined||raw['rigid_tuning']!==undefined||raw['rigid_trailer']!==undefined||raw['rigid_rider']!==undefined||raw['rigid_mount_art']!==undefined||raw['sailing']!==undefined)return false;
  const coins=raw['coins'];
  return coins===undefined||Array.isArray(coins)&&coins.length<=100&&coins.every(p=>record(p)&&finite(p['x'],0,raw['mode']==='endless'?(track.at(-1) as HillPoint).x:raw['goal'] as number)&&finite(p['y'],0,8)&&int(p['value'],1,100));
}
export const SAILING_PADDLE_DEFAULTS:SailingPaddle={boost_ticks:30,charge_ticks:300,thrust_factor:.5};
export const SAILING_MIN_WARN_TICKS=10;
const isSailingId=(value:unknown):value is string=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,48}$/.test(value);
export function sailingPaddle(config:HillConfig):SailingPaddle {
  return config.sailing?.paddle??SAILING_PADDLE_DEFAULTS;
}
function validSailing(raw:Record<string,unknown>):boolean {
  const s=raw['sailing'];
  if(!record(s))return false;
  const allowed=['hull_asset_id','hull_half_length','hull_half_height','mass','support_points','spring','damping','max_buoyancy_force','sail_force','wind_direction','crosswind','water_drag','sail_response','sail_decay','water','safe_marks','paddle','track_start_x','finish','breakthrough','pursuit','projectiles','obstacles','routes','tilt_limit'];
  if(!Object.keys(s).every(key=>allowed.includes(key))||!raster(s['hull_asset_id'])||
    !finite(s['hull_half_length'],.3,4)||!finite(s['hull_half_height'],.1,2)||!finite(s['mass'],.5,50)||
    !finite(s['spring'],20,450)||!finite(s['damping'],.5,120)||!finite(s['max_buoyancy_force'],20,450)||
    !finite(s['sail_force'],20,450)||(s['wind_direction']!==-1&&s['wind_direction']!==1)||
    s['crosswind']!==undefined&&!finite(s['crosswind'],-100,100)||
    !finite(s['water_drag'],1,60)||!finite(s['sail_response'],.002,.05)||!finite(s['sail_decay'],.002,.05)||
    !finite(s['tilt_limit'],.3,1.5))return false;
  const points=s['support_points'];
  if(!Array.isArray(points)||points.length!==2)return false;
  const ids=new Set<string>();
  for(const item of points){
    if(!record(item)||!Object.keys(item).every(key=>['id','x','y'].includes(key))||(item['id']!=='bow'&&item['id']!=='stern')||
      ids.has(item['id'])||!finite(item['x'],-4,4)||!finite(item['y'],-2,2)||Math.abs(item['x'])>(s['hull_half_length'] as number)+.001||Math.abs(item['y'])>(s['hull_half_height'] as number)+.001)return false;
    ids.add(item['id']);
  }
  const bow=points.find((p:HillPoint&{id:string})=>p.id==='bow') as {x:number}|undefined,stern=points.find((p:HillPoint&{id:string})=>p.id==='stern') as {x:number}|undefined;
  if(!bow||!stern||bow.x<=stern.x)return false;
  const water=s['water'];
  if(!record(water)||!Object.keys(water).every(key=>['baseline','waves','flows'].includes(key))||!finite(water['baseline'],-100,100)||
    !Array.isArray(water['waves'])||water['waves'].length<1||water['waves'].length>8)return false;
  const waveIds=new Set<string>();
  for(const item of water['waves']){
    if(!record(item)||!Object.keys(item).every(key=>['id','physical','baseline','shares'].includes(key))||!isSailingId(item['id'])||waveIds.has(item['id'])||
      typeof item['physical']!=='boolean'||!finite(item['baseline'],-100,100)||!Array.isArray(item['shares'])||item['shares'].length<1||item['shares'].length>4)return false;
    waveIds.add(item['id']);
    for(const share of item['shares']){
      if(!record(share)||!Object.keys(share).every(key=>['amplitude','wavelength','direction','period','phase'].includes(key))||
        !finite(share['amplitude'],0,10)||!finite(share['wavelength'],.5,200)||!finite(share['direction'],-1,1)||
        !finite(share['period'],.2,120)||share['phase']!==undefined&&!finite(share['phase'],-6.2832,6.2832))return false;
    }
  }
  if(!(water['waves'] as {physical:boolean}[]).some(train=>train.physical))return false;
  if(water['flows']!==undefined){
    if(!Array.isArray(water['flows'])||water['flows'].length>8)return false;
    const flowIds=new Set<string>();let right=-Infinity;
    for(const item of water['flows']){
      if(!record(item)||!Object.keys(item).every(key=>['id','from_x','to_x','vx','vy'].includes(key))||!isSailingId(item['id'])||flowIds.has(item['id'])||
        !finite(item['from_x'],-100,2000)||!finite(item['to_x'],-100,2000)||(item['from_x'] as number)>=(item['to_x'] as number)||(item['from_x'] as number)<right||
        !finite(item['vx'],-30,30)||item['vy']!==undefined&&!finite(item['vy'],-30,30))return false;
      flowIds.add(item['id']);right=item['to_x'] as number;
    }
  }
  const startX=s['track_start_x']===undefined?1.5:s['track_start_x'];
  if(!finite(startX,.5,400))return false;
  const marks=s['safe_marks'];
  if(!Array.isArray(marks)||marks.length<1||marks.length>8)return false;
  let lastX=-1;const markIds=new Set<string>();
  for(const item of marks){
    if(!record(item)||!Object.keys(item).every(key=>['id','x','y'].includes(key))||!isSailingId(item['id'])||markIds.has(item['id'])||
      !finite(item['x'],0,450)||(item['x'] as number)<=lastX||!finite(item['y'],-100,100))return false;
    markIds.add(item['id']);lastX=item['x'] as number;
  }
  const firstMark=marks[0] as {x:number};
  if((firstMark.x as number)>startX+.001)return false;
  if(s['paddle']!==undefined){
    const p=s['paddle'];
    if(!record(p)||!Object.keys(p).every(key=>['boost_ticks','charge_ticks','thrust_factor'].includes(key))||
      !int(p['boost_ticks'],1,60)||!int(p['charge_ticks'],60,600)||!finite(p['thrust_factor'],.1,1))return false;
  }
  if(s['finish']!==undefined&&s['finish']!=='arrival'&&s['finish']!=='breakthrough')return false;
  if(s['finish']==='breakthrough'){
    const b=s['breakthrough'];
    if(!record(b)||!Object.keys(b).every(key=>['x','min_speed'].includes(key))||!finite(b['x'],20,2000)||!finite(b['min_speed'],0,15)||(b['x'] as number)<(raw['goal'] as number))return false;
  }else if(s['breakthrough']!==undefined)return false;
  if(s['pursuit']!==undefined){
    const p=s['pursuit'];
    if(!record(p)||!Object.keys(p).every(key=>['start_gap','speed','catch_gap','acceleration'].includes(key))||
      !finite(p['start_gap'],1,60)||!finite(p['speed'],.5,10)||!finite(p['catch_gap'],.5,8)||!finite(p['acceleration'],.5,30))return false;
    if(s['projectiles']!==undefined)return false;
  }
  if(s['projectiles']!==undefined){
    const list=s['projectiles'];
    if(!Array.isArray(list)||list.length<1||list.length>6)return false;
    const ids=new Set<string>();
    for(const item of list){
      if(!record(item)||!Object.keys(item).every(key=>['id','at_x','warn_ticks','flight_ticks','from','to','radius'].includes(key))||!isSailingId(item['id'])||ids.has(item['id'])||
        !finite(item['at_x'],0,2000)||(item['at_x'] as number)<startX||!int(item['warn_ticks'],SAILING_MIN_WARN_TICKS,900)||!int(item['flight_ticks'],2,600)||!finite(item['radius'],.2,4))return false;
      ids.add(item['id']);
      for(const point of [item['from'],item['to']]){
        if(!record(point)||!Object.keys(point).every(key=>['x','y'].includes(key))||!finite(point['x'],-50,2500)||!finite(point['y'],-100,20))return false;
      }
      const atX=item['at_x'] as number;
      if(!marks.some((mark:{x:number})=>mark.x<=atX))return false;
    }
  }
  if(s['obstacles']!==undefined){
    const list=s['obstacles'];
    if(!Array.isArray(list)||list.length<1||list.length>8)return false;
    const ids=new Set<string>();let right=-Infinity;
    for(const item of list){
      if(!record(item)||!Object.keys(item).every(key=>['id','from_x','to_x','slow'].includes(key))||!isSailingId(item['id'])||ids.has(item['id'])||
        !finite(item['from_x'],0,2000)||!finite(item['to_x'],0,2000)||(item['from_x'] as number)>=(item['to_x'] as number)||(item['from_x'] as number)<right||
        !finite(item['slow'],.05,.95))return false;
      ids.add(item['id']);right=item['to_x'] as number;
    }
  }
  if(s['routes']!==undefined){
    const routes=s['routes'];
    if(!Array.isArray(routes)||routes.length<1||routes.length>4||!routes.every(isSailingId)||new Set(routes).size!==routes.length)return false;
  }
  return true;
}
export function hillGarage(config:HillConfig, prior?:HillGarage):HillGarage {
  return prior?{...prior}:{coins:config.initial_coins??0,engine:config.initial_upgrades?.engine??0,tires:config.initial_upgrades?.tires??0,nitro:config.initial_upgrades?.nitro??0};
}
export function hillUpgradesAllowed(config:HillConfig):boolean {return config.allow_upgrades??config.mode==='endless';}
export function upgradeCost(garage:HillGarage,which:HillPart):number|null {
  return garage[which]>=HILL_MAX_LEVEL?null:(which==='nitro'?14:12)+garage[which]*8;
}
function slope(a:HillPoint,b:HillPoint):number{return (b.y-a.y)/(b.x-a.x);}
function tangent(points:readonly HillPoint[],i:number,loop:boolean):number {
  if(loop&&(i===0||i===points.length-1))return 0;
  if(i===0)return slope(points[0],points[1]);
  if(i===points.length-1)return slope(points[i-1],points[i]);
  const a=slope(points[i-1],points[i]),b=slope(points[i],points[i+1]);
  return a*b<=0?0:2*a*b/(a+b); // monotone cubic, no surprise cliffs between authored points
}
/** Continuous terrain, cubic Hermite interpolation with monotone endpoint slopes. */
export function hillGround(config:HillConfig,x:number):number {
  const ps=config.track,loop=config.mode==='endless',length=ps[ps.length-1].x;
  const scale=loop?1+Math.min(.5,Math.max(0,x)/3000):1;
  if(loop&&x>length){const cycle=Math.floor(x/length),offset=x-cycle*length;x=cycle%2?length-offset:offset;}
  const height=(y:number)=>ps[0].y+(y-ps[0].y)*scale;
  if(x<=ps[0].x)return height(ps[0].y);
  if(x>=ps[ps.length-1].x)return height(ps[ps.length-1].y);
  let lo=0,hi=ps.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(ps[mid].x<=x)lo=mid;else hi=mid;}
  const a=ps[lo],b=ps[hi],width=b.x-a.x,t=(x-a.x)/width,t2=t*t,t3=t2*t;
  return height((2*t3-3*t2+1)*a.y+(t3-2*t2+t)*width*tangent(ps,lo,loop)+(-2*t3+3*t2)*b.y+(t3-t2)*width*tangent(ps,hi,loop));
}
/** Coins repeat with mirrored terrain in endless mode, each spatial ID
 * can be earned once in the round, including after a rollback. */
export function hillCoinsNear(config:HillConfig,left:number,right:number):readonly (HillCoin&{id:number})[]{
  const coins=config.coins??[];
  if(config.mode!=='endless')return coins.flatMap((c,id)=>c.x>=left&&c.x<=right?[{...c,id}]:[]);
  const length=config.track[config.track.length-1].x,first=Math.max(0,Math.floor(left/length)),last=Math.max(0,Math.floor(right/length));
  const result:(HillCoin&{id:number})[]=[];
  for(let cycle=first;cycle<=last;cycle++){
    for(let i=0;i<coins.length;i++){
      const c=coins[i];
      if(cycle>0&&(c.x===0||c.x===length))continue;
      const x=cycle*length+(cycle%2?length-c.x:c.x);
      if(x>=left&&x<=right)result.push({...c,x,id:cycle*coins.length+i});
    }
  }
  return result;
}
export function hillSurface(config:HillConfig,x:number):{height:number;angle:number} {
  const rear=hillGround(config,x-WHEELBASE/2),front=hillGround(config,x+WHEELBASE/2);
  return {height:(rear+front)/2+CLEARANCE,angle:Math.atan2(front-rear,WHEELBASE)};
}
// The low axle determines the resting chassis height. A wheelie moves the
// physical center up rather than drawing a wheel underneath the terrain.
function supportHeight(config:HillConfig,x:number,angle:number):number{
  const span=Math.cos(angle)*WHEELBASE/2,lift=Math.sin(angle)*WHEELBASE/2;
  return Math.max(hillGround(config,x-span)+lift,hillGround(config,x+span)-lift)+CLEARANCE*Math.max(.35,Math.abs(Math.cos(angle)));
}
function wrap(angle:number):number {return Math.atan2(Math.sin(angle),Math.cos(angle));}
function availableBoost(garage:HillGarage):number{return garage.nitro?60+garage.nitro*66:0;}
export function readyHill(config:HillConfig,garage:HillGarage,previous?:HillState):HillState {
  const x=1.5,surface=hillSurface(config,x);
  return {phase:'ready',distance:0,x,y:config.stability?supportHeight(config,x,surface.angle):surface.height,vx:0,vy:0,angle:surface.angle,omega:0,wheel:0,grounded:true,nitroLeft:availableBoost(garage),boost:false,
    ticks:0,attempt:previous?.attempt??0,claimed:previous?.claimed??[],earned:previous?.earned??0,tipping:0};
}
/** A single 60 Hz simulation tick. Ground suspension follows the two tyre
 * contact points; descending terrain can leave the chassis ballistic, where
 * throttle and brake affect pitch instead of traction. */
export function stepHill(config:HillConfig,garage:HillGarage,state:HillState,input:HillInput):{state:HillState;garage:HillGarage} {
  if(config.physics_profile)throw new Error('Hill: use the prepared rigid profile');
  if(state.phase!=='driving')return {state,garage};
  const surface=hillSurface(config,state.x);
  const boost=input.nitro&&state.nitroLeft>0;
  const gas=input.gas||boost;
  const engine=7.5+garage.engine*1.25, topSpeed=14+garage.engine*1.5;
  const grip=1+garage.tires*.12;
  let vx=state.vx,vy=state.vy,angle=state.angle,omega=state.omega;
  // Old releases retain their original numerical path. Dynamic profiles reduce
  // the chassis' artificial righting spring and make load, crest and flight matter.
  const dynamic=config.stability!==undefined,hard=config.stability==='challenging',forgiving=config.stability==='forgiving';
  const pitch=wrap(angle-surface.angle),speed=Math.abs(vx);
  const crest=dynamic?wrap(surface.angle-hillSurface(config,state.x+Math.max(.4,speed*.08)).angle):0;
  let landingRisk=0;
  if(state.grounded){
    const baseTraction=clamp(grip*(.96-Math.abs(surface.angle)*.35),.45,1.35);
    // One light axle transfers less force to the ground. Fast crests reduce
    // both contact and grip; easing gas or a gentle brake restores control.
    const traction=dynamic?baseTraction*clamp(1-Math.max(0,Math.abs(pitch)-.25)*(hard?.31:forgiving?.13:.25)-Math.abs(crest)*Math.min(1,speed/9)*(forgiving?.08:.18),.55,1):baseTraction;
    const thrust=gas?(engine*(.36+.64*clamp(1-Math.max(0,vx)/topSpeed,0,1))+ (boost?5.5+garage.nitro*.6:0))*traction:0;
    const brake=input.brake?Math.min(11+garage.tires*1.5,Math.abs(vx)/DT)*Math.sign(vx):0;
    vx+=DT*(thrust*Math.cos(angle)-GRAVITY*Math.sin(surface.angle)-brake-.16*vx-.018*vx*Math.abs(vx));
    if(dynamic){
      const slopeLoad=Math.max(0,Math.sin(surface.angle));
      const lift=thrust*(hard?.51:forgiving?.31:.46)*(1+slopeLoad*(forgiving?.45:.85))+(boost?(hard?2.0:forgiving?.8:1.35):0);
      const spring=(hard?11.8:forgiving?18.5:12.5)+garage.tires*.35,damping=(hard?3.0:forgiving?5.5:3.3)+garage.tires*.18;
      omega+=DT*(-pitch*spring-omega*damping+lift+crest*speed*(hard?1.32:forgiving?.67:1.1)-(input.brake?(hard?3.8:forgiving?2.4:3.1):0));
    }else omega+=DT*(wrap(surface.angle-angle)*28-omega*(5+garage.tires*.25)+(gas?.35:0)-(input.brake?.55:0));
    // Take-off from changing terrain: inertial vertical velocity is carried
    // into the next step, not teleported onto every downhill segment.
    vy=state.vy;
  }else{
    vx+=DT*(-.06*vx+(boost?.9:0));
    if(dynamic)omega+=DT*((gas?(hard?2.3:forgiving?1.85:2.1):0)+(boost?(hard?1.35:forgiving?.6:.85):0)-(input.brake?(hard?4.1:forgiving?2.6:3.6):0)-omega*(gas?(hard?.18:forgiving?.8:.28):(hard?1.8:forgiving?3.2:2.1))-(forgiving?pitch*(gas?.3:3.8):(gas||input.brake?0:pitch*(hard?2.5:3.0))));
    else omega+=DT*((gas?.95:0)-(input.brake?1.9:0)-omega*.36);
  }
  vx=clamp(vx,-7,topSpeed+(boost?6:2));omega=clamp(omega,dynamic?(forgiving?-3.2:-6):-4.8,dynamic?(forgiving?3.2:6):4.8);
  const x=clamp(state.x+vx*DT,.35,config.mode==='endless'?5000:config.goal);
  if(x===.35&&vx<0)vx=0;
  const next=hillSurface(config,x);
  vy-=GRAVITY*DT;
  let y=state.y+vy*DT;
  const contact=dynamic?supportHeight(config,x,wrap(angle+omega*DT)):next.height;
  const priorContact=dynamic?supportHeight(config,state.x,angle):surface.height;
  let grounded=y<=contact+1e-6;
  if(grounded){
    // Axle contact carries the surface/rotational height derivative into
    // the next tick, bounded below with suspension damping and gravity.
    const contactVy=(contact-priorContact)/DT;
    // A forceful landing kicks the suspension and loses a little traction.
    if(dynamic&&!state.grounded){
      const impact=Math.max(0,contactVy-vy),landingAngle=wrap(angle-next.angle);
      if(impact>3){
        vx*=clamp(1-impact*(forgiving?.018:.035)-Math.abs(landingAngle)*(forgiving?.07:.12)+garage.tires*.016,forgiving?.72:.48,.96);
        omega+=landingAngle*(hard?.65:forgiving?.21:.4); // the struck axle acts as pivot
        if(Math.abs(landingAngle)>(hard?.85:forgiving?1.3:1.0))landingRisk=Math.min(5,Math.round(impact*.4));
        if(speed>3&&Math.abs(landingAngle)>(hard?1.76:forgiving?2.15:1.85))landingRisk=12; // landing on the wrong side of the chassis
      }
    }else if(!state.grounded&&vy<contactVy-5.8){
      vx*=.86+garage.tires*.015;
      omega+=wrap(next.angle-angle)*1.5;
    }
    y=contact;
    vy=clamp(contactVy,-11,11);
  }else if(state.grounded&&Math.abs(vx)<1){
    // Avoid tiny floating steps on nearly stationary wheels.
    y=contact;vy=0;grounded=true;
  }
  angle=wrap(angle+omega*DT);
  const danger=dynamic?((grounded&&(Math.abs(wrap(angle-next.angle))>(hard?1.25:forgiving?1.55:1.35)||Math.abs(angle)>(hard?1.76:forgiving?1.85:1.82)))||(forgiving&&!grounded&&Math.abs(angle)>1.65)):grounded&&Math.abs(wrap(angle-next.angle))>1.55;
  const tipping=landingRisk>=12?landingRisk:danger?state.tipping+1+landingRisk:Math.max(0,state.tipping-2);
  let claimed=state.claimed,earned=state.earned,wallet=garage.coins;
  for(const coin of hillCoinsNear(config,Math.min(state.x,x)-1.35,Math.max(state.x,x)+1.35)){
    if(claimed.length>=HILL_MAX_CLAIMED||claimed.includes(coin.id)||Math.abs(y-(hillGround(config,coin.x)+coin.y))>1.45)continue;
    claimed=[...claimed,coin.id];earned+=coin.value;wallet=Math.min(HILL_MAX_COINS,wallet+coin.value);
  }
  const ticks=state.ticks+1;
  const won=config.mode!=='endless'&&x>=config.goal;
  const phase:HillPhase=tipping>=(hard?10:forgiving?18:12)?'crashed':won?'won':ticks>=(config.max_ticks??HILL_DEFAULT_TICKS)||x>=5000?'crashed':'driving';
  return {garage:wallet===garage.coins?garage:{...garage,coins:wallet},state:{phase,distance:Math.max(state.distance,x),x,y,vx,vy,angle,omega,wheel:state.wheel+(grounded?vx:state.vx)*DT/.48,
    grounded,nitroLeft:Math.max(0,state.nitroLeft-Number(boost)),boost,ticks,attempt:state.attempt,claimed,earned,tipping}};
}
export function readHillReplay(raw:unknown,expected:'legacy'|'rigid'|'mount'|'sailing'|'either'='either'):HillAction[]|null {
  if(typeof raw!=='string'||raw.length>HILL_MAX_RAW)return null;
  let value:unknown;
  try{value=raw===''?[]:JSON.parse(raw);}catch{return null;}
  if(record(value)){
    const keys=Object.keys(value).sort().join(',');
    const profile=value['profile'];
    const known=profile===HILL_RIGID_PROFILE||profile===HILL_MOUNT_PROFILE||profile===HILL_SAILING_PROFILE;
    const keysOk=keys==='actions,profile'||(profile===HILL_SAILING_PROFILE&&keys==='actions,profile,route'&&typeof value['route']==='string'&&/^[a-zA-Z0-9_-]{1,48}$/.test(value['route']));
    if(expected==='legacy'||!keysOk||!known||expected==='rigid'&&profile!==HILL_RIGID_PROFILE||expected==='mount'&&profile!==HILL_MOUNT_PROFILE||expected==='sailing'&&profile!==HILL_SAILING_PROFILE||!Array.isArray(value['actions']))return null;
    value=value['actions'];
  }else if((expected==='rigid'||expected==='mount'||expected==='sailing')&&Array.isArray(value)&&value.length>0)return null;
  if(!Array.isArray(value)||value.length>HILL_MAX_ACTIONS)return null;
  let ticks=0;
  const result:HillAction[]=[];
  for(const a of value){
    if(!record(a))return null;
    switch(a['type']){
      case 'start':case 'retry':if(Object.keys(a).length!==1)return null;result.push({type:a['type']});break;
      case 'upgrade':if(Object.keys(a).length!==2||!part(a['part']))return null;result.push({type:'upgrade',part:a['part']});break;
      case 'drive':
        if(Object.keys(a).length!==5||!int(a['ticks'],1,HILL_MAX_BATCH)||typeof a['gas']!=='boolean'||typeof a['brake']!=='boolean'||typeof a['nitro']!=='boolean')return null;
        ticks+=a['ticks'];if(ticks>HILL_MAX_DRIVE_TICKS)return null;
        result.push({type:'drive',ticks:a['ticks'],gas:a['gas'],brake:a['brake'],nitro:a['nitro']});break;
      default:return null;
    }
  }
  return result;
}
export function applyHillAction(config:HillConfig,garage:HillGarage,state:HillState,action:HillAction):{state:HillState;garage:HillGarage}|null {
  if(config.physics_profile)return null;
  if(action.type==='upgrade'){
    if(state.phase==='driving'||!hillUpgradesAllowed(config))return null;
    const cost=upgradeCost(garage,action.part);
    if(cost===null||garage.coins<cost)return null;
    const next={...garage,coins:garage.coins-cost,[action.part]:garage[action.part]+1};
    return {garage:next,state:state.phase==='ready'?readyHill(config,next,state):state};
  }
  if(action.type==='start'||action.type==='retry'){
    if(action.type==='start'&&state.phase!=='ready'||action.type==='retry'&&((state.phase!=='crashed'&&state.phase!=='driving')||config.mode==='endless'))return null;
    return {garage,state:{...readyHill(config,garage,state),phase:'driving',attempt:state.attempt+1}};
  }
  if(action.type!=='drive'||state.phase!=='driving')return null;
  let next={state,garage};
  for(let i=0;i<action.ticks;i++){
    if(next.state.phase!=='driving')return null;
    next=stepHill(config,next.garage,next.state,action);
  }
  return next;
}
export function replayHill(config:HillConfig,initialGarage:HillGarage|undefined,raw:string):HillReplay|null {
  if(!isHillConfig(config)||initialGarage!==undefined&&!isHillGarage(initialGarage))return null;
  if(config.physics_profile===HILL_SAILING_PROFILE)return replayHillSailing(config,initialGarage,raw);
  if(config.physics_profile)return replayHillRigid(config,initialGarage,raw);
  const actions=readHillReplay(raw,'legacy');
  if(!actions)return null;
  const garage=hillGarage(config,initialGarage);
  let next={garage,state:readyHill(config,garage)};
  for(const action of actions){
    const result=applyHillAction(config,next.garage,next.state,action);
    if(!result)return null;
    next=result;
  }
  return {...next,won:next.state.phase==='won',actions};
}
export function encodeHillSession(config:HillConfig,actions:readonly HillAction[],route?:string):string{
  if(config.physics_profile===HILL_SAILING_PROFILE){
    const chosen=route??config.sailing?.routes?.[0];
    return JSON.stringify({profile:config.physics_profile,...(chosen?{route:chosen}:{}),actions});
  }
  return JSON.stringify(config.physics_profile?{profile:config.physics_profile,actions}:actions);
}
export function appendHillTick(actions:HillAction[],input:HillInput):boolean {
  const last=actions.at(-1);
  if(last?.type==='drive'&&last.ticks<HILL_MAX_BATCH&&last.gas===input.gas&&last.brake===input.brake&&last.nitro===input.nitro)
    actions[actions.length-1]={...last,ticks:last.ticks+1};
  else if(actions.length<HILL_MAX_ACTIONS)actions.push({type:'drive',ticks:1,...input});
  else return false;
  return true;
}
