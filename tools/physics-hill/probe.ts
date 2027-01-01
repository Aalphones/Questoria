import assert from 'node:assert/strict';
import {HillRenderer} from '../../frontend/src/app/features/events/hill-climb/hill-render';
import {readHillControls} from '../../frontend/src/app/features/events/hill-climb/hill-input';
import {preparePhysicsRules} from '../../frontend/src/app/services/physics/profile-preload';
import {append,replay as journalReplay,tokenOf} from '../../frontend/src/app/services/world-actions';
import {recordOutcome} from '../../frontend/src/app/services/mission-result';
import {decodeState,encodeState} from '../../frontend/src/app/services/savegame-codec';
import {EMPTY_SAVEGAME_STATE} from '../../frontend/src/app/models/savegame.types';
import {createRapier2dBackend} from '../../frontend/src/app/services/physics/rapier-backend';
import * as solver from '../../frontend/node_modules/@dimforge/rapier2d-deterministic-compat/dist/rapier.mjs';
import {HILL_RIGID_PROFILE} from '../../frontend/src/app/features/events/hill-climb/hill-rigid.types';
import {prepareHillPhysics,restoreHillRigidSession,hillRigidTerrain,hillRigidGround} from '../../frontend/src/app/features/events/hill-climb/hill-rigid';
import {appendHillTick,encodeHillSession,readHillReplay,replayHill,isHillConfig,type HillAction,type HillConfig} from '../../frontend/src/app/features/events/hill-climb/hill.rules';
import originalLab from './lab-tractor.json';
import roughLabTrack from '../physics-terrain/hill-track-proposals.json';
const c:HillConfig={...(originalLab as HillConfig),brake_control:true,physics_profile:HILL_RIGID_PROFILE,rigid_vehicle_art:{body_asset_id:'fixture-body.png',rear_tire_asset_id:'fixture-rear.png',front_tire_asset_id:'fixture-front.png',suspension_asset_id:'fixture-suspension.png',body_width:3.35,body_pivot:{x:.5,y:.65}}};
let loaderCalls=0;const backend=createRapier2dBackend(async()=>{loaderCalls++;return solver;});
await preparePhysicsRules({buildings:{}});assert.equal(loaderCalls,0);
assert(isHillConfig(c));
assert(hillRigidTerrain(c).length<=256);
assert(!isHillConfig({...c,vehicle_kind:'mount'}));assert(!isHillConfig({...c,mode:'endless'}));
assert.equal(replayHill(c,undefined,'[]'),null,'no legacy fallback before actual preload');
await prepareHillPhysics(c,backend);assert.equal(loaderCalls,1);
const stats=(config:HillConfig,modulated:boolean)=>{
 const restored=restoreHillRigidSession(config,undefined,'[]');assert(restored);
 const w=restored.session,actions:HillAction[]=[{type:'start'}];assert(w.apply(actions[0]));
 let gRear=0,gFront=0,one=0,both=0,fly=0,impulse=0,minLength=999,maxLength=0,speed=0,angle=0,maxSlip=0;
 while(w.state.phase==='driving'){
  const speedAbs=Math.abs(w.state.vx);
  const grade=hillRigidGround(config,w.state.x+2)-hillRigidGround(config,w.state.x-2);const control={gas:!modulated||speedAbs<(grade>.15?10.5:8.5),brake:modulated&&grade<-.3&&speedAbs>11,nitro:false};
  assert(appendHillTick(actions,control));w.step(control);
  const s=w.state,r=s.rigid!;gRear+=Number(r.rear.grounded);gFront+=Number(r.front.grounded);one+=Number(r.rear.grounded!==r.front.grounded);both+=Number(r.rear.grounded&&r.front.grounded);fly+=Number(!r.rear.grounded&&!r.front.grounded);
  impulse=Math.max(impulse,r.rear.landingImpulse,r.front.landingImpulse);minLength=Math.min(minLength,r.rear.suspensionLength,r.front.suspensionLength);maxLength=Math.max(maxLength,r.rear.suspensionLength,r.front.suspensionLength);maxSlip=Math.max(maxSlip,r.rear.slip,r.front.slip);speed=Math.max(speed,speedAbs);angle=Math.max(angle,Math.abs(s.angle));
 }
 const result={mode:modulated?'dosed':'full',phase:w.state.phase,distance:w.state.distance,ticks:w.state.ticks,x:w.state.x,y:w.state.y,angle,earned:w.state.earned,coins:w.garage.coins,gRear,gFront,one,both,fly,impulse,minLength,maxLength,speed,maxSlip};
 const final={state:w.state,garage:w.garage};w.dispose();const raw=encodeHillSession(config,actions);const replay=replayHill(config,undefined,raw);assert(replay);assert.deepEqual(replay.state,final.state);assert.deepEqual(replay.garage,final.garage);assert(readHillReplay(raw));
 console.log(result);
 assert(gRear>0&&gFront>0&&one>0,'independent wheel contacts');assert(maxLength-minLength>.06,'real suspension travel');assert(impulse>0);assert(result.distance>60,'actually travels real track');
 return {result,raw};
};
const full=stats(c,false),dosed=stats(c,true);assert.notDeepEqual(full.result,dosed.result);assert.equal(full.result.phase,'won');assert.equal(dosed.result.phase,'won');

