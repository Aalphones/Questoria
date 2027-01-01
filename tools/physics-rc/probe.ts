import assert from 'node:assert/strict';
import {rallySuspensionDrawSize} from '../../frontend/src/app/features/events/micro-rally/rally-art';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRapier2dBackend} from '../../frontend/src/app/services/physics/rapier-backend';
import * as solver from '../../frontend/node_modules/@dimforge/rapier2d-deterministic-compat/dist/rapier.mjs';
import {isRallyConfig,makeTrack,startRace,stepRace,restoreRace,restoreRaceAsync,readRallySave,type RallyConfig} from '../../frontend/src/app/features/events/micro-rally/rally.rules';
import {prepareRallyPhysics,rigidRallyVisual,rallyPhysicsSpec,rampHeight,disposeRigidRace,RIGID_PROFILE,rallyHeightExclusions,surfaceGrip} from '../../frontend/src/app/features/events/micro-rally/rally-physics';
import {rallyStart,rallyAdvance,rallyTime,resultFor,type RallySingleGame} from '../../frontend/src/app/features/single-game/single-game.types';
import {validatePhysicsSpec} from '../../frontend/src/app/services/physics/physics-validation';
for(const compression of [0,.22]){
  const scale=50,bounds={w:42,h:256},size=rallySuspensionDrawSize(compression,scale,bounds);
  assert.equal(size.height,(.35+compression)*scale);
  assert(Math.abs(size.width/size.height-bounds.w/bounds.h)<1e-10);
  assert(size.width<=.40*scale);
}
assert.equal(rallySuspensionDrawSize(.22,50,{w:1000,h:100}).width,20);
const configs=JSON.parse(readFileSync(new URL('./actual-course-fixtures.json',import.meta.url),'utf8')) as RallyConfig[];
const backend=createRapier2dBackend(async()=>solver);
const input={steer:0,throttle:0,brake:0,drift:false,assistLane:1 as const};
for(const c of configs){
  assert(isRallyConfig(c),c.title+' legacy config');
  const legacy=makeTrack(c),ls=startRace(legacy,0,true);assert(!ls.rigid);assert(restoreRace(legacy,JSON.stringify(ls)));
  const opt={...c,physics_profile:RIGID_PROFILE};assert(isRallyConfig(opt),c.title+' opted config');
  const track=makeTrack(opt);validatePhysicsSpec(rallyPhysicsSpec(track,0));
}
for(const id of configs.map(c=>c.id)){
  const config={...configs.find(c=>c.id===id)!,physics_profile:RIGID_PROFILE};
  await prepareRallyPhysics(config,backend);const track=makeTrack(config);
  let state=startRace(track,0,true);let maxSpeed=0,maxZ=0,air=0,land=0,contact=0;const surfaces=new Set<string>();
  for(let i=0;i<config.time_limit*60&&state.result==='running';i++){
    state=stepRace(track,state,input);const visual=rigidRallyVisual(state)!;
    maxSpeed=Math.max(maxSpeed,Math.hypot(state.cars[0].vx,state.cars[0].vy));maxZ=Math.max(maxZ,state.cars[0].z);
    if(!visual.cars[0].wheels.some(w=>w.grounded))air++;
    if(visual.cars[0].landing>1)land++;
    contact+=visual.contacts.filter(e=>e.phase==='contact').length;
    for(const w of visual.cars[0].wheels)surfaces.add(w.surface);
    if(i===479&&['rc_1','rc_7','rc_10','rc_3'].includes(id)){const raw=JSON.stringify(state);assert(readRallySave(raw));if(id==='rc_7'&&process.env['RC_PHP_FIXTURE'])writeFileSync(process.env['RC_PHP_FIXTURE'],raw);disposeRigidRace(state);const restored=restoreRace(track,raw);assert(restored);assert.equal(JSON.stringify(restored),raw);state=restored;
      const forged=JSON.parse(raw);forged.cars[0].x+=.001;assert.equal(restoreRace(track,JSON.stringify(forged)),null);}
  }
  console.log(config.title,state.result,state.ticks,state.cars.map(c=>({crossed:c.crossed,finish:c.finish,collisions:c.collisions})),{maxSpeed,maxZ,air,land,contact,surfaces:[...surfaces]});
  assert(readRallySave(JSON.stringify(state)),config.title+' final snapshot');
  assert.equal(state.result,'finished',config.title+' valid assisted route');
  if(id==='rc_7'){assert(maxZ>.5&&air>10&&land>0,'actual ramp suspension and landing');}
  if(id==='rc_10'){assert(surfaces.has('mud'),'wheel surfaces from authored mud zones');}
  if(id==='rc_3'){assert(state.cars.slice(1).some(c=>c.finish>0),'competitive bots use same forces');}
  disposeRigidRace(state);
}
const rampTrack=makeTrack(configs.find(c=>c.id==='rc_7')!);
for(const r of rampTrack.config.ramps??[]){assert(rampHeight(rampTrack,r)>0);assert(rampHeight(rampTrack,{x:r.x-2*r.radius,y:r.y})===0);}

