import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, viewChild } from '@angular/core';
import type { OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';

import type { JobStatus, MediaJob, MediaJobAction } from '../../../models/development.types';
import { apiError } from '../../../services/api-error';
import { DevelopmentService } from '../../../services/development.service';
import { DecisionDialog } from '../decision-dialog/decision-dialog';
import { JOB_STATUS_LABELS, JOB_TYPE_LABELS } from '../development.labels';
import { MediaDuplicate } from './media-duplicate';

@Component({
  selector: 'qst-media-jobs',
  imports: [DecisionDialog, MediaDuplicate],
  templateUrl: './media-jobs.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MediaJobs implements OnInit {
  private readonly service = inject(DevelopmentService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = viewChild.required(DecisionDialog);

  protected readonly statuses = ['pending', 'claimed', 'failed', 'cancelled', 'ready'] as const;
  protected readonly labels = JOB_STATUS_LABELS;
  protected readonly types = JOB_TYPE_LABELS;
  protected readonly status = signal<JobStatus>('pending');
  protected readonly items = signal<readonly MediaJob[]>([]);
  protected readonly cursor = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');

  ngOnInit(): void {
    const job = this.route.snapshot.queryParamMap.get('job');
    if (job !== null) {
      void this.loadOne(job);
    } else {
      void this.load();
    }
  }

  private async loadOne(id: string): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const job = await firstValueFrom(this.service.mediaJob(id).pipe(takeUntilDestroyed(this.destroyRef)));
      this.status.set(job.status);
      this.items.set([job]);
    } catch (error) {
      this.error.set(apiError(error, 'Der Medienauftrag konnte nicht geladen werden.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected select(status: JobStatus): void {
    this.status.set(status);
    this.items.set([]);
    this.cursor.set(null);
    void this.load();
  }

  protected async load(cursor: string | null = null): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const request = this.service.mediaJobs(this.status(), cursor).pipe(takeUntilDestroyed(this.destroyRef));
      const page = await firstValueFrom(request);
      this.items.set(cursor === null ? page.items : [...this.items(), ...page.items]);
      this.cursor.set(page.next_cursor);
    } catch (error) {
      this.error.set(apiError(error, 'Die Medienaufträge konnten nicht geladen werden.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected decide(job: MediaJob, action: MediaJobAction): void {
    const cancel = action === 'cancel';
    this.dialog().ask({
      title: cancel ? 'Medienauftrag abbrechen' : 'Medienauftrag erneut anstoßen',
      explanation: cancel ? 'Der Worker überspringt diesen Auftrag.' : 'Der Worker kann diesen Auftrag erneut übernehmen.',
      confirmLabel: cancel ? 'Auftrag abbrechen' : 'Erneut anstoßen',
      isNoteRequired: false,
      noteLength: 500,
    }, async ({ note }) => {
      await firstValueFrom(this.service.decideMediaJob(job.job_id, action, note));
      await this.load();
    });
  }
}
