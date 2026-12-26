import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Medaille mit Band: golden, wenn erreicht, sonst grau. Dasselbe Zeichen auf allen drei Ebenen. */
@Component({
  selector: 'qst-trophy-icon',
  templateUrl: './trophy-icon.html',
  styleUrl: './trophy-icon.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.trophy-icon--reached]': 'reached()', 'aria-hidden': 'true' },
})
export class TrophyIcon {
  readonly reached = input(true);
}
