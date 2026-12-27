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

const PRIMARY: readonly JobAction[] = ['unblock', 'reopen'];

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
    return this.job().actions.map((action: JobAction): ActionButton => ({
      action,
      label: actionLabel(action),
      isPrimary: PRIMARY.includes(action),
    }));
  });
  protected readonly explanation = computed(() =>
    this.buttons()
      .map((button: ActionButton) => `${button.label}: ${jobDecision(button.action, '').explanation}`)
      .join(' '),
  );
}
