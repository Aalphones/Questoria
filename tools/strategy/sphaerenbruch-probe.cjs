const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({stdin:{contents:`export * from './services/strategy-core/simulation';export * from './services/strategy-core/moba';export * from './services/strategy-core/development';export * from './services/strategy-core/session';`,resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const mod={exports:{}};new Function('module','exports',result.outputFiles[0].text)(mod,mod.exports);const m=mod.exports;
const c=JSON.parse(fs.readFileSync(path.join(__dirname,'sphaerenbruch-config.json'),'utf8'));
assert(m.isStrategyConfig(c),'production config invalid');
assert.equal(c.moba.selection.characters.length,20);
assert.equal(c.development.abilities.length,80);
// Prove every route/camp and both cores are on one connected walkable map.
const blocked=new Set(c.blocked.map(p=>p.x+':'+p.y)), queue=[c.moba.lanes[1].path[0]],seen=new Set();
for(let i=0;i<queue.length;i++){const p=queue[i],key=p.x+':'+p.y;if(seen.has(key)||blocked.has(key))continue;seen.add(key);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const x=p.x+dx,y=p.y+dy;if(x>=0&&y>=0&&x<c.columns&&y<c.rows&&!seen.has(x+':'+y))queue.push({x,y});}}
for(const p of [...c.moba.lanes.flatMap(l=>l.path),...c.moba.camps.map(c=>c.point),...c.starting_units])assert(seen.has(p.x+':'+p.y),'disconnected '+JSON.stringify(p));
const init=m.initialStrategy(c);
const pick=(type,position)=>{const r=m.command(c,init,{kind:'moba_pick',seq:1,troop:c.moba.player_hero,type,position});assert(r.ok,r.reason);return r.state};
for(const type of c.moba.selection.characters)for(const position of c.moba.selection.positions){
const s=pick(type,position.id);assert.equal(s.troops.find(u=>u.id===c.moba.player_hero).type,type);
for(const side of ['player','enemy']) assert.equal(new Set(s.troops.filter(u=>u.side===side).map(u=>u.type)).size,5);}
const activePlayer=process.argv.includes('--player');
let s=activePlayer?pick('liora','carry'):pick('fenrik','jungle'),st=performance.now(),times=[],maxTroops=0,signs={},maxBytes=0,prev;
while(s.phase==='active'){
if(activePlayer){
// A real player issues ordinary core commands to advance an unobstructed bot lane.
const hero=s.troops.find(u=>u.id===c.moba.player_hero);
if(hero && s.tick%30===0) {
  const cmd=(x)=>{const r=m.command(c,s,{seq:s.sequence+1,troop:hero.id,...x});if(r.ok)s=r.state;return r.ok};
  const towers=c.moba.lanes.find(l=>l.id==='bot').enemy_towers;
  const target=[...towers,'away'].map(id=>s.structures.find(b=>b.id===id)).find(Boolean);
  if(target) {
    const dist=(other)=>Math.abs(hero.x-other.x)+Math.abs(hero.y-other.y);
    if(dist(target)>4){const p={x:Math.max(3,target.x-3),y:target.y};cmd({kind:'move',...p});}
    for(const a of c.development.abilities.filter(a=>a.unit===hero.type)) {
      if((s.development.cooldowns[hero.id]?.[a.id]??0)>s.tick)continue;
      if(a.effect==='damage'&&a.area_radius&&dist(target)<=a.range)cmd({kind:'ability_area',type:a.id,x:target.x,y:target.y});
      else if(a.effect==='damage'&&dist(target)<=a.range)cmd({kind:'ability',type:a.id,target:target.id});
    }
  }
}
}
const old=s,t=performance.now();s=m.advanceStrategy(c,s);times.push(performance.now()-t);
maxTroops=Math.max(maxTroops,s.troops.length);maxBytes=Math.max(maxBytes,Buffer.byteLength(JSON.stringify(s)));
if(s.structures.length<c.starting_buildings.length)signs.tower=true;
if(Object.keys(s.moba.respawns).length)signs.death=true;
if(Object.keys(old.moba.respawns).some(id=>!s.moba.respawns[id]&&s.troops.some(u=>u.id===id)))signs.respawn=true;
if(Object.keys(s.moba.buffs??{}).length)signs.buff=true;
if(Object.keys(s.development.cooldowns).some(id=>id.startsWith('enemy')))signs.enemySkill=true;
if(Object.keys(old.moba.campRespawns??{}).some(id=>old.tick>1&&!s.moba.campRespawns[id]&&s.troops.some(u=>u.id===id)))signs.neutralRespawn=true;
if(s.tick%500===0)console.log(s.tick,s.structures.length,s.troops.length,signs);
}
assert(s.phase!=='active');if(activePlayer){assert(s.history.length>10);assert.notEqual(s.phase,'draw');}assert(signs.enemySkill&&signs.death&&signs.tower&&signs.neutralRespawn,JSON.stringify(signs));
assert.deepEqual(m.restoreStrategy(c,JSON.stringify(s)),s);
times.sort((a,b)=>a-b);
console.log({phase:s.phase,tick:s.tick,ms:performance.now()-st,p95:times[Math.floor(times.length*.95)],maxTroops,maxBytes,signs});
