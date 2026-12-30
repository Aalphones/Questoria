const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({stdin:{contents:"export * from './services/strategy-core/simulation';export * from './services/strategy-core/factions';export * from './services/strategy-core/development';",resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const bundle={exports:{}};new Function('module','exports',result.outputFiles[0].text)(bundle,bundle.exports);const r=bundle.exports;
for(const n of [4,8]){
 const c=JSON.parse(fs.readFileSync(path.join(__dirname,'faction-'+n+'-fixture.json'),'utf8'));
 assert(r.isStrategyConfig(c),'config '+n);const initial=r.initialStrategy(c);let s=initial;
 assert.equal(Object.keys(s.factions.bots).length,n-1);assert.equal(r.partyRelation(s,'player','ai3'),'allied');assert.equal(r.partyRelation(s,'enemy','ai2'),'neutral');
 assert(!r.canSee(c,s,'player',{x:19,y:0}));assert(!r.canSee(c,s,'enemy',s.troops.find(u=>u.side==='ai3')));assert(r.canSee(c,s,'player',s.troops.find(u=>u.side==='ai3')));
 assert(!r.hostile(s,'player','ai3'));assert(!r.hostile(s,'enemy','ai2'));assert(r.hostile(s,'ai2','ai3'));
 const denied=r.command(c,s,{kind:'move',seq:1,troop:'guard1',x:0,y:0});assert(!denied.ok);
 assert(!r.command(c,s,{kind:'train',seq:1,structure:'base2',type:c.units[0].id}).ok);
 let d=r.command(c,s,{kind:'faction_pact',seq:1,target:'enemy',relation:'allied'});assert(d.ok);s=d.state;assert(!r.hostile(s,'player','enemy'));
 const sources=new Set(),cross=new Set();
 for(let i=0;i<130&&s.phase==='active';i++){s=r.advanceStrategy(c,s);for(const bolt of s.bolts){sources.add(bolt.side);const victim=[...s.troops,...s.structures].find(e=>e.id===bolt.target);if(victim){assert(r.hostile(s,bolt.side,victim.side));if(bolt.side!=='player'&&victim.side!=='player')cross.add(bolt.side+':'+victim.side);}}}
 assert(s.phase==='active');assert.equal(s.history.length,1);assert(!s.opponent&&!s.enemyResources);
 for(const p of c.factions.parties.filter(x=>x.profile)){const b=s.factions.bots[p.side];assert(b.brain.decisions>0,p.side);assert(b.resources.supply>=0);assert(s.structures.some(e=>e.side===p.side&&e.id.startsWith('spawn-')),p.side+' actual construction');assert(s.troops.some(e=>e.side===p.side&&e.id.startsWith('spawn-')),p.side+' actual training');}
 assert(cross.size>0,'actual inter-AI combat');assert.deepEqual(r.restoreStrategy(c,JSON.stringify(s)),s);
 const forged=structuredClone(s);forged.factions.bots.ai2.resources.supply++;assert.equal(r.restoreStrategy(c,JSON.stringify(forged)),null);
 const invalid=structuredClone(c);invalid.factions.parties[1].side='player';assert(!r.isStrategyConfig(invalid));
 const unknown=structuredClone(c);unknown.starting_units[1].side='bogus';assert(!r.isStrategyConfig(unknown));
 fs.writeFileSync('/tmp/questoria-faction-'+n+'-checkpoint.json',JSON.stringify(s));
 console.log(n+' parties: real independent construction/training/ledgers, inter-AI attacks '+JSON.stringify([...cross])+', symmetric diplomacy/vision, exact replay and ownership/tamper rejection');
}
