import type {PhysicsAction,PhysicsBackend,PhysicsFrame,PhysicsSpec,PhysicsWorld,Vec2} from '../../../services/physics/physics-types';
import {physicsBackend2d} from '../../../services/physics/rapier-backend';
import {canonical} from '../../../services/physics/physics-validation';
import {registerPhysicsProfilePreloader} from '../../../services/physics/profile-preload';
import type {HillRigidFrame,HillRigidWheel} from './hill-rigid.types';
import {HILL_RIGID_PROFILE} from './hill-rigid.types';
import {HILL_MOUNT_PROFILE,mountSpec,mountFrame,mountActions,type MountSegment} from './hill-mount';
import {
  type HillAction,type HillConfig,type HillGarage,type HillInput,type HillReplay,type HillState,
  HILL_DEFAULT_TICKS,HILL_MAX_CLAIMED,HILL_MAX_COINS,HILL_SAILING_PROFILE,hillCoinsNear,hillGarage,hillGround,
  hillUpgradesAllowed,isHillConfig,isHillGarage,readHillReplay,upgradeCost,
} from './hill.rules';
import {
  HillSailingSession, prepareHillSailing, replayHillSailing, replayHillSailingAsync,
  restoreHillSailingSession, restoreHillSailingSessionAsync,
} from './hill-sailing';

const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const rear={x:-1.05,attachY:-.24,radius:.62};
const front={x:1.05,attachY:-.42,radius:.44};
const startX=1.5;
const trailer={x:0,attachY:-.42,radius:.44};
type Wheel='rear'|'front'|'trailer';
/** Optional bounded equal-radius rollers/wheels; absent fields retain exact
 * classic wheel geometry and original release's solver input/order. */
function wheelGeometry(config:HillConfig,which:Wheel){
  if(which==='trailer')return trailer;
  const g=which==='rear'?rear:front,t=config.rigid_tuning;
  return {x:t?.wheel_halfbase===undefined?g.x:(which==='rear'?-1:1)*t.wheel_halfbase,
    attachY:t?.wheel_attach_y??g.attachY,radius:t?.wheel_radius??g.radius};
}
export function hillRigidMaxSpeed(config:HillConfig,garage:HillGarage,boost=false):number{
  const base=config.rigid_tuning?.max_speed;
  return base===undefined?10.5+garage.engine*1.35+(boost?4.5:0):base+(boost?Math.min(4.5,base*.35):0);
}

