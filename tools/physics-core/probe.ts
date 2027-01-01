import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRapier2dBackend } from '../../frontend/src/app/services/physics/rapier-backend';
import { validatePhysicsSpec } from '../../frontend/src/app/services/physics/physics-validation';
import type { PhysicsAction,PhysicsSpec } from '../../frontend/src/app/services/physics/physics-types';
import * as solver from '../../frontend/node_modules/@dimforge/rapier2d-deterministic-compat/dist/rapier.mjs';

const fixture=JSON.parse(readFileSync(new URL('./fixture.json',import.meta.url),'utf8')) as PhysicsSpec<2>;
const backend=createRapier2dBackend(async()=>solver);
const clone=<T>(x:T):T=>structuredClone(x);
const position=(world:Awaited<ReturnType<typeof backend.create>>,id:string)=>world.poses().find(p=>p.id===id)!;
assert.throws(()=>validatePhysicsSpec({...fixture,dimension:3}));
assert.throws(()=>validatePhysicsSpec({...fixture,unknown:true}));
assert.throws(()=>validatePhysicsSpec({...fixture,bodies:[...fixture.bodies,fixture.bodies[0]]}));
assert.throws(()=>validatePhysicsSpec({...fixture,bodies:[{...fixture.bodies[0],material:'missing'}]}));
assert.throws(()=>validatePhysicsSpec({...fixture,joints:[{...fixture.joints[0],a:'missing'}]}));
assert.throws(()=>validatePhysicsSpec({...fixture,joints:[{id:'bad',kind:'slider',a:'anchor',b:'pendulum',anchorA:{x:0,y:0},anchorB:{x:0,y:0},axis:{x:.5,y:.5}}]}));
assert.throws(()=>validatePhysicsSpec({...fixture,bodies:Array.from({length:65},(_,i)=>({...fixture.bodies[1],id:'b'+i})),joints:[]}));
const world=await backend.create(fixture);
const sorted=await backend.create({...fixture,bodies:[...fixture.bodies].reverse(),joints:[...fixture.joints].reverse()});
assert.deepEqual(world.identity,sorted.identity);sorted.dispose();
const start=world.checkpoint();
assert.throws(()=>world.restoreCheckpoint({}));
assert.throws(()=>world.step([{kind:'kinematicTarget',body:'kinematic',position:{x:100,y:100},rotation:0}]));
assert.throws(()=>world.step([{kind:'impulse',body:'floor',vector:{x:1,y:0}}]));
assert.equal(world.tick,0);
const first:PhysicsAction<2>[]=[{kind:'force',body:'spring_body',vector:{x:.5,y:.5}},{kind:'impulse',body:'fast',vector:{x:80,y:0}},{kind:'impulse',body:'ball',vector:{x:2,y:0},point:{x:0,y:5.4}}];
let f=world.step(first),entries=0,exits=0,normal=0,maxX=0,maxJoint=0;
assert(Math.abs(position(world,'ball').angularVelocity)>.1,'off-center impulse causes actual rotation');
const token=world.checkpoint();
for(let i=1;i<480;i++){
  const actions:PhysicsAction<2>[]=i===90?[{kind:'impulse',body:'spring_body',vector:{x:1,y:-1}}]:[];
  f=world.step(actions);
  assert.equal(new Set(f.contacts.map(event=>event.id)).size,f.contacts.length);
  for(const event of f.contacts){if(event.sensor&&event.phase==='begin')entries++;if(event.sensor&&event.phase==='end')exits++;normal=Math.max(normal,event.normalImpulse);assert(event.pair[0]<event.pair[1]);assert(event.id.startsWith(f.tick+'/'));}
  if(i<15)maxX=Math.max(maxX,position(world,'fast').position.x);
  maxJoint=Math.max(maxJoint,f.joints.find(j=>j.id==='pendulum_hinge')!.distance);
}
assert(entries>0&&exits>0,'actual sensor edges');assert(normal>0,'actual manifold impulse');assert(maxX<25.1,'CCD');assert(maxJoint<.05,'hinge bound');
const final=world.poses(),replay=world.replay();
assert.equal(replay.ticks,480);assert.equal(replay.batches.length,2);
const replayCopy=await backend.fromReplay(fixture,replay);
assert.deepEqual(replayCopy.poses(),final);replayCopy.dispose();
world.restoreCheckpoint(token);assert.equal(world.tick,1);
for(let i=1;i<480;i++)world.step(i===90?[{kind:'impulse',body:'spring_body',vector:{x:1,y:-1}}]:[]);
assert.deepEqual(world.poses(),final);
await assert.rejects(backend.fromReplay(fixture,{...replay,identity:{...replay.identity,configHash:'bad'}}));
await assert.rejects(backend.fromReplay(fixture,{...replay,batches:[{tick:1,actions:[]}] }));
await assert.rejects(backend.fromReplay(fixture,{...replay,ticks:99999}));
const abort=new AbortController();abort.abort();await assert.rejects(backend.fromReplay(fixture,replay,abort.signal));
world.restoreCheckpoint(start);assert.equal(world.tick,0);assert.equal(world.replay().batches.length,0);
world.reset();assert.throws(()=>world.restoreCheckpoint(token));
world.dispose();assert.throws(()=>world.step());world.dispose();
const profile=await backend.create(fixture,'profile');profile.step([]);assert.throws(()=>profile.replay(),/owned by profile/);profile.dispose();

