import {isControlArt,type ControlArt} from '../../../services/control-art';
/** Shared authored runner simulation. Distances are integer centimetres and time is measured in 20 Hz ticks. */
export const TICK_MS = 50;
export const MAX_TROOP = 200;
export type Profile = 'ground' | 'flight' | 'troop';
export type Command = 'left' | 'right' | 'up' | 'down' | 'action' | 'boost';
export type PieceKind = 'pickup' | 'ring' | 'hurdle' | 'overhang' | 'block' | 'enemy' | 'gate' | 'ally' | 'module';
export interface Piece {
  readonly lane: number;
  readonly module_id?:string;
  readonly altitude?: number;
  readonly kind: PieceKind;
  readonly label?: string;
  readonly sprite?: string;
  readonly resource_id?: string;
  readonly amount?: number;
  readonly operation?: 'add' | 'multiply' | 'subtract' | 'divide';
}
export interface CourseRow {
  readonly at: number;
  readonly pieces: readonly Piece[];
}
export interface RunnerFrameMedia { readonly sprite: string; readonly mirror_x?: boolean }
export interface RunnerAnimation {
  readonly idle?: RunnerFrameMedia;
  readonly run?: readonly RunnerFrameMedia[];
  readonly jump?: RunnerFrameMedia;
  readonly slide?: RunnerFrameMedia | readonly RunnerFrameMedia[];
  readonly flight?: readonly RunnerFrameMedia[];
  readonly fire?: readonly RunnerFrameMedia[];
}
export interface RunnerCurve { readonly at: number; readonly offset: number }
export type ModulePattern='pulse'|'rapid'|'surge';
export interface TroopModule {id:string;label:string;pattern:ModulePattern;sprite?:string;projectile?:RunnerFrameMedia}
export interface RunnerMaterial {readonly texture_asset_id:string;readonly meters:number;readonly role?:'texture'|'background'}
export interface RunnerConfig {
  readonly ambience_asset_id?:string;
  readonly camera_profile?:'compact'|'wide';
  readonly road_texture?:RunnerMaterial;readonly side_texture?:RunnerMaterial;
  readonly lane_markings?:boolean;readonly show_piece_labels?:boolean;readonly background_fit?:'cover'|'contain';
  readonly control_art?:ControlArt;
 readonly troop_modules?:{initial:string;loadouts:readonly TroopModule[]};
  readonly profile: Profile;
  readonly title: string;
  readonly length: number;
  readonly speed: number;
  readonly health: number;
  readonly initial_troop?: number;
  readonly team_power?: number;
  readonly max_troop?: number;
  readonly required_collect?: number;
  readonly required_enemies?: number;
  readonly rows: readonly CourseRow[];
  readonly background?: string;
  readonly player_sprite?: string;
  readonly player_animation?: RunnerAnimation;
  readonly troop_projectile?: RunnerFrameMedia;
  readonly curves?: readonly RunnerCurve[];
  /** Optional roadside/cloud motifs are decorative, never colliders. */
  readonly scenery?: readonly RunnerFrameMedia[];
  readonly checkpoints?: readonly number[];
}
export type ChunkPhase='intro'|'body'|'recovery'|'finish';
export interface RunnerChunk {readonly id:string;readonly phase:ChunkPhase;readonly length:number;readonly rows:readonly CourseRow[];readonly checkpoints?:readonly number[]}
export interface RunnerCourse {readonly chunks:readonly RunnerChunk[];readonly sequence:readonly (string|readonly string[])[];readonly seed?:number}
export type RunnerAuthoringConfig=Omit<RunnerConfig,'rows'>&({readonly rows:readonly CourseRow[];readonly course?:never}|{readonly course:RunnerCourse;readonly rows?:never});
export interface RunnerState {
  readonly ticks: number;
  readonly distance: number;
  readonly lane: number;
  readonly altitude: number;
  readonly health: number;
  readonly troop: number;
  readonly score: number;
  readonly pickups: number;
  readonly hits: number;
  readonly gates: number;
  readonly enemies: number;
  readonly row: number;
  readonly jump: number;
  readonly slide: number;
  readonly boost: number;
  readonly shot: number;
  readonly protection: number;
  readonly collected: Readonly<Record<string, number>>;
  /** Optional bounded JSON combat snapshot; old runs without it start with intact upcoming foes. */
  readonly troopCombat?: string;
  readonly result: 'running' | 'success' | 'failed';
}
const integer = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max = 120): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));
const allowed: Record<Profile, readonly PieceKind[]> = {
  ground: ['pickup', 'hurdle', 'overhang', 'block'],
  flight: ['pickup', 'ring', 'block', 'enemy'],
  troop: ['pickup', 'block', 'enemy', 'gate', 'ally','module'],
};
/** Toy-bot energy pulses. Target identity is immutable once fired; no renderer-dependent hits. */
export interface TroopPulse { readonly target:number; readonly at:number; readonly power:number; readonly module?:string }
export interface TroopCombat { readonly damage:Readonly<Record<string,number>>; readonly pulses:readonly TroopPulse[]; readonly cooldown:number;readonly module?:string }
const emptyCombat=():TroopCombat=>({damage:{},pulses:[],cooldown:0});
export function readTroopCombat(raw:unknown):TroopCombat|null{
  if(typeof raw!=='string'||raw.length>4096)return null;
  try{
    const v:unknown=JSON.parse(raw);
    if(!object(v)||Object.keys(v).some(k=>!['damage','pulses','cooldown','module'].includes(k))||!object(v['damage'])||!Array.isArray(v['pulses'])||
      v['pulses'].length>12||!integer(v['cooldown'],0,9)||(v['module']!==undefined&&!moduleId(v['module'])))return null;
    const damage=v['damage'],pulses=v['pulses'];
    if(Object.keys(damage).length>24||Object.entries(damage).some(([k,n])=>! /^([0-9]|[1-9][0-9]{1,2})$/.test(k)||Number(k)>599||!integer(n,0,200)))return null;
    if(pulses.some(p=>!object(p)||Object.keys(p).some(k=>!['target','at','power','module'].includes(k))||(p['module']!==undefined&&!moduleId(p['module']))||!integer(p['target'],0,599)||!integer(p['at'],0,240000)||!integer(p['power'],1,100)))return null;
    return {damage:damage as Record<string,number>,pulses:pulses as TroopPulse[],cooldown:v['cooldown'],...(typeof v['module']==='string'?{module:v['module']}: {})};
  }catch{return null}
}
const moduleId=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z_][a-zA-Z0-9_-]{0,63}$/.test(v)&&!['__proto__','constructor','prototype'].includes(v);
export const activeModule=(c:RunnerConfig,s:RunnerState)=>c.troop_modules?.loadouts.find(m=>m.id===(troopCombat(s).module??c.troop_modules?.initial));
export const troopCombat=(state:RunnerState):TroopCombat=>readTroopCombat(state.troopCombat)??emptyCombat();
export const enemyKey=(row:number,lane:number):number=>row*3+lane;
export function enemyHealth(piece:Piece,row:number,combat:TroopCombat):number{
  return Math.max(0,(piece.amount??1)-(combat.damage[enemyKey(row,piece.lane)]??0));
}
export function validTroopRestore(config:RunnerConfig,state:RunnerState):boolean{
  if(state.troopCombat===undefined)return true;
  if(config.profile!=='troop')return false;
  const combat=readTroopCombat(state.troopCombat);if(!combat)return false;
  const allowedModule=(id:string|undefined)=>id===undefined||!!config.troop_modules?.loadouts.some(m=>m.id===id);
  if(!allowedModule(combat.module)||combat.pulses.some(p=>!allowedModule(p.module)))return false;
  const validTarget=(key:number):Piece|undefined=>Math.floor(key/3)>=state.row
    ?config.rows[Math.floor(key/3)]?.pieces.find(p=>p.kind==='enemy'&&p.lane===key%3):undefined;
  return Object.entries(combat.damage).every(([key,damage])=>{
    const target=validTarget(Number(key));return !!target&&damage<=(target.amount??1);
  })&&combat.pulses.every(p=>!!validTarget(p.target)&&p.at>=state.distance-100&&p.at<config.rows[Math.floor(p.target/3)].at*100);
}
export function gateCount(current: number, operation: Piece['operation'], amount: number, max: number): number {
  const count = operation === 'multiply' ? current * amount : operation === 'subtract' ? current - amount :
    operation === 'divide' ? Math.floor(current / amount) : current + amount;
  return clamp(count, 1, max);
}
export function pieceLabel(piece: Piece): string {
  if(piece.kind==='module')return piece.label??'✦ '+piece.module_id;
  if (piece.kind === 'gate') {
    const symbol = { add: '+', multiply: '×', subtract: '−', divide: '÷' };
    return symbol[piece.operation ?? 'add'] + piece.amount;
  }
  return piece.label ?? ({ pickup: 'Fundstück', ring: 'Ring', hurdle: 'Springen', overhang: 'Rutschen', block: 'Ausweichen', enemy: 'Gegner', gate: 'Tor', ally: 'Verstärkung',module:'Modul' }[piece.kind] +
    (piece.amount && ['pickup', 'ring', 'enemy', 'ally'].includes(piece.kind) ? ' ' + piece.amount : ''));
}
/** Every row must admit a safe route. Spacing allows even the outer lane/height changes before the next row.
 * The maximum collectable count is then additive across independently reachable rows. */
