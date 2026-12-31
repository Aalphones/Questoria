import {strict as assert} from 'node:assert';
import {advance,isRunnerConfig,runnerEncounter,startRunner,type Command,type RunnerConfig,type RunnerState} from '../../frontend/src/app/features/events/runner/runner.rules';
import {RunnerMotion} from '../../frontend/src/app/features/events/runner/runner-projection';

// The actual Mühlenplatz layout (90m, five out of seven reachable rows).
// Media IDs intentionally omitted: collisions must never depend on artwork.
const heimat:RunnerConfig={profile:'ground',title:'Mühlenplatz',length:90,speed:5,health:5,required_collect:5,rows:[
  {at:12,pieces:[{lane:1,kind:'pickup',amount:1},{lane:0,kind:'pickup',amount:1}]},
  {at:24,pieces:[{lane:2,kind:'pickup',amount:1},{lane:0,kind:'block'}]},
  {at:36,pieces:[{lane:0,kind:'pickup',amount:1},{lane:1,kind:'pickup',amount:1}]},
  {at:48,pieces:[{lane:1,kind:'overhang'},{lane:2,kind:'pickup',amount:1}]},
  {at:60,pieces:[{lane:0,kind:'pickup',amount:1},{lane:1,kind:'pickup',amount:1}]},
  {at:72,pieces:[{lane:2,kind:'block'},{lane:1,kind:'pickup',amount:1}]},
  {at:84,pieces:[{lane:0,kind:'pickup',amount:1},{lane:2,kind:'pickup',amount:1}]}
]};
assert(isRunnerConfig(heimat));
function replay(route:readonly number[]):RunnerState{
  let state=startRunner(heimat);
  while(state.result==='running'){
    const row=heimat.rows[state.row],target=route[state.row]??state.lane,commands:Command[]=[];
    if(row&&row.at*100-state.distance<=400){
      for(let lane=state.lane;lane!==target;lane+=target>lane?1:-1)commands.push(target>lane?'right':'left');
    }
    state=advance(heimat,state,commands);
  }
  return state;
}
for(const [lane,count] of [4,4,3].entries()){
  const state=replay(Array(heimat.rows.length).fill(lane));
  assert.equal(state.result,'failed');assert.equal(state.pickups,count);
}
const good=replay([1,2,1,2,1,1,2]);
assert.equal(good.result,'success');assert.equal(good.pickups,7);assert.equal(good.hits,0);

const base:RunnerConfig={profile:'ground',title:'Collision',speed:4,length:24,health:5,rows:[
  {at:8,pieces:[{lane:0,kind:'pickup',amount:1,resource_id:'left'},{lane:1,kind:'pickup',amount:10,resource_id:'middle'},{lane:2,kind:'pickup',amount:100,resource_id:'right'}]}
]};
const previous=(distance:number,lane=1,altitude=1):RunnerState=>({...startRunner(base),distance,lane,altitude});
assert.equal(advance(base,previous(780),[]).pickups,10);
const early=advance(base,previous(795),['right']);assert.equal(early.pickups,10);assert.deepEqual(early.collected,{middle:10});
const centerGap=advance(base,previous(790),['right']);assert.equal(centerGap.pickups,0);assert.deepEqual(centerGap.collected,{});
const late=advance(base,previous(785),['right']);assert.equal(late.pickups,100);assert.deepEqual(late.collected,{right:100});
assert.equal(advance(base,previous(790,0),['right','right']).pickups,10); // swept lane 1, not final lane 2
assert.equal(advance(base,early,[]).pickups,10); // row retired once

// Collision and drawing share the exact same crossing coordinate.
const motion=new RunnerMotion(),old=previous(790);motion.reset(old);
const frame=motion.frame(centerGap,old,.5);
assert.equal(frame.distance,8);assert.equal(frame.lane,1.5);
assert.equal(runnerEncounter(base,old,centerGap.lane,centerGap.altitude,centerGap.distance,0),undefined);

const obstacle:RunnerConfig={...base,rows:[{at:8,pieces:[{lane:1,kind:'block'},{lane:2,kind:'pickup',amount:1}]}]};
assert.equal(advance(obstacle,previous(795),['right']).hits,1);
const dodge=advance(obstacle,previous(785),['right']);assert.equal(dodge.hits,0);assert.equal(dodge.pickups,1);
for(const [kind,command] of [['overhang','down'],['hurdle','up']] as const){
  const scene:RunnerConfig={...base,rows:[{at:8,pieces:[{lane:1,kind}]}]};
  assert.equal(advance(scene,previous(780),[]).hits,1);
  assert.equal(advance(scene,previous(780),[command]).hits,0);
}

const flight:RunnerConfig={...base,profile:'flight',rows:[{at:8,pieces:[
  {lane:1,altitude:1,kind:'ring',amount:1},{lane:1,altitude:2,kind:'ring',amount:8},{lane:2,altitude:1,kind:'ring',amount:9}
]}]};
assert.equal(advance(flight,previous(795),['up']).pickups,1);
assert.equal(advance(flight,previous(790),['up']).pickups,0);
assert.equal(advance(flight,previous(785),['up']).pickups,8);
assert.equal(advance(flight,previous(785),['right']).pickups,9);

const team:RunnerConfig={...base,profile:'troop',initial_troop:10,rows:[{at:8,pieces:[
  {lane:0,kind:'gate',operation:'add',amount:2},{lane:1,kind:'gate',operation:'multiply',amount:2},{lane:2,kind:'gate',operation:'subtract',amount:1}
]}]};
const ts=startRunner(team);
assert.equal(advance(team,{...ts,distance:795},['right']).troop,20);
assert.equal(advance(team,{...ts,distance:785},['right']).troop,9);
assert.equal(advance(team,{...ts,distance:790},['right']).gates,1);
console.log('Runner actual Heimat route, all fixed-lane failures, swept hitboxes/visual interpolation, flight, ground hazards and troop gate semantics PASS');
