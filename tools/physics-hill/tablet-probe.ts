import assert from 'node:assert/strict';
import * as solver from '../../frontend/node_modules/@dimforge/rapier2d-deterministic-compat/dist/rapier.mjs';
import {createRapier2dBackend} from '../../frontend/src/app/services/physics/rapier-backend';
import {hillRigidSpec,prepareHillPhysics,restoreHillRigidSession,restoreHillRigidSessionAsync,replayHillRigidAsync} from '../../frontend/src/app/features/events/hill-climb/hill-rigid';
import {appendHillTick,encodeHillSession,isHillConfig,replayHill,type HillAction,type HillConfig} from '../../frontend/src/app/features/events/hill-climb/hill.rules';
import {HillPresentation,hillBackingRatio,hillFrameDebt,hillTickAllowed} from '../../frontend/src/app/features/events/hill-climb/hill-presentation';
import {driveSound,isVehicleSoundProfile,SILENT_DRIVING} from '../../frontend/src/app/services/vehicle-audio.rules';
const track=(values:number[][])=>values.map(([x,y])=>({x,y}));
const rough=[[0,0],[8,0],[10,.22],[12,.42],[14,.12],[16,0],[19,0],[21,-.19],[23,-.27],[25,-.08],[27,0],[29,0],[31,.25],[33,.46],[35,.12],[37,0]];
const sam:HillConfig={question:'Traktor',garage_id:'heimat_sam_traktor',goal:220,max_ticks:10800,vehicle_kind:'wheeled',stability:'forgiving',brake_control:true,allow_upgrades:false,initial_upgrades:{engine:1,tires:1,nitro:1},coins:[12,23,36,47,63,82,103,127,148,169,195,211].map(x=>({x,y:1.2,value:5})),
 track:track([...rough,[40,0],[46,1.3],[54,3.8],[60,2.8],[66,1.2],[68,1],[92,6],[100,6],[106,4],[127,2],[148,6],[172,2],[205,8],[220,5]].map(([x,y])=>[x,x>40?y*.30:y])),
 physics_profile:'hill-rigid-v1',rigid_vehicle_art:{body_asset_id:'tractor-body.png',rear_tire_asset_id:'tractor-rear.png',front_tire_asset_id:'tractor-front.png',suspension_asset_id:'tractor-suspension.png',body_width:3.15,body_pivot:{x:.536,y:.65}},
 rigid_tuning:{mass:16,traction:1.3,motor_torque:500,suspension_travel:1.15,spring:260,damping:16,idle_brake:120,max_speed:8},rigid_trailer:{body_asset_id:'trailer-body.png',tire_asset_id:'trailer-wheel.png',suspension_asset_id:'tractor-suspension.png',body_width:2.4,body_pivot:{x:.355,y:.71},mass:4,spring:190,damping:12},rigid_rider:{sprite:'sam-rider.png',anchor:{x:-.75,y:.24},pivot:{x:.32,y:.68},width:1.45}};
const pony:HillConfig={question:'Einhorn-Spielpferd',garage_id:'heimat_peyton_einhorn',goal:172,max_ticks:10800,vehicle_kind:'wheeled',stability:'forgiving',brake_control:true,allow_upgrades:false,initial_upgrades:{engine:1,tires:1,nitro:1},coins:[12,23,36,47,63,82,103,127,148,169].map(x=>({x,y:1.2,value:5})),
 track:track([...rough,[39,0],[46,.6],[53,1.5],[58,1.1],[64,.5],[68,.4],[92,2.5],[100,2.5],[106,1.8],[127,.5],[148,2],[172,.4]]),
 physics_profile:'hill-rigid-v1',rigid_vehicle_art:{body_asset_id:'toy-body.png',rear_tire_asset_id:'toy-roller.png',front_tire_asset_id:'toy-roller.png',suspension_asset_id:'toy-fork.png',body_width:3.2,body_pivot:{x:.41685,y:.8692}},
 rigid_tuning:{mass:9,spring:180,damping:18,motor_torque:280,idle_brake:120,max_speed:7,wheel_halfbase:.802,wheel_radius:.22,wheel_attach_y:-.42,traction:1.3,suspension_travel:.66},sound_profile:{mode:'rolling',landing_asset_id:'plastic.wav'}};