// Physical comparison of equal mass sliders on actual friction surfaces.
const friction=(mu:number):PhysicsSpec<2>=>({...clone(fixture),joints:[],materials:[{id:'m',density:1,friction:mu,restitution:0}],bodies:[
 {id:'floor',kind:'static',position:{x:0,y:-.5},rotation:0,shape:{kind:'box',half:{x:50,y:.5}},material:'m'},
 {id:'box',kind:'dynamic',position:{x:0,y:.5},rotation:0,shape:{kind:'box',half:{x:.5,y:.5}},material:'m',mass:{value:1,center:{x:0,y:0},inertia:.15}}
]});
async function trial(mu:number){const w=await backend.create(friction(mu));for(let i=0;i<60;i++)w.step();w.step([{kind:'impulse',body:'box',vector:{x:5,y:0}}]);for(let i=0;i<90;i++)w.step();const p=position(w,'box');w.dispose();return p;}
const ice=await trial(.01),grip=await trial(.95);
assert(ice.position.x>grip.position.x+1,'actual material friction differs');
console.log(JSON.stringify({tick:480,sensors:[entries,exits],maxImpulse:normal,ccdMaxX:maxX,maxHingeError:maxJoint,iceDistance:ice.position.x,gripDistance:grip.position.x,restoreAndReplay:'exact',dimension3:'rejected',legacy:'unchanged'},null,2));

const mechanisms:PhysicsSpec<2>={version:1,dimension:2,gravity:{x:0,y:-9.81},materials:[{id:'m',density:1,friction:.3,restitution:0}],bodies:[
 {id:'hang',kind:'static',position:{x:0,y:6},rotation:0,shape:{kind:'circle',radius:.1},material:'m'},
 {id:'load',kind:'dynamic',position:{x:0,y:4},rotation:0,shape:{kind:'circle',radius:.3},material:'m'},
 {id:'rail',kind:'static',position:{x:8,y:4},rotation:0,shape:{kind:'box',half:{x:.5,y:.1}},material:'m'},
 {id:'carriage',kind:'dynamic',position:{x:8,y:4},rotation:0,shape:{kind:'box',half:{x:.25,y:.25}},material:'m'},
],joints:[
 {id:'rope',kind:'rope',a:'hang',b:'load',anchorA:{x:0,y:0},anchorB:{x:0,y:0},length:2},
 {id:'rail',kind:'slider',a:'rail',b:'carriage',anchorA:{x:0,y:0},anchorB:{x:0,y:0},axis:{x:1,y:0},limits:[-1,1.5],motor:{speed:2,factor:1,maxForce:10}},
]};
const mech=await backend.create(mechanisms);
let longest=0;
for(let i=0;i<240;i++){const f=mech.step(i===20?[{kind:'impulse',body:'load',vector:{x:.4,y:0}}]:[]);longest=Math.max(longest,f.joints.find(j=>j.id==='rope')!.distance);}
const forward=position(mech,'carriage').position.x;
assert(forward>8.5&&forward<9.55,'bounded motor-driven slider');
for(let i=0;i<240;i++)mech.step(i===0?[{kind:'motor',joint:'rail',speed:-2,factor:1,maxForce:10}]:[]);
const backward=position(mech,'carriage').position.x;
assert(backward<7.5&&backward>6.95,'motor reverses within limits');
assert(longest<2.05,'actual rope length limit');
mech.dispose();
console.log(JSON.stringify({ropeLongest:longest,sliderForward:forward,sliderReverse:backward}));

