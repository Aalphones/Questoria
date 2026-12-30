import assert from 'node:assert/strict';
import {
  isHillConfig,isHillGarage,hillGarage,hillGround,hillCoinsNear,readyHill,stepHill,applyHillAction,
  appendHillTick,replayHill,readHillReplay,upgradeCost
} from '../../frontend/src/app/features/events/hill-climb/hill.rules.ts';

const track=[[0,0],[20,0],[38,6],[44,7],[49,3],[68,2],[92,12],[100,12],[106,7],[127,4],[148,10],[172,3],[205,12],[220,9]].map(([x,y])=>({x,y}));
const coins=[12,23,36,47,63,82,103,127,148,169,195,211].map(x=>({x,y:1.2,value:2}));
const c={question:'Fahre über die Hügel.',garage_id:'tractor',track,coins,goal:220,max_ticks:3600,initial_coins:30,allow_upgrades:true};
assert(isHillConfig(c));
assert(!isHillConfig({...c,garage_id:'__proto__'}));
assert(!isHillConfig({...c,garage_id:'123'}));
assert(!isHillConfig({...c,track:[{x:0,y:0},{x:0,y:0}]}));
assert(!isHillConfig({...c,initial_upgrades:{engine:9}}));
assert(isHillGarage(hillGarage(c)));
assert(!isHillGarage({...hillGarage(c),cheat:1}));
assert.equal(hillGarage({...c,initial_upgrades:{engine:2}},undefined).engine,2);
assert.equal(hillGarage({...c,initial_upgrades:{engine:2}},hillGarage(c)).engine,0);
const input={gas:true,brake:false,nitro:false};
function ride(config,prior=undefined,upgrades=[],control=()=>input) {
 const initial=hillGarage(config,prior);let next={state:readyHill(config,initial),garage:initial};
 const actions=[];
 for(const part of upgrades){const a={type:'upgrade',part};actions.push(a);next=applyHillAction(config,next.garage,next.state,a);assert(next);}
 const begin={type:'start'};actions.push(begin);next=applyHillAction(config,next.garage,next.state,begin);
 let airborne=0,speed=0, boost=0;
 while(next.state.phase==='driving'){
  const move=control(next.state);assert(appendHillTick(actions,move));
  next=stepHill(config,next.garage,next.state,move);
  if(!next.state.grounded)airborne++;if(next.state.boost)boost++;speed=Math.max(speed,next.state.vx);
 }
 const raw=JSON.stringify(actions), replay=replayHill(config,prior,raw);
 assert(replay);assert.deepEqual(replay.state,next.state);assert.deepEqual(replay.garage,next.garage);
 return { ...replay,airborne,speed,boost,raw };
}
const lab=ride(c);assert(lab.won);assert(lab.state.ticks/60>=20&&lab.state.ticks/60<=40);
assert(lab.airborne>0);assert(lab.state.claimed.length>0);assert(lab.garage.coins>30);assert(new Set(lab.state.claimed).size===lab.state.claimed.length);
const improved=ride(c,undefined,['engine','nitro'],()=>({...input,nitro:true}));assert.equal(improved.garage.engine,1);assert.equal(improved.garage.nitro,1);assert(improved.boost>0);assert(improved.speed>lab.speed);
assert.equal(replayHill({...c,allow_upgrades:false},undefined,JSON.stringify([{type:'upgrade',part:'engine'}])),null);
assert.equal(replayHill(c,undefined,JSON.stringify([...lab.actions,{type:'retry'}])),null);
assert.equal(replayHill(c,undefined,JSON.stringify([...lab.actions,{type:'drive',ticks:1,...input}])),null);
const after=upgradeCost(lab.garage,'tires');
const updated=replayHill(c,undefined,JSON.stringify([...lab.actions,{type:'upgrade',part:'tires'}]));
assert(updated?.won);assert.equal(updated.garage.coins,lab.garage.coins-after);
assert(!readHillReplay('[{"type":"drive","ticks":601,"gas":true,"brake":false,"nitro":false}]'));
assert(!readHillReplay('[{"type":"start","wallet":1000000}]'));
assert(!readHillReplay('[{"type":"upgrade","part":"coins"}]'));
assert(!readHillReplay('["bad"]'));
// Exhaustion / earned coin conservation across a retry.
const short={...c,max_ticks:600,goal:220};
const failed=ride(short);assert.equal(failed.state.phase,'crashed');assert(failed.garage.coins>30);
const retry=replayHill(short,undefined,JSON.stringify([...failed.actions,{type:'retry'}]));
assert.equal(retry.state.phase,'driving');assert.deepEqual(retry.state.claimed,failed.state.claimed);assert.equal(retry.garage.coins,failed.garage.coins);
// Endlessly mirrored curves are continuous at joins, every reward ID remains unique,
// and a safety end/rollover is not a distance win or a retryable same-round action.
const endless={...c,mode:'endless',max_ticks:3600};
for(const seam of [220,440,660])assert(Math.abs(hillGround(endless,seam-.001)-hillGround(endless,seam+.001))<.01);
const endlessRide=ride(endless);assert.equal(endlessRide.state.phase,'crashed');assert(!endlessRide.won);assert(endlessRide.state.distance>220);
const repeated=hillCoinsNear(endless,0,660);assert.equal(new Set(repeated.map(v=>v.id)).size,repeated.length);
assert.equal(replayHill(endless,undefined,JSON.stringify([...endlessRide.actions,{type:'retry'}])),null);
const steepTrack=[[0,0],[20,0],[35,4],[38,6],[43,-1],[60,-2],[79,5],[83,6],[90,-3],[125,-1],[160,0]].map(([x,y])=>({x,y}));
const rollover=ride({...c,track:steepTrack,goal:160,coins:[],initial_upgrades:{engine:5,nitro:5}});
assert(rollover.state.phase==='crashed'&&rollover.state.tipping>=12&&rollover.state.ticks<3600);
const coasting=ride({ ...c,max_ticks:900 },undefined,[],()=>({gas:false,brake:false,nitro:false}));assert(coasting.state.distance<10);
console.log('hill-climb deterministic replay, time safety, rewards, upgrades, seams and motion verified:',{
  laboratorySeconds:lab.state.ticks/60,airborneTicks:lab.airborne,coinCount:lab.state.claimed.length,
  upgradedPeakKmh:Math.round(improved.speed*3.6),endlessDistance:Math.round(endlessRide.state.distance)
});
