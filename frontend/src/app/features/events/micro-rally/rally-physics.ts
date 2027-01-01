import {registerPhysicsProfilePreloader} from '../../../services/physics/profile-preload';
import {physicsBackend2d} from '../../../services/physics/rapier-backend';
import type {BodyPose,BodySpec,ContactEvent,PhysicsAction,PhysicsBackend,PhysicsSpec,PhysicsWorld,Vec2} from '../../../services/physics/physics-types';
import {canonical} from '../../../services/physics/physics-validation';
import {aiInput,arcadeActive,arcadeVehicle,CAR_BODY_LENGTH,CAR_BODY_WIDTH,clamp,collectArcade,DT,finishInput,hazardActive,isRallyConfig,isRallyLane,makeTrack,raceProgress,raceVehicle,startRaceLegacy,surfaceAt,trackDistance,type Car,type DriverInput,type RaceState,type RallyConfig,type Track,type Vehicle} from './rally.rules';

/** Top-down rigid chassis solved by the common Core. Vertical sprung suspension
 * is a bounded 2.5D profile; it does not replace the Core's XY contacts. */
export const RIGID_PROFILE='rc-rigid-v1' as const;
export const MAX_RIGID_TICKS=32400,RIGID_SAVE_BYTES=100000;
const G=9.81,TRAVEL=.22,TYRE_RADIUS=.32,TYRE_WIDTH=.23,CAR_HEIGHT=.70,TAU=2*Math.PI;
const materials=[{id:'road',density:1,friction:.10,restitution:.15},{id:'chassis',density:1,friction:.08,restitution:.20},{id:'cone',density:1,friction:.78,restitution:.14},{id:'barrier',density:1,friction:.10,restitution:.18}];
const axles=[{x:.85,y:-.60},{x:.85,y:.60},{x:-.85,y:-.60},{x:-.85,y:.60}];
const add=(a:Vec2,b:Vec2):Vec2=>({x:a.x+b.x,y:a.y+b.y});
const sub=(a:Vec2,b:Vec2):Vec2=>({x:a.x-b.x,y:a.y-b.y});
const scale=(a:Vec2,s:number):Vec2=>({x:a.x*s,y:a.y*s});
const dot=(a:Vec2,b:Vec2)=>a.x*b.x+a.y*b.y;
const len=(a:Vec2)=>Math.hypot(a.x,a.y);
const unit=(a:Vec2)=>scale(a,1/(len(a)||1));
const normal=(a:Vec2):Vec2=>({x:-a.y,y:a.x});
const angle=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
const rotate=(p:Vec2,a:number):Vec2=>({x:p.x*Math.cos(a)-p.y*Math.sin(a),y:p.x*Math.sin(a)+p.y*Math.cos(a)});
const carId=(i:number)=>'car_'+i, obstacleId=(i:number)=>'obstacle_'+i;

