import assert from 'node:assert/strict';
import * as solver from '../../frontend/node_modules/@dimforge/rapier2d-deterministic-compat/dist/rapier.mjs';
import {createRapier2dBackend} from '../../frontend/src/app/services/physics/rapier-backend';
import {prepareHillPhysics,restoreHillRigidSession} from '../../frontend/src/app/features/events/hill-climb/hill-rigid';
import {HillRenderer} from '../../frontend/src/app/features/events/hill-climb/hill-render';
import {driveSound,SILENT_DRIVING} from '../../frontend/src/app/services/vehicle-audio.rules';
import {HILL_MOUNT_PROFILE,mountSpec} from '../../frontend/src/app/features/events/hill-climb/hill-mount';
import {appendHillTick,encodeHillSession,isHillConfig,replayHill,readHillReplay,type HillAction,type HillConfig} from '../../frontend/src/app/features/events/hill-climb/hill.rules';
const part=(id:string,width:number)=>({sprite:id+'.png',width,pivot:{x:.5,y:.5}});
const segment=(id:string)=>({sprite:id+'.png',top:{x:.5,y:.15},bottom:{x:.5,y:.85}});
const c:HillConfig={
 question:'Peytons Regenbogenritt',garage_id:'heimat_peyton_einhorn',
 track:[[0,0],[8,0],[10,.22],[12,.42],[14,.12],[16,0],[19,0],[21,-.19],[23,-.27],[25,-.08],[27,0],[29,0],[31,.25],[33,.46],[35,.12],[37,0],[39,0],[46,.6],[53,1.5],[58,1.1],[64,.5],[68,.4],[92,2.5],[100,2.5],[106,1.8],[127,.5],[148,2],[172,.4]].map(([x,y])=>({x,y})),
 goal:172,max_ticks:10800,vehicle_kind:'mount',allow_upgrades:false,initial_upgrades:{engine:1,tires:1,nitro:1},brake_control:true,stability:'forgiving',physics_profile:HILL_MOUNT_PROFILE,
 coins:[12,23,36,47,63,82,103,127,148,169].map(x=>({x,y:1.2,value:5})),
 rigid_mount_art:{body:part('body',2.4),head:part('head',1.2),tail:part('tail',.8),rider:{...part('rider',.65),anchor:{x:.12,y:.5}},fore_upper:segment('fore-upper'),fore_lower:segment('fore-lower'),fore_hoof:segment('fore-hoof'),hind_upper:segment('hind-upper'),hind_lower:segment('hind-lower'),hind_hoof:segment('hind-hoof')}
};
assert(isHillConfig(c));
assert(!isHillConfig({...c,physics_profile:'hill-rigid-v1'}));assert(!isHillConfig({...c,allow_upgrades:true}));assert(!isHillConfig({...c,rigid_mount_art:{...c.rigid_mount_art!,fore_hoof:{...c.rigid_mount_art!.fore_hoof,bottom:{x:.5,y:.25}}}}));
const b=createRapier2dBackend(async()=>solver);await prepareHillPhysics(c,b);
const w=restoreHillRigidSession(c,undefined,'[]')!.session,actions:HillAction[]=[{type:'start'}];assert(w.apply(actions[0]));
let air=0,distinct=0,contacts=[0,0,0,0],maxSpeed=0,maxAngle=0,maxImp=0,holder=0,lo=9,hi=-9;
while(w.state.phase==='driving'){
 const input={gas:true,brake:false,nitro:false};w.step(input);assert(appendHillTick(actions,input));
 const s=w.state,m=s.mount!;
 contacts=contacts.map((v,j)=>v+Number(m.legs[j].grounded));air+=Number(!m.grounded);distinct+=Number(m.legs.some(l=>l.grounded)&&m.legs.some(l=>!l.grounded));maxSpeed=Math.max(maxSpeed,s.vx);maxAngle=Math.max(maxAngle,Math.abs(s.angle));maxImp=Math.max(maxImp,...m.legs.map(l=>l.impulse));
 lo=Math.min(lo,m.legs[0].upper.angle-m.legs[0].lower.angle);hi=Math.max(hi,m.legs[0].upper.angle-m.legs[0].lower.angle);
 if(s.ticks===600)holder=s.claimed.length;
}
console.log({phase:w.state.phase,x:w.state.x,ticks:w.state.ticks,earned:w.state.earned,contacts,air,distinct,maxSpeed,maxAngle,maxImp,legRange:hi-lo,holder});
assert.equal(w.state.phase,'won');assert.equal(w.state.earned,50);assert.equal(new Set(w.state.claimed).size,10);assert(contacts.every(n=>n>0)&&air>0&&distinct>100&&maxImp>0&&hi-lo>.5&&maxAngle<1);
const raw=encodeHillSession(c,actions);assert(readHillReplay(raw,'mount'));assert.equal(readHillReplay(raw,'rigid'),null);
assert.deepEqual(replayHill(c,undefined,raw)?.state,w.state);const rendered=w.renderState(.5);assert(rendered.mount?.legs.length===4&&!rendered.rigid);
const spec=mountSpec(c);assert.equal(spec.joints.length,12);assert.equal(spec.bodies.filter(b=>b.kind==='dynamic').length,13);
w.dispose();
const partial=restoreHillRigidSession(c,undefined,'[]')!.session,log:HillAction[]=[{type:'start'}];assert(partial.apply(log[0]));
for(let i=0;i<650;i++){const a={gas:true,brake:false,nitro:false};partial.step(a);assert(appendHillTick(log,a));}
const before=partial.state.vx,saved=restoreHillRigidSession(c,undefined,encodeHillSession(c,log))!.session;assert.deepEqual(saved.state,partial.state);
for(let i=0;i<180;i++){const a={gas:false,brake:true,nitro:false};partial.step(a);saved.step(a);assert(appendHillTick(log,a));}
assert.deepEqual(saved.state,partial.state);console.log('brake',before,saved.state.vx);assert(Math.abs(saved.state.vx)<Math.max(.5,Math.abs(before)*.6));
const claimed=[...saved.state.claimed],wallet=saved.garage.coins;assert(saved.apply({type:'retry'}));assert.deepEqual(saved.state.claimed,claimed);assert.equal(saved.garage.coins,wallet);assert(saved.state.mount);
partial.dispose();saved.dispose();
console.log('PASS real separate articulated mount, exact replay, no wheel profile, actual hoof contacts, controlled halt and reward-safe retry.');
const patterns=[
 (i:number)=>({gas:i%700<570,brake:false,nitro:false}),
 (i:number)=>({gas:true,brake:false,nitro:i%600<70}),
 (i:number)=>({gas:i%360<240,brake:i%360>=240&&i%360<300,nitro:false})
];
for(const [p,control] of patterns.entries()){
 const s=restoreHillRigidSession(c,undefined,'[]')!.session;assert(s.apply({type:'start'}));
 let ticks=0;
 while(s.state.phase==='driving'&&ticks<10800){s.step(control(ticks++));}
 console.log('pattern',p,{phase:s.state.phase,x:s.state.x,ticks,earned:s.state.earned});
 assert.equal(s.state.phase,'won');assert.equal(s.state.earned,50);assert(Number.isFinite(s.state.y));
 s.dispose();
}

