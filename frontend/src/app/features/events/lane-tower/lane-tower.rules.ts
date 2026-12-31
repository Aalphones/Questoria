import {scheduledSlice, damageAfterArmor, readyAt, battleOutcome} from '../../../services/strategy-core/combat-primitives';
import type { DataObject } from '../../../models/dynamic-data.types';

export type DefenderRole = 'shooter' | 'blocker' | 'generator' | 'burst' | 'support';
export interface Defender {
  id: string; label: string; role: DefenderRole; cost: number; health: number;
  cooldown: number; interval: number; power: number; range: number;
  unlock_wave?: number; sprite_asset_id?: string;
  projectile_speed?: number; projectile_sprite_asset_id?: string; projectile_color?: string;
}
export interface Enemy {
  id: string; label: string; health: number; speed: number; damage: number; armor: number;
  interval: number; sprite_asset_id?: string;
}
export interface Wave {
  at: number; groups: { enemy: string; lane: number; count: number; spacing: number }[];
}
export interface LaneTowerConfig {
  title: string; instruction: string; lanes: number; depth: number;
  initial_supply: number; supply_interval: number; supply_amount: number;
  resource_label: string; collect_supply?: boolean; lives: number; last_defense: boolean;
  terrain?: { lane: number; depth: number; kind: 'water' | 'blocked' }[];
  defenders: Defender[]; enemies: Enemy[]; waves: Wave[];
  background?: string;
  tile_art?: Partial<Record<'land'|'water'|'blocked'|'guard'|'resource',string>>;
}
type Phase = 'planning' | 'running' | 'won' | 'lost';
export interface Placed extends DataObject {
  lane: number; depth: number; type: number; health: number; ready: number;
}
export interface Attacker extends DataObject {
  index: number; type: number; lane: number; position: number; health: number; ready: number;
}
export type Projectile = DataObject & { id:number; lane:number; position:number; until:number; power:number; source?:number; };
export interface TowerState extends DataObject {
  tick: number; supply: number; pending: number; lives: number; phase: Phase;
  placed: Placed[]; enemies: Attacker[]; spawned: number; guards: boolean[]; cooldowns: number[];
  /** Alte Stände dürfen das Feld auslassen; restoreState normalisiert es. */
  projectiles: Projectile[];
}
export interface Spawn { at: number; type: number; lane: number }
// Practical simulation budget is years, not a game timer. The authoring wave cap is separate.
const maxTick = 1_000_000_000;
const maxReady = maxTick + 1200;
const roles = ['shooter', 'blocker', 'generator', 'burst', 'support'];
const int = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const row = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const keys = (v: Record<string, unknown>, allowed: string[]) => Object.keys(v).every(k => allowed.includes(k));
const label = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && [...v].length <= 160;
const id = (v: unknown): v is string => typeof v==='string' && /^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/.test(v);
const optionalAsset = (v: unknown) => v === undefined || (typeof v==='string' && /^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:png|webp|jpe?g|gif|avif|svg|mp3|ogg|wav|m4a|glb)$/.test(v));
export function isLaneTowerConfig(value: unknown): value is LaneTowerConfig {
  if (!row(value) || !keys(value, ['title','instruction','lanes','depth','initial_supply','supply_interval','supply_amount',
    'resource_label','collect_supply','lives','last_defense','terrain','defenders','enemies','waves','background','tile_art'])) return false;
  const c = value as unknown as LaneTowerConfig;
  if (!label(c.title) || !label(c.instruction) || !label(c.resource_label) || !int(c.lanes, 2, 6) ||
      !int(c.depth, 3, 10) || !int(c.initial_supply, 0, 100000) || !int(c.supply_interval, 1, 600) ||
      !int(c.supply_amount, 1, 1000) || !int(c.lives, 1, 20) || typeof c.last_defense !== 'boolean' ||
      (c.collect_supply !== undefined && typeof c.collect_supply !== 'boolean') || !optionalAsset(c.background)) return false;
  if(c.tile_art!==undefined&&(!row(c.tile_art)||!keys(c.tile_art,['land','water','blocked','guard','resource'])||Object.keys(c.tile_art).length===0||
    !Object.values(c.tile_art).every(v=>typeof v==='string'&&v.length<=255&&/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:png|webp|jpe?g)$/.test(v))))return false;
  if (!Array.isArray(c.defenders) || c.defenders.length < 1 || c.defenders.length > 10 ||
      !Array.isArray(c.enemies) || c.enemies.length < 1 || c.enemies.length > 10 ||
      !Array.isArray(c.waves) || c.waves.length < 1 || c.waves.length > 20) return false;
  if (!c.defenders.every(d => row(d) && keys(d,['id','label','role','cost','health','cooldown','interval','power','range','unlock_wave','sprite_asset_id','projectile_speed','projectile_sprite_asset_id','projectile_color']) &&
    id(d.id) && label(d.label) && roles.includes(d.role) && int(d.cost,0,10000) &&
    int(d.health,1,10000) && int(d.cooldown,0,1200) && int(d.interval,1,600) && int(d.power,0,10000) &&
    int(d.range,1,10) && (d.unlock_wave === undefined || int(d.unlock_wave,1,c.waves.length)) &&
    optionalAsset(d.sprite_asset_id) && optionalAsset(d.projectile_sprite_asset_id) &&
    (d.projectile_speed===undefined||int(d.projectile_speed,15,100)) && (d.projectile_color===undefined||/^#[0-9a-f]{6}$/i.test(d.projectile_color)) &&
    (d.role==='shooter'||(d.projectile_speed===undefined&&d.projectile_sprite_asset_id===undefined&&d.projectile_color===undefined)) && (!['shooter','burst','generator'].includes(d.role) || d.power > 0))) return false;
  if (new Set(c.defenders.map(d=>d.id)).size !== c.defenders.length ||
      !c.defenders.some(d=>['shooter','burst'].includes(d.role) && (d.unlock_wave ?? 1) === 1)) return false;
  if (!c.enemies.every(e => row(e) && keys(e,['id','label','health','speed','damage','armor','interval','sprite_asset_id']) &&
    id(e.id) && label(e.label) && int(e.health,1,10000) && int(e.speed,1,50) && int(e.damage,1,10000) &&
    int(e.armor,0,9999) && int(e.interval,1,600) && optionalAsset(e.sprite_asset_id)) ||
    new Set(c.enemies.map(e=>e.id)).size !== c.enemies.length) return false;
  let previous = -1, total = 0;
  for (const w of c.waves) {
    if (!row(w) || !keys(w,['at','groups']) || !int(w.at,0,12000) || w.at <= previous ||
      !Array.isArray(w.groups) || w.groups.length < 1 || w.groups.length > 20) return false;
    previous = w.at;
    for (const g of w.groups) {
      if (!row(g) || !keys(g,['enemy','lane','count','spacing']) || !c.enemies.some(e=>e.id===g.enemy) ||
        !int(g.lane,0,c.lanes-1) || !int(g.count,1,40) || !int(g.spacing,1,600) ||
        w.at + (g.count-1)*g.spacing > 12000) return false;
      total += g.count;
    }
  }
  if (total > 240) return false;
  if (c.terrain !== undefined && (!Array.isArray(c.terrain) || c.terrain.length > c.lanes*c.depth ||
      !c.terrain.every(t=>row(t) && keys(t,['lane','depth','kind']) && int(t.lane,0,c.lanes-1) &&
        int(t.depth,0,c.depth-1) && ['water','blocked'].includes(t.kind)) ||
      new Set(c.terrain.map(t=>t.lane+':'+t.depth)).size !== c.terrain.length ||
      (c.terrain.some(t=>t.kind==='water') && !c.defenders.some(d=>d.role==='support')) ||
      c.terrain.filter(t=>t.kind==='blocked').length===c.lanes*c.depth)) return false;
  return true;
}
export function schedule(c: LaneTowerConfig): Spawn[] {
  return c.waves.flatMap(w => w.groups.flatMap(g => Array.from({length:g.count}, (_, i) =>
    ({at:w.at+i*g.spacing, type:c.enemies.findIndex(e=>e.id===g.enemy), lane:g.lane}))))
    .sort((a,b)=>a.at-b.at);
}
export function initialState(c: LaneTowerConfig): TowerState {
  return { tick:0, supply:c.initial_supply, pending:0, lives:c.lives, phase:'planning', placed:[], enemies:[], spawned:0,
    guards:Array.from({length:c.lanes},()=>c.last_defense), cooldowns:c.defenders.map(()=>0), projectiles:[] };
}
export function isTowerState(v: unknown): v is TowerState {
  if (!row(v) || !keys(v,['tick','supply','pending','lives','phase','placed','enemies','spawned','guards','cooldowns','projectiles'])) return false;
  const s=v as unknown as TowerState;
  return int(s.tick,0,maxTick) && int(s.supply,0,100000) && int(s.pending,0,100000) && int(s.lives,0,20) &&
    ['planning','running','won','lost'].includes(s.phase) && int(s.spawned,0,240) &&
    Array.isArray(s.guards) && s.guards.length<=6 && s.guards.every(x=>typeof x==='boolean') &&
    Array.isArray(s.cooldowns) && s.cooldowns.length<=10 && s.cooldowns.every(x=>int(x,0,maxReady)) &&
    Array.isArray(s.placed) && s.placed.length<=120 && s.placed.every(p=>row(p) &&
      keys(p,['lane','depth','type','health','ready']) && int(p.lane,0,5) && int(p.depth,0,9) &&
      int(p.type,0,9) && int(p.health,1,10000) && int(p.ready,0,maxReady)) &&
    (s.projectiles===undefined || Array.isArray(s.projectiles)&&s.projectiles.length<=240&&s.projectiles.every(p=>row(p)&&
      keys(p,['id','lane','position','until','power','source'])&&int(p.id,0,maxTick*100+100)&&int(p.lane,0,5)&&int(p.position,1,1000)&&int(p.until,p.position,1000)&&int(p.power,1,10000)&&(p.source===undefined||int(p.source,0,9)))&&new Set(s.projectiles.map(p=>p.id)).size===s.projectiles.length) &&
    Array.isArray(s.enemies) && s.enemies.length<=240 && s.enemies.every(e=>row(e) &&
      keys(e,['index','type','lane','position','health','ready']) && int(e.index,0,239) && int(e.type,0,9) &&
      int(e.lane,0,5) && int(e.position,1,1000) && int(e.health,1,10000) && int(e.ready,0,maxReady)) &&
      new Set(s.enemies.map(e=>e.index)).size===s.enemies.length &&
      (s.phase !== 'planning' || s.tick===0 && s.spawned===0 && !s.enemies.length) &&
      (s.phase !== 'won' || !s.enemies.length && s.lives>0) &&
      (s.phase !== 'running' || s.lives>0);
}
export function restoreState(c: LaneTowerConfig, v: unknown): TowerState {
  if (!isTowerState(v)) return initialState(c);
  const spawns=schedule(c);
  const occupied=new Set<string>();
  if (v.lives>c.lives || v.guards.length!==c.lanes || v.cooldowns.length!==c.defenders.length ||
      v.spawned>spawns.length || (v.projectiles??[]).some(p=>p.lane>=c.lanes||p.until>c.depth*100||(p.source!==undefined&&c.defenders[p.source]?.role!=='shooter')) || v.placed.some(p=>{
        const type=c.defenders[p.type];
        if (!type || p.lane>=c.lanes || p.depth>=c.depth || p.health>type.health || terrain(c,p.lane,p.depth)==='blocked' ||
          (type.role==='support' && terrain(c,p.lane,p.depth)!=='water')) return true;
        const key=p.lane+':'+p.depth+':'+(type.role==='support');
        if (occupied.has(key)) return true;
        occupied.add(key); return false;
      }) || v.enemies.some(e=>e.index>=v.spawned || !c.enemies[e.type] ||
        e.health>c.enemies[e.type].health || e.lane>=c.lanes || e.position>c.depth*100 ||
        spawns[e.index]?.type!==e.type || spawns[e.index]?.lane!==e.lane) ||
      v.placed.some(p=>terrain(c,p.lane,p.depth)==='water' && c.defenders[p.type].role!=='support' && !occupied.has(p.lane+':'+p.depth+':true')) ||
      (v.phase==='won'&&v.spawned!==spawns.length)) return initialState(c);
  const restored={...v,projectiles:v.projectiles??[]};
  return !c.collect_supply&&restored.pending>0?collect(restored):restored;
}
const limited = (n: number) => Math.min(100000,n);
export function waveNumber(c: LaneTowerConfig, s: TowerState): number {
  return Math.max(1,c.waves.filter(w=>w.at<=s.tick).length);
}
export function terrain(c: LaneTowerConfig, lane: number, depth: number) {
  return c.terrain?.find(t=>t.lane===lane && t.depth===depth)?.kind ?? 'land';
}
export function placementProblem(c: LaneTowerConfig, s: TowerState, type: number, lane: number, depth: number): string | null {
  const d=c.defenders[type];
  if (!d || lane<0 || lane>=c.lanes || depth<0 || depth>=c.depth || !['planning','running'].includes(s.phase)) return 'Kein freies Feld.';
  if ((d.unlock_wave??1)>waveNumber(c,s)) return 'Noch nicht verfügbar.';
  if (d.cost>s.supply) return 'Vorrat reicht noch nicht.';
  if (s.phase==='running' && s.cooldowns[type]>s.tick) return 'Noch nicht nachgeladen.';
  const ground=terrain(c,lane,depth), occupants=s.placed.filter(p=>p.lane===lane && p.depth===depth);
  if (ground==='blocked' || s.enemies.some(e=>e.lane===lane && Math.floor((e.position-1)/100)===depth)) return 'Feld ist belegt.';
  if (d.role==='support') return ground==='water' && !occupants.length ? null : 'Unterlage nur auf freiem Wasser.';
  if (occupants.some(p=>c.defenders[p.type].role!=='support')) return 'Feld ist belegt.';
  return ground==='water' && !occupants.length ? 'Erst eine Unterlage setzen.' : null;
}
export function place(c: LaneTowerConfig, s: TowerState, type: number, lane: number, depth: number): TowerState {
  if (placementProblem(c,s,type,lane,depth)) return s;
  const d=c.defenders[type], cooldowns=[...s.cooldowns];
  if(s.phase==='running') cooldowns[type]=s.tick+d.cooldown;
  return {...s, supply:s.supply-d.cost, cooldowns, placed:[...s.placed,{lane,depth,type,health:d.health,ready:s.tick+d.interval}]};
}
export function remove(c: LaneTowerConfig, s: TowerState, lane: number, depth: number): TowerState {
  if (!['planning','running'].includes(s.phase)) return s;
  const found=s.placed.filter(p=>p.lane===lane&&p.depth===depth).sort((a,b)=>
    Number(c.defenders[a.type].role==='support')-Number(c.defenders[b.type].role==='support'))[0];
  return found ? {...s, placed:s.placed.filter(p=>p!==found), supply:limited(s.supply+(s.phase==='planning'?c.defenders[found.type].cost:0))} : s;
}
export function collect(s: TowerState): TowerState {
  return {...s,supply:limited(s.supply+s.pending),pending:0};
}
export function advance(c: LaneTowerConfig, old: TowerState, spawns: Spawn[]): TowerState {
  if (old.phase!=='running') return old;
  const s: TowerState={...old,tick:old.tick+1,placed:old.placed.map(p=>({...p})),enemies:old.enemies.map(e=>({...e})),guards:[...old.guards],projectiles:(old.projectiles??[]).map(p=>({...p}))};
  const income=(n:number)=>{ if(c.collect_supply) s.pending=limited(s.pending+n); else s.supply=limited(s.supply+n); };
  if(s.tick%c.supply_interval===0) income(c.supply_amount);
  for(const next of scheduledSlice(spawns,s.spawned,s.tick,w=>w.at)) {
    const e=c.enemies[next.type];
    s.enemies.push({index:s.spawned++,lane:next.lane,type:next.type,position:c.depth*100,health:e.health,ready:s.tick+e.interval});
  }
  for(const p of s.placed) {
    if(p.health<=0 || !readyAt(s.tick,p.ready)) continue;
    const d=c.defenders[p.type];
    if(d.role==='generator') { income(d.power); p.ready=s.tick+d.interval; continue; }
    if(!['shooter','burst'].includes(d.role)) continue;
    const center=p.depth*100+50;
    const targets=s.enemies.filter(e=>e.health>0&&e.lane===p.lane&&(d.role==='burst'?
      Math.abs(e.position-center)<=d.range*100:e.position>=center&&e.position-center<=d.range*100))
      .sort((a,b)=>a.position-b.position||a.index-b.index);
    if(!targets.length) continue;
    if(d.role==='burst') {
      for(const e of targets)e.health-=damageAfterArmor(d.power,c.enemies[e.type].armor);
      p.health=0;
    } else {
      // Lane projectiles are simulation objects, not a cosmetic hit animation.
      // An advancing enemy or earlier impact can change which enemy catches the shot.
      if(s.projectiles!.length>=240)continue;
      s.projectiles!.push({id:s.tick*100+p.lane*10+p.depth,lane:p.lane,position:center,until:Math.min(c.depth*100,center+d.range*100),power:d.power,source:p.type});
    }
    p.ready=s.tick+d.interval;
  }
  // Resolve the swept projectile path against enemies' previous positions before their movement.
  // Include their maximum travel this step to avoid tunnelling at high configured speed.
  const surviving:Projectile[]=[];
  for(const shot of s.projectiles!) {
    if(Math.floor(shot.id/100)===s.tick){surviving.push(shot);continue;}
    const next=Math.min(shot.until,shot.position+(shot.source===undefined?65:c.defenders[shot.source]?.projectile_speed??65));
    const target=s.enemies.filter(e=>e.health>0&&e.lane===shot.lane&&e.position>=shot.position-12&&
      e.position-c.enemies[e.type].speed<=next+12).sort((a,b)=>a.position-b.position||a.index-b.index)[0];
    if(target) target.health-=damageAfterArmor(shot.power,c.enemies[target.type].armor);
    else if(next<shot.until)surviving.push({...shot,position:next});
  }
  s.projectiles=surviving;
  s.enemies=s.enemies.filter(e=>e.health>0);
  for(const e of s.enemies) {
    if(e.health<=0) continue;
    const kind=c.enemies[e.type];
    const blocker=s.placed.filter(p=>p.health>0&&p.lane===e.lane&&e.position>=p.depth*100+70&&
      e.position-kind.speed<=p.depth*100+70).sort((a,b)=>b.depth-a.depth||
        Number(c.defenders[a.type].role==='support')-Number(c.defenders[b.type].role==='support'))[0];
    if(blocker) {
      e.position=blocker.depth*100+70;
      if(e.ready<=s.tick) { blocker.health-=kind.damage; e.ready=s.tick+kind.interval; }
    } else e.position-=kind.speed;
    if(e.position<=0) {
      if(s.guards[e.lane]) {
        s.guards[e.lane]=false;
        for(const target of s.enemies) if(target.lane===e.lane) target.health=0;
      } else { s.lives=Math.max(0,s.lives-1); e.health=0; }
    }
  }
  s.placed=s.placed.filter(p=>p.health>0);
  // A water unit cannot occupy the tile after its supporting platform is destroyed.
  s.placed=s.placed.filter(p=>terrain(c,p.lane,p.depth)!=='water'||c.defenders[p.type].role==='support'||
    s.placed.some(q=>q.lane===p.lane&&q.depth===p.depth&&c.defenders[q.type].role==='support'));
  s.enemies=s.enemies.filter(e=>e.health>0);
  const outcome=battleOutcome(s.spawned===spawns.length&&!s.enemies.length,!s.lives||s.tick>=maxTick,'lose');
  if(outcome==='won'||outcome==='lost')s.phase=outcome;
  if(s.phase!=='running')s.projectiles=[];
  return s;
}
