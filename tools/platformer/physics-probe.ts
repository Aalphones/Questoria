import assert from 'node:assert/strict';
import { readFileSync,writeFileSync } from 'node:fs';
import { parseLevel } from '../../frontend/src/app/features/events/platformer/level';
import { climbSave, NEW_CLIMB, startOptions } from '../../frontend/src/app/features/events/platformer/climb-progress';
import { startState, step } from '../../frontend/src/app/features/events/platformer/physics';
import { PlatformerDynamicLayer } from '../../frontend/src/app/features/events/platformer/dynamic-layer';
import type { PlatformerPhysicsProfile } from '../../frontend/src/app/features/events/platformer/dynamic-profile';
import { createRapier2dBackend } from '../../frontend/src/app/services/physics/rapier-backend';
import { decodePlatformerReplay } from '../../frontend/src/app/features/events/platformer/dynamic-replay';
import * as solver from '../../frontend/node_modules/@dimforge/rapier2d-deterministic-compat/dist/rapier.mjs';
const backend=createRapier2dBackend(async()=>solver);
const fixture=JSON.parse(readFileSync(new URL('./physics-pilot.json',import.meta.url),'utf8')) as {level:string[];physics_profile:PlatformerPhysicsProfile};
const level=parseLevel(fixture.level),profile=fixture.physics_profile;
const noArt=()=>null;
async function trial(right:boolean){
  const layer=await PlatformerDynamicLayer.create(profile,level,noArt,undefined,backend);
  let state=startState(level);
  const initial=layer.save();
  assert.equal(layer.save(),initial);
  assert.throws(()=>decodePlatformerReplay(JSON.stringify({...decodePlatformerReplay(initial),pushes:[[0,'ball',1,35,0,0]]})));
  let approach=right?0:4;
  let unlockTick=-1, doorEvents=0, buttons=0, checkpointReached=false;
  let pushBody='';
  const pendulumInitial=layer.frame(1).props.find(p=>p.spec.id==='pendulum')!.pose.position;
  let pendulumMoving=false,maxPendulumSpeed=0,maxBallTurn=0;
  for(let i=0;i<1000;i++){
    if(right&&!layer.canExit){
      if(approach===0&&state.x>4.1)approach=1;
      if(approach===1&&state.x>8.5&&state.isGrounded)approach=2;
      if(approach===2&&state.x>12.1)approach=3;
      if(approach===3&&state.x>16.5&&state.isGrounded)approach=4;
    }
    const run=layer.canExit?1:!right||approach<4?1:-1;
    const jump=layer.canExit?state.x>12&&state.x<24&&i%60<30:approach===1||approach===3;
    const result=step(state,{run,isJumpHeld:jump},level,layer);
    state=result.state;
    layer.advance();
    const dynamicFrame=layer.frame(1),pendulumPose=dynamicFrame.props.find(p=>p.spec.id==='pendulum')!.pose,pendulum=pendulumPose.position;
    maxPendulumSpeed=Math.max(maxPendulumSpeed,Math.hypot(pendulumPose.velocity.x,pendulumPose.velocity.y));
    maxBallTurn=Math.max(maxBallTurn,Math.abs(dynamicFrame.props.find(p=>p.spec.id==='ball')!.pose.angularVelocity));
    assert(Number.isFinite(maxPendulumSpeed)&&maxPendulumSpeed<20);
    const joint=dynamicFrame.joints.find(j=>j.id==='hang')!;
    assert(joint.distance<1.46);
    pendulumMoving ||= Math.hypot(pendulum.x-pendulumInitial.x,pendulum.y-pendulumInitial.y)>.2;
    if(layer.canExit&&unlockTick<0){
      unlockTick=i;pushBody=decodePlatformerReplay(layer.save()).pushes.at(-1)?.[1]??'';
      layer.checkpoint();
      const checkpoint=layer.save();

      const regenerated=await PlatformerDynamicLayer.create(profile,level,noArt,checkpoint,backend);
      assert(regenerated.canExit);
      await assert.rejects(PlatformerDynamicLayer.create({...profile,exit_sensors:['plate'],world:{...profile.world,gravity:{x:0,y:21}}},level,noArt,checkpoint,backend));
      assert.equal(regenerated.save(),checkpoint);
      assert.deepEqual(regenerated.frame(1).props,layer.frame(1).props);
      regenerated.dispose();
      for(let j=0;j<20;j++)layer.advance();
      layer.restore();assert.equal(layer.save(),checkpoint);
    }
    buttons+=result.events.filter(e=>e.kind==='button').length;
    if(result.events.some(e=>e.kind==='checkpoint')){
      checkpointReached=true;
      layer.checkpoint();
      const checkpoint={...climbSave(state,level,NEW_CLIMB,[]),platformerPhysics:layer.save()};
      assert.deepEqual(checkpoint.buttons,['3,7']);
      const loaded=await PlatformerDynamicLayer.create(profile,level,noArt,checkpoint.platformerPhysics,backend);
      let resume=startState(level,startOptions(level,checkpoint,[]));
      assert.equal(resume.x,23.5);
      assert.equal(resume.takenButtons.size,1);
      assert(loaded.canExit);
      const pausedBefore=loaded.save();
      for(let j=0;j<20;j++)assert.equal(loaded.save(),pausedBefore);
      let resumedDoors=0,resumedButtons=0;
      for(let j=0;j<180&&!resume.door;j++){
        const resumed=step(resume,{run:1,isJumpHeld:false},level,loaded);resume=resumed.state;loaded.advance();
        resumedDoors+=resumed.events.filter(e=>e.kind==='door').length;resumedButtons+=resumed.events.filter(e=>e.kind==='button').length;
      }
      assert.equal(resumedDoors,1);assert.equal(resumedButtons,0);loaded.dispose();
      if(!right&&process.env['RECORD_PLATFORMER_PILOT']==='1')writeFileSync(new URL('./physics-pilot-replay.json',import.meta.url),JSON.stringify(checkpoint)+'\n');
    }
    doorEvents+=result.events.filter(e=>e.kind==='door').length;
    if(state.door)break;
  }
  console.log({right,unlockTick,doorEvents,pushBody,stateX:state.x,canExit:layer.canExit,props:layer.frame(1).props.map(p=>[p.spec.id,p.pose.position])});
  assert(unlockTick>=0);
  assert(pendulumMoving);
  if(!right)assert(maxBallTurn>.2);
  console.log({maxPendulumSpeed,maxBallTurn});
  assert.equal(pushBody,right?'crate':'ball');
  assert.equal(doorEvents,1);
  assert.equal(buttons,1);
  assert(checkpointReached);
  layer.reset();assert(!layer.canExit);
  layer.dispose();
}
await trial(false);await trial(true);
async function seesaw(){
  const plank={id:'plank',kind:'dynamic' as const,position:{x:4.5,y:3.3},rotation:0,shape:{kind:'box' as const,half:{x:1,y:.12}},material:'wood',ccd:true};
  const pivot={id:'pivot',kind:'static' as const,position:{x:4.5,y:3.3},rotation:0,shape:{kind:'circle' as const,radius:.05},material:'wood',sensor:true,collision:{membership:1,mask:0}};
  const plate=profile.world.bodies.find(b=>b.id==='plate')!;
  const cfg:PlatformerPhysicsProfile={...profile,world:{...profile.world,bodies:[plank,pivot,plate],
    joints:[{id:'seesaw',kind:'hinge',a:'pivot',b:'plank',anchorA:{x:0,y:0},anchorB:{x:0,y:0},limits:[-.45,.45]}]},art:[{body:'plank',sprite:'plank'},{body:'plate',sprite:'plate'}]};
  const layer=await PlatformerDynamicLayer.create(cfg,level,noArt,undefined,backend);
  let state=startState(level), jumped=false, landed=false,maxRotation=0;
  for(let i=0;i<240;i++){
    if(state.x>5.3)jumped=true;
    const jump=jumped&&!landed;
    const result=step(state,{run:state.x<9.9?1:0,isJumpHeld:jump},level,layer);
    state=result.state;
    layer.advance();
    if(result.events.some(e=>e.kind==='land')&&jumped)landed=true;
    maxRotation=Math.max(maxRotation,Math.abs(layer.frame(1).props.find(p=>p.spec.id==='plank')!.pose.rotation));
  }
  const weights=decodePlatformerReplay(layer.save()).pushes.filter(p=>p[1]==='plank'&&p[2]===2);
  console.log({weights:weights.length,maxRotation});
  assert(weights.length>0&&maxRotation>.02&&maxRotation<.46);
  layer.dispose();
}
await seesaw();
console.log('Platformer physical alternatives, replay, reset, and door checked.');