export interface RigidRallyReplay {readonly version:1;readonly profile:typeof RIGID_PROFILE;readonly hash:string;readonly inputs:string}
export interface WheelVisual {readonly anchor:Vec2;readonly steer:number;readonly spin:number;readonly compression:number;readonly grounded:boolean;readonly slip:number;readonly longitudinalSlip:number;readonly load:number;readonly surface:string;readonly height:number;readonly strutLength:number}
export interface RigidCarVisual {readonly height:number;readonly pitch:number;readonly roll:number;readonly wheels:readonly WheelVisual[];readonly landing:number}
export interface RigidRallyVisual {readonly cars:readonly RigidCarVisual[];readonly obstacles:ReadonlyMap<number,BodyPose<2>>;readonly contacts:readonly ContactEvent<2>[]}
interface Vertical {z:number;vz:number;pitch:number;pitchV:number;roll:number;rollV:number;spins:number[];omega:number[];wheels:WheelVisual[];landing:number;stalled:number;reverse:number;recoveryCount:number}
interface Prepared {hash:string;factories:(()=>PhysicsWorld<2>)[]}
interface Run {world:PhysicsWorld<2>;track:Track;vehicle:number;assisted:boolean;hash:string;bytes:Uint8Array;vertical:Vertical[];frame:RigidRallyVisual;state:RaceState|null;disposed:boolean}
const cache=new Map<string,Prepared>(),loading=new Map<string,Promise<void>>(),keyCache=new WeakMap<RallyConfig,string>();
const runs=new Set<Run>(),stateRun=new WeakMap<RaceState,Run>(),stateVisual=new WeakMap<RaceState,RigidRallyVisual>(),activeByInput=new Map<string,Run>();
function profileKey(config:RallyConfig):string{
  const saved=keyCache.get(config);if(saved)return saved;
  const key=canonical({profile:RIGID_PROFILE,id:config.id,width:config.width,height:config.height,mode:config.mode,road:config.road_width,waypoints:config.waypoints,laps:config.laps,opponents:config.opponents,time_limit:config.time_limit,solid_edges:config.solid_edges??false,ai_skill:config.ai_skill??.84,
    vehicles:config.vehicles.map(({id,speed,acceleration,brake,steering,grip,mass})=>({id,speed,acceleration,brake,steering,grip,mass})),
    obstacles:(config.obstacles??[]).map(({x,y,radius,height,period,active,phase,soft})=>({x,y,radius,height,period:period??null,active:active??null,phase:phase??null,soft:soft??false})),
    ramps:(config.ramps??[]).map(({x,y,radius,impulse})=>({x,y,radius,impulse})),surface_zones:config.surface_zones??[],
    ...(config.suspension_profile?{suspension_profile:config.suspension_profile}:{}),
    ...(config.terrain_patches?.length?{terrain_patches:config.terrain_patches.map(({x,y,radius,height})=>({x,y,radius,height}))}:{}),
    pickups:(config.pickups??[]).map(({x,y,kind,radius,duration_ticks,respawn_ticks})=>({x,y,kind,radius,duration_ticks,respawn_ticks}))});
  keyCache.set(config,key);return key;
}
export function rallyRail(track:Track,side:number):Vec2[]{
  const points=track.points,radius=track.config.road_width/2+(track.config.solid_edges?0:1.7),out:Vec2[]=[];
  points.forEach((p,i)=>{
    const incoming=track.gates[(i+points.length-1)%points.length].direction,outgoing=track.gates[i].direction;
    const a=scale(normal(incoming),side),b=scale(normal(outgoing),side),turn=incoming.x*outgoing.y-incoming.y*outgoing.x;
    if(turn*side<-.00001){const start=Math.atan2(a.y,a.x),sweep=angle(Math.atan2(b.y,b.x)-start),n=Math.max(1,Math.ceil(Math.abs(sweep)/(Math.PI/8)));
      for(let j=0;j<=n;j++){const v=start+sweep*j/n;out.push(add(p,{x:Math.cos(v)*radius,y:Math.sin(v)*radius}));}}
    else{const m=unit(add(a,b));out.push(add(p,scale(m,radius/Math.max(.35,dot(m,b)))));}
  });out.push({...out[0]});return out;
}
export function rallyPhysicsSpec(track:Track,vehicle:number):PhysicsSpec<2>{
  const spawn=startRaceLegacy(track,vehicle),bodies:BodySpec<2>[]=[];
  spawn.cars.forEach((c,i)=>{const v=raceVehicle(track.config,spawn,i),mass=v.mass;
    bodies.push({id:carId(i),kind:'dynamic',position:{x:c.x,y:c.y},rotation:c.angle,shape:{kind:'box',half:{x:CAR_BODY_LENGTH/2,y:CAR_BODY_WIDTH/2}},material:'chassis',mass:{value:mass,center:{x:0,y:0},inertia:mass*(CAR_BODY_LENGTH**2+CAR_BODY_WIDTH**2)/12},ccd:true,linearDamping:.03,angularDamping:.45});
  });
  for(const side of [-1,1])bodies.push({id:side<0?'rail_left':'rail_right',kind:'static',position:{x:0,y:0},rotation:0,shape:{kind:'polyline',vertices:rallyRail(track,side)},material:'road'});
  (track.config.obstacles??[]).forEach((o,i)=>{const soft=o.soft===true,mass=Math.max(.08,Math.min(.24,o.radius*.13));
    bodies.push({id:obstacleId(i),kind:soft?'dynamic':'static',position:{x:o.x,y:o.y},rotation:0,shape:{kind:'circle',radius:o.radius},material:soft?'cone':'barrier',...(soft?{mass:{value:mass,center:{x:0,y:0},inertia:mass*o.radius**2/2},ccd:true,linearDamping:3.5,angularDamping:3}:{})});});
  return {version:1,dimension:2,gravity:{x:0,y:0},bodies,materials,joints:[]};
}
export async function prepareRallyPhysics(config:RallyConfig,backend:PhysicsBackend<2>=physicsBackend2d):Promise<void>{
  if(config.physics_profile!==RIGID_PROFILE)return;
  const key=profileKey(config);if(cache.has(key))return;
  let pending=loading.get(key);
  if(!pending){pending=(async()=>{const track=makeTrack(config),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key)))].map(x=>x.toString(16).padStart(2,'0')).join('');
    const factories=await Promise.all(config.vehicles.map((_,i)=>backend.prepare(rallyPhysicsSpec(track,i),'profile',{pairFiltering:true})));
    cache.set(key,{hash,factories});if(cache.size>64)cache.delete(cache.keys().next().value!);
  })().finally(()=>loading.delete(key));loading.set(key,pending);}await pending;
}
export function rallyPhysicsPrepared(config:RallyConfig):boolean{return config.physics_profile!==RIGID_PROFILE||cache.has(profileKey(config));}
function encodeInput(input:DriverInput):number{
  return (Math.round(clamp(input.steer,-1,1)*15)+15)|(Math.round(clamp(input.throttle,0,1)*7)<<5)|(Math.round(clamp(input.brake,0,1)*7)<<8)|(input.drift?1<<11:0)|((input.assistLane===undefined?0:input.assistLane+1)<<12);
}
function decodeInput(code:number):DriverInput{const lane=(code>>12)&3;
  return {steer:((code&31)-15)/15,throttle:((code>>5)&7)/7,brake:((code>>8)&7)/7,drift:(code&(1<<11))!==0,...(lane?{assistLane:(lane-1) as 0|1|2}:{})};}
