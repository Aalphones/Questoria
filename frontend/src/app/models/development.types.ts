/** Vorschläge und Entwicklungsaufträge, wie die Routen unter `/api/development` sie liefern (ADR-055). */
export const DEVELOPMENT_TYPES = ['plan', 'implement', 'content', 'asset'] as const;
export type DevelopmentType = (typeof DEVELOPMENT_TYPES)[number];
export type JobType = DevelopmentType | 'image' | 'speech' | 'scene_compile' | 'music' | 'sfx';

export type JobStatus = 'pending' | 'claimed' | 'ready' | 'blocked' | 'failed' | 'cancelled';
export type JobAction = 'release' | 'block' | 'unblock' | 'reopen' | 'cancel';
export type MediaJobStatus=JobStatus|'review';
export type MediaJobAction = 'reopen' | 'cancel' | 'approve_phoneme' | 'reject_phoneme';
export interface PhonemePreview {readonly job_id:string;readonly phoneme_id:string;readonly sha256:string;readonly audio_base64:string;readonly metrics:{readonly duration_ms:number;readonly rms:number;readonly peak:number;readonly silent_windows:number};}

export interface MediaJob {
  readonly job_id: string;
  readonly draft_id: string;
  readonly type: Exclude<JobType, DevelopmentType>;
  readonly status: MediaJobStatus;
  readonly input: { readonly speech_mode?:'phoneme';readonly phoneme_id?:string;readonly role: string; readonly prompt?: string; readonly duration_seconds?: number; readonly bpm?: number };
  readonly attempts: number;
  readonly error: string | null;
  readonly actions: readonly MediaJobAction[];
  readonly asset_ids: readonly string[];
}

export interface MediaDuplicateReport {
  readonly asset_id: string;
  readonly keep_asset_id: string;
  readonly bytes: number;
  readonly blockers: readonly string[];
  readonly can_remove: boolean;
  readonly is_removed: boolean;
  readonly removed_bytes: number;
}
export type ProposalStatus = 'submitted' | 'accepted' | 'rejected';
export type ProposalAction = 'accept' | 'reject';

export interface JobRef {
  readonly job_id: string;
  readonly type: JobType;
  readonly status: JobStatus;
  readonly title: string;
}

export interface Job extends JobRef {
  readonly priority: number;
  readonly proposal_id: string | null;
  readonly attempts: number;
  readonly error: string | null;
  readonly depends_on: readonly JobRef[];
  /** Die jetzt möglichen Entscheidungen, für Autoren leer. */
  readonly actions: readonly JobAction[];
}

export interface JobEvent {
  readonly kind: string;
  readonly account_id: string | null;
  readonly note: string | null;
  readonly created_at: string;
}

export interface JobDetail extends Job {
  readonly input: {
    readonly description: string;
    readonly acceptance: string;
    readonly plan_ref?: string;
  };
  readonly result: {
    readonly summary: string;
    readonly commit?: string;
    readonly evidence?: readonly string[];
    readonly refs?: readonly string[];
  } | null;
  readonly events: readonly JobEvent[];
  readonly successors: readonly JobRef[];
}

export interface JobInput {
  readonly type: DevelopmentType;
  readonly title: string;
  readonly description: string;
  readonly acceptance: string;
  readonly priority: number;
  readonly proposal_id?: string;
}

export interface Proposal {
  readonly proposal_id: string;
  readonly title: string;
  readonly account_id: string;
  readonly status: ProposalStatus;
  /** Angenommen und alle Aufträge fertig. */
  readonly done: boolean;
  readonly priority: number;
  readonly note: string | null;
  readonly submitted_at: string;
}

export interface ProposalSummary extends Proposal {
  readonly job_counts: Readonly<Partial<Record<JobStatus, number>>>;
}

export interface ProposalJob extends JobRef {
  readonly priority: number;
}

export interface ProposalDetail extends Proposal {
  readonly jobs: readonly ProposalJob[];
  readonly actions: readonly ProposalAction[];
}

export interface ProposalPage {
  readonly proposal: ProposalDetail;
  readonly concept: { readonly title: string; readonly body: string; readonly owner_name: string };
}

export interface Waiting {
  readonly proposals_to_decide: number;
}

export interface Page<T> {
  readonly items: readonly T[];
  readonly next_cursor: string | null;
}
