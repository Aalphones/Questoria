import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import R from '@dimforge/rapier2d-deterministic-compat';
import boxFactory from 'box2d3-wasm/compat';
const hash = b => createHash('sha256').update(b).digest('hex');
const p95 = xs => [...xs].sort((a,b)=>a-b)[Math.floor(xs.length*.95)];
const dt=1/60;
await R.init();
const B=await boxFactory();
function rapierScene(n=1) {
 const w=new R.World({x:0,y:-9.81}); w.timestep=dt; w.numSolverIterations=4; w.maxCcdSubsteps=4;
 const q=new R.EventQueue(true);
 const body=(x,y,dynamic,shape,ccd=false)=>{
  const b=w.createRigidBody((dynamic?R.RigidBodyDesc.dynamic():R.RigidBodyDesc.fixed()).setTranslation(x,y).setCcdEnabled(ccd));
  const c=w.createCollider(shape.setFriction(.6).setRestitution(0).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS|R.ActiveEvents.CONTACT_FORCE_EVENTS),b); return {b,c};
 };
 const ground=body(0,-.5,false,R.ColliderDesc.cuboid(100,.5));
 const ball=body(0,5,true,R.ColliderDesc.ball(.5),true);
 const anchor=body(8,6,false,R.ColliderDesc.ball(.1));
 const pendulum=body(10,6,true,R.ColliderDesc.ball(.25));
 w.createImpulseJoint(R.JointData.revolute({x:0,y:0},{x:-2,y:0}),anchor.b,pendulum.b,true);
 const wall=body(25,2,false,R.ColliderDesc.cuboid(.05,2));
 const bullet=body(20,2,true,R.ColliderDesc.ball(.1),true); bullet.b.setLinvel({x:300,y:0},true);
 for(let i=0;i<n-1;i++) body(-10-(i%8)*1.1,1+Math.floor(i/8)*1.1,true,R.ColliderDesc.cuboid(.45,.45),false);
 let begin=0, contacts=0, impulse=0;
 function step(){w.step(q);q.drainCollisionEvents((_,__,started)=>{if(started)begin++});q.drainContactForceEvents(e=>{contacts++;impulse=Math.max(impulse,e.totalForceMagnitude()*dt)});}
 const position=b=>b.translation();
 return {w,q,ball,pendulum,anchor,bullet,step,position,stats:()=>({begin,contacts,impulse})};
}
function boxScene(n=1) {
 const wd=B.b2DefaultWorldDef(); wd.gravity.x=0;wd.gravity.y=-9.81;wd.enableContinuous=true;
 const w=B.b2CreateWorld(wd);wd.delete(); B.b2World_EnableProfiling(w,false);
 function body(x,y,dynamic,shape,ccd=false) {
  const d=B.b2DefaultBodyDef();d.type=dynamic?B.b2BodyType.b2_dynamicBody:B.b2BodyType.b2_staticBody;d.position.x=x;d.position.y=y;d.isBullet=ccd;
  const b=B.b2CreateBody(w,d);d.delete();const s=B.b2DefaultShapeDef();s.material.friction=.6;s.material.restitution=0;s.enableContactEvents=true;s.enableHitEvents=true;
  let c;if(shape.length===1){const circle=new B.b2Circle();circle.radius=shape[0];c=B.b2CreateCircleShape(b,s,circle);circle.delete();}else{const p=B.b2MakeBox(...shape);c=B.b2CreatePolygonShape(b,s,p);p.delete();}s.delete();return {b,c};
 }
 const ground=body(0,-.5,false,[100,.5]),ball=body(0,5,true,[.5],true),anchor=body(8,6,false,[.1]),pendulum=body(10,6,true,[.25]);
 const j=B.b2DefaultRevoluteJointDef();j.base.bodyIdA=anchor.b;j.base.bodyIdB=pendulum.b;j.base.localFrameB.p.x=-2;
 B.b2CreateRevoluteJoint(w,j);j.delete();
 const wall=body(25,2,false,[.05,2]),bullet=body(20,2,true,[.1],true);B.b2Body_SetLinearVelocityXY(bullet.b,300,0);
 for(let i=0;i<n-1;i++)body(-10-(i%8)*1.1,1+Math.floor(i/8)*1.1,true,[.45,.45]);
 let begin=0, contacts=0, speed=0;
 function step(){B.b2World_Step(w,dt,4);const e=B.b2World_GetContactEvents(w);begin+=e.beginCount;contacts+=e.hitCount;for(let i=0;i<e.hitCount;i++){const h=e.GetHitEvent(i);speed=Math.max(speed,h.approachSpeed);h.delete()}e.delete();}
 function position(b){const p=B.b2Body_GetPosition(b);const o={x:p.x,y:p.y};p.delete();return o;}
 return {w,ball,pendulum,anchor,bullet,step,position,stats:()=>({begin,contacts,speed})};
}
function measurements(create,name){
 const s=create(); const {position,ball,pendulum,anchor,bullet}=s;
 let maxX=0,maxJointErr=0;for(let i=0;i<360;i++){s.step();if(i<12)maxX=Math.max(maxX,position(bullet.b).x);
  // Revolute anchors coincide; use actual rotated local arm for comparison below.
 }
 assert(maxX<25.1,name+' CCD');
 const p=position(ball.b);assert(Math.abs(p.y-.5)<.05,name+' rest '+p.y);
 let before=p.y;for(let i=0;i<120;i++)s.step();assert(Math.abs(position(ball.b).y-before)<.002,name+' static rest');
 let jointError;
 if(name==='rapier'){
  const pos=position(pendulum.b), a=position(anchor.b),angle=pendulum.b.rotation();
  jointError=Math.hypot(pos.x-2*Math.cos(angle)-a.x,pos.y-2*Math.sin(angle)-a.y);
 } else {
  const local=new B.b2Vec2(-2,0),point=B.b2Body_GetWorldPoint(pendulum.b,local), a=position(anchor.b);jointError=Math.hypot(point.x-a.x,point.y-a.y);point.delete();local.delete();
 }
 assert(jointError<.06,name+' joint '+jointError);
 assert(s.stats().begin>0,name+' contact events');
 const snapshot=name==='rapier'?s.w.takeSnapshot():B.b2World_GetSnapshot(s.w);
 const startHash=hash(snapshot);
 for(let i=0;i<120;i++)s.step();
 const finalHash=name==='rapier'?hash(s.w.takeSnapshot()):B.b2World_GetStateHash(s.w).toString();
 let restoredHash;
 if(name==='rapier'){
  const restored=R.World.restoreSnapshot(snapshot);for(let i=0;i<120;i++)restored.step();restoredHash=hash(restored.takeSnapshot());restored.free();s.q.free();s.w.free();
 }else{
  assert(B.b2World_RestoreFromSnapshot(s.w,snapshot));for(let i=0;i<120;i++)B.b2World_Step(s.w,dt,4);restoredHash=B.b2World_GetStateHash(s.w).toString();B.b2DestroyWorld(s.w);
 }
 const load=create(61),times=[];
 for(let i=0;i<300;i++)load.step();
 for(let i=0;i<2000;i++){const t=performance.now();load.step();times.push(performance.now()-t);}
 if(name==='rapier'){load.q.free();load.w.free()}else B.b2DestroyWorld(load.w);
 return {name, restY:p.y, ccdMaxX:maxX,jointError,contacts:s.stats(),snapshotBytes:snapshot.length,startHash,finalHash,restoredHash,replayExact:restoredHash===finalHash,p95ms:p95(times)};
}
console.log(JSON.stringify({runtime:process.version,rapier:R.version(),results:[measurements(rapierScene,'rapier'),measurements(boxScene,'box2d')]},null,2));