function validFlat(value: unknown,local=false): value is RunnerConfig {
  if (!object(value)||!isControlArt(value['control_art'])) return false;
  const { profile, title, length, speed, health, rows, initial_troop, max_troop, required_collect, checkpoints, team_power } = value;
  if (profile !== 'ground' && profile !== 'flight' && profile !== 'troop') return false;
  if(value['camera_profile']!==undefined&&value['camera_profile']!=='compact'&&value['camera_profile']!=='wide')return false;
  if (!text(title) || !integer(length, local?4:24, 2400) || !integer(speed, 2, 16) || !integer(health, 1, 10) ||
      !Array.isArray(rows) || rows.length < (local?0:1) || rows.length > 200 ||
      (initial_troop !== undefined && !integer(initial_troop, 1, MAX_TROOP)) ||
      (max_troop !== undefined && !integer(max_troop, 1, MAX_TROOP)) ||
      (team_power !== undefined && !integer(team_power, 0, 200)) ||
      (profile !== 'troop' && (initial_troop !== undefined || max_troop !== undefined || team_power !== undefined)) ||
      Number(initial_troop ?? 5) > Number(max_troop ?? MAX_TROOP) ||
      (required_collect !== undefined && !integer(required_collect, 0, 20000))) return false;
  if (checkpoints !== undefined && (!Array.isArray(checkpoints) || checkpoints.length > 20 ||
      checkpoints.some((at, i) => !integer(at, 1, length - 1) || (i > 0 && at <= checkpoints[i-1])))) return false;
  const frame = (entry:unknown):boolean => object(entry)&&text(entry['sprite'],255)&&Object.keys(entry).length===1;
  const frames = (entries:unknown,max:number):boolean => Array.isArray(entries)&&entries.length>=1&&entries.length<=max&&entries.every(frame);
  const runFrames=(entries:unknown):boolean=>Array.isArray(entries)&&entries.length>=1&&entries.length<=12&&entries.every(e=>object(e)&&text(e['sprite'],255)&&Object.keys(e).every(k=>k==='sprite'||k==='mirror_x')&&(e['mirror_x']===undefined||typeof e['mirror_x']==='boolean'));
  const modules=value['troop_modules'];
  if(modules!==undefined&&(!object(modules)||profile!=='troop'||Object.keys(modules).some(k=>!['initial','loadouts'].includes(k))||!moduleId(modules['initial'])||!Array.isArray(modules['loadouts'])||modules['loadouts'].length<1||modules['loadouts'].length>8||modules['loadouts'].some(m=>!object(m)||Object.keys(m).some(k=>!['id','label','pattern','sprite','projectile'].includes(k))||!moduleId(m['id'])||!text(m['label'],60)||!['pulse','rapid','surge'].includes(String(m['pattern']))||(m['sprite']!==undefined&&!text(m['sprite'],255))||(m['projectile']!==undefined&&!frame(m['projectile'])))||new Set(modules['loadouts'].map(m=>m['id'])).size!==modules['loadouts'].length||!modules['loadouts'].some(m=>m['id']===modules['initial'])))return false;
  const material=(v:unknown):boolean=>object(v)&&Object.keys(v).every(k=>['texture_asset_id','meters','role'].includes(k))&&typeof v['texture_asset_id']==='string'&&/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(png|webp|jpe?g)$/.test(v['texture_asset_id'])&&v['texture_asset_id'].length<=255&&typeof v['meters']==='number'&&Number.isFinite(v['meters'])&&v['meters']>=.5&&v['meters']<=24&&(v['role']===undefined||v['role']==='texture'||v['role']==='background');
  if(['road_texture','side_texture'].some(k=>value[k]!==undefined&&!material(value[k]))||['lane_markings','show_piece_labels'].some(k=>value[k]!==undefined&&typeof value[k]!=='boolean')||(value['background_fit']!==undefined&&!['cover','contain'].includes(String(value['background_fit']))))return false;
  const animation=value['player_animation'];
  if(animation!==undefined&&(!object(animation)||Object.keys(animation).some(k=>!['idle','run','jump','slide','flight','fire'].includes(k))||
    ['idle','jump'].some(k=>animation[k]!==undefined&&!frame(animation[k]))||
    (animation['slide']!==undefined&&!frame(animation['slide'])&&!runFrames(animation['slide']))||
    (animation['run']!==undefined&&!runFrames(animation['run']))||['flight','fire'].some(k=>animation[k]!==undefined&&!frames(animation[k],12)))) return false;
  if((value['troop_projectile']!==undefined&&(profile!=='troop'||!frame(value['troop_projectile'])))||
    (profile!=='troop'&&object(animation)&&animation['fire']!==undefined))return false;
  const curves=value['curves'];
  if(curves!==undefined){
    if(!Array.isArray(curves)||curves.length>48)return false;
    let last=-1;
    for(const point of curves){
      if(!object(point)||Object.keys(point).length!==2||!integer(point['at'],0,length)||
        typeof point['offset']!=='number'||!Number.isFinite(point['offset'])||Math.abs(point['offset'])>1.5||
        (last>=0&&point['at']-last<Math.max(6,speed)))return false;
      last=point['at'];
    }
  }
  if(value['scenery']!==undefined&&!frames(value['scenery'],12))return false;
  if(value['required_enemies']!==undefined&&(profile!=='troop'||!integer(value['required_enemies'],0,600)))return false;
  let previous = local?-speed:0, maximum = 0, enemyCount=0;
  for (const raw of rows) {
    if (!object(raw)) return false;
    const { at, pieces } = raw;
    if (!integer(at, previous + speed * 2, length - (local?speed:2)) || !Array.isArray(pieces) ||
        pieces.length < 1 || pieces.length > (profile === 'flight' ? 9 : 3)) return false;
    previous = at;
    const occupied = new Set<number>();
    let safe = 0, pickups = 0, gates = 0;
    for (const p of pieces) {
      if (!object(p) || !integer(p['lane'], 0, 2) || !allowed[profile].some(k => k === p['kind'])) return false;
      const { lane, altitude, kind, amount, operation, resource_id: resource } = p;
      if (profile === 'flight' ? !integer(altitude, 0, 2) : altitude !== undefined) return false;
      const pos = Number(lane) + 3 * Number(altitude ?? 0);
      if (occupied.has(pos)) return false;
      occupied.add(pos);
      if(kind==='module'){gates++;if(!moduleId(p['module_id'])||!object(modules)||!Array.isArray(modules['loadouts'])||!modules['loadouts'].some(m=>m['id']===p['module_id'])||amount!==undefined)return false;}
      else if(p['module_id']!==undefined)return false;
      if (kind === 'gate') {
        gates++;
        if (!['add', 'subtract', 'multiply', 'divide'].some(op => op === operation) ||
            !integer(amount, operation === 'multiply' || operation === 'divide' ? 1 : 0, operation === 'multiply' || operation === 'divide' ? 10 : MAX_TROOP)) return false;
      } else if (['pickup','ring','enemy','ally'].includes(String(kind))) {
        if (!integer(amount, 1, kind === 'enemy' || kind === 'ally' ? MAX_TROOP : 100)) return false;
      } else if (amount !== undefined) return false;
      if (kind !== 'gate' && operation !== undefined) return false;
      if (resource !== undefined && ((kind !== 'pickup' && kind !== 'ring') || typeof resource !== 'string' || !/^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,63}$/.test(resource) || ['__proto__','constructor','prototype'].includes(resource))) return false;
      if (p['label'] !== undefined && !text(p['label'], 60)) return false;
      if (p['sprite'] !== undefined && !text(p['sprite'], 255)) return false;
      if(kind==='enemy')enemyCount++;
      if (kind === 'pickup' || kind === 'ring') pickups = Math.max(pickups, Number(amount));
      if (kind !== 'block' && !(kind === 'enemy' && profile === 'troop')) safe++;
    }
    if (gates > 0 && gates !== 3) return false;
    if (occupied.size === (profile === 'flight' ? 9 : 3) && safe === 0) return false;
    maximum += pickups;
  }
  return Number(required_collect ?? 0) <= maximum && Number(value['required_enemies']??0)<=enemyCount &&
    (value['ambience_asset_id']===undefined||text(value['ambience_asset_id'],255)) &&
    (value['background'] === undefined || text(value['background'], 255)) &&
    (value['player_sprite'] === undefined || text(value['player_sprite'], 255));
}
/** Compile a bounded, reusable chunk library to the exact legacy row model.
 * Selection is fixed by the authored seed, never wall time or runtime randomness.
 * Every alternative is checked locally; equal phase/length preserves the route
 * contract, and the final global validator checks transitions and objectives. */
