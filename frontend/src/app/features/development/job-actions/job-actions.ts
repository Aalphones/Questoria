import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import type { Job, JobAction } from '../../../models/development.types';
import { InfoHint } from '../../../ui/info-hint/info-hint';
import { actionLabel, jobDecision } from '../development.labels';

interface ActionButton {
  readonly action: JobAction;
  readonly label: string;
  /** Der erwartete nächste Schritt, hervorgehoben. */
  readonly isPrimary: boolean;
}

const PRIMARY: readonly JobAction[] = ['approve', 'release', 'unblock', 'reopen'];

/** Knöpfe für die Entscheidungen, die der Server an diesem Auftrag gerade anbietet. */
@Component({
  selector: 'qst-job-actions',
  imports: [InfoHint],
  templateUrl: './job-actions.html',
  styleUrl: './job-actions.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobActions {
  readonly job = input.required<Job>();
  readonly decide = output<JobAction>();

  protected readonly buttons = computed<readonly ActionButton[]>(() => {
    const { actions, status } = this.job();

    return actions.map((action: JobAction): ActionButton => ({
      action,
      label: actionLabel(action, status),
      // Eine Übernahme zurückzulegen ist der Ausnahmefall.
      isPrimary: PRIMARY.includes(action) && status !== 'claimed',
    }));
  });
  protected readonly explanation = computed(() => {
    const { status } = this.job();

    return this.buttons()
      .map((button: ActionButton) => `${button.label}: ${jobDecision(button.action, status, '').explanation}`)
      .join(' ');
  });
}