function bytesString(bytes:Uint8Array,count:number):string{let raw='';const length=count*2;
  for(let offset=0;offset<length;offset+=8192)raw+=String.fromCharCode(...bytes.subarray(offset,Math.min(length,offset+8192)));return btoa(raw);}
export function readRigidRallyReplay(raw:unknown,ticks:number,assisted:boolean):RigidRallyReplay|null{
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;const r=raw as Record<string,unknown>;
  if(Object.keys(r).length!==4||r['version']!==1||r['profile']!==RIGID_PROFILE||typeof r['hash']!=='string'||!/^[a-f0-9]{64}$/.test(r['hash'])||typeof r['inputs']!=='string'||ticks<0||ticks>MAX_RIGID_TICKS||r['inputs'].length!==4*Math.ceil(ticks*2/3)||!/^[A-Za-z0-9+/]*={0,2}$/.test(r['inputs']))return null;
  try{const data=atob(r['inputs']);if(data.length!==ticks*2||btoa(data)!==r['inputs'])return null;
    for(let i=0;i<data.length;i+=2){const code=data.charCodeAt(i)|(data.charCodeAt(i+1)<<8),lane=(code>>12)&3;
      if(code>=16384||(code&31)===31||(assisted?lane===0||((code&4095)!==15):lane!==0))return null;}
    return r as unknown as RigidRallyReplay;
  }catch{return null;}
}
function makeVertical(config:RallyConfig):Vertical{const rest=suspension(config).rest;return {z:0,vz:0,pitch:0,pitchV:0,roll:0,rollV:0,spins:[0,0,0,0],omega:[0,0,0,0],wheels:axles.map(anchor=>({anchor,steer:0,spin:0,compression:rest,grounded:true,slip:0,longitudinalSlip:0,load:0,surface:'road',height:0,strutLength:config.suspension_profile==='trail-v1'?.44:.35})),landing:0,stalled:0,reverse:0,recoveryCount:0};}
function frameVisual(run:Run,poses:readonly BodyPose<2>[],contacts:readonly ContactEvent<2>[]):RigidRallyVisual{
  return {cars:run.vertical.map(v=>({height:v.z,pitch:v.pitch,roll:v.roll,wheels:v.wheels.map(w=>({...w})),landing:v.landing})),obstacles:new Map(poses.filter(p=>p.id.startsWith('obstacle_')).map(p=>[Number(p.id.slice(9)),p])),contacts};
}
function dispose(run:Run):void{if(run.disposed)return;run.disposed=true;run.world.dispose();runs.delete(run);for(const [k,v] of activeByInput)if(v===run)activeByInput.delete(k);}
function makeRun(track:Track,vehicle:number,assisted:boolean):Run{
  const prepared=cache.get(profileKey(track.config));if(!prepared||!prepared.factories[vehicle])throw new Error('RC physics not prepared');
  const world=prepared.factories[vehicle](),run:Run={world,track,vehicle,assisted,hash:prepared.hash,bytes:new Uint8Array(MAX_RIGID_TICKS*2),vertical:Array.from({length:track.config.opponents+1},()=>makeVertical(track.config)),frame:{cars:[],obstacles:new Map(),contacts:[]},state:null,disposed:false};
  run.frame=frameVisual(run,world.poses(),[]);runs.add(run);while(runs.size>8)dispose(runs.values().next().value!);return run;
}
function snapshot(run:Run,state:RaceState):RaceState{const tick=state.ticks,rigid:RigidRallyReplay={version:1,profile:RIGID_PROFILE,hash:run.hash,get inputs(){return bytesString(run.bytes,tick);}};
 const next={...state,rigid};run.state=next;stateRun.set(next,run);stateVisual.set(next,run.frame);return next;}
