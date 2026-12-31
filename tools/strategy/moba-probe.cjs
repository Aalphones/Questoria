const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({stdin:{contents:`export * from './services/strategy-core/simulation';export * from './services/strategy-core/moba';export * from './services/strategy-core/development';export * from './services/strategy-core/session';`,resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const mod={exports:{}};new Function('module','exports',result.outputFiles[0].text)(mod,mod.exports);const m=mod.exports;
const c=JSON.parse(fs.readFileSync(path.join(__dirname,'moba-fixture.json'),'utf8'));
const send=(c,s,cmd)=>{const r=m.command(c,s,{seq:s.sequence+1,...cmd});assert(r.ok,`${JSON.stringify(cmd)}: ${r.reason}`);return r.state;};
const ticks=(c,s,n)=>{for(let i=0;i<n&&s.phase==='active';i++)s=m.advanceStrategy(c,s);return s;};
const reject=(c,s,cmd)=>assert(!m.command(c,s,{seq:s.sequence+1,...cmd}).ok,`${JSON.stringify(cmd)} accepted`);
const restored=(c,s)=>assert.deepEqual(m.restoreStrategy(c,JSON.stringify(s)),s);
assert(m.isStrategyConfig(c));assert.equal(c.moba.selection.characters.length,20);assert.equal(c.development.abilities.length,80);assert.equal(c.moba.passives.length,20);
const init=m.initialStrategy(c);assert.equal(init.moba.selection,null);assert.equal(m.advanceStrategy(c,init),init);reject(c,init,{kind:'move',troop:'player-hero',x:4,y:4});
// Selecting every character in every role creates the intended stable hero, team roster and lane.
for(const type of c.moba.selection.characters)for(const position of c.moba.selection.positions){const s=send(c,init,{kind:'moba_pick',troop:'player-hero',type,position:position.id});assert.deepEqual(s.moba.selection,{type,position:position.id});assert.equal(s.troops.find(u=>u.id==='player-hero').type,type);const own=s.troops.filter(u=>u.side==='player'),enemy=s.troops.filter(u=>u.side==='enemy');assert.equal(own.length,5);assert.equal(enemy.length,5);assert.equal(new Set(own.map(u=>u.type)).size,5);assert.equal(new Set(enemy.map(u=>u.type)).size,5);assert.equal(m.mobaRoster(c,s.moba.selection).find(h=>h.unit==='player-hero').lane,position.lane);}
assert.deepEqual(init,m.initialStrategy(c));restored(c,init);
let s=send(c,init,{kind:'moba_pick',troop:'player-hero',type:'hero-20',position:'jungle'});reject(c,s,{kind:'moba_pick',troop:'player-hero',type:'hero-01',position:'solo'});reject(c,s,{kind:'move',troop:'player-mid',x:4,y:6});reject(c,s,{kind:'train',structure:'home',type:'creep'});
const hero=s.troops.find(u=>u.id==='player-hero');assert(!m.mobaTargetAllowed(c,s,hero,s.structures.find(b=>b.id==='away')));
s=send(c,s,{kind:'moba_direction',troop:'player-hero',dx:1,dy:1});const origin={x:hero.x,y:hero.y};s=ticks(c,s,19);const at=s.troops.find(u=>u.id==='player-hero');assert(at.x>origin.x&&at.y>origin.y,'both axes move');s=send(c,s,{kind:'moba_direction',troop:'player-hero',dx:0,dy:0});const stopped=s.troops.find(u=>u.id==='player-hero');s=ticks(c,s,10);assert.equal(s.troops.find(u=>u.id==='player-hero').x,stopped.x);assert.equal(s.troops.find(u=>u.id==='player-hero').y,stopped.y);assert(s.troops.some(u=>u.side==='ai2'));assert(s.troops.some(u=>u.type==='creep'&&u.side==='player'));assert(s.troops.some(u=>u.type==='creep'&&u.side==='enemy'));
// Full deterministic match, no fake player or fixture state modifications.
const signs={death:false,respawn:false,buff:false,tower:false,enemySkill:false,neutralRespawn:false};let previous=JSON.stringify(s),maxBytes=0;
while(s.phase==='active'){
 const old=s;s=m.advanceStrategy(c,s);assert.equal(JSON.stringify(old),previous,'advance mutated previous state');previous=JSON.stringify(s);maxBytes=Math.max(maxBytes,Buffer.byteLength(previous));
 if(Object.keys(s.moba.respawns).length)signs.death=true;
 if(Object.keys(old.moba.respawns).some(id=>!s.moba.respawns[id]&&s.troops.some(u=>u.id===id)))signs.respawn=true;
 if(Object.keys(s.moba.buffs??{}).length)signs.buff=true;
 if(s.structures.length<c.starting_buildings.length)signs.tower=true;
 if(Object.keys(s.development.cooldowns).some(id=>id.startsWith('enemy')))signs.enemySkill=true;
 if(Object.keys(old.moba.campRespawns??{}).some(id=>old.tick>1&&!s.moba.campRespawns[id]&&s.troops.some(u=>u.id===id)))signs.neutralRespawn=true;
}
assert(Object.values(signs).every(Boolean),JSON.stringify(signs));restored(c,s);assert(maxBytes<180000);fs.writeFileSync(path.join(os.tmpdir(),'questoria-moba-save.json'),JSON.stringify(s));
// Controlled tiny actual battles verify the same entrypoint resolves core victory,
// target locks, passive bonus, ability use/cooldown and neutral rewards.
const unit=(id,health,damage,range=1)=>({id,label:id,health,move_ticks:8,damage,range,attack_ticks:5,projectile_ticks:1,costs:[],train_ticks:1});
function tiny(passive,withCamp=false){
 const player=unit('champion',100,20,2),enemy=unit('opponent',35,1,1),base={id:'core',label:'Core',health:45,width:1,height:1,costs:[],build_ticks:1},tower={...base,id:'tower',health:25};
 const q={id:'moba-small',title:'Kern',instruction:'Spiele.',columns:10,rows:6,duration_ticks:300,blocked:[],resources:[{id:'gold',label:'Gold',initial:20,capacity:1000}],buildings:[base,tower],units:[player,enemy,unit('creep',10,1,1),unit('camp',12,1,1)],starting_buildings:[{id:'own',type:'core',side:'player',x:1,y:2},{id:'rival',type:'core',side:'enemy',x:8,y:2},{id:'guard',type:'tower',side:'enemy',x:6,y:2}],starting_units:[{id:'pilot',type:'champion',side:'player',x:5,y:2},{id:'bot',type:'opponent',side:'enemy',x:8,y:3}],protect:'own',goal:{kind:'defeat'},terrain:{tiles:[],movement:[],fortifications:[{building:'tower',kind:'tower',weapon:{damage:1,range:2,attack_ticks:20,projectile_ticks:1}}],collapse:'retreat'},development:{heroes:['champion','opponent'].map(unit=>({unit,thresholds:[3,20],xp_hit:1,xp_kill:5,talents:[{id:'plus',label:'Plus',level:2,damage_bonus:1}]})),abilities:[{id:'burst',label:'Burst',unit:'champion',target:'enemy',effect:'damage',amount:40,range:4,cooldown_ticks:30,costs:[]}],equipment:[{id:'ring',label:'Ring',damage_bonus:3}]},moba:{player_hero:'pilot',enemy_core:'rival',heroes:[{unit:'pilot',lane:'line'},{unit:'bot',lane:'line'}],lanes:[{id:'line',path:[{x:2,y:2},{x:4,y:2},{x:5,y:2},{x:7,y:2}],minion:'creep',enemy_towers:['guard']}],wave_ticks:200,wave_size:1,first_wave_tick:200,respawn_ticks:40,gold:{resource:'gold',kill:5,items:[{equipment:'ring',cost:10}]}}};
 if(passive)q.moba.passives=[{unit:'champion',label:'Trait',...passive}];if(withCamp)q.moba.camps=[{id:'wood',unit:'camp',point:{x:5,y:3},respawn_ticks:40,reward_xp:12,reward_gold:8,buff:{damage_bonus:5,duration_ticks:60}}];return q;
}
{
 const q=tiny({kind:'bonus_attack',amount:10,cooldown_ticks:60});assert(m.isStrategyConfig(q));let s=m.initialStrategy(q);reject(q,s,{kind:'moba_attack',troop:'pilot',target:'rival'});s=send(q,s,{kind:'moba_attack',troop:'pilot',target:'guard'});s=ticks(q,s,1);assert(s.bolts.some(b=>b.target==='guard'&&b.damage===30));s=ticks(q,s,1);assert(!s.structures.some(b=>b.id==='guard'));assert.equal(s.moba.lockedTarget,null);assert(s.moba.passiveReady.pilot>0);s=send(q,s,{kind:'move',troop:'pilot',x:7,y:2});s=ticks(q,s,100);assert.equal(s.phase,'won');restored(q,s);
}
{
 const q=tiny({kind:'kill_cooldown',amount:10,cooldown_ticks:40},true);assert(m.isStrategyConfig(q));let s=m.initialStrategy(q);s=ticks(q,s,1);assert(s.troops.some(u=>u.id==='wood'&&u.side==='ai2'));s=send(q,s,{kind:'ability',troop:'pilot',type:'burst',target:'wood'});assert.equal(s.development.cooldowns.pilot.burst,s.tick+20);assert.equal(s.resources.gold,33);assert(s.development.heroes.pilot.xp>=18);assert(s.moba.buffs.player&&s.moba.buffs.player.damage_bonus===5);assert.equal(s.moba.campRespawns.wood,s.tick+40);s=ticks(q,s,40);assert(s.troops.some(u=>u.id==='wood')||s.moba.campRespawns.wood>s.tick);restored(q,s);
}
{
 const q=tiny({kind:'move_speed',amount:50});assert(m.isStrategyConfig(q));let s=m.initialStrategy(q);s=send(q,s,{kind:'moba_direction',troop:'pilot',dx:-1,dy:0});s=ticks(q,s,1);assert.equal(s.troops.find(u=>u.id==='pilot').moveReady,5);s=send(q,s,{kind:'moba_direction',troop:'pilot',dx:0,dy:0});restored(q,s);
}
{
 const q=tiny({kind:'low_health_shield',amount:30,cooldown_ticks:80,duration_ticks:35});q.units.find(u=>u.id==='champion').damage=1;q.units.find(u=>u.id==='opponent').damage=75;q.units.find(u=>u.id==='opponent').range=5;q.units.find(u=>u.id==='opponent').attack_ticks=25;assert(m.isStrategyConfig(q));let s=m.initialStrategy(q);s=ticks(q,s,3);assert(s.development.effects.some(e=>e.target==='pilot'&&e.type==='shield'&&e.amount===30));restored(q,s);
}
{
 const q=tiny({kind:'heal_on_hit',amount:9,cooldown_ticks:15});q.units.find(u=>u.id==='champion').damage=3;q.units.find(u=>u.id==='opponent').damage=15;q.units.find(u=>u.id==='opponent').range=5;assert(m.isStrategyConfig(q));let s=m.initialStrategy(q);s=ticks(q,s,12);assert(s.moba.passiveReady.pilot>0);restored(q,s);
}
{
 const q=tiny(null);q.starting_units[0].x=2;q.starting_units[0].y=3;assert(m.isStrategyConfig(q));let s=m.initialStrategy(q);s=send(q,s,{kind:'moba_buy',troop:'pilot',type:'ring'});assert.equal(s.resources.gold,10);assert.equal(s.development.heroes.pilot.equipped,'ring');reject(q,s,{kind:'moba_buy',troop:'pilot',type:'ring'});restored(q,s);
}
{
 const q=tiny(null);q.starting_units[1].x=2;q.starting_units[1].y=2;q.starting_units[0].x=7;q.starting_units[0].y=3;q.units.find(u=>u.id==='opponent').damage=100;q.units.find(u=>u.id==='champion').damage=1;assert(m.isStrategyConfig(q));let s=m.initialStrategy(q);s=ticks(q,s,10);assert.equal(s.phase,'lost');restored(q,s);
}
{
 const q=tiny(null);q.duration_ticks=100;q.starting_units[0].x=2;q.starting_units[0].y=3;q.units.find(u=>u.id==='champion').damage=1;q.units.find(u=>u.id==='opponent').damage=1;assert(m.isStrategyConfig(q));let s=m.initialStrategy(q);s=ticks(q,s,100);assert.equal(s.phase,'draw');restored(q,s);
}
{
 const q=tiny(null);q.development.abilities.push({id:'dash',label:'Sprung',unit:'champion',target:'ally',effect:'dash',amount:3,range:3,area_radius:1,cooldown_ticks:20,costs:[{resource_id:'gold',amount:2}]});
 q.blocked=[{x:5,y:1}];assert(m.isStrategyConfig(q));let s=m.initialStrategy(q);
 reject(q,s,{kind:'ability_area',troop:'pilot',type:'dash',x:5,y:0});assert.equal(s.resources.gold,20);
 s=send(q,s,{kind:'ability_area',troop:'pilot',type:'dash',x:4,y:3});const hero=s.troops.find(u=>u.id==='pilot');assert.deepEqual([hero.x,hero.y],[4,3]);assert.equal(s.resources.gold,18);reject(q,s,{kind:'ability_area',troop:'pilot',type:'dash',x:3,y:3});restored(q,s);
}
{
 const q=tiny(null);q.starting_units[1].x=5;q.starting_units[1].y=3;q.units.find(u=>u.id==='champion').damage=1;q.development.abilities.push({id:'stun',label:'Betäubung',unit:'champion',target:'enemy',effect:'stun',amount:1,range:4,duration_ticks:30,cooldown_ticks:60,costs:[]});q.development.abilities.push({id:'rival-hit',label:'Angriff',unit:'opponent',target:'enemy',effect:'damage',amount:20,range:4,cooldown_ticks:60,costs:[]});assert(m.isStrategyConfig(q));let s=m.initialStrategy(q);s=send(q,s,{kind:'ability',troop:'pilot',type:'stun',target:'bot'});assert(m.stunned(s,s.troops.find(u=>u.id==='bot')));const before=s.troops.find(u=>u.id==='bot');s=ticks(q,s,10);const after=s.troops.find(u=>u.id==='bot');assert.deepEqual([before.x,before.y,before.attackReady],[after.x,after.y,after.attackReady]);assert(!s.development.cooldowns.bot?.['rival-hit']);assert(!s.bolts.some(b=>b.source==='bot'));restored(q,s);fs.writeFileSync(path.join(os.tmpdir(),'questoria-moba-stun-save.json'),JSON.stringify(s));s=ticks(q,s,30);assert(!m.stunned(s,s.troops.find(u=>u.id==='bot')));assert(s.development.cooldowns.bot?.['rival-hit']>s.tick);restored(q,s);
}
{
 const q=tiny(null);q.units.push(unit('ranged',10,1,2));q.moba.wave_size=2;q.moba.first_wave_tick=1;q.moba.lanes[0].minions=['creep','ranged'];q.moba.lanes[0].enemy_minions=['ranged','creep'];assert(m.isStrategyConfig(q));let s=ticks(q,m.initialStrategy(q),1);for(const team of ['player','enemy'])for(const type of ['creep','ranged'])assert(s.troops.some(u=>u.side===team&&u.type===type));restored(q,s);q.moba.lanes[0].minions=['champion'];assert(!m.isStrategyConfig(q));
}
// Dash and stun are shared strategy abilities, even in a non-MOBA world.
{
 const q=tiny(null);delete q.moba;q.starting_units[1].x=5;q.starting_units[1].y=3;
 q.development.abilities.push({id:'dash',label:'Sprung',unit:'champion',target:'ally',effect:'dash',amount:3,range:3,area_radius:1,cooldown_ticks:20,costs:[]},{id:'stun',label:'Betäubung',unit:'champion',target:'enemy',effect:'stun',amount:1,range:4,duration_ticks:30,cooldown_ticks:60,costs:[]});
 assert(m.isStrategyConfig(q));let s=m.initialStrategy(q);
 s=send(q,s,{kind:'ability_area',troop:'pilot',type:'dash',x:4,y:3});assert.deepEqual([s.troops.find(u=>u.id==='pilot').x,s.troops.find(u=>u.id==='pilot').y],[4,3]);
 s=send(q,s,{kind:'ability',troop:'pilot',type:'stun',target:'bot'});assert(m.stunned(s,s.troops.find(u=>u.id==='bot')));restored(q,s);
 q.units[0].sprite_animation={frame_ticks:2,idle:{right:['hero-idle.png']}};q.control_art={knob:'thumb.png'};assert(m.isStrategyConfig(q));
 q.units[0].sprite_animation.idle.right=['../bad.png'];assert(!m.isStrategyConfig(q));q.units[0].sprite_animation.idle.right=['hero-idle.png'];q.control_art.knob='bad.svg';assert(!m.isStrategyConfig(q));
}
// Malformed mode cannot widen ordinary command privileges; saved tampering fails.
for(const bad of [{...c,moba:{...c.moba,selection:{...c.moba.selection,characters:['invalid']}}},{...c,moba:{...c.moba,passives:{}}},{...c,moba:{...c.moba,enemy_core:'home'}}])assert.equal(m.isStrategyConfig(bad),false);
const fake=JSON.parse(JSON.stringify(s));fake.moba.direction.x=99;assert(!m.restoreStrategy(c,JSON.stringify(fake)));
console.log(`MOBA actual core: 100 character/role combinations, direction/cancel, both lane waves, neutral objectives and respawns, tower gating, AI ability use, hero deaths/respawn, 5 true passives, shop/equipment, wall-safe dash, stun, mixed waves, win/loss/draw, replay intact (${maxBytes} bytes).`,signs);
