import R from '@dimforge/rapier2d-deterministic-compat';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
await R.init();const h=w=>createHash('sha256').update(w.takeSnapshot()).digest('hex');
function setup(){
 const w=new R.World({x:0,y:-9.81});w.timestep=1/60;w.numSolverIterations=6;
 const floor=w.createRigidBody(R.RigidBodyDesc.fixed());w.createCollider(R.ColliderDesc.cuboid(8,.5).setTranslation(0,-.5),floor);
 const anchor=w.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(0,5));
 const bob=w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,3));w.createCollider(R.ColliderDesc.ball(.5).setDensity(1),bob);
 w.createImpulseJoint(R.JointData.spring(2,80,5,{x:0,y:0},{x:0,y:0}),anchor,bob,true);
 const probe=w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(4,5));w.createCollider(R.ColliderDesc.ball(.2),probe);
 const sensor=w.createCollider(R.ColliderDesc.cuboid(.8,.3).setTranslation(4,2.4).setSensor(true).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS),floor);
 return {w,bob,sensor};
}
const s=setup();const id=s.bob.handle;const q=new R.EventQueue(true);let entries=0,exits=0;
function run(w,start,end,queue){const b=w.getRigidBody(id);for(let i=start;i<end;i++){if(i%57===0)b.applyImpulse({x:.3,y:-1.6},true);w.step(queue);if(queue)queue.drainCollisionEvents((_,__,b)=>{if(b)entries++;else exits++});}}
run(s.w,0,127,q);let snap=s.w.takeSnapshot();const restore=R.World.restoreSnapshot(snap);
run(s.w,127,900,q);run(restore,127,900);
assert.equal(h(s.w),h(restore));assert(entries>0&&exits>0);const pos=s.w.getRigidBody(id).translation();assert(Number.isFinite(pos.y)&&pos.y>0);
console.log(JSON.stringify({checkpointTick:127,finalTick:900,deterministicContinuationHash:h(s.w),sensorEntries:entries,sensorExits:exits,springPosition:pos,snapshotBytes:snap.length}));
q.free();s.w.free();restore.free();
