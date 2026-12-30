const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({stdin:{contents:"export * from './services/strategy-core/simulation';",resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const mod={exports:{}};new Function('module','exports',result.outputFiles[0].text)(mod,mod.exports);const r=mod.exports;
const fixtures=require('./labor/rest-fixtures.json').levels;
for(const {key,config:c} of fixtures){
 assert(r.isStrategyConfig(c),'invalid config '+key);let s=r.initialStrategy(c);assert.deepEqual(r.restoreStrategy(c,JSON.stringify(s)),s,'start restore '+key);
 const issue=cmd=>{const n=r.command(c,s,{...cmd,seq:s.sequence+1});assert(n.ok,'command '+key+': '+JSON.stringify(n));s=n.state;};
 if(key==='factions_lab'){issue({kind:'faction_pact',target:'enemy',relation:'allied'});issue({kind:'faction_pact',target:'ai2',relation:'allied'});}
 if(key==='large_crossing_lab'){for(let i=0;i<6;i++)issue({kind:'move',troop:'group'+i,x:20+i%3,y:7+Math.floor(i/3)});}
 if(key==='ability_windup_lab'){issue({kind:'ability',troop:'hero',type:'focus',target:'target'});}
 while(s.phase==='active'&&s.tick<c.duration_ticks)s=r.advanceStrategy(c,s);
 console.log(key,s.phase,s.tick,s.scenario?.goals??'');
 assert.equal(s.phase,'won',key+' must have a real short solution');
 assert.deepEqual(r.restoreStrategy(c,JSON.stringify(s)),s,'end restore '+key);
 fs.writeFileSync('/tmp/questoria-rest-labor-'+key+'.json',JSON.stringify(s));
}
