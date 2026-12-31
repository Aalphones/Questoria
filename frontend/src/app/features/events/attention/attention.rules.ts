export interface Stimulus {
  readonly id: string;
  readonly label: string;
  readonly tags: readonly string[];
  readonly image?: string;
  readonly audio_path?: string;
  readonly motion?: boolean;
  readonly hit_size?: number;
  readonly spawn_ms?: number;
}
export interface AttentionRound {
  readonly instruction: string;
  readonly audio_path?: string;
  readonly items: readonly Stimulus[];
  readonly tags: readonly string[];
  readonly exclude_tags?: readonly string[];
  readonly sequence?: readonly string[];
  readonly wait_ms?: number;
  readonly spawn_pattern?: 'all' | 'staggered' | 'waves';
  readonly spawn_interval_ms?: number;
  readonly duration_ms?: number;
  readonly motion_ms?: number;
}
export interface AttentionConfig {
  readonly mode: 'filter' | 'go_no_go' | 'sequence';
  readonly question: string;
  readonly question_simple?: string;
  readonly question_audio_path?: string;
  readonly background?: string;
  readonly rounds: readonly AttentionRound[];
  readonly free?: boolean;
  readonly hint?: boolean;
  readonly motion_ms?: number;
  readonly hit_size?: number;
  readonly measure_response_ms?: boolean;
}
export function spawnAt(round: AttentionRound, index: number): number {
  const interval = round.spawn_interval_ms ?? 600;
  const item = round.items[index];
  return item.spawn_ms ?? (round.spawn_pattern === 'staggered' ? index * interval : round.spawn_pattern === 'waves' ? Math.floor(index / 2) * interval : 0);
}
function integerIn(value: unknown, min: number, max: number): boolean {
  return value === undefined || (typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max);
}
export function matches(item: Stimulus, round: AttentionRound): boolean {
  return round.tags.every(tag => item.tags.includes(tag)) &&
    !(round.exclude_tags ?? []).some(tag => item.tags.includes(tag));
}
export function expected(c: AttentionConfig, r: AttentionRound): readonly string[] {
  return c.mode === 'sequence' ? (r.sequence ?? []) : r.items.filter(item => matches(item, r)).map(item => item.id);
}
export function canSelect(c: AttentionConfig, r: AttentionRound, selected: readonly string[], id: string): boolean {
  const targets = expected(c, r);
  return c.mode === 'sequence' ? targets[selected.length] === id : targets.includes(id) && !selected.includes(id);
}
export function isAttentionConfig(value: unknown): value is AttentionConfig {
  if (!value || typeof value !== 'object') return false;
  const c = value as AttentionConfig;
  if (!['filter', 'go_no_go', 'sequence'].includes(c.mode) || typeof c.question !== 'string' || !c.question.trim() ||
      !Array.isArray(c.rounds) || !c.rounds.length || c.rounds.length > 20 ||
      !integerIn(c.motion_ms, 1500, 15000) || !integerIn(c.hit_size, 44, 140) ||
      (c.measure_response_ms !== undefined && typeof c.measure_response_ms !== 'boolean')) return false;
  return c.rounds.every((round: AttentionRound) => {
    if (!round || typeof round.instruction !== 'string' || !round.instruction.trim() ||
      !Array.isArray(round.items) || !round.items.length || round.items.length > 8 ||
      !Array.isArray(round.tags) || !round.tags.every(tag => typeof tag === 'string') ||
      (round.exclude_tags !== undefined && (!Array.isArray(round.exclude_tags) || !round.exclude_tags.every(tag => typeof tag === 'string'))) ||
      !integerIn(round.wait_ms, 500, 10000) || !integerIn(round.spawn_interval_ms, 200, 4000) ||
      !integerIn(round.duration_ms, 1000, 60000) || !integerIn(round.motion_ms, 1500, 15000) ||
      (round.spawn_pattern !== undefined && !['all','staggered','waves'].includes(round.spawn_pattern)) ||
      !round.items.every((item: Stimulus) => item && typeof item.id === 'string' && !!item.id && typeof item.label === 'string' && !!item.label.trim() && Array.isArray(item.tags) && item.tags.every(tag => typeof tag === 'string') &&
        integerIn(item.hit_size, 44, 140) && integerIn(item.spawn_ms, 0, 30000))) return false;
    const ids = round.items.map(item => item.id);
    if (new Set(ids).size !== ids.length) return false;
    if (c.mode === 'sequence') return Array.isArray(round.sequence) && round.sequence.length > 0 && round.sequence.length <= 20 && round.sequence.every(id => ids.includes(id));
    if (round.sequence !== undefined) return false;
    return c.mode === 'go_no_go' ? ids.length === 1 : expected(c, round).length > 0;
  });
}

/** A stop is an inhibition task, never another button. Only actual visible,
 * unpaused logical milliseconds count toward an automatic successful wait. */
export const DEFAULT_WAIT_MS=1000;
export interface AttentionClock {readonly elapsed:number;readonly dwell:number;}
export function advanceAttentionClock(c:AttentionConfig,round:AttentionRound,clock:AttentionClock,delta:number,active:boolean,allVisible:boolean,held:boolean,slow=false):{clock:AttentionClock;withheld:boolean}{
  if(!active)return {clock,withheld:false};
  const step=Math.min(250,Math.max(0,Number.isFinite(delta)?delta:0))/(slow?2:1);
  const elapsed=clock.elapsed+step;
  if(c.mode!=='go_no_go'||expected(c,round).length!==0||held)return {clock:{elapsed,dwell:clock.dwell},withheld:false};
  const spawn=allVisible?0:spawnAt(round,0);
  const visible=Math.max(0,elapsed-Math.max(spawn,clock.elapsed));
  const dwell=clock.dwell+visible;
  return {clock:{elapsed,dwell},withheld:dwell>=(round.wait_ms??DEFAULT_WAIT_MS)};
}
export type CanonicalSignal='stop'|'go';
/** Labels/tags must explicitly name a traffic signal and agree with the
 * authored rule. Generic attention exercises never receive answer-colouring. */
export function canonicalSignal(c:AttentionConfig,round:AttentionRound,item:Stimulus):CanonicalSignal|null{
  if(c.mode!=='go_no_go'||round.items.length!==1)return null;
  const words=[item.label,...item.tags].map(s=>s.trim().toLocaleLowerCase('de-DE'));
  const stop=words.some(s=>s==='stopp'||s==='stop'),go=words.some(s=>s==='los'||s==='go');
  if(stop===go)return null;
  return stop&&expected(c,round).length===0?'stop':go&&expected(c,round).includes(item.id)?'go':null;
}

/** An authored raster character is itself the signal, not a traffic-sign label. */
export function presentedSignal(c:AttentionConfig,round:AttentionRound,item:Stimulus):CanonicalSignal|null {
  return item?.image && /\.(?:png|webp|jpe?g|avif)$/i.test(item.image) ? null : canonicalSignal(c,round,item);
}