export function compileRunnerConfig(value:unknown):RunnerConfig|null {
  if(!object(value))return null;
  if(value['course']===undefined)return validFlat(value)?value:null;
  if(value['rows']!==undefined||!object(value['course'])||!integer(value['speed'],2,16)||!integer(value['length'],24,2400))return null;
  const {course,...base}=value;const {chunks,sequence,seed}=course;
  if(Object.keys(course).some(k=>!['chunks','sequence','seed'].includes(k))||!Array.isArray(chunks)||chunks.length<4||chunks.length>32||!Array.isArray(sequence)||sequence.length<4||sequence.length>32||(seed!==undefined&&!integer(seed,1,2147483646)))return null;
  const library=new Map<string,RunnerChunk>();let sourceRows=0;
  for(const entry of chunks){
    if(!object(entry)||Object.keys(entry).some(k=>!['id','phase','length','rows','checkpoints'].includes(k))||!moduleId(entry['id'])||library.has(entry['id'])||!['intro','body','recovery','finish'].includes(String(entry['phase']))||!integer(entry['length'],2*value['speed'],2400)||!Array.isArray(entry['rows'])||entry['rows'].length>64)return null;
    const chunk=entry as unknown as RunnerChunk;sourceRows+=chunk.rows.length;if(sourceRows>400)return null;
    if(chunk.phase==='body'&&!chunk.rows.length||!validFlat({...base,length:chunk.length,rows:chunk.rows,checkpoints:chunk.checkpoints,curves:undefined,required_collect:0,required_enemies:undefined},true))return null;
    if(chunk.phase==='recovery'&&chunk.rows.some(row=>row.pieces.some(piece=>!['pickup','ring','ally'].includes(piece.kind))))return null;
    library.set(chunk.id,chunk);
  }
  let random=Number(seed??1),at=0,body=false,recovery=false;const rows:CourseRow[]=[],points:number[]=[];
  for(const [index,slot] of sequence.entries()){
    const choices=typeof slot==='string'?[slot]:slot;if(!Array.isArray(choices)||choices.length<1||choices.length>4||new Set(choices).size!==choices.length||choices.some(id=>!moduleId(id)||!library.has(id)))return null;
    const options=choices.map(id=>library.get(id)!);const first=options[0];if(options.some(ch=>ch.phase!==first.phase||ch.length!==first.length))return null;
    if(index===0?first.phase!=='intro':index===sequence.length-1?first.phase!=='finish':first.phase!=='body'&&first.phase!=='recovery')return null;
    if(first.phase==='body')body=true;
    if(first.phase==='recovery'){if(!body)return null;recovery=true;}
    random=(random*48271)%2147483647;const selected=options[random%options.length];
    for(const row of selected.rows)rows.push({...row,at:row.at+at});for(const cp of selected.checkpoints??[])points.push(cp+at);at+=selected.length;
    if(at>value['length']||rows.length>200||points.length>20)return null;
  }
  if(at!==value['length']||!body||!recovery)return null;
  if(base['checkpoints']!==undefined){if(!Array.isArray(base['checkpoints'])||!base['checkpoints'].every((p,i,a)=>integer(p,1,(value['length'] as number)-1)&&(i===0||p>a[i-1])))return null;points.push(...base['checkpoints']);}
  points.sort((a,b)=>a-b);const result={...base,rows,...(points.length?{checkpoints:points}:{})};return validFlat(result)?result:null;
}
export function isRunnerConfig(value:unknown):value is RunnerAuthoringConfig{return compileRunnerConfig(value)!==null;}
export function startRunner(config: RunnerConfig): RunnerState {
  return { ticks: 0, distance: 0, lane: 1, altitude: 1, health: config.health,
    troop: config.profile === 'troop' ? Math.min(config.max_troop ?? MAX_TROOP, (config.initial_troop ?? 5) + (config.team_power ?? 0)) : 1, score: 0, pickups: 0, hits: 0, gates: 0, enemies: 0,
    row: 0, jump: 0, slide: 0, boost: 0, shot: 0, protection: 0, collected: {}, result: 'running' };
}
/** Shared swept lane/height position over one fixed step. The renderer uses the same
 * interpolation as encounters, so switching lanes never teleports a pickup into the player. */
