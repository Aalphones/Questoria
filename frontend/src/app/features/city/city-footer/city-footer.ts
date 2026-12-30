import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { PullTab,type PullDirection } from '../../../ui/pull-tab/pull-tab';

import { Icon } from '../../../ui/icon/icon';

/** Womit die untere Leiste gerade beschäftigt ist. */
export type FooterMode = 'idle' | 'road' | 'proposal' | 'rebuild' | 'demolish';

/** Unten links die Ansicht mit Liste, Karte und Menü, unten rechts Bauen. */
@Component({
  selector: 'qst-city-footer',
  imports: [Icon, PullTab],
  templateUrl: './city-footer.html',
  styleUrl: './city-footer.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CityFooter {
  readonly mode = input<FooterMode>('idle');
  /** Name des Gebäudes, das sich gleich noch einmal bauen lässt. */
  readonly again = input<string | null>(null);
  readonly isBusy = input(false);
  readonly buildPull = input<PullDirection>('up');
  readonly undone = output<void>();
  readonly saved = output<void>();
  readonly buildOpened = output<void>();
  readonly againChosen = output<void>();
  readonly finished = output<void>();
  readonly proposalBuilt = output<void>();
  readonly cancelled = output<void>();

}
