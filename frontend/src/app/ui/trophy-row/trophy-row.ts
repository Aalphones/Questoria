import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { MAX_STARS } from '../../services/star.rules';
import { TrophyIcon } from '../trophy-icon/trophy-icon';

/** Drei Trophäenplätze: erreichte golden, offene grau. */
@Component({
  selector: 'qst-trophy-row',
  imports: [TrophyIcon],
  templateUrl: './trophy-row.html',
  styleUrl: './trophy-row.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'img', '[attr.aria-label]': 'label()' },
})
export class TrophyRow {
  readonly trophies = input.required<number>();

  protected readonly label = computed<string>(() => `${this.trophies()} von ${MAX_STARS} Trophäen`);
  protected readonly places = computed<readonly boolean[]>(() =>
    Array.from({ length: MAX_STARS }, (_unused: unknown, index: number) => index < this.trophies()),
  );
}