const heavy:HillConfig={...c,rigid_tuning:{mass:20,center_x:.25,center_y:-.20,inertia:15,spring:400,damping:25,traction:.72}};
await prepareHillPhysics(heavy,backend);
const variants=(config:HillConfig,tires:number)=>{
 const restored=restoreHillRigidSession(config,{coins:30,engine:0,tires,nitro:0},'[]');assert(restored);const w=restored.session;assert(w.apply({type:'start'}));
 let load=0,slip=0,min=9,max=0;
 for(let i=0;i<600&&w.state.phase==='driving';i++){w.step({gas:true,brake:false,nitro:false});const r=w.state.rigid!;load+=r.front.load+r.rear.load;slip+=r.front.slip+r.rear.slip;min=Math.min(min,r.front.suspensionLength,r.rear.suspensionLength);max=Math.max(max,r.front.suspensionLength,r.rear.suspensionLength);}
 const s=w.state;w.dispose();return {distance:s.distance,load,slip,min,max};
};
const defaultVariant=variants(c,0),heavyVariant=variants(heavy,0),tireVariant=variants(c,4);
assert.notDeepEqual(defaultVariant,heavyVariant);assert.notDeepEqual(defaultVariant,tireVariant);
assert(Math.abs(heavyVariant.load-defaultVariant.load)>1000,'real changed axle load');
console.log({defaultVariant,heavyVariant,tireVariant});

// Pause/restore a real partial ride and retry after collecting. Old coin IDs may never be earned twice.
const a=restoreHillRigidSession(c,undefined,'[]')!;assert(a.session.apply({type:'start'}));
const partialActions:HillAction[]=[{type:'start'}];
for(let i=0;i<600;i++){a.session.step({gas:true,brake:false,nitro:false});assert(appendHillTick(partialActions,{gas:true,brake:false,nitro:false}));}
const partialRaw=encodeHillSession(c,partialActions),oldState=structuredClone(a.session.state),oldWallet=structuredClone(a.session.garage);
assert(oldState.claimed.length>0);
const b=restoreHillRigidSession(c,undefined,partialRaw)!;
assert.deepEqual(b.session.state,oldState);assert.deepEqual(b.session.garage,oldWallet);
for(let i=0;i<90;i++){a.session.step({gas:false,brake:true,nitro:false});b.session.step({gas:false,brake:true,nitro:false});assert(appendHillTick(partialActions,{gas:false,brake:true,nitro:false}));}
assert.deepEqual(a.session.state,b.session.state);console.log('brake',oldState.vx,b.session.state.vx,b.session.state.rigid?.rear.omega,b.session.state.rigid?.front.omega);assert(Math.abs(b.session.state.vx)<Math.abs(oldState.vx)*.6,'physical brake slows vehicle');
const beforeRetry={wallet:b.session.garage.coins,claimed:[...b.session.state.claimed]};assert(b.session.apply({type:'retry'}));partialActions.push({type:'retry'});
assert.equal(b.session.garage.coins,beforeRetry.wallet);assert.deepEqual(b.session.state.claimed,beforeRetry.claimed);
while(b.session.state.phase==='driving'){b.session.step({gas:true,brake:false,nitro:false});assert(appendHillTick(partialActions,{gas:true,brake:false,nitro:false}));}
assert.equal(b.session.state.phase,'won');assert.equal(b.session.garage.coins,60);assert.equal(new Set(b.session.state.claimed).size,12);
const retriedRaw=encodeHillSession(c,partialActions);assert.deepEqual(replayHill(c,undefined,retriedRaw)?.garage,b.session.garage);
assert.equal(replayHill(c,undefined,JSON.stringify([{type:'start'}])),null);
assert.equal(replayHill({...c,physics_profile:undefined,rigid_vehicle_art:undefined},undefined,retriedRaw),null);
const pose=b.session.renderState(.5);assert(pose.rigid&&Number.isFinite(pose.rigid.front.x));
a.session.dispose();b.session.dispose();
console.log('Real pause/replay/physical brake/retry: old claimed IDs retained, exact12 tokens/60 value once, old/new replay contracts isolated.');

