import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rallyWheelPlane,rallyStrutDrawSize} from '../../frontend/src/app/features/events/micro-rally/rally-art';
import {createRapier2dBackend} from '../../frontend/src/app/services/physics/rapier-backend';
import * as solver from '../../frontend/node_modules/@dimforge/rapier2d-deterministic-compat/dist/rapier.mjs';
import {isRallyConfig,makeTrack,startRace,stepRace,restoreRace,type RallyConfig} from '../../frontend/src/app/features/events/micro-rally/rally.rules';
import {prepareRallyPhysics,rigidRallyVisual,terrainHeight,rampHeight,disposeRigidRace,RIGID_PROFILE} from '../../frontend/src/app/features/events/micro-rally/rally-physics';
import configs from '../physics-rc/actual-course-fixtures.json';
import patches from './rc-patches.json';
import privatePilot from './rc-pilot-release.json';
const backend=createRapier2dBackend(async()=>solver);
// The historic exact released-v1 replay must still reconstruct byte-for-byte
// when optional suspension/terrain fields are absent.
const historic={...configs.find(c=>c.id==='rc_7')!,physics_profile:RIGID_PROFILE} as RallyConfig;
await prepareRallyPhysics(historic,backend);
const historicRaw=readFileSync(new URL('../physics-rc/replay-fixture.json',import.meta.url),'utf8').trim();
const restoredHistoric=restoreRace(makeTrack(historic),historicRaw);
assert(restoredHistoric,'historic unmodified physics replay accepted');assert.deepEqual(JSON.parse(JSON.stringify(restoredHistoric)),JSON.parse(historicRaw));
disposeRigidRace(restoredHistoric);
const input={steer:0,throttle:0,brake:0,drift:false,assistLane:1 as const};
for(const [base,terrain_patches] of [
 ...Object.entries(patches).map(([id,patch])=>[configs.find(c=>c.id===id)!,patch] as const),
 [privatePilot.configs[0],[]] as const, [privatePilot.configs[1],patches.rc_7] as const,[privatePilot.configs[2],patches.rc_10] as const]){
 const old={...base,physics_profile:RIGID_PROFILE} as RallyConfig; const id=old.id;
 const short={...old,...(terrain_patches.length?{terrain_patches}:{})};
 const next={...short,suspension_profile:'trail-v1' as const};
 assert(isRallyConfig(next));assert(!isRallyConfig({...next,physics_profile:undefined}));if(terrain_patches.length){assert(!isRallyConfig({...next,terrain_patches:[{...terrain_patches[0],height:-.4}]}));
 assert(!isRallyConfig({...next,terrain_patches:[terrain_patches[0],terrain_patches[0]]}));}
 for(const c of [old,short,next])await prepareRallyPhysics(c,backend);
 const track=makeTrack(next),plain=makeTrack(old);
 for(const p of terrain_patches){
  assert(Math.abs(terrainHeight(track,p)-p.height)<1e-8);
  assert(Math.abs(terrainHeight(track,{x:p.x+p.radius,y:p.y})-rampHeight(track,{x:p.x+p.radius,y:p.y}))<1e-10);
 }
 function run(c:RallyConfig){
  const t=makeTrack(c);
  let state=startRace(t,0,true),saved='',contactMetric={min:9,max:0,load:0,roll:0,pitch:0,count:0,independent:0};
  while(state.result==='running'){
   state=stepRace(t,state,input);
   const v=rigidRallyVisual(state)!.cars[0],car=state.cars[0];
   if((terrain_patches.length?terrain_patches:(c.ramps??[])).some(p=>Math.hypot(car.x-p.x,car.y-p.y)<p.radius+1)){
    contactMetric.count++;const compress=v.wheels.map(w=>w.compression);
    contactMetric.min=Math.min(contactMetric.min,...compress);contactMetric.max=Math.max(contactMetric.max,...compress);
    contactMetric.load=Math.max(contactMetric.load,...v.wheels.map(w=>w.load));
    contactMetric.roll=Math.max(contactMetric.roll,Math.abs(v.roll));contactMetric.pitch=Math.max(contactMetric.pitch,Math.abs(v.pitch));
    if(Math.max(...compress)-Math.min(...compress)>.025)contactMetric.independent++;
    for(const w of v.wheels){
      const f={x:Math.cos(car.angle),y:Math.sin(car.angle)*.72},l={x:-Math.sin(car.angle),y:Math.cos(car.angle)*.72};
      const drawn=rallyWheelPlane(w.anchor,w.height,w.strutLength,car.z,40,f,l),size=rallyStrutDrawSize(w.strutLength,34,{w:42,h:256});
      assert(Math.abs(drawn.y-drawn.topY-size.height)<1e-8);
      assert(Math.abs(drawn.y-(f.y*w.anchor.x+l.y*w.anchor.y+(car.z-w.height)*.85)*40)<1e-8);
    }
   }
   if(state.ticks===480){
    saved=JSON.stringify(state);const visual=structuredClone(rigidRallyVisual(state)!.cars[0]);
    disposeRigidRace(state);state=restoreRace(t,saved)!;assert(state);assert.deepEqual(rigidRallyVisual(state)!.cars[0],visual);
    assert.equal(JSON.stringify(state),saved);
   }
  }
  const result={result:state.result,ticks:state.ticks,crossed:state.cars[0].crossed,contactMetric,hash:state.rigid!.hash,saved};disposeRigidRace(state);return result;
 }
 const a=run(old),m=run(short),b=run(next);
 assert.equal(a.result,'finished');assert.equal(b.result,'finished');assert.equal(a.crossed,b.crossed);
 assert.notEqual(a.hash,b.hash);assert.equal(restoreRace(plain,b.saved),null);
 assert(b.contactMetric.count>0);
 if(terrain_patches.length){assert(b.contactMetric.independent>a.contactMetric.independent);assert(b.contactMetric.max-b.contactMetric.min>a.contactMetric.max-a.contactMetric.min+.02);}
 console.log(id,{smooth:a.contactMetric,shortTravel:m.contactMetric,longTravel:b.contactMetric,oldTicks:a.ticks,newTicks:b.ticks,crossed:b.crossed});
 assert.equal(m.result,'finished');if(terrain_patches.length)assert(b.contactMetric.max-b.contactMetric.min>m.contactMetric.max-m.contactMetric.min+.02);
}
