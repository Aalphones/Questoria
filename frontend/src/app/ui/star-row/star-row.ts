import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { MAX_STARS } from '../../services/star.rules';

/** Drei Sternplätze. Erreichte sind gefüllt, offene nur umrandet, damit die Farbe nicht allein zählt. */
@Component({
  selector: 'qst-star-row',
  templateUrl: './star-row.html',
  styleUrl: './star-row.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'img', '[attr.aria-label]': 'label()' },
})
export class StarRow {
  readonly stars = input.required<number>();

  protected readonly label = computed<string>(() => `${this.stars()} von ${MAX_STARS} Sternen`);
  protected readonly places = computed<readonly boolean[]>(() =>
    Array.from({ length: MAX_STARS }, (_unused: unknown, index: number) => index < this.stars()),
  );
}