const backend=createRapier2dBackend(async()=>solver);
const held={gas:true,brake:false,nitro:false},braking={gas:false,brake:true,nitro:false},idle={gas:false,brake:false,nitro:false};
const controls=[()=>held,(i:number)=>({gas:i%240<130,brake:i%240>=130&&i%240<150,nitro:false}),(i:number)=>({gas:i%150<75,brake:i%150>=75&&i%150<90,nitro:false})];
for(const c of [sam,pony]){
 assert(isHillConfig(c));await prepareHillPhysics(c,backend);
 for(const [k,control] of controls.entries()){
  const s=restoreHillRigidSession(c,undefined,'[]')!.session,actions:HillAction[]=[{type:'start'}];assert(s.apply(actions[0]));let crest=0,min=2,max=0;
  while(s.state.phase==='driving'){
   const input=control(s.state.ticks);assert(appendHillTick(actions,input));s.step(input);
   if(s.state.x>=14&&!crest)crest=s.state.ticks;const r=s.state.rigid!;min=Math.min(min,r.front.suspensionLength,r.rear.suspensionLength);max=Math.max(max,r.front.suspensionLength,r.rear.suspensionLength);
  }
  console.log(c.garage_id,k,{phase:s.state.phase,x:s.state.x,ticks:s.state.ticks,crest,coins:s.state.earned,min,max});
  assert.equal(s.state.phase,'won');assert.equal(s.state.earned,c.coins!.length*5);assert.equal(new Set(s.state.claimed).size,c.coins!.length);assert(crest>0&&crest<(c.rigid_trailer?600:450)&&max-min>.20);
  const raw=encodeHillSession(c,actions);assert.deepEqual(replayHill(c,undefined,raw)?.state,s.state);
  if(k===2){
   const asyncReplay=await restoreHillRigidSessionAsync(c,undefined,raw);assert(asyncReplay);assert.deepEqual(asyncReplay.session.state,s.state);asyncReplay.session.dispose();
   const asyncVerified=await replayHillRigidAsync(c,undefined,raw);assert.deepEqual(asyncVerified?.state,s.state);
   const abort=new AbortController();const interrupted=restoreHillRigidSessionAsync(c,undefined,raw,abort.signal);setTimeout(()=>abort.abort(),0);assert.equal(await interrupted,null);
  }s.dispose();
 }
 for(const target of [10,46]){
  const s=restoreHillRigidSession(c,undefined,'[]')!.session;assert(s.apply({type:'start'}));
  for(let i=0;i<3600&&s.state.x<target&&s.state.phase==='driving';i++)s.step(s.state.vx<2?held:idle);
  assert(s.state.x>=target&&s.state.phase==='driving');
  const speed=s.state.vx;for(let i=0;i<240;i++)s.step(braking);
  const stopped=s.state.x;console.log('braking',c.garage_id,target,{speed,after:s.state.vx,stopped});
  assert(Math.abs(s.state.vx)<Math.max(.5,Math.abs(speed)*.25));for(let i=0;i<60;i++)s.step(idle);
  assert(Math.abs(s.state.x-stopped)<.75);let n=0;while(s.state.x<stopped+3&&s.state.phase==='driving'&&n++<900)s.step(held);
  console.log('stop/resume',c.garage_id,target,{stopped,x:s.state.x,n});assert(s.state.x>=stopped+3&&s.state.phase==='driving');
  const claimed=[...s.state.claimed],wallet=s.garage.coins;assert(s.apply({type:'retry'}));assert.deepEqual(s.state.claimed,claimed);assert.equal(s.garage.coins,wallet);s.dispose();
 }
}
const spec=hillRigidSpec(pony,1);assert.equal(spec.bodies.length,6);assert.equal(spec.joints.length,6);
for(const [id,x] of [['rear_wheel',1.5-.802],['front_wheel',1.5+.802]] as const){const w=spec.bodies.find(p=>p.id===id)!;assert.equal(w.position.x,x);assert(w.shape.kind==='circle'&&w.shape.radius===.22);}
assert(!isHillConfig({...pony,rigid_tuning:{wheel_radius:.12}}));assert(!isHillConfig({...pony,rigid_tuning:{idle_brake:300}}));assert(!isHillConfig({...pony,rigid_tuning:{wheel_halfbase:2}}));
assert(isVehicleSoundProfile({mode:'rolling',landing_asset_id:'plastic.wav'}));assert(!isVehicleSoundProfile({mode:'rolling',step_asset_id:'hoof.wav'}));assert(!isVehicleSoundProfile({mode:'engine'}));
const rolling=driveSound('rolling',SILENT_DRIVING,{active:true,speed:5,maxSpeed:7,throttle:1,brake:0,grounded:true,contactDriven:true},.05);assert(!rolling.step&&rolling.state.gain>0);
assert.equal(hillFrameDebt(100,900),250);assert(hillTickAllowed(0,100,true));assert(!hillTickAllowed(1,10,true));assert(!hillTickAllowed(5,0,false));
assert.equal(hillBackingRatio(1024,600,2,true),1);assert(hillBackingRatio(2048,1200,2,true)<.6);
const presentation=new HillPresentation(true);let paints=0;for(let i=0;i<60;i++){const t=i*1000/60;if(presentation.shouldPaint(t,true,true,false)){presentation.painted(t);paints++;}}assert(paints>=29&&paints<=31);assert(!presentation.shouldPaint(1100,false,false,false));assert(presentation.shouldPaint(1100,false,false,true));
const adaptive=new HillPresentation();for(let i=0;i<12;i++)adaptive.observe(32,12,true);assert(adaptive.economy);
console.log('PASS low-end presentation, actual 60Hz input replay, cancellable restoration, child input and small-wheel physical tracks/coin goals. No physical device claim.');
