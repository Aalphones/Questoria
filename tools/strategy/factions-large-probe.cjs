const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({stdin:{contents:"export * from './services/strategy-core/simulation';export * from './services/strategy-core/factions';",resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const bundle={exports:{}};new Function('module','exports',result.outputFiles[0].text)(bundle,bundle.exports);const r=bundle.exports;
const stressTicks=Math.max(80,Math.min(6000,Number(process.env.STRATEGY_STRESS_TICKS)||80));
for(const n of [4,8]){
 const c=JSON.parse(fs.readFileSync(path.join(__dirname,'faction-'+n+'-fixture.json'),'utf8'));
 c.id='multi_large_'+n;c.scale='large';c.columns=c.rows=128;c.duration_ticks=Math.max(1200,stressTicks);c.sandbox=true;c.goal={kind:'defeat'};c.starting_buildings=[];c.starting_units=[];c.protect='base0_0';c.units[0].health=1000;c.units[0].damage=2;c.units[0].range=2;c.units[0].move_ticks=12;c.factions.vision={unit_range:6,building_range:6,share_team:true};c.factions.relations=[];
 c.factions.parties.forEach((p,i)=>{
  const x=8+(i%4)*27,y=10+Math.floor(i/4)*34;
  const buildings=Math.floor(100/n)+(i<100%n?1:0),troops=Math.floor(200/n)+(i<200%n?1:0);
  // <=40 authored per-bot caps mean full occupancy cannot produce extra actors; AI uses actual movement.
  if(p.profile){p.profile.max_buildings=Math.min(buildings,40);p.profile.max_units=Math.min(troops,40);p.profile.think_ticks=18+i;p.profile.aggression=75;p.profile.risk=100;delete p.profile.building_targets;delete p.profile.unit_targets;}
  for(let j=0;j<buildings;j++)c.starting_buildings.push({id:'base'+i+'_'+j,type:c.buildings[0].id,side:p.side,x:x+j%6,y:y+Math.floor(j/6)});
  for(let j=0;j<troops;j++)c.starting_units.push({id:'troop'+i+'_'+j,type:c.units[0].id,side:p.side,x:x+j%8,y:y+7+Math.floor(j/8)});
 });
 assert.equal(c.starting_buildings.length,100);assert.equal(c.starting_units.length,200);assert(r.isStrategyConfig(c));let s=r.initialStrategy(c);const times=[];let moved=false;for(let i=0;i<stressTicks;i++){const t=performance.now();s=r.advanceStrategy(c,s);times.push(performance.now()-t);}
 for(const b of Object.values(s.factions.bots))assert(b.brain.decisions>0);
 moved=s.troops.some(u=>u.side!=='player'&&(c.starting_units.find(x=>x.id===u.id).x!==u.x||c.starting_units.find(x=>x.id===u.id).y!==u.y));assert(moved);
 const raw=JSON.stringify(s);assert(raw.length<=180000);assert.deepEqual(r.restoreStrategy(c,raw),s);times.sort((a,b)=>a-b);
 console.log(JSON.stringify({parties:n,columns:128,rows:128,buildings:s.structures.length,troops:s.troops.length,ticks:s.tick,bytes:raw.length,p95:times[Math.floor(times.length*.95)],max:times.at(-1),independentBots:Object.keys(s.factions.bots).length}));
}
