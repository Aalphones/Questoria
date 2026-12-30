const assert=require('node:assert/strict');
const path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({stdin:{contents:"export * from './services/strategy-core/simulation';",resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const mod={exports:{}};new Function('module','exports',result.outputFiles[0].text)(mod,mod.exports);const m=mod.exports;
const fixtures=require('./labor/fixtures.json').levels;
for(const f of fixtures){assert(m.isStrategyConfig(f.config),f.key);const s=m.initialStrategy(f.config);assert(s.phase==='active',f.key);assert.deepEqual(m.restoreStrategy(f.config,JSON.stringify(s)),s,f.key);}
function run(key,commands){
 const c=fixtures.find(f=>f.key===key).config;let s=m.initialStrategy(c);
 const tick=n=>{for(let i=0;i<n&&s.phase==='active';i++)s=m.advanceStrategy(c,s)};
 const issue=(cmd)=>{const a=m.command(c,s,{...cmd,seq:s.sequence+1});assert(a.ok,key+JSON.stringify(a));s=a.state;};
 commands(issue,tick,()=>s);
 assert.equal(s.phase,'won',key+' terminal: '+s.phase+' '+JSON.stringify(s.scenario));
 assert.deepEqual(m.restoreStrategy(c,JSON.stringify(s)),s);
 console.log(key,'won in',s.tick/20,'seconds');
}
run('campaign_lab',(issue,tick)=>{issue({kind:'encounter',troop:'hero',type:'guide',choice:'help'});issue({kind:'research',type:'tools'});issue({kind:'move',troop:'hero',x:5,y:4});tick(180);});
run('terrain_transport_lab',(issue,tick,state)=>{issue({kind:'embark',carrier:'boat',passengers:['shore']});issue({kind:'move',troop:'boat',x:4,y:5});tick(50);issue({kind:'disembark',carrier:'boat',passengers:['shore']});tick(200);});
run('terrain_operations_lab',(issue,tick)=>{issue({kind:'move',troop:'hero',x:3,y:4});tick(12);issue({kind:'terrain_action',troop:'hero',operation:'crossing',x:4,y:4});issue({kind:'move',troop:'hero',x:5,y:4});tick(30);issue({kind:'terrain_action',troop:'dig',operation:'dig',x:2,y:6});issue({kind:'move',troop:'dig',x:2,y:6});tick(100);});
run('construction_lab',(issue,tick)=>{issue({kind:'build',type:'farm',x:3,y:0,rotation:90});tick(1);issue({kind:'building_upgrade',structure:'spawn-1',to:'farm2'});tick(250);});
run('area_ability_lab',(issue,tick,state)=>{issue({kind:'ability_area',troop:'hero',type:'storm',x:4,y:2});tick(20);if(state().phase==='active'&&state().troops.some(u=>u.id==='foe-b'))issue({kind:'ability_area',troop:'hero',type:'storm',x:4,y:2});tick(200);});
console.log('All 19 configurations validated and checkpoint round-tripped.');
