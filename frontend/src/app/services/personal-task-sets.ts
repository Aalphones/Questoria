import type { DataPool } from '../models/dynamic-data.types';
import type { LearningOrigin } from './learning-origin';

export type TaskSetBindings = Readonly<Record<string, string>>;
const MAX_MISSION_POOLS = 10;
const poolId = (v: unknown): v is string => typeof v === 'string' &&
  /^[A-Za-z0-9_][A-Za-z0-9_-]{0,99}$/.test(v) && !['__proto__','constructor','prototype'].includes(v);
export const taskSetId = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{32}$/.test(v);

/** Only the immutable IDs are persisted, never the personal pool itself. */
export function validTaskSets(raw: unknown): raw is TaskSetBindings {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const entries = Object.entries(raw);
  return entries.length > 0 && entries.length <= MAX_MISSION_POOLS &&
    entries.every(([pool, set]) => poolId(pool) && taskSetId(set));
}

export function sameTaskSets(a: TaskSetBindings | undefined,b: TaskSetBindings | undefined): boolean {
  return Object.keys(a??{}).length === Object.keys(b??{}).length &&
    Object.entries(a??{}).every(([key,set]) => Object.hasOwn(b??{},key) && b?.[key]===set);
}

/** The active list is at world scope; only the mission's declared pools may
 * enter its journal. An invalid response does not become an assignment. */
export function selectTaskSets(raw: unknown,pools: readonly string[]): TaskSetBindings | undefined {
  const sets=(raw as {sets?:unknown}|null)?.sets;
  if(!Array.isArray(sets))throw Error('Ungültige Aufgabensatzliste.');
  const result:Record<string,string>={};
  for(const entry of sets){
    if(!entry||typeof entry!=='object'||!poolId(entry.pool_id)||!taskSetId(entry.set_id))throw Error('Ungültiger Aufgabensatz.');
    if(!pools.includes(entry.pool_id))continue;
    if(Object.hasOwn(result,entry.pool_id))throw Error('Mehrere Aufgabensätze für einen Pool.');
    result[entry.pool_id]=entry.set_id;
  }
  if(Object.keys(result).length===0)return undefined;
  if(!validTaskSets(result))throw Error('Zu viele Aufgabensätze.');
  return result;
}

export function boundTaskPool(pool: unknown,expectedPoolId: string): DataPool {
  if(!pool||typeof pool!=='object'||(pool as DataPool).id!==expectedPoolId||
    !Array.isArray((pool as DataPool).entries)||(pool as DataPool).entries.length<1||
    (pool as DataPool).entries.length>500)throw Error('Gebundener Aufgabensatz passt nicht zum Pool.');
  return pool as DataPool;
}

/** Preserve every personal origin (a generated task may draw several pools).
 * The singular top-level ID remains for the old report format when unambiguous. */
export function personalOrigins(entries: readonly LearningOrigin[],bindings: TaskSetBindings | undefined) {
  const origins=entries.map(entry=>{
    const set=bindings&&Object.hasOwn(bindings,entry.pool_id)?bindings[entry.pool_id]:undefined;
    return {...entry,...(set?{set_id:set}:{})};
  });
  const distinct=[...new Set(origins.flatMap(origin=>origin.set_id?[origin.set_id]:[]))];
  return {entries:origins,...(distinct.length===1?{set_id:distinct[0]}:{})};
}
