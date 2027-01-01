import assert from 'node:assert/strict';
import {createRapier2dBackend} from '../../frontend/src/app/services/physics/rapier-backend';
import * as solver from '../../frontend/node_modules/@dimforge/rapier2d-deterministic-compat/dist/rapier.mjs';
import {prepareHillPhysics,restoreHillRigidSession,hillRigidTerrain,hillRigidGround} from '../../frontend/src/app/features/events/hill-climb/hill-rigid';
import {appendHillTick,encodeHillSession,replayHill,isHillConfig,type HillAction,type HillConfig} from '../../frontend/src/app/features/events/hill-climb/hill.rules';
import {HILL_RIGID_PROFILE} from '../../frontend/src/app/features/events/hill-climb/hill-rigid.types';
import heimat from './heimat-release.json';
import lab from '../physics-hill/lab-tractor.json';
const backend=createRapier2dBackend(async()=>solver);
const art={body_asset_id:'fixture-body.png',rear_tire_asset_id:'fixture-rear.png',front_tire_asset_id:'fixture-front.png',suspension_asset_id:'fixture-suspension.png',body_width:3.35,body_pivot:{x:.5,y:.65}};
import trackProposals from './hill-track-proposals.json';
const {sam,peyton,lab:labTrack}=trackProposals;
const rig=(base:HillConfig,track?:HillConfig['track']):HillConfig=>({...base,vehicle_kind:'wheeled',brake_control:true,physics_profile:HILL_RIGID_PROFILE,rigid_vehicle_art:art,...(track?{track}:{})});
function drive(c:HillConfig,modulated:boolean){
 assert(isHillConfig(c));
 const w=restoreHillRigidSession(c,undefined,'[]')!.session,actions:HillAction[]=[{type:'start'}];assert(w.apply(actions[0]));
 let min=9,max=0,roughMin=9,roughMax=0,unequal=0,peakLoad=0,roughCount=0,impulse=0;
 while(w.state.phase==='driving'){
  const speed=Math.abs(w.state.vx),slope=hillRigidGround(c,w.state.x+2)-hillRigidGround(c,w.state.x-2);
  const control={gas:!modulated||speed<(slope>.15?10.5:8.5),brake:modulated&&slope<-.3&&speed>11,nitro:false};
  assert(appendHillTick(actions,control));w.step(control);const s=w.state,r=s.rigid!;
  min=Math.min(min,r.front.suspensionLength,r.rear.suspensionLength);max=Math.max(max,r.front.suspensionLength,r.rear.suspensionLength);
  if(s.x>=8&&s.x<=37){roughCount++;roughMin=Math.min(roughMin,r.front.suspensionLength,r.rear.suspensionLength);roughMax=Math.max(roughMax,r.front.suspensionLength,r.rear.suspensionLength);unequal+=Number(r.front.grounded!==r.rear.grounded);peakLoad=Math.max(peakLoad,r.front.load,r.rear.load);impulse=Math.max(impulse,r.front.landingImpulse,r.rear.landingImpulse);}
 }
 const raw=encodeHillSession(c,actions),s=w.state,result={phase:s.phase,ticks:s.ticks,x:s.x,claimed:s.claimed,earned:s.earned,min,max,roughMin,roughMax,unequal,peakLoad,roughCount,impulse};
 w.dispose();assert.deepEqual(replayHill(c,undefined,raw)?.state,s);return result;
}
for(const [name,base,pairs] of [['Sam',heimat[0].config,sam],['Peyton geometry on wheeled proxy',heimat[1].config,peyton],['Lab',lab,labTrack]] as const){
 const smooth=rig(base as HillConfig),rough=rig(base as HillConfig,pairs);
 await prepareHillPhysics(smooth,backend);await prepareHillPhysics(rough,backend);
 assert.deepEqual(rough.coins,smooth.coins);assert.equal(rough.goal,smooth.goal);assert(hillRigidTerrain(rough).length<=256);
 const a=drive(smooth,false),b=drive(rough,false),d=drive(rough,true);
 console.log(name,{smooth:a,rough:b,dosed:d,vertices:hillRigidTerrain(rough).length});
 assert.equal(b.phase,'won');assert.equal(d.phase,'won');assert.equal(b.claimed.length,base.coins.length);assert.equal(d.claimed.length,base.coins.length);
 assert(b.roughMax-b.roughMin>a.roughMax-a.roughMin+.01);
}
