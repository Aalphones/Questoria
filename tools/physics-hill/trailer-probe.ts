import assert from 'node:assert/strict';
import * as solver from '../../frontend/node_modules/@dimforge/rapier2d-deterministic-compat/dist/rapier.mjs';
import {createRapier2dBackend} from '../../frontend/src/app/services/physics/rapier-backend';
import {hillRigidGround,prepareHillPhysics,restoreHillRigidSession,hillRigidSpec} from '../../frontend/src/app/features/events/hill-climb/hill-rigid';
import {appendHillTick,encodeHillSession,isHillConfig,replayHill,type HillAction,type HillConfig} from '../../frontend/src/app/features/events/hill-climb/hill.rules';
const c:HillConfig={
 question:'Sams Bergfahrt',garage_id:'heimat_sam_traktor',
 track:[[0,0],[8,0],[10,.22],[12,.42],[14,.12],[16,0],[19,0],[21,-.19],[23,-.27],[25,-.08],[27,0],[29,0],[31,.25],[33,.46],[35,.12],[37,0],[40,0],[46,1.3],[54,3.8],[60,2.8],[66,1.2],[68,1],[92,6],[100,6],[106,4],[127,2],[148,6],[172,2],[205,8],[220,5]].map(([x,y])=>({x,y})),
 goal:220,max_ticks:3600,vehicle_kind:'wheeled',stability:'forgiving',brake_control:true,allow_upgrades:false,initial_upgrades:{engine:1,tires:1,nitro:1},
 coins:[12,23,36,47,63,82,103,127,148,169,195,211].map(x=>({x,y:1.2,value:5})),
 physics_profile:'hill-rigid-v1',rigid_vehicle_art:{body_asset_id:'tractor-body.png',rear_tire_asset_id:'tractor-rear.png',front_tire_asset_id:'tractor-front.png',suspension_asset_id:'tractor-suspension.png',body_width:3.35,body_pivot:{x:.5,y:.52}},
 rigid_tuning:{mass:16,traction:1.3,motor_torque:500,suspension_travel:1.15,spring:260,damping:16},rigid_trailer:{body_asset_id:'trailer-body.png',tire_asset_id:'trailer-wheel.png',suspension_asset_id:'tractor-suspension.png',body_width:3,body_pivot:{x:.5,y:.5},mass:4,spring:190,damping:12},
 rigid_rider:{sprite:'sam-rider.png',anchor:{x:-.67,y:.95},pivot:{x:.5,y:.8},width:.72}
};
assert(isHillConfig(c));
assert(!isHillConfig({...c,physics_profile:undefined,rigid_vehicle_art:undefined}));
const backend=createRapier2dBackend(async()=>solver);
await prepareHillPhysics(c,backend);
const world=restoreHillRigidSession(c,undefined,'[]')!.session;
assert(world.apply({type:'start'}));
const actions:HillAction[]=[{type:'start'}];
let maxAngle=0,maxError=0,trailerGround=0,distinctContact=0,air=0,minSpring=1,maxSpring=0,landing=0, maxSpeed=0,rearMin=1.5,rearMax=0,frontMin=1.5,frontMax=0;
while(world.state.phase==='driving'){
 const s=world.state,grade=hillRigidGround(c,s.x+2)-hillRigidGround(c,s.x-2);
 const input={gas:Math.abs(s.vx)<(grade>.2?12:10),brake:grade<-.7&&Math.abs(s.vx)>12,nitro:false};
 assert(appendHillTick(actions,input));world.step(input);
 const p=world.state,r=p.rigid!,t=r.trailer!;
 rearMin=Math.min(rearMin,r.rear.suspensionLength);rearMax=Math.max(rearMax,r.rear.suspensionLength);frontMin=Math.min(frontMin,r.front.suspensionLength);frontMax=Math.max(frontMax,r.front.suspensionLength);maxSpeed=Math.max(maxSpeed,Math.abs(p.vx));maxAngle=Math.max(maxAngle,Math.abs(Math.atan2(Math.sin(t.angle-p.angle),Math.cos(t.angle-p.angle))));
 maxError=Math.max(maxError,Math.hypot(t.hitchA.x-t.hitchB.x,t.hitchA.y-t.hitchB.y));
 trailerGround+=Number(t.wheel.grounded);distinctContact+=Number(t.wheel.grounded!==r.rear.grounded);air+=Number(!t.wheel.grounded);
 landing=Math.max(landing,t.wheel.landingImpulse);minSpring=Math.min(minSpring,t.wheel.suspensionLength);maxSpring=Math.max(maxSpring,t.wheel.suspensionLength);
}
const result={phase:world.state.phase,x:world.state.x,ticks:world.state.ticks,earned:world.state.earned,maxAngle,maxError,trailerGround,distinctContact,air,landing,minSpring,maxSpring,rearMin,rearMax,frontMin,frontMax,maxSpeed};
console.log(result);assert.equal(world.state.phase,'won');assert(trailerGround>0&&distinctContact>0&&air>0&&landing>0);assert(maxAngle>.08&&maxError<.15&&maxSpring-minSpring>.06);
assert.deepEqual(replayHill(c,undefined,encodeHillSession(c,actions))?.state,world.state);
const replay=encodeHillSession(c,actions);assert.equal(world.state.earned,60);assert.equal(world.garage.coins,60);assert.equal(new Set(world.state.claimed).size,12);
world.dispose();
const partial=restoreHillRigidSession(c,undefined,'[]')!.session,partialActions:HillAction[]=[{type:'start'}];assert(partial.apply(partialActions[0]));
for(let i=0;i<400;i++){const a={gas:true,brake:false,nitro:false};partial.step(a);assert(appendHillTick(partialActions,a));}
const before=partial.state.vx,saved=restoreHillRigidSession(c,undefined,encodeHillSession(c,partialActions))!.session;assert.deepEqual(saved.state,partial.state);
for(let i=0;i<90;i++){const a={gas:false,brake:true,nitro:false};partial.step(a);saved.step(a);assert(appendHillTick(partialActions,a));}
assert.deepEqual(saved.state,partial.state);assert(Math.abs(saved.state.vx)<Math.abs(before)*.65);
const claimed=[...saved.state.claimed],wallet=saved.garage.coins;assert(saved.apply({type:'retry'}));assert.deepEqual(saved.state.claimed,claimed);assert.equal(saved.garage.coins,wallet);assert(saved.state.rigid?.trailer);
partial.dispose();saved.dispose();
assert.equal(replayHill({...c,physics_profile:undefined,rigid_vehicle_art:undefined,rigid_trailer:undefined,rigid_rider:undefined},undefined,replay),null);
const spec=hillRigidSpec(c,1);assert(spec.bodies.some(b=>b.id==='trailer_body'&&b.kind==='dynamic'));assert(spec.joints.some(j=>j.id==='trailer_hitch'&&j.kind==='hinge'));
console.log('PASS real articulated trailer, exact route and replay');
const classic:HillConfig={...c,rigid_tuning:{mass:16,traction:1.3,motor_torque:500,spring:440,damping:27},rigid_trailer:{...c.rigid_trailer!,spring:300,damping:24}};
await prepareHillPhysics(classic,backend);
const travelMeasure=(config:HillConfig)=>{
 const session=restoreHillRigidSession(config,undefined,'[]')!.session;assert(session.apply({type:'start'}));
 const mins=[2,2,2],maxs=[0,0,0];let settled=0,rough=0;
 for(let i=0;i<720&&session.state.phase==='driving';i++){
  const control={gas:i<300||i>=410,brake:i>=300&&i<410,nitro:false};
  session.step(control);const s=session.state,r=s.rigid!,w=[r.rear,r.front,r.trailer!.wheel];
  if(s.x>=8&&s.x<=37)rough++;
  if(i>=380&&i<410)settled=Math.max(settled,Math.abs(s.omega));
  w.forEach((v,j)=>{mins[j]=Math.min(mins[j],v.suspensionLength);maxs[j]=Math.max(maxs[j],v.suspensionLength);});
 }
 const ranges=mins.map((v,i)=>maxs[i]-v),x=session.state.x;session.dispose();return {mins,maxs,ranges,rough,settled,x};
};
const baseline=travelMeasure(classic),long=travelMeasure(c);console.log({baseline,long});assert(long.ranges[0]>baseline.ranges[0]*1.3&&long.ranges[1]>baseline.ranges[1]*1.3&&long.ranges[0]>.4&&long.ranges[1]>.4);
