import {strict as assert} from 'node:assert';
import {readFileSync,writeFileSync} from 'node:fs';
import {isStrategyConfig,initialStrategy,advanceStrategy,restoreStrategy} from '../../frontend/src/app/services/strategy-core/simulation';
const c=JSON.parse(readFileSync('tools/strategy/terrain-example4.json','utf8'));
c.scenario={goals:[{id:'win',label:'Überleben',kind:'time',amount:100}],win:'win',triggers:[
  {id:'badland',at:1,max:1,action:{kind:'reinforce',type:'guard',side:'player',at:{x:4,y:1},label:'Land auf Wasser'}},
  {id:'boat',at:1,max:1,action:{kind:'reinforce',type:'ship',side:'player',at:{x:4,y:2},label:'Boot'}},
  {id:'badwidth',at:1,max:1,action:{kind:'reinforce',type:'scout',side:'player',at:{x:9,y:6},label:'Rand'}},
  {id:'guard',at:1,max:1,action:{kind:'reinforce',type:'guard',side:'player',at:{x:2,y:4},label:'Verstärkung'}}
]};
assert(isStrategyConfig(c));let s=initialStrategy(c);s=advanceStrategy(c,s);
assert.equal(s.scenario.triggerCounts.badland,undefined);assert.equal(s.scenario.triggerCounts.badwidth,undefined);assert.equal(s.scenario.triggerCounts.boat,1);assert.equal(s.scenario.triggerCounts.guard,1);
const reinforced=s.troops.find(u=>u.id.startsWith('spawn-')&&u.type==='guard');assert(reinforced&&reinforced.level===0&&reinforced.targetLevel===0&&reinforced.ammo===4);
assert.deepEqual(restoreStrategy(c,JSON.stringify(s)),s);
writeFileSync('/tmp/integrated-scenario-state.json',JSON.stringify(s));
console.log('Scenario reinforcement honors terrain movement/width and initializes level/ammo; deterministic replay passes');
