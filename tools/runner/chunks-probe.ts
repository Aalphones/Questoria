import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {compileRunnerConfig,isRunnerConfig,startRunner,advance,validTroopRestore,type RunnerAuthoringConfig} from '../../frontend/src/app/features/events/runner/runner.rules';
const fixtures=[];
for(const profile of ['ground','flight','troop'] as const){
 const pickup={lane:1,kind:profile==='flight'?'ring':'pickup',amount:2,resource_id:'ore',...profile==='flight'?{altitude:1}:{}};
 const foe={lane:1,kind:'enemy',amount:1};const second=profile==='troop'?foe:{lane:0,kind:'block',...profile==='flight'?{altitude:1}:{}};
 const c:any={profile,title:'Chunk '+profile,length:160,speed:6,health:3,required_collect:3,...profile==='troop'?{initial_troop:50,required_enemies:1}:{},course:{seed:42,chunks:[{id:'intro',phase:'intro',length:32,rows:[]},{id:'a',phase:'body',length:48,rows:[{at:12,pieces:[pickup]},{at:30,pieces:[second]}]},{id:'b',phase:'body',length:48,rows:[{at:12,pieces:[{...pickup,amount:3}]},{at:30,pieces:[second]}]},{id:'recovery',phase:'recovery',length:40,rows:[{at:18,pieces:[{...pickup,amount:1}]}],checkpoints:[30]},{id:'finish',phase:'finish',length:40,rows:[]}],sequence:['intro',['a','b'],'recovery','finish']}};
 assert(isRunnerConfig(c));const compiled=compileRunnerConfig(c)!;assert.deepEqual(compiled.rows.map(r=>r.at),[44,62,98]);assert.deepEqual(compiled.checkpoints,[110]);assert.deepEqual(compileRunnerConfig(c),compiled);
 let state=startRunner(compiled);let partial:any;for(let i=0;i<10000&&state.result==='running';i++){state=advance(compiled,state,[]);if(i===140)partial=JSON.parse(JSON.stringify(state));}assert.equal(state.result,'success',profile);assert(state.pickups>=3);assert.equal(state.hits,0);assert(partial);assert(validTroopRestore(compiled,partial));while(partial.result==='running')partial=advance(compiled,partial,[]);assert.deepEqual(partial,state);
 const bad=structuredClone(c);bad.course.sequence[2]='finish';assert.equal(compileRunnerConfig(bad),null);const overlap=structuredClone(c);overlap.course.chunks[1].rows[1].at=13;assert.equal(compileRunnerConfig(overlap),null);const illegal=structuredClone(c);illegal.course.chunks[2].rows[0].pieces=[{lane:0,kind:'block'},{lane:1,kind:'block'},{lane:2,kind:'block'}];assert.equal(compileRunnerConfig(illegal),null);const unfair=structuredClone(c);unfair.course.chunks[2].length=49;assert.equal(compileRunnerConfig(unfair),null);const objective=structuredClone(c);objective.required_collect=1000;assert.equal(compileRunnerConfig(objective),null);const length=structuredClone(c);length.length=161;assert.equal(compileRunnerConfig(length),null);const both={...c,rows:compiled.rows};assert.equal(compileRunnerConfig(both),null);fixtures.push({config:c,compiled,state});
 console.log(profile,'deterministic compiled, actual completion, exact checkpoint replay and malformed rejection PASS');
}
fs.writeFileSync(process.argv[2]??join(tmpdir(),'questoria-runner-chunks-fixtures.json'),JSON.stringify(fixtures));
