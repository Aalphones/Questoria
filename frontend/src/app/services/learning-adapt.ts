import type { EvidenceKind, HelpDegree } from '../models/learning.types';
import type { DifficultyLevel } from '../models/content.types';
import type { DataPoolEntry } from '../models/dynamic-data.types';

export type Stage = 1 | 2 | 3;
export type GameRule = Stage | 'auto';
export interface GameProfile { readonly stage: Stage; readonly difficultyLevelId: string; }
export function validGameProfile(value: unknown): value is GameProfile {
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const p=value as Partial<GameProfile>;
  return Object.keys(p).length===2 && [1,2,3].includes(p.stage??0) && typeof p.difficultyLevelId==='string' &&
    /^[A-Za-z0-9_][A-Za-z0-9_-]{0,99}$/.test(p.difficultyLevelId);
}
export function gameProfileFor(levels: readonly DifficultyLevel[], selectedId: string, rule: GameRule='auto'): GameProfile | undefined {
  const mapped=levels.filter(level => level.game_stage!==undefined);
  if(mapped.length!==3||!([1,2,3] as const).every(stage=>mapped.some(level=>level.game_stage===stage)))return undefined;
  const level=rule==='auto'?(mapped.find(l=>l.id===selectedId)??mapped.find(l=>l.game_stage===2)):mapped.find(l=>l.game_stage===rule);
  return level?.game_stage===undefined?undefined:{stage:level.game_stage,difficultyLevelId:level.id};
}
export interface Adaptation {
  readonly stages: Readonly<Record<string, Stage>>;
  readonly due: readonly string[];
  /** Profile preference, not part of the academic pool selection. */
  readonly gameRule?: GameRule;
}

export interface Recent {
  readonly stage: Stage;
  readonly game_stage?: Stage;
  readonly correct: boolean;
  readonly retries: number;
  readonly mode: 'read' | 'heard' | 'assisted';
  readonly evidence?: EvidenceKind;
  readonly help?: HelpDegree;
  readonly audio_failed?: boolean;
}

export interface Objective {
  readonly objective_id: string;
  readonly recent: readonly Recent[];
  /** The server limits qualifying evidence separately so assistance cannot crowd it out. */
  readonly evidence_recent?: readonly Recent[];
  readonly rule: Stage | 'auto';
}

const WINDOW = 5;
const PROMOTE = 4;
const MIN_RESULTS = 3;
const DEMOTE = 1;
const firstTry = (result: Recent) => result.correct && result.retries === 0;
const independent = (result: Recent) => result.mode !== 'assisted' && !result.audio_failed &&
  (result.evidence === undefined || result.evidence === 'answer' || result.evidence === 'legacy') &&
  (result.help === undefined || result.help === 'none' || result.help === 'orientation');

/** Die Route liefert neueste Ergebnisse zuerst. */
export function stageFor(recent: readonly Recent[], rule: Objective['rule']): Stage {
  if (rule !== 'auto') return rule;
  const results = recent.filter(independent);
  const current = results[0]?.stage ?? 2;
  const sample = results.filter(row => row.stage === current).slice(0, WINDOW);
  const hits = sample.filter(firstTry).length;
  if (sample.length === WINDOW && hits >= PROMOTE) return current === 1 ? 2 : 3;
  if (sample.length >= MIN_RESULTS && hits <= DEMOTE) return current === 3 ? 2 : 1;
  return current;
}

export function dueObjectives(state: readonly Objective[]): string[] {
  return state.flatMap(({ objective_id, recent, evidence_recent }) => {
    const last = (evidence_recent ?? recent).find(independent);
    return last && !firstTry(last) ? [objective_id] : [];
  });
}

export function adaptation({ objectives, game_rule }: { objectives: readonly Objective[]; game_rule?: GameRule }): Adaptation {
  const stages = Object.fromEntries(objectives.map(o => [o.objective_id, stageFor(o.evidence_recent ?? o.recent, o.rule)]));
  const due = dueObjectives(objectives);
  if (!validAdaptation(stages, due)) throw Error('Ungültiger Lernstand');
  if(game_rule!==undefined && game_rule!=='auto' && ![1,2,3].includes(game_rule))throw Error('Ungültige Spielstufe');
  return { stages, due, ...(game_rule===undefined?{}:{gameRule:game_rule}) };
}

export function validAdaptation(stages: unknown, due: unknown): stages is Adaptation['stages'] {
  return !!stages && typeof stages === 'object' && !Array.isArray(stages) &&
    Object.entries(stages).every(([id, stage]) => /^[a-z0-9_]{3,80}$/.test(id) && [1, 2, 3].includes(stage)) &&
    Array.isArray(due) && due.every(id => typeof id === 'string' && Object.hasOwn(stages, id));
}

export function targetStage(entry: DataPoolEntry, stages: Adaptation['stages']): Stage {
  const id = entry.learning_objective;
  return id && Object.hasOwn(stages, id) ? stages[id] : 2;
}

/** Gleiche Abstände behalten ihre Reihenfolge und Gewichtung. */
export function filterEntries(entries: readonly DataPoolEntry[], stages: Adaptation['stages'], needed: number) {
  const distance = (entry: DataPoolEntry) => entry.learning_objective
    ? Math.abs((entry.stage ?? 2) - targetStage(entry, stages)) : 0;
  for (const limit of [0, 1]) {
    const matches = entries.filter(entry => distance(entry) <= limit);
    if (matches.length >= needed) return matches;
  }
  return entries;
}