// The actual authoring transform uses each source endpoint pair and each true rigid segment pose.
class FixtureImage {src='';complete=true;get naturalWidth(){return this.src.includes('missing')?0:128;}get naturalHeight(){return 256;}}
(globalThis as unknown as {Image:typeof FixtureImage}).Image=FixtureImage;
(globalThis as unknown as {window:{devicePixelRatio:number}}).window={devicePixelRatio:1};
const draws:{name:string;args:number[];translation:number[];rotation:number}[]=[];
let transform={translation:[0,0],rotation:0};const stack:typeof transform[]=[];
const context=new Proxy({},{
 get(_,key){
  if(key==='save')return()=>stack.push({translation:[...transform.translation],rotation:transform.rotation});
  if(key==='restore')return()=>{transform=stack.pop()!};
  if(key==='translate')return(x:number,y:number)=>{transform.translation=[transform.translation[0]+x,transform.translation[1]+y];};
  if(key==='rotate')return(a:number)=>{transform.rotation+=a;};
  if(key==='drawImage')return(im:FixtureImage,...args:number[])=>draws.push({name:im.src,args,translation:[...transform.translation],rotation:transform.rotation});
  if(key==='createLinearGradient')return()=>({addColorStop:()=>{}});
  return()=>{};
 },set(){return true;}
});
const canvas={clientWidth:720,clientHeight:480,width:0,height:0,getContext:()=>context} as unknown as HTMLCanvasElement;
const rr=new HillRenderer(canvas,c,id=>id);assert(rr.rigidArtReady());
const pose=restoreHillRigidSession(c,undefined,'[]')!.session;assert(pose.apply({type:'start'}));for(let i=0;i<80;i++)pose.step({gas:true,brake:false,nitro:false});
const state=pose.state;rr.draw(state);assert.equal(draws.length,16,'12 articulated segments + torso/head/tail/rider');
const px=Math.max(11,Math.min(720/18,480/9.3,60)),bodyDraw=draws.find(d=>d.name==='body.png')!,riderDraw=draws.find(d=>d.name==='rider.png')!;
assert(Math.abs(riderDraw.translation[0]-bodyDraw.translation[0]-.12*px)<1e-7);
for(const [i,l] of state.mount!.legs.entries()){
 const prefix=l.id.startsWith('fore')?'fore':'hind',j=i<2?0:1;
 const up=draws.filter(d=>d.name===prefix+'-upper.png')[j],lo=draws.filter(d=>d.name===prefix+'-lower.png')[j],hf=draws.filter(d=>d.name===prefix+'-hoof.png')[j];
 for(const [d,m,len] of [[up,l.upper,.58],[lo,l.lower,.50],[hf,l.hoof,.22]] as const){
  assert(Math.abs(d.translation[0]-bodyDraw.translation[0]-(m.x-state.x)*px)<1e-7);
  assert(Math.abs(d.translation[1]-bodyDraw.translation[1]+(m.y-state.y)*px)<1e-7);
  assert(Math.abs(d.rotation+m.angle)<1e-7);
  assert(Math.abs(d.args[3]*.70-len*px)<1e-7);
 }
}
pose.dispose();
const a={active:true,speed:5,maxSpeed:5,throttle:1,brake:0,grounded:true,contactDriven:true};
let st=SILENT_DRIVING;for(let i=0;i<120;i++){const out=driveSound('hooves',st,a,.0167);assert(!out.step);st=out.state;}
console.log('PASS actual 16 mount art draws registered to solver pose; no duplicate legacy footbeat when actual contact audio drives the rider.');
