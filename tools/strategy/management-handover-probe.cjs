const esbuild=require('../../frontend/node_modules/esbuild');const r=esbuild.buildSync({stdin:{contents:"export * from './services/strategy-core/simulation';",resolveDir:require('node:path').resolve(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});const x={exports:{}};new Function('module','exports',r.outputFiles[0].text)(x,x.exports);const m=x.exports,assert=require('node:assert/strict');
const c=structuredClone(require('../../data/_authoring/schemas/v2/mechanics.json').mechanics.strategy_simulation.examples.management_restaurant.operations[0].definition.events[0].config);c.goal.amount=10000;c.duration_ticks=3000;
const offer=c.management.offers[0];offer.role='server';offer.servers=1;
c.management.arrivals=[{...c.management.arrivals[0],start_tick:1,groups:1,size:2,every_ticks:1}];
c.management.profiles=c.management.profiles.map(p=>({...p,max_visits:1}));
c.operations={handover_ticks:20,day_ticks:3000,currency:'cash',roles:[{id:'server',label:'Bedienung'}],staff:[{id:'early',label:'Früh',role:'server',home:offer.site,shifts:[{start:0,end:160}],max_fatigue:1000},{id:'late',label:'Spät',role:'server',home:offer.site,shifts:[{start:140,end:3000}],max_fatigue:1000}]};
assert(m.isStrategyConfig(c));let s=m.initialStrategy(c),overlap=false,restored=false,first=0;
for(let i=0;i<600;i++){
 s=m.advanceStrategy(c,s);
 if(s.management.jobs.length&&!first)first=s.tick;
 if(s.operations.handovers.length){overlap=true;assert(s.operations.workers.every(w=>w.reservedBy===s.operations.handovers[0].owner));if(!restored){assert.deepEqual(m.restoreStrategy(c,JSON.stringify(s)),s);restored=true;}}
}
assert(overlap&&restored&&s.management.served===2);assert.equal(s.management.ledger.filter(x=>x.kind==='income'&&x.ref.startsWith('service-')).length,1);assert.deepEqual(m.restoreStrategy(c,JSON.stringify(s)),s);
console.log('Integrated real restaurant service: started at tick '+first+', overlapping shift takeover, one guest group, one earned receipt, exact active and final restore.');
