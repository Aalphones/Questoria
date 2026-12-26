import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import type { OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';

import type { Job, JobAction, JobStatus } from '../../../models/development.types';
import { apiError } from '../../../services/api-error';
import { DevelopmentService } from '../../../services/development.service';
import { DecisionDialog } from '../decision-dialog/decision-dialog';
import type { DecisionInput } from '../decision-dialog/decision-dialog';
import { ACTION_TARGETS, jobDecision } from '../development.labels';
import { JobCreateDialog } from '../job-create-dialog/job-create-dialog';
import { JobCard } from './job-card/job-card';

interface Column {
  readonly key: JobStatus;
  readonly label: string;
  readonly statuses: readonly JobStatus[];
}

interface FilledColumn extends Column {
  readonly jobs: readonly Job[];
}

const COLUMNS: readonly Column[] = [
  { key: 'draft', label: 'Freigabe', statuses: ['draft'] },
  { key: 'pending', label: 'Offen', statuses: ['pending'] },
  { key: 'claimed', label: 'In Arbeit', statuses: ['claimed'] },
  { key: 'review', label: 'Abnahme', statuses: ['review'] },
  { key: 'ready', label: 'Fertig', statuses: ['ready'] },
  { key: 'blocked', label: 'Blockiert', statuses: ['blocked', 'failed'] },
];
/** Womit die Tafel auf schmalen Schirmen beginnt: zuerst, was auf den Betreiber wartet. */
const FIRST_LOOK: readonly JobStatus[] = ['review', 'draft', 'claimed', 'pending', 'blocked', 'ready'];

@Component({
  selector: 'qst-job-board',
  imports: [DecisionDialog, JobCard, JobCreateDialog],
  templateUrl: './job-board.html',
  styleUrl: './job-board.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobBoard implements OnInit {
  private readonly service = inject(DevelopmentService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = viewChild.required(DecisionDialog);
  private readonly createDialog = viewChild.required(JobCreateDialog);

  /** Ziehen bietet der Browser nur mit der Maus zuverlässig an; am Finger sind die Knöpfe der Weg. */
  protected readonly hasMouse = window.matchMedia('(pointer: fine)').matches;
  protected readonly jobs = signal<readonly Job[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly dragged = signal<Job | null>(null);

  protected readonly columns = computed<readonly FilledColumn[]>(() =>
    COLUMNS.map((column: Column): FilledColumn => {
      const jobs = this.jobs().filter((job: Job) => column.statuses.includes(job.status));
      // Was auf Arbeit wartet, steht in der Reihenfolge der Übernahme; die Liste kommt neueste zuerst.
      if (column.key === 'draft' || column.key === 'pending') {
        jobs.reverse().sort((first: Job, second: Job) => first.priority - second.priority);
      }

      return { ...column, jobs };
    }),
  );
  protected readonly selected = computed<JobStatus>(() => {
    const chosen = this.service.boardColumn();
    if (chosen) return chosen;
    const filled = FIRST_LOOK.find((key: JobStatus) =>
      this.columns().some((column: FilledColumn) => column.key === key && column.jobs.length > 0),
    );

    return filled ?? 'pending';
  });

  ngOnInit(): void {
    void this.load();
  }

  /** Der Knopf dazu steht im Kopf der Seite. */
  openCreate(): void {
    void this.createDialog().open();
  }

  protected select(key: JobStatus): void {
    this.service.boardColumn.set(key);
  }

  protected async load(): Promise<void> {
    this.error.set('');
    try {
      this.jobs.set(await firstValueFrom(this.service.jobs().pipe(takeUntilDestroyed(this.destroyRef))));
    } catch (error) {
      this.error.set(apiError(error, 'Die Aufträge konnten nicht geladen werden. Versuche es noch einmal.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected ask(job: Job, action: JobAction): void {
    this.dialog().ask(jobDecision(action, job.status, job.title), async ({ note }: DecisionInput) => {
      await firstValueFrom(this.service.decideJob(job.job_id, action, note));
      // Eine Entscheidung kann auch wartende Aufträge ändern, deshalb die ganze Tafel.
      await this.load();
      void this.service.loadWaiting();
    });
  }

  protected canDrag(job: Job): boolean {
    return this.hasMouse && COLUMNS.some((column: Column) => this.actionFor(job, column) !== null);
  }

  protected isTarget(column: Column): boolean {
    const job = this.dragged();

    return job !== null && this.actionFor(job, column) !== null;
  }

  protected startDrag(event: DragEvent, job: Job): void {
    // Firefox beginnt das Ziehen nur mit Daten.
    event.dataTransfer?.setData('text/plain', job.job_id);
    this.dragged.set(job);
  }

  protected allowDrop(event: DragEvent, column: Column): void {
    if (this.isTarget(column)) event.preventDefault();
  }

  protected drop(event: DragEvent, column: Column): void {
    event.preventDefault();
    const job = this.dragged();
    this.dragged.set(null);
    if (!job) return;
    const action = this.actionFor(job, column);
    if (action) this.ask(job, action);
  }

  private actionFor(job: Job, column: Column): JobAction | null {
    if (column.statuses.includes(job.status)) return null;

    return job.actions.find((action: JobAction) => column.statuses.includes(ACTION_TARGETS[action])) ?? null;
  }
}