// Technical contact fixture: retain actual Matschgarten cone/rails and chassis mass,
// place a chassis on a deterministic short collision test trajectory (no game state).
const mud=makeTrack({...configs.find(c=>c.id==='rc_10')!,physics_profile:RIGID_PROFILE});
const cone=mud.config.obstacles![0],spec=rallyPhysicsSpec(mud,0);
const isolated={...spec,bodies:spec.bodies.filter(b=>!b.id.startsWith('car_')||b.id==='car_0').map(b=>b.id==='car_0'?{...b,position:{x:cone.x-4,y:cone.y+.55},rotation:0,velocity:{x:16,y:0}}:b)};
const contactWorld=await backend.create(isolated,'profile',{pairFiltering:true});
let maxAngVel=0,maxImpulse=0,coneMove=0;
for(let i=0;i<30;i++){
 const frame=contactWorld.step();
 const chassis=frame.poses.find(p=>p.id==='car_0')!,prop=frame.poses.find(p=>p.id==='obstacle_0')!;
 maxAngVel=Math.max(maxAngVel,Math.abs(chassis.angularVelocity));
 coneMove=Math.max(coneMove,Math.hypot(prop.position.x-cone.x,prop.position.y-cone.y));
 maxImpulse=Math.max(maxImpulse,...frame.contacts.filter(e=>e.pair.includes('car_0')&&e.pair.includes('obstacle_0')).map(e=>e.normalImpulse),0);
}
assert(coneMove>.1&&maxAngVel>.03&&maxImpulse>0,'actual cone receives off-center collision impulse');
contactWorld.dispose();
const clearWorld=await backend.create(isolated,'profile',{pairFiltering:true});
const clear=rallyHeightExclusions(mud,[{z:1.6,pitch:0,roll:0}],0);
assert(clear.some(pair=>pair.includes('car_0')&&pair.includes('obstacle_0')));
let coneContact=false;
for(let i=0;i<30;i++){const f=clearWorld.step([],clear);coneContact||=f.contacts.some(e=>e.pair.includes('car_0')&&e.pair.includes('obstacle_0')&&e.phase==='contact');}
assert(!coneContact,'z clearance excludes actual cone contact');clearWorld.dispose();
const otherClear=rallyHeightExclusions(mud,[{z:1.6,pitch:0,roll:0},{z:0,pitch:0,roll:0}],0);
assert(otherClear.some(pair=>pair.includes('car_0')&&pair.includes('car_1')));
const ground=rallyHeightExclusions(mud,[{z:0,pitch:0,roll:0},{z:0,pitch:0,roll:0}],0);
assert(!ground.some(pair=>pair.includes('car_0')&&pair.includes('car_1')));
const zone=mud.config.surface_zones![0];assert.equal(surfaceGrip(mud,zone).name,'mud');
assert(surfaceGrip(mud,zone).mu<surfaceGrip(mud,mud.gates[0].center).mu);
console.log('actual cone off-center/height/material', {coneMove,maxAngVel,maxImpulse});

