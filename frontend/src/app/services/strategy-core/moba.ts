import type { HeroProgress } from './development';
import type { Cell } from './grid';
import type { StrategyConfig, StrategyState, StrategySpawn, Troop, Command, Decision, Structure } from './simulation';
import { initialCombatUnit } from './terrain-combat';
import { structureFootprint } from './structure-geometry';
import { validTerrainSpawn } from './terrain';
import { isLarge, LARGE_ENTITIES, LARGE_TROOPS } from './large-battlefield';

/** Opt-in solo lane arena profile; all damage, movement, abilities and replay
 * are the same strategy simulation, not a second game engine. */
export interface MobaLane {id:string;path:Cell[];minion:string;enemy_minion?:string;minions?:string[];enemy_minions?:string[];player_towers?:string[];enemy_towers?:string[]}
export interface MobaPassive {unit:string;label:string;kind:'heal_on_hit'|'bonus_attack'|'low_health_shield'|'move_speed'|'kill_cooldown';amount:number;cooldown_ticks?:number;duration_ticks?:number;sprite_asset_id?:string}
export interface MobaCamp {id:string;unit:string;point:Cell;respawn_ticks:number;first_spawn_tick?:number;reward_xp:number;reward_gold?:number;buff?:{damage_bonus:number;duration_ticks:number}}
export interface MobaConfig {
  player_hero:string;enemy_core:string;heroes:{unit:string;lane:string;position?:string}[];lanes:MobaLane[];
  wave_ticks:number;wave_size:number;first_wave_tick?:number;respawn_ticks:number;
  gold?:{resource:string;kill:number;items:{equipment:string;cost:number}[]};
  selection?:{characters:string[];positions:{id:string;label:string;lane:string;kind?:'lane'|'jungle'|'roam'}[]};
  camps?:MobaCamp[];passives?:MobaPassive[];
}
export interface MobaState {
  selection?:{type:string;position:string}|null;passiveReady?:Record<string,number>;botGold?:Record<string,number>;campRespawns?:Record<string,number>;buffs?:Partial<Record<'player'|'enemy',{damage_bonus:number;until:number}>>;lockedTarget?:string|null;direction:Cell;nextWave:number;respawns:Record<string,number>;routes:Record<string,{lane:string;step:number}>;
}
export type MobaCommand={kind:'moba_direction';seq:number;troop:string;dx:number;dy:number}|{kind:'moba_buy';seq:number;troop:string;type:string}|{kind:'moba_pick';seq:number;troop:string;type:string;position:string}|{kind:'moba_attack';seq:number;troop:string;target:string|null};
export const MOBA_COMMANDS=1600;
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const int=(x:unknown,a:number,b:number):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=a&&x<=b;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(x)&&!['constructor','prototype'].includes(x);
const only=(x:object,keys:string[])=>Object.keys(x).every(k=>keys.includes(k));
const same=(a:Cell,b:Cell)=>a.x===b.x&&a.y===b.y;
const distance=(a:Cell,b:Cell)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const unique=(xs:string[])=>new Set(xs).size===xs.length;
const point=(p:unknown,c:StrategyConfig):p is Cell=>obj(p)&&only(p,['x','y'])&&int(p['x'],0,c.columns-1)&&int(p['y'],0,c.rows-1);
function distanceToBuilding(c:StrategyConfig,p:Cell,b:StrategySpawn|Structure):number{
  const a=structureFootprint(c,b);return Math.max(0,a.x-p.x,p.x-(a.x+a.columns-1))+Math.max(0,a.y-p.y,p.y-(a.y+a.rows-1));
}
export function isMobaConfig(c:StrategyConfig):boolean{
  const m=c.moba;if(m===undefined)return true;
  if(!obj(m)||!only(m,['player_hero','enemy_core','heroes','lanes','wave_ticks','wave_size','first_wave_tick','respawn_ticks','gold','selection','camps','passives'])||
    !id(m.player_hero)||!id(m.enemy_core)||c.goal.kind!=='defeat'||c.flow?.mode==='turn_based'||c.sandbox||c.scenario||c.opponent||c.factions||c.management||c.operations||c.logistics||c.civic||c.economy||c.tactics||c.research?.length||!c.development||
    c.development.campaign||c.development.diplomacy||c.development.modernizations?.length||c.terrain?.operations?.length||c.terrain?.movement.some(p=>p.kind!=='land'||(p.width??1)!==1||p.transport)||
    !int(m.wave_ticks,30,1200)||!int(m.wave_size,1,6)||!int(m.first_wave_tick??m.wave_ticks,1,1200)||!int(m.respawn_ticks,20,600))return false;
  const core=c.starting_buildings.find(b=>b.id===m.enemy_core&&b.side==='enemy'),home=c.starting_buildings.find(b=>b.id===c.protect&&b.side==='player');if(!core||!home)return false;
  if(c.buildings.some(b=>b.trains?.length))return false;
  if(!Array.isArray(m.heroes)||m.heroes.length<2||m.heroes.length>10||m.heroes.length!==c.starting_units.length||!m.heroes.every(h=>obj(h)&&only(h,['unit','lane','position'])&&id(h.unit)&&id(h.lane)&&c.starting_units.some(u=>u.id===h.unit&&c.development?.heroes?.some(d=>d.unit===u.type)))||!unique(m.heroes.map(h=>h.unit))||
    !m.heroes.some(h=>h.unit===m.player_hero&&c.starting_units.some(u=>u.id===h.unit&&u.side==='player'))||!m.heroes.some(h=>c.starting_units.some(u=>u.id===h.unit&&u.side==='enemy')))return false;
  if(!Array.isArray(m.lanes)||!m.lanes.length||m.lanes.length>3)return false;
  if(!m.lanes.every(l=>{
    if(!obj(l)||!only(l,['id','path','minion','enemy_minion','minions','enemy_minions','player_towers','enemy_towers'])||!id(l.id)||!id(l.minion)||l.enemy_minion!==undefined&&!id(l.enemy_minion)||!Array.isArray(l.path)||l.path.length<2||l.path.length>32)return false;
    for(const side of ['player','enemy'] as const){const towers=side==='player'?l.player_towers:l.enemy_towers;if(towers!==undefined&&(!Array.isArray(towers)||towers.length>5||!unique(towers)||!towers.every(id=>c.starting_buildings.some(b=>b.id===id&&b.side===side&&b.id!==c.protect&&b.id!==m.enemy_core&&c.terrain?.fortifications.some(f=>f.building===b.type&&f.kind==='tower'&&f.weapon)))))return false;}
    if([l.minions,l.enemy_minions].some(xs=>xs!==undefined&&(!Array.isArray(xs)||xs.length<1||xs.length>6||!xs.every(id))))return false;
    const types=[l.minion,l.enemy_minion??l.minion,...l.minions??[],...l.enemy_minions??[]];if(!types.every(type=>c.units.some(u=>u.id===type)&&!c.development?.heroes?.some(h=>h.unit===type)))return false;
    if(!l.path.every(p=>point(p,c)&&!c.blocked.some(b=>same(b,p))&&!c.starting_buildings.some(b=>distanceToBuilding(c,p,b)===0)&&types.every(t=>validTerrainSpawn(c,t,p)))||!unique(l.path.map(p=>`${p.x},${p.y}`)))return false;
    const own=[l.minion,...l.minions??[]],other=[l.enemy_minion??l.minion,...l.enemy_minions??(l.enemy_minion?[]:l.minions??[])];
    return other.every(type=>distanceToBuilding(c,l.path[0],home)<=c.units.find(u=>u.id===type)!.range)&&own.every(type=>distanceToBuilding(c,l.path[l.path.length-1],core)<=c.units.find(u=>u.id===type)!.range);
  })||!unique(m.lanes.map(l=>l.id))||!m.heroes.every(h=>m.lanes.some(l=>l.id===h.lane))||!unique(m.lanes.flatMap(l=>[...l.player_towers??[],...l.enemy_towers??[]])))return false;
  if(m.selection!==undefined){const q=m.selection;
    if(!obj(q)||!only(q,['characters','positions'])||!Array.isArray(q.characters)||q.characters.length<10||q.characters.length>20||!unique(q.characters)||!q.characters.every(t=>id(t)&&c.units.some(u=>u.id===t)&&c.development?.heroes?.some(h=>h.unit===t))||
      !Array.isArray(q.positions)||q.positions.length!==5||!q.positions.every(p=>obj(p)&&only(p,['id','label','lane','kind'])&&(p.kind===undefined||['lane','jungle','roam'].includes(p.kind))&&id(p.id)&&typeof p.label==='string'&&p.label.trim().length>0&&p.label.length<=80&&m.lanes.some(l=>l.id===p.lane))||!unique(q.positions.map(p=>p.id))||m.heroes.length!==10||
      !m.heroes.every(h=>q.positions.some(p=>p.id===h.position&&p.lane===h.lane)&&q.characters.includes(c.starting_units.find(u=>u.id===h.unit)!.type)))return false;
    for(const side of ['player','enemy'] as const){const team=m.heroes.filter(h=>c.starting_units.find(u=>u.id===h.unit)!.side===side);if(team.length!==5||!unique(team.map(h=>h.position!)))return false;}
    if(q.positions.some(p=>p.kind==='jungle')&&!m.camps?.length)return false;
    if(q.characters.some(t=>(c.development?.abilities?.filter(a=>a.unit===t).length??0)!==4||(!Array.isArray(m.passives)||!m.passives.some(p=>p?.unit===t))))return false;
  }else if(m.heroes.some(h=>h.position!==undefined))return false;
  if(m.passives!==undefined){const checks=(p:MobaPassive)=>obj(p)&&only(p,['unit','label','kind','amount','cooldown_ticks','duration_ticks','sprite_asset_id'])&&id(p.unit)&&c.development?.heroes?.some(h=>h.unit===p.unit)&&typeof p.label==='string'&&p.label.trim().length>0&&p.label.length<=80&&['heal_on_hit','bonus_attack','low_health_shield','move_speed','kill_cooldown'].includes(p.kind)&&int(p.amount,1,p.kind==='move_speed'?50:1000)&&(p.kind==='move_speed'?p.cooldown_ticks===undefined&&p.duration_ticks===undefined:int(p.cooldown_ticks,1,1200)&&(p.kind==='low_health_shield'?int(p.duration_ticks,1,1200):p.duration_ticks===undefined))&&(p.sprite_asset_id===undefined||typeof p.sprite_asset_id==='string'&&/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(png|webp|svg|jpe?g|avif)$/i.test(p.sprite_asset_id));if(!Array.isArray(m.passives)||m.passives.length>20||!m.passives.every(checks)||!unique(m.passives.map(p=>p.unit)))return false;}
  if(m.camps!==undefined){
    if(!Array.isArray(m.camps)||m.camps.length>16||!m.camps.every(a=>obj(a)&&only(a,['id','unit','point','respawn_ticks','first_spawn_tick','reward_xp','reward_gold','buff'])&&id(a.id)&&!a.id.startsWith('spawn-')&&id(a.unit)&&c.units.some(u=>u.id===a.unit)&&!c.development?.heroes?.some(h=>h.unit===a.unit)&&point(a.point,c)&&validTerrainSpawn(c,a.unit,a.point)&&!c.starting_buildings.some(b=>distanceToBuilding(c,a.point,b)===0)&&!c.starting_units.some(u=>same(u,a.point))&&![...c.starting_units,...c.starting_buildings].some(e=>e.id===a.id)&&int(a.respawn_ticks,40,3600)&&int(a.first_spawn_tick??1,1,3600)&&int(a.reward_xp,0,10000)&&(a.reward_gold===undefined||!!m.gold&&int(a.reward_gold,0,10000))&&(a.buff===undefined||obj(a.buff)&&only(a.buff,['damage_bonus','duration_ticks'])&&int(a.buff.damage_bonus,1,100)&&int(a.buff.duration_ticks,20,3600)))||!unique(m.camps.map(a=>a.id))||!unique(m.camps.map(a=>`${a.point.x},${a.point.y}`)))return false;
  }
  if(m.gold!==undefined){const g=m.gold;if(!obj(g)||!only(g,['resource','kill','items'])||!c.resources.some(r=>r.id===g.resource)||!int(g.kill,1,10000)||!Array.isArray(g.items)||g.items.length>12||!g.items.every(i=>obj(i)&&only(i,['equipment','cost'])&&id(i.equipment)&&int(i.cost,1,100000)&&c.development?.equipment?.some(e=>e.id===i.equipment))||!unique(g.items.map(i=>i.equipment)))return false;}
  return true;
}
interface RosterSlot {unit:string;lane:string;position?:string;start:StrategySpawn}
export function mobaRoster(c:StrategyConfig,selection?:MobaState['selection']):RosterSlot[]{
  const m=c.moba!;const slots=m.heroes.map(h=>({...h,start:c.starting_units.find(u=>u.id===h.unit)!}));
  if(!selection||!m.selection)return slots;
  const player=slots.find(h=>h.unit===m.player_hero)!,chosen=slots.find(h=>h.start.side==='player'&&h.position===selection.position)!;
  const moved=slots.map(h=>{const target=h.unit===player.unit?chosen:h.unit===chosen.unit?player:h;return {...h,lane:target.lane,position:target.position,start:{...target.start,id:h.unit}};});
  const types=new Map<string,string>();
  for(const side of ['player','enemy'] as const){const used=new Set<string>();if(side==='player'){used.add(selection.type);types.set(player.unit,selection.type);}
    for(const h of moved.filter(h=>h.start.side===side&&h.unit!==player.unit)){const preferred=h.start.type;const type=!used.has(preferred)?preferred:m.selection.characters.find(t=>!used.has(t))!;used.add(type);types.set(h.unit,type);}
  }
  return moved.map(h=>({...h,start:{...h.start,type:types.get(h.unit)!}}));
}
function rosterRoutes(c:StrategyConfig,selection?:MobaState['selection']):MobaState['routes']{
  const m=c.moba!;return Object.fromEntries(mobaRoster(c,selection).filter(h=>h.unit!==m.player_hero).map(h=>{const lane=m.lanes.find(l=>l.id===h.lane)!;return [h.unit,{lane:h.lane,step:h.start.side==='player'?0:lane.path.length-1}];}));
}
export function initialMoba(c:StrategyConfig):MobaState{
  const m=c.moba!;return {...m.selection?{selection:null}:{},...m.passives?.length?{passiveReady:{}}:{},...m.gold?{botGold:Object.fromEntries(m.heroes.filter(h=>h.unit!==m.player_hero).map(h=>[h.unit,c.resources.find(r=>r.id===m.gold!.resource)!.initial]))}:{},...m.camps?.length?{campRespawns:Object.fromEntries(m.camps.map(a=>[a.id,a.first_spawn_tick??1])),buffs:{}}:{},lockedTarget:null,direction:{x:0,y:0},nextWave:m.first_wave_tick??m.wave_ticks,respawns:{},routes:rosterRoutes(c)};
}
export function isMobaCommand(v:unknown):v is MobaCommand{
  return obj(v)&&id(v['troop'])&&(v['kind']==='moba_direction'?only(v,['kind','seq','tick','troop','dx','dy'])&&int(v['dx'],-1,1)&&int(v['dy'],-1,1):v['kind']==='moba_buy'?only(v,['kind','seq','tick','troop','type'])&&id(v['type']):v['kind']==='moba_pick'?only(v,['kind','seq','tick','troop','type','position'])&&id(v['type'])&&id(v['position']):v['kind']==='moba_attack'&&only(v,['kind','seq','tick','troop','target'])&&(v['target']===null||id(v['target'])));
}
/** Only the player's authored hero can be commanded in this mode. */
export function mobaCommandAllowed(c:StrategyConfig,cmd:Command):boolean{
  return !c.moba||(['move','ability','ability_area','hero_talent','hero_equip','moba_direction','moba_buy','moba_pick','moba_attack'].includes(cmd.kind)&&'troop' in cmd&&cmd.troop===c.moba.player_hero);
}
export function mobaCommand(c:StrategyConfig,s:StrategyState,cmd:MobaCommand):Decision{
  const deny=(reason:string):Decision=>({ok:false,reason});
  if(!c.moba||!s.moba||!isMobaCommand(cmd)||cmd.troop!==c.moba.player_hero)return deny('unavailable');
  if(cmd.kind==='moba_pick'){
    const q=c.moba.selection;if(!q||s.moba.selection!==null||s.tick!==0||s.sequence!==0||!q.characters.includes(cmd.type)||!q.positions.some(p=>p.id===cmd.position))return deny('unavailable');
    const selection={type:cmd.type,position:cmd.position};return {ok:true,state:{...s,troops:mobaRoster(c,selection).map(h=>spawn(c,s,h.start.type,h.start.side as 'player'|'enemy',h.start,h.unit)),moba:{...s.moba,selection,routes:rosterRoutes(c,selection)}}};
  }
  if(c.moba.selection&&s.moba.selection===null)return deny('selection');
  const u=s.troops.find(u=>u.id===cmd.troop&&u.hp>0);if(!u)return deny('unavailable');
  if(cmd.kind==='moba_attack'){
    const target=[...s.troops,...s.structures].find(e=>e.id===cmd.target&&e.side!==u.side&&mobaTargetAllowed(c,s,u,e));if(cmd.target!==null&&(!target||target.hp<=0))return deny('target');
    if(s.moba.lockedTarget===cmd.target)return deny('same');return {ok:true,state:{...s,moba:{...s.moba,lockedTarget:cmd.target}}};
  }
  if(cmd.kind==='moba_direction'){
    if(s.moba.direction.x===cmd.dx&&s.moba.direction.y===cmd.dy&&(cmd.dx!==0||cmd.dy!==0||u.targetX===u.x&&u.targetY===u.y))return deny('same');
    return {ok:true,state:{...s,moba:{...s.moba,direction:{x:cmd.dx,y:cmd.dy}},troops:s.troops.map(t=>t===u?{...t,targetX:t.x,targetY:t.y,...c.terrain?{targetLevel:t.level??0}:{}}:t)}};
  }
  const g=c.moba.gold,item=g?.items.find(i=>i.equipment===cmd.type),home=s.structures.find(b=>b.id===c.protect),progress=s.development?.heroes[u.id]??{xp:0,talents:[],loot:[]};
  if(!g||!item||!home||distanceToBuilding(c,u,home)>2||!s.development||progress.inventory?.includes(item.equipment)||(progress.inventory?.length??0)>=6||(s.resources[g.resource]??0)<item.cost)return deny('unavailable');
  return {ok:true,state:{...s,resources:{...s.resources,[g.resource]:s.resources[g.resource]-item.cost},development:{...s.development,heroes:{...s.development.heroes,[u.id]:{...progress,inventory:[...(progress.inventory??[]),item.equipment],equipped:item.equipment}}}}};
}
export function mobaClearDirection(s:StrategyState):StrategyState{return s.moba?{...s,moba:{...s.moba,direction:{x:0,y:0}}}:s;}
export const mobaHero=(c:StrategyConfig,id:string)=>!!c.moba?.heroes.some(h=>h.unit===id);
/** Record deaths after either ordinary projectile damage or ability damage.
 * Stable hero IDs preserve progression; stale projectiles do not hit a respawn. */
