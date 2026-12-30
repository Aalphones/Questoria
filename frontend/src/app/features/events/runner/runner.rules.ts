/** Shared authored runner simulation. Distances are integer centimetres and time is measured in 20 Hz ticks. */
export const TICK_MS = 50;
export const MAX_TROOP = 200;
export type Profile = 'ground' | 'flight' | 'troop';
export type Command = 'left' | 'right' | 'up' | 'down' | 'action' | 'boost';
export type PieceKind = 'pickup' | 'ring' | 'hurdle' | 'overhang' | 'block' | 'enemy' | 'gate' | 'ally';
export interface Piece {
  readonly lane: number;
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
export interface RunnerFrameMedia { readonly sprite: string }
export interface RunnerAnimation {
  readonly idle?: RunnerFrameMedia;
  readonly run?: readonly RunnerFrameMedia[];
  readonly jump?: RunnerFrameMedia;
  readonly slide?: RunnerFrameMedia;
  readonly flight?: readonly RunnerFrameMedia[];
}
export interface RunnerCurve { readonly at: number; readonly offset: number }
export interface RunnerConfig {
  readonly profile: Profile;
  readonly title: string;
  readonly length: number;
  readonly speed: number;
  readonly health: number;
  readonly initial_troop?: number;
  readonly team_power?: number;
  readonly max_troop?: number;
  readonly required_collect?: number;
  readonly rows: readonly CourseRow[];
  readonly background?: string;
  readonly player_sprite?: string;
  readonly player_animation?: RunnerAnimation;
  readonly curves?: readonly RunnerCurve[];
  /** Optional roadside/cloud motifs are decorative, never colliders. */
  readonly scenery?: readonly RunnerFrameMedia[];
  readonly checkpoints?: readonly number[];
}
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
  troop: ['pickup', 'block', 'enemy', 'gate', 'ally'],
};
export function gateCount(current: number, operation: Piece['operation'], amount: number, max: number): number {
  const count = operation === 'multiply' ? current * amount : operation === 'subtract' ? current - amount :
    operation === 'divide' ? Math.floor(current / amount) : current + amount;
  return clamp(count, 1, max);
}
export function pieceLabel(piece: Piece): string {
  if (piece.kind === 'gate') {
    const symbol = { add: '+', multiply: '×', subtract: '−', divide: '÷' };
    return symbol[piece.operation ?? 'add'] + piece.amount;
  }
  return piece.label ?? ({ pickup: 'Fundstück', ring: 'Ring', hurdle: 'Springen', overhang: 'Rutschen', block: 'Ausweichen', enemy: 'Gegner', gate: 'Tor', ally: 'Verstärkung' }[piece.kind] +
    (piece.amount && ['pickup', 'ring', 'enemy', 'ally'].includes(piece.kind) ? ' ' + piece.amount : ''));
}
/** Every row must admit a safe route. Spacing allows even the outer lane/height changes before the next row.
 * The maximum collectable count is then additive across independently reachable rows. */
export function isRunnerConfig(value: unknown): value is RunnerConfig {
  if (!object(value)) return false;
  const { profile, title, length, speed, health, rows, initial_troop, max_troop, required_collect, checkpoints, team_power } = value;
  if (profile !== 'ground' && profile !== 'flight' && profile !== 'troop') return false;
  if (!text(title) || !integer(length, 24, 2400) || !integer(speed, 2, 16) || !integer(health, 1, 10) ||
      !Array.isArray(rows) || rows.length < 1 || rows.length > 200 ||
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
  const animation=value['player_animation'];
  if(animation!==undefined&&(!object(animation)||Object.keys(animation).some(k=>!['idle','run','jump','slide','flight'].includes(k))||
    ['idle','jump','slide'].some(k=>animation[k]!==undefined&&!frame(animation[k]))||
    ['run','flight'].some(k=>animation[k]!==undefined&&!frames(animation[k],12)))) return false;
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
  let previous = 0, maximum = 0;
  for (const raw of rows) {
    if (!object(raw)) return false;
    const { at, pieces } = raw;
    if (!integer(at, previous + speed * 2, length - 2) || !Array.isArray(pieces) ||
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
      if (kind === 'pickup' || kind === 'ring') pickups = Math.max(pickups, Number(amount));
      if (kind !== 'block' && !(kind === 'enemy' && profile === 'troop')) safe++;
    }
    if (gates > 0 && gates !== 3) return false;
    if (occupied.size === (profile === 'flight' ? 9 : 3) && safe === 0) return false;
    maximum += pickups;
  }
  return Number(required_collect ?? 0) <= maximum &&
    (value['background'] === undefined || text(value['background'], 255)) &&
    (value['player_sprite'] === undefined || text(value['player_sprite'], 255));
}
export function startRunner(config: RunnerConfig): RunnerState {
  return { ticks: 0, distance: 0, lane: 1, altitude: 1, health: config.health,
    troop: config.profile === 'troop' ? Math.min(config.max_troop ?? MAX_TROOP, (config.initial_troop ?? 5) + (config.team_power ?? 0)) : 1, score: 0, pickups: 0, hits: 0, gates: 0, enemies: 0,
    row: 0, jump: 0, slide: 0, boost: 0, shot: 0, protection: 0, collected: {}, result: 'running' };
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
  while (row < config.rows.length && config.rows[row].at * 100 <= distance) {
    const piece = config.rows[row++].pieces.find(p => p.lane === lane && (!flight || p.altitude === altitude));
    if (!piece) continue;
    if (piece.kind === 'pickup' || piece.kind === 'ring') {
      const amount = piece.amount ?? 1;
      pickups += amount; score += amount;
      if (piece.resource_id) collected = { ...collected, [piece.resource_id]: (Object.hasOwn(collected, piece.resource_id) ? collected[piece.resource_id] : 0) + amount };
    } else if (piece.kind === 'gate') {
      gates++; troop = gateCount(troop, piece.operation, piece.amount ?? 0, maxTeam);
    } else if (piece.kind === 'ally') {
      troop = clamp(troop + (piece.amount ?? 1), 1, maxTeam);
    } else if ((piece.kind === 'hurdle' && jump > 0) || (piece.kind === 'overhang' && slide > 0)) {
      score += 1;
    } else if (piece.kind === 'enemy' && flight && shot > 0) {
      enemies++; score += 5; shot = 0;
    } else if (piece.kind === 'enemy' && team && troop > (piece.amount ?? 1)) {
      troop -= piece.amount ?? 1; enemies++; score += 5;
    } else if (!protection) {
      hits++; health--; protection = 20;
      if (team) troop = Math.max(1, troop - (piece.amount ?? 2));
    }
  }
  const result = health <= 0 ? 'failed' : distance < config.length * 100 ? 'running' :
    pickups >= (config.required_collect ?? 0) ? 'success' : 'failed';
  return { lane, altitude, health, troop, score, pickups, hits, gates, enemies, row, collected, distance,
    ticks: previous.ticks + 1, jump: Math.max(0, jump - 1), slide: Math.max(0, slide - 1),
    boost: Math.max(0, boost - 1), shot: Math.max(0, shot - 1), protection: Math.max(0, protection - 1), result };
}
