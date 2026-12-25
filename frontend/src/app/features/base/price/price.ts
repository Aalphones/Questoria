import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import type { WorldRelease } from '../../../models/content.types';
import type { CostView } from '../../../services/base-view.rules';
import { ContentService } from '../../../services/content.service';

interface PriceEntry extends CostView {
  readonly imageUrl: string | null;
  readonly label: string;
}

/** Preis aus Bild und Zahl je Material. */
@Component({
  selector: 'qst-price',
  templateUrl: './price.html',
  styleUrl: './price.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Price {
  private readonly content = inject(ContentService);

  readonly release = input.required<WorldRelease>();
  readonly costs = input.required<readonly CostView[]>();
  /** Zeigt „2 von 5“ statt nur „5“. */
  readonly showsProgress = input(false);

  protected readonly entries = computed<readonly PriceEntry[]>(() =>
    this.costs().map((cost: CostView): PriceEntry => ({
      ...cost,
      imageUrl: cost.image === undefined ? null : this.content.assetUrl(this.release(), cost.image),
      label: this.showsProgress() ? `${Math.min(cost.have, cost.amount)} von ${cost.amount}` : `${cost.amount}`,
    })),
  );
}
