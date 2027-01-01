import R from '@dimforge/rapier2d-deterministic-compat';
import factory from 'box2d3-wasm/compat';
import {performance} from 'node:perf_hooks';
const time=performance.now();await R.init();const rInit=performance.now()-time;
const t=performance.now();const B=await factory();const bInit=performance.now()-t;
const pct=(xs,p)=>[...xs].sort((a,b)=>a-b)[Math.floor(xs.length*p)];
const p=(i)=>({x:(i%8)*1.03,y:Math.floor(i/8)*1.03});
const r=new R.World({x:0,y:-9.81});r.timestep=1/60;r.numSolverIterations=4;
const rb=[];r.createCollider(R.ColliderDesc.cuboid(100,.5),r.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(0,-.5)));
for(let i=0;i<64;i++){const {x,y}=p(i), body=r.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x,.45+y).setCanSleep(false));r.createCollider(R.ColliderDesc.cuboid(.5,.4),body);rb.push(body)}
const wd=B.b2DefaultWorldDef();wd.gravity.x=0;wd.gravity.y=-9.81;wd.enableSleep=false;const w=B.b2CreateWorld(wd);wd.delete();B.b2World_EnableProfiling(w,false);
const bb=[];function mk(x,y,dyn,hx,hy){const d=B.b2DefaultBodyDef();d.type=dyn?B.b2BodyType.b2_dynamicBody:B.b2BodyType.b2_staticBody;d.position.x=x;d.position.y=y;d.enableSleep=false;const b=B.b2CreateBody(w,d);d.delete();const sh=B.b2DefaultShapeDef(),poly=B.b2MakeBox(hx,hy);B.b2CreatePolygonShape(b,sh,poly);sh.delete();poly.delete();return b}mk(0,-.5,false,100,.5);for(let i=0;i<64;i++){const {x,y}=p(i);bb.push(mk(x,.45+y,true,.5,.4))}
function sample(step,kick){const times=[];for(let i=0;i<2300;i++){if(i%90===0)kick();const t=performance.now();step();if(i>=300)times.push(performance.now()-t)}return{p50:pct(times,.5),p95:pct(times,.95),p99:pct(times,.99)}}
const out={node:process.version,bodies:64,awake:64,steps:2000,initOnlyMs:{rapier:rInit,box2d:bInit},rapier:sample(()=>r.step(),()=>{for(const b of rb)b.applyImpulse({x:.03,y:.1},true)}),box2d:sample(()=>B.b2World_Step(w,1/60,4),()=>{for(const b of bb)B.b2Body_ApplyLinearImpulseToCenterXY(b,.03,.1,true)})};
console.log(JSON.stringify(out,null,2));r.free();B.b2DestroyWorld(w);