export function reconcileMobaDeaths(c:StrategyConfig,s:StrategyState):StrategyState{
  if(!c.moba||!s.moba)return s;
  const living=new Set(s.troops.map(u=>u.id)),respawns={...s.moba.respawns},routes={...s.moba.routes},dead:string[]=[];
  for(const [key] of Object.entries(routes))if(!living.has(key))delete routes[key];
  for(const hero of c.moba.heroes)if(!living.has(hero.unit)&&respawns[hero.unit]===undefined){respawns[hero.unit]=s.tick+c.moba.respawn_ticks;dead.push(hero.unit);}
  const campRespawns=s.moba.campRespawns&&{...s.moba.campRespawns};
  if(campRespawns)for(const camp of c.moba.camps??[])if(!living.has(camp.id)&&campRespawns[camp.id]===undefined){campRespawns[camp.id]=s.tick+camp.respawn_ticks;dead.push(camp.id);}
  const lockedTarget=s.moba.lockedTarget&&[...s.troops,...s.structures].some(e=>e.id===s.moba?.lockedTarget)?s.moba.lockedTarget:null;
  if(!dead.length&&Object.keys(routes).length===Object.keys(s.moba.routes).length&&lockedTarget===s.moba.lockedTarget)return s;
  return {...s,bolts:s.bolts.filter(b=>!dead.includes(b.target)),moba:{...s.moba,respawns,routes,lockedTarget,...campRespawns?{campRespawns}:{},direction:dead.includes(c.moba.player_hero)?{x:0,y:0}:s.moba.direction}};
}
type Occupy=(state:StrategyState,p:Cell,type:string,side:'player'|'enemy'|'ai2',except?:string)=>boolean;
function spawnCandidates(c:StrategyConfig,p:Cell):Cell[]{
  const result:Cell[]=[];for(let y=Math.max(0,p.y-2);y<=Math.min(c.rows-1,p.y+2);y++)for(let x=Math.max(0,p.x-2);x<=Math.min(c.columns-1,p.x+2);x++)if(distance(p,{x,y})<=2)result.push({x,y});
  return result.sort((a,b)=>distance(a,p)-distance(b,p)||a.y-b.y||a.x-b.x);
}
function spawn(c:StrategyConfig,s:StrategyState,type:string,side:'player'|'enemy'|'ai2',p:Cell,unitId:string):Troop{
  return {id:unitId,type,side,x:p.x,y:p.y,hp:c.units.find(u=>u.id===type)!.health,moveReady:s.tick,attackReady:s.tick,targetX:p.x,targetY:p.y,...c.terrain?{level:0 as const,targetLevel:0 as const}:{},...initialCombatUnit(c,type)};
}
/** Waves and respawn occur before ordinary strategies move/attack. Respect the
 * existing bounded entity budget and reserve slots for all absent heroes. */
