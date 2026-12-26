import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { Job, JobAction, JobRef } from '../../../../models/development.types';
import { JOB_STATUS_LABELS, JOB_TYPE_LABELS } from '../../development.labels';
import { JobActions } from '../../job-actions/job-actions';

@Component({
  selector: 'qst-job-card',
  imports: [JobActions, RouterLink],
  templateUrl: './job-card.html',
  styleUrl: './job-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobCard {
  readonly job = input.required<Job>();
  readonly decide = output<JobAction>();

  protected readonly typeLabels = JOB_TYPE_LABELS;
  protected readonly statusLabels = JOB_STATUS_LABELS;
  protected readonly waitsFor = computed(() => {
    const { status, depends_on } = this.job();
    if (status === 'ready') return '';

    return depends_on
      .filter((predecessor: JobRef) => predecessor.status !== 'ready')
      .map((predecessor: JobRef) => predecessor.title)
      .join(', ');
  });
}
