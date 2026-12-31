import type { JobType } from './development.types';

export interface WorkerStatus {
  readonly worker_id: string;
  readonly client: string;
  readonly status: string;
  readonly stage: string | null;
  readonly last_seen: string | null;
  readonly oauth_last_used: string | null;
  readonly last_poll: string | null;
  readonly last_heartbeat: string | null;
  readonly last_claim: string | null;
  readonly last_finish: string | null;
  readonly last_error: string | null;
  readonly last_result: string | null;
  readonly version: string | null;
  readonly platform: string | null;
  readonly backend: string | null;
  readonly models: readonly string[];
  readonly last_model: string | null;
  readonly reference_images: boolean | null;
  readonly region_edit_supported?: boolean | null;
  readonly sprite_sheet_supported?: boolean | null;
  readonly phoneme_supported?: boolean | null;
  readonly speech_voices?: readonly string[] | null;
  readonly audio_music?: string | null;
  readonly audio_sfx?: string | null;
  readonly alpha: boolean | null;
  readonly max_pixels: number | null;
  readonly batch: number | null;
  readonly render: { readonly width: number; readonly height: number; readonly model: string } | null;
  readonly progress: number | null;
  readonly types: readonly JobType[];
  readonly filters: readonly {
    readonly type: JobType;
    readonly without_references: boolean;
    readonly observed_at: string | null;
    readonly excluded: number;
  }[];
  readonly jobs: readonly WorkerJob[];
}

export interface WorkerJob {
  readonly job_id: string;
  readonly type: JobType;
  readonly world_id: string | null;
  readonly title: string | null;
  readonly lease_until: string;
  readonly started_at: string;
  readonly attempts: number;
}

export interface WorkerEvent {
  readonly id: string;
  readonly worker_id: string;
  readonly at: string;
  readonly stage: string;
  readonly level: string;
  readonly job_id: string | null;
  readonly type?: JobType | null;
  readonly types?: readonly JobType[];
  readonly without_references?: boolean;
  readonly code?: string;
  readonly result?: string;
  readonly model?: string;
  readonly width?: number;
  readonly height?: number;
  readonly progress?: number;
  readonly duration_ms?: number;
}

export interface WorkerOverview {
  readonly items: readonly WorkerStatus[];
  readonly queue: readonly {
    readonly type: JobType;
    readonly status: string;
    readonly references: boolean;
    readonly count: number;
  }[];
  readonly events: readonly WorkerEvent[];
  readonly measured_at: string;
}