type Factory=()=>PhysicsWorld<2>;
const cache=new Map<string,Promise<readonly Factory[]>>();
const prepared=new Map<string,readonly Factory[]>();
const statesCache=new Map<string,HillReplay>();
const copy=<T>(value:T):T=>JSON.parse(JSON.stringify(value)) as T;
const wrap=(angle:number)=>((angle+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;
const profileKey=(c:HillConfig)=>canonical({v:c.physics_profile,track:c.track,stability:c.stability??'balanced',tuning:c.rigid_tuning??{},trailer:c.rigid_trailer?{mass:c.rigid_trailer.mass??6,spring:c.rigid_trailer.spring??220,damping:c.rigid_trailer.damping??16}:null});

/** Piecewise-linear chain sampled from the existing monotone Hermite track. Author knots retained; same vertices render and collide. */
const terrainCache=new WeakMap<HillConfig,readonly Vec2[]>();
export function hillRigidTerrain(config:HillConfig):readonly Vec2[]{
  const existing=terrainCache.get(config);if(existing)return existing;
  const track=config.track,first=track[0],last=track[track.length-1],spacing=last.x/124;
  const vertices:Vec2[]=[{x:-5,y:first.y},{x:0,y:first.y}];
  for(let i=1;i<track.length;i++){
    const a=track[i-1],b=track[i],n=Math.max(1,Math.ceil((b.x-a.x)/spacing));
    for(let k=1;k<=n;k++){const x=k===n?b.x:a.x+(b.x-a.x)*k/n;vertices.push({x,y:k===n?b.y:hillGround(config,x)});}
  }
  vertices.push({x:last.x+5,y:last.y});
  if(vertices.length>256)throw new Error('Physics: terrain point budget');terrainCache.set(config,vertices);return vertices;
}
export function hillRigidGround(config:HillConfig,x:number):number{
  let vertices=terrainCache.get(config);if(!vertices){vertices=hillRigidTerrain(config);terrainCache.set(config,vertices);}
  if(x<=vertices[0].x)return vertices[0].y;
  const last=vertices[vertices.length-1];if(x>=last.x)return last.y;
  let a=0,b=vertices.length-1;while(b-a>1){const mid=(a+b)>>1;if(vertices[mid].x<=x)a=mid;else b=mid;}
  const p=vertices[a],q=vertices[b];return p.y+(q.y-p.y)*(x-p.x)/(q.x-p.x);
}
export function hillRigidSpec(config:HillConfig,tires:number):PhysicsSpec<2>{
  const tune=config.rigid_tuning??{},forgiving=config.stability==='forgiving',hard=config.stability==='challenging';
  // Explicit extension only: release-bound profiles without this field retain their exact prior geometry.
  const travel=tune.suspension_travel??.66,restLength=.42+(travel-.66)*.7;
  const rearGeometry=wheelGeometry(config,'rear'),frontGeometry=wheelGeometry(config,'front');
  const custom=tune.wheel_radius!==undefined||tune.wheel_attach_y!==undefined;
  const baseY=custom?hillRigidGround(config,startX)+restLength+Math.max(rearGeometry.radius-rearGeometry.attachY,frontGeometry.radius-frontGeometry.attachY):
    hillRigidGround(config,startX)+1.28+(restLength-.42);
  const chassis={id:'chassis',kind:'dynamic' as const,position:{x:startX,y:baseY},rotation:0,shape:{kind:'box' as const,half:{x:1.29,y:.32}},material:'chassis',mass:{value:tune.mass??14,center:{x:tune.center_x??.12,y:tune.center_y??-.20},inertia:tune.inertia??10.5},angularDamping:forgiving?1.4:hard?.18:.45,linearDamping:.12,collision:{membership:1,mask:8}};
  const terrain={id:'terrain',kind:'static' as const,position:{x:0,y:0},rotation:0,shape:{kind:'polyline' as const,vertices:[...hillRigidTerrain(config)].reverse(),oneSided:true},material:'ground',collision:{membership:8,mask:3}};
  const bodies:PhysicsSpec<2>['bodies'][number][]=[chassis,terrain],joints:PhysicsSpec<2>['joints'][number][]=[];
  for(const [which,g] of Object.entries({rear:rearGeometry,front:frontGeometry}) as [Wheel,typeof rear][]){
    const axleId=which+'_axle',wheelId=which+'_wheel',p={x:startX+g.x,y:baseY+g.attachY-restLength};
    bodies.push({id:axleId,kind:'dynamic',position:p,rotation:0,shape:{kind:'circle',radius:.07},material:'axle',sensor:true,mass:{value:.4,center:{x:0,y:0},inertia:.025},collision:{membership:4,mask:0}});
    bodies.push({id:wheelId,kind:'dynamic',position:p,rotation:0,shape:{kind:'circle',radius:g.radius},material:'tire',mass:{value:which==='rear'?1.5:1.05,center:{x:0,y:0},inertia:which==='rear'?.28:.12},ccd:true,angularDamping:.055,collision:{membership:2,mask:8}});
    const anchorA={x:g.x,y:g.attachY},anchorB={x:0,y:0};
    joints.push({id:which+'_slider',kind:'slider',a:'chassis',b:axleId,anchorA,anchorB,axis:{x:0,y:-1},limits:[.10,travel]});
    joints.push({id:which+'_spring',kind:'spring',a:'chassis',b:axleId,anchorA,anchorB,length:restLength,stiffness:tune.spring??(forgiving?340:hard?250:300),damping:tune.damping??(forgiving?24:hard?12:18)});
    joints.push({id:which+'_motor',kind:'hinge',a:axleId,b:wheelId,anchorA:{x:0,y:0},anchorB:{x:0,y:0},motor:{speed:0,factor:4,maxForce:0}});
  }
  if(config.rigid_trailer){
    const t=config.rigid_trailer,x=startX-2.85,p={x,y:baseY+trailer.attachY-restLength};
    bodies.push({id:'trailer_body',kind:'dynamic',position:{x,y:baseY},rotation:0,shape:{kind:'box',half:{x:1.04,y:.29}},material:'chassis',mass:{value:t.mass??6,center:{x:0,y:-.09},inertia:4},linearDamping:.12,angularDamping:.65,collision:{membership:1,mask:8}});
    bodies.push({id:'trailer_axle',kind:'dynamic',position:p,rotation:0,shape:{kind:'circle',radius:.07},material:'axle',sensor:true,mass:{value:.3,center:{x:0,y:0},inertia:.025},collision:{membership:4,mask:0}});
    bodies.push({id:'trailer_wheel',kind:'dynamic',position:p,rotation:0,shape:{kind:'circle',radius:trailer.radius},material:'tire',mass:{value:1.05,center:{x:0,y:0},inertia:.12},ccd:true,angularDamping:.035,collision:{membership:2,mask:8}});
    const anchorA={x:0,y:trailer.attachY},anchorB={x:0,y:0};
    joints.push({id:'trailer_slider',kind:'slider',a:'trailer_body',b:'trailer_axle',anchorA,anchorB,axis:{x:0,y:-1},limits:[.10,travel]});
    joints.push({id:'trailer_spring',kind:'spring',a:'trailer_body',b:'trailer_axle',anchorA,anchorB,length:restLength,stiffness:t.spring??220,damping:t.damping??16});
    joints.push({id:'trailer_motor',kind:'hinge',a:'trailer_axle',b:'trailer_wheel',anchorA:anchorB,anchorB,motor:{speed:0,factor:4,maxForce:0}});
    joints.push({id:'trailer_hitch',kind:'hinge',a:'chassis',b:'trailer_body',anchorA:{x:-1.35,y:-.10},anchorB:{x:1.50,y:-.10},limits:[-1.10,1.10]});
  }
  return {version:1,dimension:2,gravity:{x:0,y:-9.81},materials:[
    {id:'ground',density:1,friction:.95,restitution:0},{id:'tire',density:1,friction:clamp((tune.traction??1.05)+tires*.13,.35,1.95),restitution:0},
    {id:'chassis',density:1,friction:.30,restitution:0},{id:'axle',density:1,friction:0,restitution:0},
  ],bodies,joints};
}
export function prepareHillPhysics(config:HillConfig,backend:PhysicsBackend<2>=physicsBackend2d):Promise<void>{
  if(!config.physics_profile)return Promise.resolve();
  if(config.physics_profile===HILL_SAILING_PROFILE)return prepareHillSailing(config,backend);
  if(!isHillConfig(config))return Promise.reject(new Error('Ungültiges Hill-Physikprofil'));
  const key=profileKey(config);
  let pending=cache.get(key);
  if(!pending){
    // No eviction of a release-bound prepared factory while journal rules may still refer to it.
    if(cache.size>=256)return Promise.reject(new Error('Zu viele gleichzeitig vorbereitete Hill-Profile.'));
    pending=(config.physics_profile===HILL_MOUNT_PROFILE?backend.prepare(mountSpec(config),'profile').then(factory=>Array.from({length:6},()=>factory)):Promise.all(Array.from({length:6},(_,n)=>backend.prepare(hillRigidSpec(config,n),'profile')))).then(factories=>{prepared.set(key,factories);return factories;}).catch(e=>{cache.delete(key);prepared.delete(key);throw e;});
    cache.set(key,pending);
  }
  return pending.then(()=>undefined);
}
function getFactory(config:HillConfig,garage:HillGarage):Factory|null{return prepared.get(profileKey(config))?.[garage.tires]??null;}
const preloadHill=async(raw:unknown)=>{
  if(!isHillConfig(raw))throw new Error('Ungültiges Hill-Physikprofil');
  await prepareHillPhysics(raw);
};
registerPhysicsProfilePreloader(HILL_RIGID_PROFILE,preloadHill);
registerPhysicsProfilePreloader(HILL_MOUNT_PROFILE,preloadHill);
export type HillPreparedSession=HillRigidSession|HillSailingSession;

function wheelFrame(config:HillConfig,which:Wheel,frame:PhysicsFrame<2>,previous:HillRigidWheel|undefined):HillRigidWheel{
  const wheelId=which+'_wheel',wheel=frame.poses.find(p=>p.id===wheelId)!,spring=frame.joints.find(j=>j.id===which+'_spring')!;
  const contacts=frame.contacts.filter(e=>e.phase==='contact'&&e.pair.includes(wheelId)&&e.pair.includes('terrain'));
  const ended=frame.contacts.some(e=>e.phase==='end'&&e.pair.includes(wheelId)&&e.pair.includes('terrain'));
  const measured=contacts.reduce((n,e)=>n+e.load,0);
  // Sleeping resting bodies no longer emit force-events. Retain the last actual contact, unless the solver ended it.
  const resting=wheel.sleeping&&previous?.grounded&&!ended,load=measured>0?measured:resting?(previous?.load??0):0,grounded=load>.02;
  return {x:wheel.position.x,y:wheel.position.y,angle:wheel.rotation,radius:wheelGeometry(config,which).radius,grounded,load,
    slip:contacts.reduce((n,e)=>Math.max(n,e.slip),0),omega:wheel.angularVelocity,anchor:spring.anchorA,axle:spring.anchorB,suspensionLength:spring.distance,
    landingImpulse:grounded&&!previous?.grounded?contacts.reduce((n,e)=>n+e.normalImpulse,0):0};
}
function rigidFrame(config:HillConfig,frame:PhysicsFrame<2>,prior?:HillRigidFrame):HillRigidFrame{
  const body=frame.poses.find(p=>p.id==='trailer_body'),hitch=frame.joints.find(j=>j.id==='trailer_hitch');
  return {rear:wheelFrame(config,'rear',frame,prior?.rear),front:wheelFrame(config,'front',frame,prior?.front),...(body&&hitch?{trailer:{x:body.position.x,y:body.position.y,angle:body.rotation,wheel:wheelFrame(config,'trailer',frame,prior?.trailer?.wheel),hitchA:hitch.anchorA,hitchB:hitch.anchorB}}:{})};
}
function availableBoost(garage:HillGarage){return garage.nitro?60+garage.nitro*66:0;}
function motors(config:HillConfig,garage:HillGarage,input:HillInput,boost:boolean,rigid?:HillRigidFrame):PhysicsAction<2>[]{
  const gas=(input.gas||boost)&&!input.brake,maxSpeed=hillRigidMaxSpeed(config,garage,boost),idleBrake=!gas&&!input.brake?(config.rigid_tuning?.idle_brake??0):0;
  const torque=(config.rigid_tuning?.motor_torque??240)*(1+garage.engine*.18)*(boost?1.25:1);
  const drive:PhysicsAction<2>[]=(['rear','front'] as const).map(which=>{
    const wheel=wheelGeometry(config,which),prev=rigid?.[which];
    const traction=prev?.grounded?clamp(1-prev.slip*.035,.65,1):.55;
    const assist=(config.rigid_tuning?.idle_brake??0)>0,braking=input.brake||idleBrake>0;
    const angular=prev?.omega??0,slow=Math.abs(angular*wheel.radius)<.8;
    const maxForce=input.brake?(assist&&slow?Math.max(240,140+garage.tires*12):140+garage.tires*12):gas?torque*(which==='rear'?.72:.48)*traction:idleBrake;
    const stopSpeed=assist&&braking?clamp(-angular*(slow?3:0),-40,40):0;
    return {kind:'motor',joint:which+'_motor',speed:gas?-Math.min(40,maxSpeed/wheel.radius):stopSpeed,factor:braking?(assist&&slow?100:70):55,maxForce};
  });
  // Passive trailer wheel transmits only actual ground traction; braking applies a modest opposing torque.
  if(config.rigid_trailer){
    const assisted=(config.rigid_tuning?.idle_brake??0)>0,braking=input.brake||idleBrake>0,angular=rigid?.trailer?.wheel.omega??0,slow=Math.abs(angular*trailer.radius)<.8;
    drive.push({kind:'motor',joint:'trailer_motor',speed:assisted&&braking?clamp(-angular*(slow?3:0),-40,40):0,factor:assisted&&braking?(slow?100:25):25,maxForce:input.brake?(assisted&&slow?100:55):idleBrake>0?Math.min(55,idleBrake):0});
  }
  return drive;
}
export class HillRigidSession {
  private world:PhysicsWorld<2>;
  private frame:PhysicsFrame<2>;
  state:HillState;garage:HillGarage;private previous:HillState;private readonly terrainMinimum:number;
  constructor(readonly config:HillConfig,initial:HillGarage,factory:Factory){
    this.terrainMinimum=Math.min(...config.track.map(v=>v.y));this.garage={...initial};this.world=factory();
    try{this.frame=this.settle();this.state=this.ready();this.previous=this.state;}catch(e){this.world.dispose();throw e;}
  }
  private settle():PhysicsFrame<2>{
    let f:PhysicsFrame<2>|undefined;
    if(this.config.physics_profile===HILL_MOUNT_PROFILE){
      f=this.world.step();let m=mountFrame(f,0);
      for(let i=0;i<120;i++){f=this.world.step(mountActions(this.config,f,{gas:false,brake:true,nitro:false},0,m));m=mountFrame(f,0,m);}
      return f;
    }
    const brake={gas:false,brake:true,nitro:false};
    for(let i=0;i<90;i++)f=this.world.step(motors(this.config,this.garage,brake,false));
    return f!;
  }
  private ready(previous?:HillState):HillState {
    const p=this.frame.poses.find(p=>p.id==='chassis')!,mount=this.config.physics_profile===HILL_MOUNT_PROFILE?mountFrame(this.frame,0):undefined,r=mount?undefined:rigidFrame(this.config,this.frame);
    return {phase:'ready',distance:0,x:p.position.x,y:p.position.y,vx:p.velocity.x,vy:p.velocity.y,angle:p.rotation,omega:p.angularVelocity,wheel:r?.rear.angle??0,grounded:mount?.grounded??!!(r?.rear.grounded||r?.front.grounded),
      nitroLeft:availableBoost(this.garage),boost:false,ticks:0,attempt:previous?.attempt??0,claimed:previous?.claimed??[],earned:previous?.earned??0,tipping:0,...(r?{rigid:r}:{}),...(mount?{mount}:{})};
  }
  private restartWorld():void{
    const factory=getFactory(this.config,this.garage);if(!factory)throw new Error('Physics profile not prepared');
    const previous=this.state;this.world.dispose();this.world=factory();this.frame=this.settle();this.state=this.ready(previous);this.previous=this.state;
  }
  apply(action:HillAction):boolean{
    if(action.type==='upgrade'){
      if(this.state.phase==='driving'||!hillUpgradesAllowed(this.config))return false;
      const cost=upgradeCost(this.garage,action.part);if(cost===null||this.garage.coins<cost)return false;
      this.garage={...this.garage,coins:this.garage.coins-cost,[action.part]:this.garage[action.part]+1};
      if(this.state.phase==='ready')this.restartWorld();return true;
    }
    if(action.type==='start'||action.type==='retry'){
      if(action.type==='start'&&this.state.phase!=='ready'||action.type==='retry'&&(this.state.phase!=='crashed'&&this.state.phase!=='driving'))return false;
      if(action.type==='retry')this.restartWorld();this.state={...this.state,phase:'driving',attempt:this.state.attempt+1};this.previous=this.state;return true;
    }
    if(action.type!=='drive'||this.state.phase!=='driving')return false;
    for(let i=0;i<action.ticks;i++){if(this.state.phase!=='driving')return false;this.step(action);}return true;
  }
  step(input:HillInput):void{
    if(this.state.phase!=='driving')return;const old=this.state;this.previous=old;const boost=input.nitro&&old.nitroLeft>0;
    const gait=old.mount?((old.mount.gait+((input.gas||boost)&&!input.brake?(boost?3.5:3.1)/60:0))%1):0;
    this.frame=this.world.step(old.mount?mountActions(this.config,this.frame,{...input,nitro:boost},gait,old.mount):motors(this.config,this.garage,input,boost,old.rigid));
    const mount=old.mount?mountFrame(this.frame,gait,old.mount):undefined,r=mount?undefined:rigidFrame(this.config,this.frame,old.rigid),p=this.frame.poses.find(p=>p.id==='chassis')!,x=p.position.x,y=p.position.y,angle=wrap(p.rotation);
    const ground=mount?.grounded??!!(r?.rear.grounded||r?.front.grounded);
    const bodyImpact=this.frame.contacts.some(e=>e.phase==='contact'&&e.pair.includes('chassis')&&e.pair.includes('terrain')&&e.normalImpulse>2);
    const danger=(ground&&Math.abs(angle)>1.38)||Math.abs(angle)>2.0||bodyImpact;
    const tipping=danger?old.tipping+1:Math.max(0,old.tipping-2);
    let claimed=old.claimed,earned=old.earned,wallet=this.garage.coins;
    for(const coin of hillCoinsNear(this.config,Math.min(old.x,x)-1.2,Math.max(old.x,x)+1.2)){
      if(claimed.length>=HILL_MAX_CLAIMED||claimed.includes(coin.id)||Math.abs(y-(hillRigidGround(this.config,coin.x)+coin.y))>1.3)continue;
      claimed=[...claimed,coin.id];earned+=coin.value;wallet=Math.min(HILL_MAX_COINS,wallet+coin.value);
    }
    const ticks=old.ticks+1,phase=tipping>=(this.config.stability==='forgiving'?24:16)||x<-3||y<this.terrainMinimum-5?'crashed':x>=this.config.goal?'won':ticks>=(this.config.max_ticks??HILL_DEFAULT_TICKS)?'crashed':'driving';
    if(wallet!==this.garage.coins)this.garage={...this.garage,coins:wallet};
    this.state={phase,distance:Math.max(old.distance,x),x,y,vx:p.velocity.x,vy:p.velocity.y,angle,omega:p.angularVelocity,wheel:r?.rear.angle??gait,grounded:ground,nitroLeft:Math.max(0,old.nitroLeft-Number(boost)),boost,ticks,attempt:old.attempt,claimed,earned,tipping,...(r?{rigid:r}:{}),...(mount?{mount}:{})};
  }
  /** Interpolate actual previous/current simulation poses, no physics interpolation fed back into replay. */
  renderState(alpha:number):HillState{
    const t=clamp(alpha,0,1),a=this.previous,b=this.state;if(t===1)return b;
    const lerp=(x:number,y:number)=>x+(y-x)*t,angle=(x:number,y:number)=>x+wrap(y-x)*t;
    if(a.mount&&b.mount){
      const blend=(x:MountSegment,y:MountSegment):MountSegment=>({x:lerp(x.x,y.x),y:lerp(x.y,y.y),angle:angle(x.angle,y.angle)});
      return {...b,x:lerp(a.x,b.x),y:lerp(a.y,b.y),angle:angle(a.angle,b.angle),mount:{...b.mount,legs:b.mount.legs.map((l,i)=>({...l,upper:blend(a.mount!.legs[i].upper,l.upper),lower:blend(a.mount!.legs[i].lower,l.lower),hoof:blend(a.mount!.legs[i].hoof,l.hoof)}))}};
    }
    if(!a.rigid||!b.rigid)return b;
    const vec=(x:Vec2,y:Vec2)=>({x:lerp(x.x,y.x),y:lerp(x.y,y.y)});
    const wheel=(x:HillRigidWheel,y:HillRigidWheel):HillRigidWheel=>({...y,x:lerp(x.x,y.x),y:lerp(x.y,y.y),angle:angle(x.angle,y.angle),anchor:vec(x.anchor,y.anchor),axle:vec(x.axle,y.axle)});
    return {...b,x:lerp(a.x,b.x),y:lerp(a.y,b.y),angle:angle(a.angle,b.angle),rigid:{rear:wheel(a.rigid.rear,b.rigid.rear),front:wheel(a.rigid.front,b.rigid.front),...(a.rigid.trailer&&b.rigid.trailer?{trailer:{...b.rigid.trailer,x:lerp(a.rigid.trailer.x,b.rigid.trailer.x),y:lerp(a.rigid.trailer.y,b.rigid.trailer.y),angle:angle(a.rigid.trailer.angle,b.rigid.trailer.angle),wheel:wheel(a.rigid.trailer.wheel,b.rigid.trailer.wheel),hitchA:vec(a.rigid.trailer.hitchA,b.rigid.trailer.hitchA),hitchB:vec(a.rigid.trailer.hitchB,b.rigid.trailer.hitchB)}}:{})}};
  }
  dispose():void{this.world.dispose();}
}
export function restoreHillRigidSession(config:HillConfig,initial:HillGarage|undefined,raw:string):{session:HillPreparedSession;actions:HillAction[]}|null{
  if(config.physics_profile===HILL_SAILING_PROFILE)return restoreHillSailingSession(config,initial,raw);
  if(!config.physics_profile||!isHillConfig(config)||initial!==undefined&&!isHillGarage(initial))return null;
  const actions=readHillReplay(raw,config.physics_profile===HILL_MOUNT_PROFILE?'mount':'rigid'),garage=hillGarage(config,initial),factory=getFactory(config,garage);if(!actions||!factory)return null;
  let session:HillRigidSession|undefined;
  try{session=new HillRigidSession(config,garage,factory);for(const action of actions)if(!session.apply(action)){session.dispose();return null;}return {session,actions};}catch{session?.dispose();return null;}
}
/** Identical input replay in cancellable small chunks. The synchronous reducer
 * remains authoritative and receives the same verified bounded replay cache. */
export async function restoreHillRigidSessionAsync(config:HillConfig,initial:HillGarage|undefined,raw:string,signal?:AbortSignal):Promise<{session:HillPreparedSession;actions:HillAction[]}|null>{
  if(config.physics_profile===HILL_SAILING_PROFILE)return restoreHillSailingSessionAsync(config,initial,raw,signal);
  if(!config.physics_profile||!isHillConfig(config)||initial!==undefined&&!isHillGarage(initial))return null;
  const actions=readHillReplay(raw,config.physics_profile===HILL_MOUNT_PROFILE?'mount':'rigid'),garage=hillGarage(config,initial),factory=getFactory(config,garage);
  if(!actions||!factory)return null;
  let session:HillRigidSession|undefined;
  const yieldNow=async()=>{await new Promise<void>(resolve=>setTimeout(resolve,0));signal?.throwIfAborted();};
  try{
    await yieldNow();session=new HillRigidSession(config,garage,factory);
    let slice=performance.now(),count=0;
    for(const action of actions){
      if(action.type==='drive'){
        for(let i=0;i<action.ticks;i++){
          if(session.state.phase!=='driving'){session.dispose();return null;}
          session.step(action);count++;
          if(count>=90||performance.now()-slice>=8){await yieldNow();slice=performance.now();count=0;}
        }
      }else{
        if(!session.apply(action)){session.dispose();return null;}
        if(performance.now()-slice>=8){await yieldNow();slice=performance.now();count=0;}
      }
    }
    signal?.throwIfAborted();return {session,actions};
  }catch{session?.dispose();return null;}
}
export async function replayHillRigidAsync(config:HillConfig,initial:HillGarage|undefined,raw:string,signal?:AbortSignal):Promise<HillReplay|null>{
  if(config.physics_profile===HILL_SAILING_PROFILE)return replayHillSailingAsync(config,initial,raw,signal);
  if(typeof raw!=='string'||raw.length>100000||signal?.aborted)return null;
  const key=JSON.stringify([config,initial??null,raw]),prior=statesCache.get(key);if(prior)return copy(prior);
  const restored=await restoreHillRigidSessionAsync(config,initial,raw,signal);if(!restored)return null;
  const {session,actions}=restored,result={state:session.state,garage:session.garage,won:session.state.phase==='won',actions};session.dispose();
  if(statesCache.size>=8){const oldest=statesCache.keys().next().value;if(oldest)statesCache.delete(oldest);}
  statesCache.set(key,copy(result));return result;
}
export function replayHillRigid(config:HillConfig,initial:HillGarage|undefined,raw:string):HillReplay|null{
  if(config.physics_profile===HILL_SAILING_PROFILE)return replayHillSailing(config,initial,raw);
  if(typeof raw!=='string'||raw.length>100000)return null;
  const key=JSON.stringify([config,initial??null,raw]),prior=statesCache.get(key);if(prior)return copy(prior);
  const restored=restoreHillRigidSession(config,initial,raw);if(!restored)return null;const {session,actions}=restored;
  const result={state:session.state,garage:session.garage,won:session.state.phase==='won',actions};session.dispose();
  if(statesCache.size>=8){const oldest=statesCache.keys().next().value;if(oldest)statesCache.delete(oldest);}
  statesCache.set(key,copy(result));return result;
}
