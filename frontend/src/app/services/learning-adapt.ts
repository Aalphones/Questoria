import type { DataPoolEntry } from '../models/dynamic-data.types';

export type Stage = 1 | 2 | 3;
export interface Adaptation {
  readonly stages: Readonly<Record<string, Stage>>;
  readonly due: readonly string[];
}

export interface Recent {
  readonly stage: Stage;
  readonly correct: boolean;
  readonly retries: number;
  readonly mode: 'read' | 'heard' | 'assisted';
}

export interface Objective {
  readonly objective_id: string;
  readonly recent: readonly Recent[];
  readonly rule: Stage | 'auto';
}

const WINDOW = 5;
const PROMOTE = 4;
const MIN_RESULTS = 3;
const DEMOTE = 1;
const firstTry = (result: Recent) => result.correct && result.retries === 0;
const independent = (result: Recent) => result.mode !== 'assisted';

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
  return state.flatMap(({ objective_id, recent }) => {
    const last = recent.find(independent);
    return last && !firstTry(last) ? [objective_id] : [];
  });
}

export function adaptation({ objectives }: { objectives: readonly Objective[] }): Adaptation {
  const stages = Object.fromEntries(objectives.map(o => [o.objective_id, stageFor(o.recent, o.rule)]));
  const due = dueObjectives(objectives);
  if (!validAdaptation(stages, due)) throw Error('Ungültiger Lernstand');
  return { stages, due };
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