const budget:PhysicsSpec<2>={version:1,dimension:2,gravity:{x:0,y:-9.81},materials:[{id:'m',density:1,friction:.5,restitution:0}],joints:[],bodies:[
 {id:'floor',kind:'static',position:{x:0,y:-.5},rotation:0,shape:{kind:'box',half:{x:50,y:.5}},material:'m'},
 ...Array.from({length:64},(_,i)=>({id:'b'+String(i).padStart(2,'0'),kind:'dynamic' as const,position:{x:i%8*1.03,y:.45+Math.floor(i/8)*1.03},rotation:0,shape:{kind:'box' as const,half:{x:.5,y:.4}},material:'m'})),
]};
const heavy=await backend.create(budget,'profile'),times:number[]=[];
const strength:PhysicsAction<2>[]=budget.bodies.filter(b=>b.kind==='dynamic').map(b=>({kind:'impulse',body:b.id,vector:{x:.03,y:.12}}));
let awakeCount=0;
for(let i=0;i<1300;i++){
 const t=performance.now(),frame=heavy.step(i%20===0?strength:[]);
 if(i>=300)times.push(performance.now()-t);
 awakeCount=Math.max(awakeCount,frame.poses.filter(b=>b.id!=='floor'&&!b.sleeping).length);
}
times.sort((a,b)=>a-b);
console.log(JSON.stringify({profileBodies:64,peakAwake:awakeCount,stepP95ms:times[Math.floor(times.length*.95)],steps:times.length,platform:'Node headless, full adapter/contacts/frame copy, not browser/device'}));
heavy.dispose();

const clearance:PhysicsSpec<2>={version:1,dimension:2,gravity:{x:0,y:0},materials:[{id:'m',density:1,friction:0,restitution:0}],joints:[],bodies:[
 {id:'wall',kind:'static',position:{x:0,y:0},rotation:0,shape:{kind:'box',half:{x:.1,y:2}},material:'m'},
 {id:'car',kind:'dynamic',position:{x:-2,y:0},rotation:0,shape:{kind:'box',half:{x:.2,y:.2}},material:'m',mass:{value:1,center:{x:0,y:0},inertia:.1},ccd:true},
]};
async function cross(excluded:boolean){const w=await backend.create(clearance,'profile',{pairFiltering:true});let hits=0;for(let i=0;i<60;i++){const f=w.step(i===0?[{kind:'impulse',body:'car',vector:{x:6,y:0}}]:[],excluded?[['car','wall']]:[]);hits+=f.contacts.filter(e=>e.phase==='contact').length;}const x=position(w,'car').position.x; w.dispose();return{x,hits};}
const grounded=await cross(false),airborne=await cross(true);
assert(grounded.x<0&&grounded.hits>0,'normal pair contacts remain active');
assert(airborne.x>2&&airborne.hits===0,'real pair exclusion allows clearance');
const switched=await backend.create(clearance,'profile',{pairFiltering:true});
for(let i=0;i<60;i++)switched.step(i===0?[{kind:'impulse',body:'car',vector:{x:6,y:0}}]:[],i<5?[['wall','car']]:[]);
assert(position(switched,'car').position.x<0,'re-enabled pair causes contact');switched.dispose();
const direct=await backend.create(clearance);
assert.throws(()=>direct.step([],[['car','wall']]));direct.dispose();
console.log(JSON.stringify({grounded,airborne,exclusionDirectReplay:'rejected'}));