// Same actual inputs feed the new rig; no input modality branches in simulation.
const neutral={gas:false,brake:false,nitro:false};
const keyboard=readHillControls(new Set(['ArrowUp']),neutral,false,null);
const touch=readHillControls(new Set(),{...neutral,gas:true},false,null);
const pad={buttons:Array.from({length:10},(_,i)=>({pressed:i===7,value:i===7?1:0,touched:i===7})),axes:[],connected:true} as unknown as Gamepad;
const controller=readHillControls(new Set(),neutral,false,pad);
assert.deepEqual(keyboard,touch);assert.deepEqual(keyboard,controller);
const controlStates=[];
for(const input of [keyboard,touch,controller]){
 const w=restoreHillRigidSession(c,undefined,'[]')!.session;assert(w.apply({type:'start'}));
 for(let i=0;i<180;i++)w.step(input);controlStates.push(w.state);w.dispose();
}
assert.deepEqual(controlStates[0],controlStates[1]);assert.deepEqual(controlStates[0],controlStates[2]);

// Existing release-bound synchronous journal finalization: no trusted client wallet, same completed log only once.
const release='c1ad9647ca7702be4549a937cfc244ca',episode='6a1c23f68117dc803a42e6d9a0a10ac2';
const rules={buildings:{},missions:{[episode]:{eventCount:1,eventTypes:['hill_climb'],objectives:[{type:'completed'}],optional:true,hillClimbs:{0:c}}}};
await preparePhysicsRules(rules);assert.equal(loaderCalls,1);
const getRules=(id:string)=>id===release?rules:null;
const base={state:{...EMPTY_SAVEGAME_STATE,worldProgress:{...EMPTY_SAVEGAME_STATE.worldProgress,releaseId:release}},episodeId:null,nodeId:null,revision:0,updatedAt:''};
let entry={format:1,account:1,profile:1,world:'lab',base,actions:[],local:{state:base.state,episodeId:null,nodeId:null},packet:null,conflicts:[],touchedAt:''};
const go=(input:unknown)=>{const out=append(entry,[input],getRules,1000);assert(out.result.ok,JSON.stringify(out.result));entry=out.entry;};
go({type:'run_started',profileId:'profile',episodeId:episode,releaseId:release,eventCount:1,resume:false,expected:null,runId:'probe-hill-rigid',attempt:1});
let run=entry.local.state.run!;
go({type:'run_saved',expected:tokenOf(run),run:{...run,cursor:{version:1,phase:'playing',round:0,interaction:{hillState:retriedRaw}}}});
assert.equal(decodeState(encodeState(entry.local.state)).run?.cursor?.interaction?.['hillState'],retriedRaw);
assert.equal(entry.local.state.worldProgress.hillGarages?.labor_traktor,undefined);
run=entry.local.state.run!;
const next={...recordOutcome(run,{kind:'story'}),cursor:{version:1,phase:'playing',round:0}};
const forged={type:'run_saved',expected:tokenOf(run),run:next,hillGarage:{garage_id:'labor_traktor',session:partialRaw}};
assert(!append(entry,[forged],getRules,1000).result.ok,'cannot award from different partial replay');
const terminal={type:'run_saved',expected:tokenOf(run),run:next,hillGarage:{garage_id:'labor_traktor',session:retriedRaw}};
go(terminal);
assert.equal(entry.local.state.worldProgress.hillGarages?.labor_traktor.coins,60);
assert(!append(entry,[terminal],getRules,1000).result.ok,'same terminal token rejected');
assert.deepEqual(journalReplay(base,entry.actions,getRules).local,entry.local);
console.log('Real release preloader, identical touch/mouse/keyboard/controller mapping, savegame/journal terminal coin award exactly once PASS.');