// Manual controls and direct-game synchronous replay share the very same adapter.
// A disposed runtime must reconstruct all wheel states from the packed controls.
const manualConfig={...configs.find(c=>c.id==='rc_1')!,physics_profile:RIGID_PROFILE};
await prepareRallyPhysics(manualConfig,backend);
const manualTrack=makeTrack(manualConfig),forward={steer:0,throttle:1,brake:0,drift:false},reverse={steer:0,throttle:0,brake:1,drift:false};
let manual=startRace(manualTrack,0);
for(let i=0;i<60;i++)manual=stepRace(manualTrack,manual,forward);
assert(Math.hypot(manual.cars[0].vx,manual.cars[0].vy)>1);
assert(rigidRallyVisual(manual)!.cars[0].wheels.every(w=>w.load>0&&Number.isFinite(w.longitudinalSlip)));
const pause=JSON.stringify(manual),beforeTurn=manual.cars[0].angle;disposeRigidRace(manual);
manual=restoreRace(manualTrack,pause)!;assert(manual);
for(let i=0;i<30;i++)manual=stepRace(manualTrack,manual,{...forward,steer:.6});
assert(Math.abs(manual.cars[0].angle-beforeTurn)>.05);
for(let i=0;i<150;i++)manual=stepRace(manualTrack,manual,reverse);
assert(manual.cars[0].vx*Math.cos(manual.cars[0].angle)+manual.cars[0].vy*Math.sin(manual.cars[0].angle)<-.15,'actual reverse follows chassis heading');
const pausedAgain=JSON.stringify(manual),savedVisual=rigidRallyVisual(manual)!.cars[0];disposeRigidRace(manual);
const rebuilt=(await restoreRaceAsync(manualTrack,pausedAgain))!;assert.equal(JSON.stringify(rebuilt),pausedAgain);
assert.deepEqual(rigidRallyVisual(rebuilt)!.cars[0],savedVisual);disposeRigidRace(rebuilt);
const other={...manualConfig,id:'other_release_fixture'};await prepareRallyPhysics(other,backend);
assert.equal(restoreRace(makeTrack(other),pausedAgain),null,'different physical identity rejects replay');
const direct:RallySingleGame={kind:'micro_rally',config:{...configs.find(c=>c.id==='rc_2')!,physics_profile:RIGID_PROFILE},rewards:{win:[],loss:[]}};
await prepareRallyPhysics(direct.config,backend);
let replay=rallyStart(direct,0,true)!;assert(replay);
let local=startRace(makeTrack(direct.config),0,true);
for(let i=0;i<120;i++)local=stepRace(makeTrack(direct.config),local,input);
const continued=rallyAdvance(direct,replay,[{input,count:120}]);assert(continued);assert.equal(continued,JSON.stringify(local));
assert.equal(resultFor(direct,1,continued),null);assert.equal(rallyTime(direct,continued,true),undefined);
const forgedDirect=JSON.parse(continued);forgedDirect.cars[0].crossed++;
assert.equal(rallyAdvance(direct,JSON.stringify(forgedDirect),[{input,count:1}]),null);
console.log('manual touch/keyboard control values, wheel-state reconstruction, direct authoritative batches, profile pin PASS');

// Real authored chassis/masses, isolated rear and side impact conditions.
// The high-speed rear condition traverses the 2.42 m footprint in a few ticks;
// CCD must register the contact, transfer momentum, and prevent passing through.
const pairSpec=rallyPhysicsSpec(makeTrack({...configs.find(c=>c.id==='rc_3')!,physics_profile:RIGID_PROFILE}),0);
const bodies=pairSpec.bodies.filter(b=>b.id==='car_0'||b.id==='car_1');
for(const kind of ['rear','side'] as const){
 const collisionSpec={...pairSpec,bodies:bodies.map((b,i)=>({...b,
   position:i===0?{x:46,y:50}:{x:50,y:kind==='side'?50.85:50},
   rotation:i===1&&kind==='side'?Math.PI/2:0,
   velocity:i===0?{x:30,y:0}:{x:kind==='rear'?4:0,y:0}}))};
 assert(collisionSpec.bodies.every(b=>b.ccd===true));
 const world=await backend.create(collisionSpec,'profile',{pairFiltering:true});
 let impulse=0,transferred=0,angular=0;let overlap=false;
 for(let i=0;i<24;i++){
   const f=world.step(),a=f.poses.find(p=>p.id==='car_0')!,b=f.poses.find(p=>p.id==='car_1')!;
   impulse=Math.max(impulse,...f.contacts.filter(e=>e.pair.includes('car_0')&&e.pair.includes('car_1')).map(e=>e.normalImpulse),0);
   transferred=Math.max(transferred,b.velocity.x);
   angular=Math.max(angular,Math.abs(a.angularVelocity),Math.abs(b.angularVelocity));
   if(kind==='rear'&&a.position.x>=b.position.x)overlap=true;
 }
 assert(impulse>0&&transferred>4,kind+' actual momentum transfer/CCD');
 if(kind==='rear')assert(!overlap,'high-speed rear collision must not tunnel');
 if(kind==='side')assert(angular>.05,'side contact rotates an authored rigid chassis');
 world.dispose();console.log(kind+' chassis contact',{impulse,transferred,angular});
}