export function startRigidRace(track:Track,vehicle:number,assisted:boolean):RaceState{return snapshot(makeRun(track,vehicle,assisted),startRaceLegacy(track,vehicle,assisted));}
export function rigidRallyVisual(state:RaceState):RigidRallyVisual|undefined{return stateVisual.get(state);}
export function disposeRigidRace(state:RaceState|null):void{if(state){const run=stateRun.get(state);if(run)dispose(run);}}
const rampCache=new WeakMap<Track,readonly {r:NonNullable<RallyConfig['ramps']>[number];d:Vec2}[]>();
export function rampHeight(track:Track,p:Vec2):number{
  let ramps=rampCache.get(track);if(!ramps){ramps=(track.config.ramps??[]).map(r=>({r,d:track.points.map((a,i)=>{const d=track.gates[i].direction,b=track.points[(i+1)%track.points.length];return {d,dist:len(sub(r,add(a,scale(d,clamp(dot(sub(r,a),d),0,len(sub(b,a)))))))};}).sort((a,b)=>a.dist-b.dist)[0].d}));rampCache.set(track,ramps);}
  let height=0;for(const {r,d} of ramps){const q=sub(p,r),along=dot(q,d),across=dot(q,normal(d));if(Math.abs(along)>=r.radius||Math.abs(across)>=r.radius*.76)continue;
    const t=(along+r.radius)/(2*r.radius),shape=Math.sin(Math.PI*t)**2,edge=clamp((r.radius*.76-Math.abs(across))/(r.radius*.12),0,1),h=Math.min(1.45,r.impulse*.19);
    height=Math.max(height,h*shape*edge*edge*(3-2*edge));}return height;
}
/** Smooth signed local elevation. At the edge both height and slope are zero;
 * no artificial launch impulse, no new solver, no change to legacy ramp math. */