export function runnerPosition(previous: Pick<RunnerState,'lane'|'altitude'>, lane: number, altitude: number, fraction: number): {lane:number;altitude:number} {
  const t=clamp(fraction,0,1);
  return {lane:previous.lane+(lane-previous.lane)*t,altitude:previous.altitude+(altitude-previous.altitude)*t};
}
/** Resolve exactly one authored cell at the longitudinal crossing time, not the
 * requested final lane. Pickups/rings need genuine overlap with their lane centre;
 * gates and hazards use the nearest cell, keeping every authored route meaningful. */
export function runnerEncounter(config:RunnerConfig,previous:RunnerState,lane:number,altitude:number,distance:number,rowIndex:number):Piece|undefined {
  const row=config.rows[rowIndex];
  if(!row||row.at*100<=previous.distance||row.at*100>distance||distance<=previous.distance)return undefined;
  const position=runnerPosition(previous,lane,altitude,(row.at*100-previous.distance)/(distance-previous.distance));
  const flight=config.profile==='flight';
  const piece=row.pieces.find(p=>p.lane===Math.round(position.lane)&&(!flight||p.altitude===Math.round(position.altitude)));
  if(!piece)return undefined;
  if(['pickup','ring','ally'].includes(piece.kind)){
    const radius=.40;
    if(Math.abs(piece.lane-position.lane)>radius||flight&&Math.abs((piece.altitude??1)-position.altitude)>radius)return undefined;
  }
  return piece;
}
export function advance(config: RunnerConfig, previous: RunnerState, commands: readonly Command[]): RunnerState {
  if (previous.result !== 'running') return previous;
  let { lane, altitude, jump, slide, boost, shot, protection, health, troop, score, pickups, hits, gates, enemies, row, collected } = previous;
  const flight = config.profile === 'flight';
  const team = config.profile === 'troop';
  for (const command of commands) {
    if (command === 'left' || command === 'right') lane = clamp(lane + (command === 'left' ? -1 : 1), 0, 2);
    if (flight && (command === 'up' || command === 'down')) altitude = clamp(altitude + (command === 'up' ? 1 : -1), 0, 2);
    if (flight && command === 'boost' && !boost) boost = 15;
    if (flight && command === 'action' && !shot) shot = 14;
    if (config.profile === 'ground' && (command === 'up' || command === 'action') && !jump && !slide) jump = 16;
    if (config.profile === 'ground' && command === 'down' && !jump && !slide) slide = 16;
  }
  const distance = Math.min(config.length * 100, previous.distance + config.speed * (boost > 0 ? 8 : 5));
  const maxTeam = config.max_troop ?? MAX_TROOP;
  const combat=team?troopCombat(previous):null;
  let module=combat?.module??config.troop_modules?.initial;
  const pattern=config.troop_modules?.loadouts.find(m=>m.id===module)?.pattern??'pulse';
  const damage:Record<string,number>={...(combat?.damage??{})};
  const pulses:TroopPulse[]=[];
  let cooldown=Math.max(0,(combat?.cooldown??0)-1);
  if(team&&combat){
    // Advance old pulses first. Swept longitudinal crossing means fast pulses cannot skip a target.
    for(const pulse of combat.pulses){
      const targetRow=config.rows[Math.floor(pulse.target/3)];
      const target=targetRow?.pieces.find(p=>p.kind==='enemy'&&p.lane===pulse.target%3);
      if(!target||Math.floor(pulse.target/3)<row||(damage[pulse.target]??0)>=(target.amount??1))continue;
      const fired=config.troop_modules?.loadouts.find(m=>m.id===pulse.module)?.pattern??'pulse';
      const at=pulse.at+config.speed*5+(fired==='rapid'?220:fired==='surge'?100:140);
      if(at>=targetRow.at*100){
        const hp=target.amount??1,remaining=hp-(damage[pulse.target]??0);
        damage[pulse.target]=Math.min(hp,(damage[pulse.target]??0)+pulse.power);
        if(remaining>0&&damage[pulse.target]===hp){enemies++;score+=5}
        if(fired==='surge')for(const v of targetRow.pieces.filter(v=>v.kind==='enemy'&&Math.abs(v.lane-target.lane)===1)){const k=enemyKey(Math.floor(pulse.target/3),v.lane),max=v.amount??1,old=damage[k]??0;damage[k]=Math.min(max,old+Math.ceil(pulse.power*.45));if(old<max&&damage[k]===max){enemies++;score+=5;}}
      }else pulses.push({...pulse,at});
    }
    // A volley flies forward along the selected lane. A gate or solid block in that lane
    // shields later rows until the formation crosses it. Killed targets never take a second hit.
    if(!cooldown&&pulses.length<12){
      const range=Math.max(18,config.speed*4)*100;
      for(let i=row;i<config.rows.length&&config.rows[i].at*100-previous.distance<=range;i++){
        const ahead=config.rows[i],target=ahead.pieces.find(p=>p.lane===lane);
        if(target?.kind==='gate'||target?.kind==='module'||target?.kind==='block')break;
        const key=enemyKey(i,lane);
        if(ahead.at*100<=distance||target?.kind!=='enemy'||(damage[key]??0)>=(target.amount??1))continue;
        // A visible volley represents the formation: a bigger troop supplies more energy.
        pulses.push({target:key,at:distance,power:Math.max(1,Math.min(100,Math.ceil(troop*(pattern==='rapid'?.35:pattern==='surge'?.9:.5)))),...(module?{module}:{})});cooldown=pattern==='rapid'?3:pattern==='surge'?9:6;break;
      }
    }
  }
  while (row < config.rows.length && config.rows[row].at * 100 <= distance) {
    const encounter=row;
    const piece = runnerEncounter(config,previous,lane,altitude,distance,row++);
    if (!piece) continue;
    if (piece.kind === 'pickup' || piece.kind === 'ring') {
      const amount = piece.amount ?? 1;
      pickups += amount; score += amount;
      if (piece.resource_id) collected = { ...collected, [piece.resource_id]: (Object.hasOwn(collected, piece.resource_id) ? collected[piece.resource_id] : 0) + amount };
    } else if (piece.kind === 'gate') {
      gates++; troop = gateCount(troop, piece.operation, piece.amount ?? 0, maxTeam);
    } else if(piece.kind==='module'){module=piece.module_id;cooldown=0;gates++;}
    else if (piece.kind === 'ally') {
      troop = clamp(troop + (piece.amount ?? 1), 1, maxTeam);
    } else if ((piece.kind === 'hurdle' && jump > 0) || (piece.kind === 'overhang' && slide > 0)) {
      score += 1;
    } else if (piece.kind === 'enemy' && flight && shot > 0) {
      enemies++; score += 5; shot = 0;
    } else if (piece.kind === 'enemy' && team) {
      const remaining=Math.max(0,(piece.amount??1)-(damage[enemyKey(encounter,piece.lane)]??0));
      if(remaining>0&&!protection){
        hits++;health--;protection=20;troop=Math.max(1,troop-remaining);
      }
    } else if (!protection) {
      hits++; health--; protection = 20;
      if (team) troop = Math.max(1, troop - (piece.amount ?? 2));
    }
  }
  // Retire past rows/pulses, including skipped opponents. This bounds save size independently of track length.
  const snapshot=team?JSON.stringify({damage:Object.fromEntries(Object.entries(damage).filter(([key])=>Math.floor(Number(key)/3)>=row)),
    pulses:pulses.filter(p=>Math.floor(p.target/3)>=row),cooldown,...(module?{module}:{})}):undefined;
  const result = health <= 0 ? 'failed' : distance < config.length * 100 ? 'running' :
    pickups >= (config.required_collect ?? 0) && (!team||enemies>=(config.required_enemies??0)) ? 'success' : 'failed';
  return { lane, altitude, health, troop, score, pickups, hits, gates, enemies, row, collected, distance,
    ticks: previous.ticks + 1, jump: Math.max(0, jump - 1), slide: Math.max(0, slide - 1),
    boost: Math.max(0, boost - 1), shot: Math.max(0, shot - 1), protection: Math.max(0, protection - 1), result,
    ...(snapshot!==undefined?{troopCombat:snapshot}:{}) };
}
