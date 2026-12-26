import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { DEVELOPMENT_TYPES } from '../../../models/development.types';
import type { JobAction, JobDetail as Job, JobEvent, JobRef } from '../../../models/development.types';
import { apiError, errorStatus } from '../../../services/api-error';
import { AuthService } from '../../../services/auth.service';
import { DevelopmentService } from '../../../services/development.service';
import { PageFrame } from '../../../ui/page-frame/page-frame';
import { DecisionDialog } from '../decision-dialog/decision-dialog';
import type { DecisionInput } from '../decision-dialog/decision-dialog';
import { EVENT_LABELS, JOB_STATUS_LABELS, JOB_TYPE_LABELS, jobDecision, utcTime } from '../development.labels';
import { JobActions } from '../job-actions/job-actions';

interface Neighbour {
  readonly id: string;
  readonly title: string;
  readonly details: string;
  readonly isLinked: boolean;
}

interface HistoryEntry {
  readonly label: string;
  readonly actor: string;
  readonly time: string;
  readonly note: string | null;
}

@Component({
  selector: 'qst-job-detail',
  imports: [DatePipe, DecisionDialog, JobActions, PageFrame, RouterLink],
  templateUrl: './job-detail.html',
  styleUrl: './job-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobDetail {
  private readonly service = inject(DevelopmentService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = viewChild.required(DecisionDialog);
  /** Zählt die Ladevorgänge: Eine späte Antwort darf keine andere Seite überschreiben. */
  private loadSequence = 0;

  readonly id = input.required<string>();

  protected readonly job = signal<Job | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly meta = computed(() => {
    const job = this.job();
    if (!job) return '';
    const attempts = job.attempts > 0 ? ` · Versuch ${job.attempts}` : '';

    return `${JOB_TYPE_LABELS[job.type]} · ${JOB_STATUS_LABELS[job.status]} · Priorität ${job.priority}${attempts}`;
  });
  protected readonly predecessors = computed(() => this.neighbours(this.job()?.depends_on ?? []));
  protected readonly successors = computed(() => this.neighbours(this.job()?.successors ?? []));
  protected readonly history = computed<readonly HistoryEntry[]>(() => {
    const userId = this.auth.currentUser()?.id;

    return (this.job()?.events ?? []).map((event: JobEvent): HistoryEntry => ({
      label: EVENT_LABELS[event.kind] ?? event.kind,
      actor: event.account_id === null
        ? 'Server'
        : event.account_id === String(userId) ? 'Du' : `Konto ${event.account_id}`,
      time: utcTime(event.created_at),
      note: event.note,
    }));
  });

  constructor() {
    effect(() => {
      this.id();
      untracked(() => {
        this.job.set(null);
        this.loading.set(true);
        void this.load();
      });
    });
  }

  protected async load(): Promise<void> {
    this.loadSequence += 1;
    const sequence = this.loadSequence;
    this.error.set('');
    try {
      const job = await firstValueFrom(this.service.job(this.id()).pipe(takeUntilDestroyed(this.destroyRef)));
      if (sequence === this.loadSequence) this.job.set(job);
    } catch (error) {
      if (sequence !== this.loadSequence) return;
      this.error.set(
        errorStatus(error) === 404
          ? 'Diesen Auftrag gibt es nicht, oder du darfst ihn nicht sehen.'
          : apiError(error, 'Der Auftrag konnte nicht geladen werden. Versuche es noch einmal.'),
      );
    } finally {
      if (sequence === this.loadSequence) this.loading.set(false);
    }
  }

  protected ask(job: Job, action: JobAction): void {
    this.dialog().ask(jobDecision(action, job.status, job.title), async ({ note }: DecisionInput) => {
      const changed = await firstValueFrom(this.service.decideJob(job.job_id, action, note));
      if (changed.job_id === this.id()) this.job.set(changed);
      void this.service.loadWaiting();
    });
  }

  private neighbours(refs: readonly JobRef[]): readonly Neighbour[] {
    return refs.map((ref: JobRef): Neighbour => ({
      id: ref.job_id,
      title: ref.title,
      details: `${JOB_TYPE_LABELS[ref.type]} · ${JOB_STATUS_LABELS[ref.status]}`,
      isLinked: DEVELOPMENT_TYPES.some((type: string) => type === ref.type),
    }));
  }
}