// Canvas transform probe: fake image objects stand in only for the not-yet-produced registered asset files.
// Calls exercise the actual renderer; this is not a visual-art or physical-device claim.
class FixtureImage {
  src='';complete=true;
  get naturalWidth(){return this.src.includes('missing')?0:this.src.includes('body')?670:this.src.includes('suspension')?64:256;}
  get naturalHeight(){return this.src.includes('body')?480:256;}
}
(globalThis as unknown as {Image:typeof FixtureImage}).Image=FixtureImage;
(globalThis as unknown as {window:{devicePixelRatio:number}}).window={devicePixelRatio:1};
const draws:{name:string;args:number[];translation:number[];rotation:number}[]=[];
let transform={translation:[0,0],rotation:0};const stack:typeof transform[]=[];
const context=new Proxy({},{
 get(_,key){
  if(key==='save')return()=>stack.push({translation:[...transform.translation],rotation:transform.rotation});
  if(key==='restore')return()=>{transform=stack.pop()!};
  if(key==='translate')return(x:number,y:number)=>{transform.translation=[transform.translation[0]+x,transform.translation[1]+y]};
  if(key==='rotate')return(a:number)=>{transform.rotation+=a};
  if(key==='drawImage')return(im:FixtureImage,...args:number[])=>draws.push({name:im.src,args,translation:[...transform.translation],rotation:transform.rotation});
  if(key==='createLinearGradient')return()=>({addColorStop:()=>{}});
  return()=>{};
 },set(){return true;}
});
const canvas={clientWidth:720,clientHeight:480,width:0,height:0,getContext:()=>context} as unknown as HTMLCanvasElement;
const rr=new HillRenderer(canvas,c,id=>id);assert(rr.rigidArtReady());
const vehicle=restoreHillRigidSession(c,undefined,full.raw)!.session,s=vehicle.state;rr.draw(s);
assert.equal(draws.filter(d=>d.name.startsWith('fixture-')).length,5,'four separate layers: suspension twice, body once, two tires');
const px=Math.max(11,Math.min(720/18,480/9.3,60));
const body=draws.find(d=>d.name==='fixture-body.png')!;assert.equal(body.args[2],c.rigid_vehicle_art!.body_width*px);assert.equal(body.args[0],-body.args[2]*c.rigid_vehicle_art!.body_pivot.x);
assert(Math.abs(body.rotation+s.angle)<1e-9);
for(const [id,wheel] of [['fixture-rear.png',s.rigid!.rear],['fixture-front.png',s.rigid!.front]] as const){
 const drawn=draws.find(d=>d.name===id)!;assert.equal(drawn.args[2],2*wheel.radius*px);assert.equal(drawn.args[0],-drawn.args[2]/2);
 const dx=(wheel.x-s.x)*px,dy=-(wheel.y-s.y)*px;assert(Math.abs(drawn.translation[0]-body.translation[0]-dx)<1e-7);assert(Math.abs(drawn.translation[1]-body.translation[1]-dy)<1e-7);
 assert(Math.abs(drawn.rotation+wheel.angle)<1e-9);
}
const springs=draws.filter(d=>d.name==='fixture-suspension.png');
for(const [i,w] of [s.rigid!.rear,s.rigid!.front].entries())assert(Math.abs(springs[i].args[3]-w.suspensionLength*px)<1e-7);
vehicle.dispose();
const badArt={...c,vehicle_asset_id:'legacy-baked.png',rigid_vehicle_art:{...c.rigid_vehicle_art!,body_asset_id:'missing-body.png'}};
const missing=new HillRenderer(canvas,badArt,id=>id);assert(missing.rigidArtFailed());assert(!missing.rigidArtReady());draws.length=0;missing.draw(s);
assert(!draws.some(d=>d.name==='legacy-baked.png'),'missing rigid asset cannot render legacy baked vehicle');
console.log('Actual renderer transform calls match physical body pivot, wheel centres/radii/rotation and suspension length; fixture-only art.');
const longLab:HillConfig={...c,track:roughLabTrack.lab,rigid_tuning:{suspension_travel:1.15,spring:240,damping:15}};
await prepareHillPhysics(longLab,backend);
const longLabResult=stats(longLab,true);
assert.equal(longLabResult.result.phase,'won');assert.equal(longLabResult.result.earned,60);
assert(longLabResult.result.maxLength-longLabResult.result.minLength>full.result.maxLength-full.result.minLength+.12);
const artTrailer:HillConfig={...longLab,rigid_vehicle_art:{...longLab.rigid_vehicle_art!,mount_extension:{rear:.10,front:.20}},rigid_trailer:{body_asset_id:'fixture-trailer-body.png',tire_asset_id:'fixture-trailer-wheel.png',suspension_asset_id:'fixture-trailer-suspension.png',body_pivot:{x:.5,y:.5},body_width:3,mount_extension:.20},
 rigid_rider:{sprite:'fixture-rider.png',anchor:{x:-.67,y:.95},pivot:{x:.5,y:.8},width:.72}};