export function advanceMoba(c:StrategyConfig,state:StrategyState,occupy:Occupy):StrategyState{
  if(!c.moba||!state.moba)return state;
  const m=c.moba,s=reconcileMobaDeaths(c,state),runtime=s.moba!;const next={...s,troops:[...s.troops],moba:{...runtime,direction:{...runtime.direction},routes:Object.fromEntries(Object.entries(runtime.routes).map(([k,v])=>[k,{...v}])),respawns:{...runtime.respawns},...runtime.passiveReady?{passiveReady:{...runtime.passiveReady}}:{},...runtime.botGold?{botGold:{...runtime.botGold}}:{},...runtime.campRespawns?{campRespawns:{...runtime.campRespawns},buffs:Object.fromEntries(Object.entries(runtime.buffs??{}).filter(([,b])=>b.until>s.tick))}:{}}};
  const n=next.moba;const room=(reserve=0)=>next.structures.length+next.troops.length+reserve<(isLarge(c)?LARGE_ENTITIES:40)&&(!isLarge(c)||next.troops.length+reserve<LARGE_TROOPS);
  for(const h of mobaRoster(c,n.selection)){const at=n.respawns[h.unit];if(at===undefined||at>next.tick||!room())continue;
    const authored=h.start;const side=authored.side as 'player'|'enemy';const p=spawnCandidates(c,authored).find(p=>occupy(next,p,authored.type,side));if(!p)continue;
    next.troops.push(spawn(c,next,authored.type,side,p,h.unit));delete n.respawns[h.unit];
    const lane=m.lanes.find(l=>l.id===h.lane)!;if(h.unit!==m.player_hero)n.routes[h.unit]={lane:lane.id,step:side==='player'?0:lane.path.length-1};
  }
  if(n.campRespawns)for(const camp of m.camps??[]){const due=n.campRespawns[camp.id];if(due===undefined||due>next.tick||!room(Object.keys(n.respawns).length)||!occupy(next,camp.point,camp.unit,'ai2'))continue;next.troops.push(spawn(c,next,camp.unit,'ai2',camp.point,camp.id));delete n.campRespawns[camp.id];}
  if(next.tick>=n.nextWave){
    n.nextWave=next.tick+m.wave_ticks;
    // Alternate which team spawns first per wave, preventing cap bias.
    const sides:('player'|'enemy')[]=Math.floor(next.tick/m.wave_ticks)%2?['enemy','player']:['player','enemy'];
    for(let i=0;i<m.wave_size;i++)for(const lane of m.lanes)for(const side of sides){
      if(!room(Object.keys(n.respawns).length))continue;
      const laneCount=next.troops.filter(u=>u.side===side&&n.routes[u.id]?.lane===lane.id&&!mobaHero(c,u.id)).length;if(laneCount>=m.wave_size*2)continue;
      const mix=side==='player'?lane.minions??[lane.minion]:lane.enemy_minions??(lane.enemy_minion?[lane.enemy_minion]:lane.minions??[lane.minion]);
      const wave=Math.floor((next.tick-(m.first_wave_tick??m.wave_ticks))/m.wave_ticks);const type=mix[(wave*m.wave_size+i)%mix.length],index=side==='player'?0:lane.path.length-1;
      const p=spawnCandidates(c,lane.path[index]).find(p=>occupy(next,p,type,side));if(!p)continue;
      const unitId='spawn-'+next.nextId++;next.troops.push(spawn(c,next,type,side,p,unitId));n.routes[unitId]={lane:lane.id,step:index};
    }
  }
  // Every bot owns a separate budget. Affordable upgrades are purchased at
  // its fountain automatically; nothing is debited from the player's purse.
  if(n.botGold&&m.gold&&next.development)for(const h of m.heroes){if(h.unit===m.player_hero)continue;const u=next.troops.find(u=>u.id===h.unit),base=u&&next.structures.find(b=>b.id===(u.side==='player'?c.protect:m.enemy_core));if(!u||!base||distanceToBuilding(c,u,base)>2)continue;
    const p:HeroProgress=next.development.heroes[u.id]??{xp:0,talents:[],loot:[]};if((p.inventory?.length??0)>=6)continue;
    const cash=n.botGold[u.id]??0,item=[...m.gold.items].sort((a,b)=>b.cost-a.cost||a.equipment.localeCompare(b.equipment)).find(i=>i.cost<=cash&&!p.inventory?.includes(i.equipment));if(!item)continue;
    next.development={...next.development,heroes:{...next.development.heroes,[u.id]:{...p,inventory:[...(p.inventory??[]),item.equipment],equipped:item.equipment}}};n.botGold[u.id]=cash-item.cost;
  }
  // Automatic low-health protection: same development shield effect, with its
  // normal expiry and damage absorption rules; it cannot stack or refresh early.
  for(const u of next.troops){const p=passive(c,u,'low_health_shield'),d=next.development;if(!p||!d||!passiveReady(next,u)||u.hp*10>c.units.find(t=>t.id===u.type)!.health*3||d.effects.some(e=>e.target===u.id&&e.type==='shield'&&e.until>next.tick))continue;
    next.development={...d,effects:[...d.effects,{target:u.id,type:'shield',amount:p.amount,until:next.tick+p.duration_ticks!,source:u.id}]};n.passiveReady={...n.passiveReady,[u.id]:next.tick+p.cooldown_ticks!};}
  // Fountain healing for all heroes; AI can withdraw and recover.
  if(next.tick%20===0)for(const h of m.heroes){const u=next.troops.find(u=>u.id===h.unit),base=u&&next.structures.find(b=>b.id===(u.side==='player'?c.protect:m.enemy_core));if(!u||!base||distanceToBuilding(c,u,base)>2)continue;const max=c.units.find(d=>d.id===u.type)!.health;u.hp=Math.min(max,u.hp+Math.max(1,Math.floor(max/5)));}
  return next;
}
/** Sets ordinary engine destination, never moves a unit outside collision/path
 * rules. Lane actors pause for attacks and continue after the target dies. */
