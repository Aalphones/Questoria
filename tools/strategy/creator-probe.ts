import {readFileSync} from 'node:fs';
import {runStrategyProbe} from '../../frontend/src/app/services/strategy-core/creator-probe';
const config=JSON.parse(readFileSync('tools/strategy/faction-4-fixture.json','utf8'));
delete config.factions;delete config.development;delete config.research;config.starting_units=config.starting_units.slice(0,2);config.starting_buildings=config.starting_buildings.slice(0,2);
const plan={steps:[{kind:'move' as const,troop:'guard0',x:3,y:1},{kind:'advance' as const,ticks:20},{kind:'train' as const,type:'not_real',structure:'not_real'},{kind:'advance' as const,ticks:40}]};
const a=await runStrategyProbe(config,plan),b=await runStrategyProbe(config,plan);
if(JSON.stringify(a)!==JSON.stringify(b)||!a.replay_ok||a.tick!==60||a.sequence!==1||a.rejected.length!==1)throw Error(JSON.stringify(a));
console.log('PASS actual authored fixture creator plan deterministic, illegal train rejected, replay identical',JSON.stringify(a));