export function terrainHeight(track:Track,p:Vec2):number{
  let h=rampHeight(track,p);
  for(const patch of track.config.terrain_patches??[]){
    const r2=((p.x-patch.x)**2+(p.y-patch.y)**2)/patch.radius**2;
    if(r2<1)h+=patch.height*(1-r2)**2;
  }
  return h;
}
export function surfaceGrip(track:Track,p:Vec2):{name:string;mu:number;rolling:number}{
  if(trackDistance(track,p)>track.config.road_width/2)return {name:'shoulder',mu:.52,rolling:1.75};
  const k=surfaceAt(track,p);return k==='ice'?{name:'ice',mu:.22,rolling:.20}:k==='mud'?{name:'mud',mu:.58,rolling:1.50}:k==='boost'?{name:'boost',mu:1.1,rolling:.28}:{name:'road',mu:1.02,rolling:.38};
}
// Opt-in fixed coefficients are part of the hashed authored physical profile.
export function suspension(config:RallyConfig):{rest:number;travel:number;damping:number}{
  return config.suspension_profile==='trail-v1'?{rest:.18,travel:.44,damping:.59}:{rest:.09,travel:TRAVEL,damping:.68};
}
function tireActions(track:Track,pose:BodyPose<2>,v:Vehicle,input:DriverInput,z:Vertical):PhysicsAction<2>[]{
  const actions:PhysicsAction<2>[]=[],mass=v.mass,inertiaPitch=mass*CAR_BODY_LENGTH**2/12,inertiaRoll=mass*CAR_BODY_WIDTH**2/12;
  let normalSum=0,pitchTorque=0,rollTorque=0;
  const speed=len(pose.velocity),bodyLong=dot(pose.velocity,rotate({x:1,y:0},pose.rotation)),steering=clamp(input.steer,-1,1)*(.35+v.steering*.09)/(1+speed*.025);
  const tune=suspension(track.config),rest=mass*G/4,k=rest/tune.rest,damp=2*Math.sqrt(k*mass/4)*tune.damping,wheels:WheelVisual[]=[],wasGrounded=z.wheels.some(w=>w.grounded),beforeVz=z.vz;
  for(let i=0;i<4;i++){const anchor=axles[i],offset=rotate(anchor,pose.rotation),point=add(pose.position,offset),velocity=add(pose.velocity,scale(normal(offset),pose.angularVelocity));
    const h=terrainHeight(track,point),ahead=terrainHeight(track,add(point,scale(velocity,DT))),terrainV=(ahead-h)/DT,localZ=z.z+z.pitch*anchor.x+z.roll*anchor.y,localV=z.vz+z.pitchV*anchor.x+z.rollV*anchor.y;
    const compression=clamp(tune.rest+h-localZ,0,tune.travel),touch=localZ-h<tune.rest,load=touch?clamp(k*compression-damp*(localV-terrainV),0,mass*G*3):0;
    normalSum+=load;pitchTorque+=anchor.x*load;rollTorque+=anchor.y*load;
    const steer=i<2?steering:0,forward=rotate({x:1,y:0},pose.rotation+steer),side=normal(forward),long=dot(velocity,forward),lateral=dot(velocity,side);
    const grip=surfaceGrip(track,point),cap=load*grip.mu*(.80+v.grip*.025)*(input.drift?.55:1),lateralForce=clamp(-lateral*v.grip*mass*.45,-cap,cap);
    // Wheel angular velocity is an independent bounded degree of freedom.
    // Torque produces wheel slip, tire force reacts against that rotation, and
    // the same friction circle shares longitudinal and lateral capacity.
    const wheelInertia=mass*.008,omega=z.omega[i],reverse=input.brake>0&&bodyLong<=.4&&input.throttle===0;
    let torque=0;
    if(i>=2){
      const boost=grip.name==='boost'?1.25:1,goal=v.speed*(grip.name==='mud'?.65:grip.name==='shoulder'?.55:1)*boost;
      torque=25*mass/2*input.throttle*clamp((goal-bodyLong)/Math.max(1,goal*.32),0,1)*(v.acceleration/9)*TYRE_RADIUS;
      if(reverse)torque-=v.acceleration*mass*.75*input.brake*clamp((long+3.5)/1.2,0,1)*TYRE_RADIUS;
    }
    const braking=input.brake>0&&!reverse?Math.min(v.brake*mass/4*input.brake*TYRE_RADIUS,Math.abs(omega)*wheelInertia/DT):0;
    torque-=Math.sign(omega)*braking;
    const freeOmega=clamp(omega+torque*DT/wheelInertia,-80,80),stiffness=mass*11;
    // Implicit contact update keeps a small RC wheel inertia stable at 60 Hz
    // while still transmitting drive/brake torque and measurable tire slip.
    const coupledOmega=(freeOmega+DT/wheelInertia*stiffness*TYRE_RADIUS*long)/(1+DT/wheelInertia*stiffness*TYRE_RADIUS**2);
    const slip=(touch?coupledOmega:freeOmega)*TYRE_RADIUS-long;
    const ncap=Math.sqrt(Math.max(0,cap**2-lateralForce**2)),traction=touch?clamp(slip*stiffness,-ncap,ncap):0;
    z.omega[i]=clamp(freeOmega-traction*TYRE_RADIUS*DT/wheelInertia,-80,80);
    const lf=clamp(traction-long*grip.rolling*mass/4,-ncap,ncap);
    if(load>0)actions.push({kind:'force',body:pose.id,vector:add(scale(forward,lf),scale(side,lateralForce)),point});
    z.spins[i]=(z.spins[i]+z.omega[i]*DT)%TAU;
    wheels.push({anchor,steer,spin:z.spins[i],compression,grounded:load>0,slip:Math.abs(lateral),longitudinalSlip:Math.abs(slip),load,surface:grip.name,height:touch?h:localZ-tune.rest,strutLength:Math.max(.06,(track.config.suspension_profile==='trail-v1'?.44:.35)+tune.rest-compression)});
  }
  z.vz=clamp(z.vz+(normalSum/mass-G)*DT,-14,9);z.z=clamp(z.z+z.vz*DT,-.16,6.9);if(z.z<=-.16&&z.vz<0)z.vz=0;
  z.pitchV=clamp(z.pitchV+(pitchTorque/inertiaPitch-z.pitchV*3)*DT,-3,3);z.rollV=clamp(z.rollV+(rollTorque/inertiaRoll-z.rollV*3)*DT,-3,3);
  z.pitch=clamp(z.pitch+z.pitchV*DT,-.45,.45);z.roll=clamp(z.roll+z.rollV*DT,-.35,.35);z.landing=!wasGrounded&&wheels.some(w=>w.grounded)?Math.max(0,-beforeVz):0;z.wheels=wheels;
  return actions;
}
export function rallyHeightExclusions(track:Track,vertical:readonly {z:number;pitch:number;roll:number}[],tick:number):[string,string][]{
  const result:[string,string][]=[];
  vertical.forEach((z,i)=>{const bottom=z.z-Math.abs(z.pitch)*.85-Math.abs(z.roll)*.60;
    for(let j=0;j<i;j++){const other=vertical[j],otherBottom=other.z-Math.abs(other.pitch)*.85-Math.abs(other.roll)*.60;
      if(bottom>other.z+CAR_HEIGHT+Math.abs(other.pitch)*.85+Math.abs(other.roll)*.60||otherBottom>z.z+CAR_HEIGHT+Math.abs(z.pitch)*.85+Math.abs(z.roll)*.60)result.push([carId(i),carId(j)]);}
    (track.config.obstacles??[]).forEach((o,j)=>{if(!hazardActive(o,tick)||bottom>o.height)result.push([carId(i),obstacleId(j)]);});
  });return result;
}
/** Driver policy uses the same four tire forces as manual input. Recovery is a
 * timed reverse manoeuvre, not a velocity write or scripted teleport. */
