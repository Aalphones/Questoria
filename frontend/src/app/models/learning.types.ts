import type { EventType } from './content.types';

/** Wie die Frage ankam: selbst gelesen, nach Antippen eines Lautsprechers oder vorgelesen. */
export type HearingMode = 'read' | 'assisted' | 'heard';

export interface Hearing {
  readonly mode: HearingMode;
  /** Eine Aufnahme ließ sich nicht abspielen. */
  readonly audioFailed: boolean;
}

/** Ein Ergebnis, wie die Route `learning-results` es erwartet. */
export type EvidenceKind = 'answer' | 'activity' | 'legacy';
export type HelpDegree = 'none' | 'orientation' | 'shown' | 'read_aloud';

export interface LearningResult {
  /** Optional for an old offline client/queue; never trust legacy game outcomes as new answers. */
  readonly evidence?: EvidenceKind;
  readonly help?: HelpDegree;
  readonly stage: 1 | 2 | 3;
  readonly game_stage?: 1 | 2 | 3;
  readonly step: number;
  readonly round: number;
  readonly item: number;
  readonly event_type: EventType;
  readonly set_id?: string;
  readonly entries: readonly { readonly pool_id: string; readonly entry_id: string; readonly set_id?: string }[];
  readonly question: string | null;
  readonly given: string | null;
  readonly expected: string | null;
  readonly correct: boolean;
  readonly retries: number;
  readonly duration_ms: number;
  readonly mode: HearingMode;
  readonly audio_failed: boolean;
  readonly occurred_at: string;
}

export interface LearningRunKey {
  readonly run_id: string;
  readonly world_id: string;
  readonly release_id: string;
  readonly episode_id: string;
}

export interface LearningReport extends LearningRunKey {
  readonly status: 'open' | 'completed';
  readonly results: readonly LearningResult[];
}