await prepareHillPhysics(artTrailer,backend);
const tv=restoreHillRigidSession(artTrailer,undefined,'[]')!.session;
assert(tv.apply({type:'start'}));for(let i=0;i<180;i++)tv.step({gas:true,brake:false,nitro:false});
const tr=new HillRenderer(canvas,artTrailer,id=>id);assert(tr.rigidArtReady());draws.length=0;tr.draw(tv.state);
const tstate=tv.state.rigid!.trailer!,tb=draws.find(d=>d.name==='fixture-trailer-body.png')!,tw=draws.find(d=>d.name==='fixture-trailer-wheel.png')!,ab=draws.find(d=>d.name==='fixture-body.png')!,rider=draws.find(d=>d.name==='fixture-rider.png')!;
assert(Math.abs(tb.translation[0]-ab.translation[0]-(tstate.x-tv.state.x)*px)<1e-7&&Math.abs(tb.rotation+tstate.angle)<1e-9);
assert(Math.abs(tw.translation[0]-tb.translation[0]-(tstate.wheel.x-tstate.x)*px)<1e-7);
assert.equal(tw.args[2],2*tstate.wheel.radius*px);assert.deepEqual(rider.translation,ab.translation);assert.equal(rider.rotation,ab.rotation);
const tspring=draws.find(d=>d.name==='fixture-trailer-suspension.png')!;
assert(Math.abs(tspring.args[3]-(tstate.wheel.suspensionLength+.20)*px)<1e-7);
function actualSpringEnd(draw:typeof tspring,wheel:typeof tstate.wheel){
 const x=draw.translation[0]-Math.sin(draw.rotation)*draw.args[3],y=draw.translation[1]+Math.cos(draw.rotation)*draw.args[3];
 assert(Math.abs(x-tw.translation[0]-(wheel.axle.x-tstate.wheel.x)*px)<1e-7);
 assert(Math.abs(y-tw.translation[1]+(wheel.axle.y-tstate.wheel.y)*px)<1e-7);
}
actualSpringEnd(tspring,tstate.wheel);
const rigSprings=draws.filter(d=>d.name==='fixture-suspension.png');
for(const [i,w] of [tv.state.rigid!.rear,tv.state.rigid!.front].entries()){
 assert(Math.abs(rigSprings[i].args[3]-(w.suspensionLength+(i?.20:.10))*px)<1e-7);
 actualSpringEnd(rigSprings[i],w);
}
tv.dispose();console.log('PASS extended Lab suspension and separately registered trailer body/wheel/spring plus driver seat renderer transforms.');