function rigidAI(track:Track,c:Car,v:Vehicle,index:number,z:Vertical,lane:0|1|2|undefined,traffic:readonly Car[],tick:number):DriverInput{
  const cmd=aiInput(track,c,v,index,lane,traffic,tick),speed=Math.hypot(c.vx,c.vy);
  if(z.reverse>0){z.reverse--;const steer=z.reverse>110?0:(Math.abs(cmd.steer)>.1?-cmd.steer:index%2===0?-.8:.8)*(z.recoveryCount%2===0?-1:1);
    return {steer,throttle:0,brake:1,drift:false};}
  if(speed<.65&&tick>120&&cmd.throttle>0)z.stalled++;else z.stalled=0;
  if(speed>4)z.recoveryCount=0;
  if(z.stalled>45){z.reverse=170;z.stalled=0;z.recoveryCount++;return {steer:0,throttle:0,brake:1,drift:false};}
  const turn=Math.abs(cmd.steer),safe=v.speed*(1-.50*turn);
  if(speed>safe+1&&turn>.15)return {...cmd,throttle:0,brake:Math.max(cmd.brake,.65)};
  if(speed>safe&&turn>.15)return {...cmd,throttle:0};
  return cmd;
}
function stateKey(track:Track,state:RaceState):string{return profileKey(track.config)+':'+state.vehicle+':'+(state.assistLane!==undefined);}
function stepRun(run:Run,state:RaceState,input:DriverInput):RaceState{
  if(state.result!=='running')return state;const tick=state.ticks+1;if(tick>MAX_RIGID_TICKS)throw new Error('RC replay budget');
  const clean=state.assistLane!==undefined?{steer:0,throttle:0,brake:0,drift:false,assistLane:isRallyLane(input.assistLane)?input.assistLane:state.assistLane}:{steer:input.steer,throttle:input.throttle,brake:input.brake,drift:input.drift};
  const code=encodeInput(clean),quantized=decodeInput(code);run.bytes[(tick-1)*2]=code&255;run.bytes[(tick-1)*2+1]=code>>8;
  const lane=state.assistLane!==undefined?(isRallyLane(quantized.assistLane)?quantized.assistLane:state.assistLane):undefined;
  const before=run.world.poses(),actions:PhysicsAction<2>[]=[];
  state.cars.forEach((c,i)=>{const v=arcadeVehicle(state,raceVehicle(run.track.config,state,i),i,tick),pose=before.find(p=>p.id===carId(i))!;
    const command=c.finish?finishInput(run.track,c,i):i===0?(lane===undefined?quantized:rigidAI(run.track,c,v,i,run.vertical[i],lane,state.cars,tick)):rigidAI(run.track,c,v,i,run.vertical[i],undefined,state.cars,tick);actions.push(...tireActions(run.track,pose,v,command,run.vertical[i]));});
  const frame=run.world.step(actions,rallyHeightExclusions(run.track,run.vertical,tick)),cars=state.cars.map((c,i)=>{const p=frame.poses.find(p=>p.id===carId(i))!,z=run.vertical[i];
    const crash=frame.contacts.some(e=>e.phase==='contact'&&e.pair.includes(p.id)&&e.normalImpulse>.9&&!e.sensor&&!e.pair.some(id=>id.startsWith('obstacle_')&&run.track.config.obstacles?.[Number(id.slice(9))]?.soft));
    const hit=crash&&c.hit===0&&!c.finish&&!arcadeActive(state,i,'shield',tick);
    return raceProgress(run.track,c,{...c,x:p.position.x,y:p.position.y,angle:angle(p.rotation),vx:p.velocity.x,vy:p.velocity.y,z:Math.max(0,z.z),vz:z.vz,ramp:(run.track.config.ramps??[]).findIndex(r=>Math.hypot(p.position.x-r.x,p.position.y-r.y)<=r.radius),hit:hit?29:Math.max(0,c.hit-1),collisions:c.collisions+(hit?1:0)},tick);});
  const arcade=collectArcade(run.track,state,cars,tick),next:RaceState={ticks:tick,vehicle:state.vehicle,cars,...(lane!==undefined?{assistLane:lane}:{}),...(arcade?{arcade}:{}),result:cars[0].finish?'finished':tick>=run.track.config.time_limit*60?'timeout':'running'};
  run.frame=frameVisual(run,frame.poses,frame.contacts);return snapshot(run,next);
}
export function restoreRigidRace(track:Track,s:RaceState):RaceState|null{
  if(!s.rigid)return null;const prepared=cache.get(profileKey(track.config));if(!prepared||prepared.hash!==s.rigid.hash)return null;
  const key=stateKey(track,s),candidate=activeByInput.get(key),inputRaw=atob(s.rigid.inputs);let run:Run|undefined;
  try{if(candidate&&!candidate.disposed&&candidate.state&&candidate.state.ticks<=s.ticks){let prefix=true;for(let i=0;i<candidate.state.ticks*2;i++)if(candidate.bytes[i]!==inputRaw.charCodeAt(i)){prefix=false;break;}if(prefix)run=candidate;}
    if(!run){run=makeRun(track,s.vehicle,s.assistLane!==undefined);snapshot(run,startRaceLegacy(track,s.vehicle,s.assistLane!==undefined));}
    let actual=run.state!;for(let t=actual.ticks;t<s.ticks;t++){if(actual.result!=='running')return null;actual=stepRun(run,actual,decodeInput(inputRaw.charCodeAt(t*2)|(inputRaw.charCodeAt(t*2+1)<<8)));}
    if(canonical(actual)!==canonical(s))return null;activeByInput.set(key,run);return actual;
  }catch{return null;}
}
/** Initial mount can restore a long checkpoint in bounded chunks without
 * freezing rendering; the journal path remains synchronous after this cache. */