export function mobaDestination(c:StrategyConfig,s:StrategyState,u:Troop,occupy:Occupy,inRange:boolean):void{
  if(!c.moba||!s.moba)return;
  const side=u.side as 'player'|'enemy'|'ai2',available=(p:Cell)=>occupy(s,p,u.type,side,u.id),stop=()=>{u.targetX=u.x;u.targetY=u.y;if(c.terrain)u.targetLevel=u.level??0;};
  const aim=(p:Cell)=>{u.targetX=p.x;u.targetY=p.y;if(c.terrain)u.targetLevel=0;};
  if(u.side==='ai2'){stop();return;}
  if(u.id===c.moba.player_hero){
    const {x,y}=s.moba.direction;if(x===0&&y===0)return;
    if(u.moveReady>s.tick){stop();return;}
    const horizontal={x:u.x+x,y:u.y},vertical={x:u.x,y:u.y+y},candidates=(u.x+u.y)%2?[horizontal,vertical]:[vertical,horizontal];
    const p=candidates.find(p=>!same(u,p)&&available(p));if(p)aim(p);else stop();return;
  }
  const route=s.moba.routes[u.id],lane=route&&c.moba.lanes.find(l=>l.id===route.lane);if(!route||!lane)return;
  const step=side==='player'?1:-1;
  // Hero bots retreat when badly hurt; minions never retreat.
  if(mobaHero(c,u.id)&&u.hp*4<c.units.find(d=>d.id===u.type)!.health){
    const base=s.structures.find(b=>b.id===(side==='player'?c.protect:c.moba!.enemy_core));if(base){const p=spawnCandidates(c,base).find(p=>distanceToBuilding(c,p,base)<=2&&available(p));if(distanceToBuilding(c,u,base)<=2){stop();return;}if(p){aim(p);route.step=side==='player'?0:lane.path.length-1;return;}}
  }
  if(inRange){stop();return;}
  if(mobaHero(c,u.id)&&c.moba.selection){
    const role=mobaRoster(c,s.moba.selection).find(h=>h.unit===u.id)?.position,kind=c.moba.selection.positions.find(p=>p.id===role)?.kind;
    const camps=s.troops.filter(e=>e.side==='ai2'&&(kind==='jungle'||c.moba!.camps?.some(a=>a.id===e.id&&a.buff)&&distance(u,e)<=6)).sort((a,b)=>distance(u,a)-distance(u,b)||a.id.localeCompare(b.id));
    if(camps.length){const target=camps[0],range=c.units.find(d=>d.id===u.type)!.range;const p=spawnCandidates(c,target).find(p=>distance(p,target)<=range&&!same(p,target)&&available(p));if(p){aim(p);return;}}
    if(kind==='roam'){const ally=s.troops.filter(e=>e.side===side&&e.id!==u.id&&mobaHero(c,e.id)).sort((a,b)=>a.hp/c.units.find(d=>d.id===a.type)!.health-b.hp/c.units.find(d=>d.id===b.type)!.health||distance(u,a)-distance(u,b)||a.id.localeCompare(b.id))[0];if(ally&&distance(u,ally)>2){const p=spawnCandidates(c,ally).find(p=>!same(p,ally)&&available(p));if(p){aim(p);return;}}}
  }
  const following=()=>lane.path[route.step];let target=following();
  while(same(target,u)&&route.step+step>=0&&route.step+step<lane.path.length){route.step+=step;target=following();}
  if(same(target,u)){stop();return;}
  if(available(target)){aim(target);return;}
  // A queued teammate or hostile can occupy a waypoint; do not abandon the lane.
  // Advance a nearby lane point only after reaching its vicinity.
  if(distance(u,target)<=1&&route.step+step>=0&&route.step+step<lane.path.length){route.step+=step;target=following();if(available(target)){aim(target);return;}}
  const nearby=spawnCandidates(c,target).find(p=>!same(p,u)&&available(p));if(nearby)aim(nearby);else stop();
}
export function mobaResult(c:StrategyConfig,s:StrategyState):StrategyState['phase']|null{
  if(!c.moba)return null;const own=s.structures.some(b=>b.id===c.protect),enemy=s.structures.some(b=>b.id===c.moba!.enemy_core);
  return !own&&!enemy?'draw':!own?'lost':!enemy?'won':s.tick>=c.duration_ticks?'draw':null;
}
/** Neutral camps are attackable by heroes, not lane creeps or towers. Ordered
 * lane towers protect inner towers, and at least one open lane exposes a core. */
