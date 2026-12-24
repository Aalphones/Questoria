/** Ein Fortschrittspunkt unter der Fragezeile. */
export type TaskStepState = 'done' | 'current' | 'open';

export interface TaskStep {
  readonly position: number;
  readonly state: TaskStepState;
}

/** Der eine Satz nach einer falschen Antwort, in jeder Aufgabe derselbe. */
export const MISS_NOTICE = 'Hm. Probier ein anderes.';