export async function restoreRigidRaceAsync(track:Track,s:RaceState,signal?:AbortSignal):Promise<RaceState|null>{
  if(signal?.aborted||!s.rigid)return null;
  const prepared=cache.get(profileKey(track.config));if(!prepared||prepared.hash!==s.rigid.hash)return null;
  const key=stateKey(track,s),candidate=activeByInput.get(key),inputRaw=atob(s.rigid.inputs);
  if(candidate&&!candidate.disposed&&candidate.state?.ticks===s.ticks&&canonical(candidate.state)===canonical(s))return candidate.state;
  let run:Run|undefined;
  try{
    run=makeRun(track,s.vehicle,s.assistLane!==undefined);
    let actual=snapshot(run,startRaceLegacy(track,s.vehicle,s.assistLane!==undefined));
    for(let t=0;t<s.ticks;t++){
      if(signal?.aborted||run.disposed||actual.result!=='running'){dispose(run);return null;}
      actual=stepRun(run,actual,decodeInput(inputRaw.charCodeAt(t*2)|(inputRaw.charCodeAt(t*2+1)<<8)));
      if((t+1)%240===0)await new Promise<void>(resolve=>setTimeout(resolve,0));
    }
    if(signal?.aborted||canonical(actual)!==canonical(s)){dispose(run);return null;}
    activeByInput.set(key,run);return actual;
  }catch{if(run)dispose(run);return null;}
}
export function stepRigidRace(track:Track,state:RaceState,input:DriverInput):RaceState{
  if(state.result!=='running')return state;let run=stateRun.get(state);
  if(!run||run.disposed||run.state!==state){const restored=restoreRigidRace(track,state);if(!restored)throw new Error('RC invalid replay');run=stateRun.get(restored)!;state=restored;}
  return stepRun(run,state,input);
}
export function rigidWheelDimensions(){return {radius:TYRE_RADIUS,width:TYRE_WIDTH};}
registerPhysicsProfilePreloader(RIGID_PROFILE,async config=>{if(!isRallyConfig(config))throw new Error('Ungültiges RC-Physikprofil');await prepareRallyPhysics(config);});