export function mobaTargetAllowed(c:StrategyConfig,s:StrategyState,attacker:Troop|Structure,target:Troop|Structure):boolean{
  const m=c.moba;if(!m)return true;
  if(target.side==='ai2')return !('ready' in attacker)&&mobaHero(c,attacker.id);
  if(attacker.side==='ai2')return !('ready' in target)&&mobaHero(c,target.id);
  if(!('ready' in target))return true;
  const alive=(id:string)=>s.structures.some(b=>b.id===id&&b.hp>0),side=target.side,lists=m.lanes.map(l=>side==='player'?l.player_towers??[]:l.enemy_towers??[]);
  if(target.id===(side==='player'?c.protect:m.enemy_core))return lists.some(ids=>ids.every(id=>!alive(id)));
  const list=lists.find(ids=>ids.includes(target.id));return !list||list.slice(0,list.indexOf(target.id)).every(id=>!alive(id));
}
export function mobaCampReward(c:StrategyConfig,s:StrategyState,source:string|undefined,target:string):StrategyState{
  const camp=c.moba?.camps?.find(a=>a.id===target),u=s.troops.find(u=>u.id===source);if(!camp||!u||!s.development||!s.moba||!mobaHero(c,u.id)||u.side==='ai2')return s;
  const p=s.development.heroes[u.id]??{xp:0,talents:[],loot:[]};let next:StrategyState={...s,development:{...s.development,heroes:{...s.development.heroes,[u.id]:{...p,xp:Math.min(1e6,p.xp+camp.reward_xp)}}}};
  if(camp.reward_gold)next=mobaGold(c,next,u.id,camp.reward_gold);
  if(camp.buff){const side=u.side as 'player'|'enemy';next={...next,moba:{...next.moba!,buffs:{...next.moba?.buffs,[side]:{damage_bonus:camp.buff.damage_bonus,until:s.tick+camp.buff.duration_ticks}}}};}return next;
}
export function mobaGold(c:StrategyConfig,s:StrategyState,unit:string,amount:number):StrategyState{
  const g=c.moba?.gold;if(!g||!s.moba)return s;const cap=c.resources.find(r=>r.id===g.resource)!.capacity;
  if(unit===c.moba?.player_hero)return {...s,resources:{...s.resources,[g.resource]:Math.min(cap,(s.resources[g.resource]??0)+amount)}};
  if(!s.moba.botGold||!mobaHero(c,unit))return s;return {...s,moba:{...s.moba,botGold:{...s.moba.botGold,[unit]:Math.min(cap,(s.moba.botGold[unit]??0)+amount)}}};
}
export function mobaDamage(s:StrategyState,u:Troop,base:number):number{
  const buff=s.moba?.buffs?.[u.side as 'player'|'enemy'];return Math.min(1000,base+(buff&&buff.until>s.tick?buff.damage_bonus:0));
}
const passive=(c:StrategyConfig,u:Troop,kind:MobaPassive['kind'])=>c.moba?.passives?.find(p=>p.unit===u.type&&p.kind===kind);
const passiveReady=(s:StrategyState,u:Troop)=>(s.moba?.passiveReady?.[u.id]??0)<=s.tick;
function usePassive(s:StrategyState,u:Troop,p:MobaPassive):StrategyState{return {...s,moba:{...s.moba!,passiveReady:{...s.moba?.passiveReady,[u.id]:s.tick+p.cooldown_ticks!}}};}
export function mobaAttack(c:StrategyConfig,s:StrategyState,u:Troop,damage:number):{state:StrategyState;damage:number}{
  const p=passive(c,u,'bonus_attack');return p&&passiveReady(s,u)?{state:usePassive(s,u,p),damage:Math.min(1000,damage+p.amount)}:{state:s,damage};
}
export function mobaNormalHit(c:StrategyConfig,s:StrategyState,source:string|undefined):StrategyState{
  const u=s.troops.find(u=>u.id===source),p=u&&passive(c,u,'heal_on_hit');if(!u||!p||!passiveReady(s,u))return s;
  const max=c.units.find(t=>t.id===u.type)!.health;if(u.hp>=max)return s;
  return usePassive({...s,troops:s.troops.map(t=>t===u?{...u,hp:Math.min(max,u.hp+p.amount)}:t)},u,p);
}
export function mobaKillPassive(c:StrategyConfig,s:StrategyState,u:Troop):StrategyState{
  const p=passive(c,u,'kill_cooldown'),d=s.development;if(!p||!d||!passiveReady(s,u))return s;
  return usePassive({...s,development:{...d,cooldowns:{...d.cooldowns,[u.id]:Object.fromEntries(Object.entries(d.cooldowns[u.id]??{}).map(([k,t])=>[k,Math.max(s.tick,t-p.amount)]))}}},u,p);
}
export function mobaMoveTicks(c:StrategyConfig,u:Troop,ticks:number):number{const p=passive(c,u,'move_speed');return p?Math.max(1,Math.ceil(ticks*(100-p.amount)/100)):ticks;}
export function readMoba(v:unknown,c?:StrategyConfig):boolean{
  if(!obj(v)||!only(v,['direction','nextWave','respawns','routes','selection','campRespawns','buffs','passiveReady','lockedTarget','botGold'])||!obj(v['direction'])||!only(v['direction'],['x','y'])||!int(v['direction']['x'],-1,1)||!int(v['direction']['y'],-1,1)||!int(v['nextWave'],1,13200)||!obj(v['respawns'])||Object.keys(v['respawns']).length>10||!obj(v['routes'])||Object.keys(v['routes']).length>200)return false;
  if(c&&!!c.moba?.gold!==Object.hasOwn(v,'botGold'))return false;
  if(v['botGold']!==undefined&&(!obj(v['botGold'])||Object.keys(v['botGold']).length>9||!Object.entries(v['botGold']).every(([id,n])=>int(n,0,c?.resources.find(r=>r.id===c.moba?.gold?.resource)?.capacity??100000)&&(!c||id!==c.moba?.player_hero&&mobaHero(c,id)))))return false;
  if(v['lockedTarget']!==null&&v['lockedTarget']!==undefined&&!id(v['lockedTarget']))return false;
  if(c&&!!c.moba?.passives?.length!==Object.hasOwn(v,'passiveReady'))return false;
  if(v['passiveReady']!==undefined&&(!obj(v['passiveReady'])||Object.keys(v['passiveReady']).length>10||!Object.entries(v['passiveReady']).every(([k,n])=>id(k)&&int(n,1,13200)&&(!c||mobaHero(c,k)))))return false;
  if(c&&!!c.moba?.camps?.length!==Object.hasOwn(v,'campRespawns'))return false;
  if(v['campRespawns']!==undefined&&(!obj(v['campRespawns'])||Object.keys(v['campRespawns']).length>16||!Object.entries(v['campRespawns']).every(([id,n])=>int(n,1,15600)&&(!c||c.moba?.camps?.some(a=>a.id===id)))))return false;
  if(v['buffs']!==undefined&&(!obj(v['buffs'])||!only(v['buffs'],['player','enemy'])||!Object.values(v['buffs']).every(b=>obj(b)&&only(b,['damage_bonus','until'])&&int(b['damage_bonus'],1,100)&&int(b['until'],1,15600))))return false;
  const pick=v['selection'];if(c&&!!c.moba?.selection!==Object.hasOwn(v,'selection'))return false;
  if(pick!==undefined&&pick!==null&&(!obj(pick)||!only(pick,['type','position'])||!id(pick['type'])||!id(pick['position'])||c&&(!c.moba?.selection?.characters.includes(pick['type'])||!c.moba?.selection?.positions.some(p=>p.id===pick['position']))))return false;
  return Object.entries(v['respawns']).every(([k,n])=>id(k)&&int(n,1,12600)&&(!c||mobaHero(c,k)))&&Object.entries(v['routes']).every(([k,r])=>id(k)&&obj(r)&&only(r,['lane','step'])&&id(r['lane'])&&int(r['step'],0,31)&&(!c||!!c.moba?.lanes.some(l=>l.id===r['lane']&&Number(r['step'])<l.path.length)));
}
