import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import type { WorldRelease } from '../../../models/content.types';
import { benefitValue, type Benefit } from '../../../services/base-view.rules';
import { ContentService } from '../../../services/content.service';
import { Icon } from '../../../ui/icon/icon';

interface BenefitEntry extends Benefit {
  readonly imageUrl: string | null;
  readonly value: string;
}

/** Was ein Bauwerk bringt: je Wirkung Bild, Zahl und Wort. */
@Component({
  selector: 'qst-benefits',
  imports: [Icon],
  templateUrl: './benefits.html',
  styleUrl: './benefits.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Benefits {
  private readonly content = inject(ContentService);

  readonly release = input.required<WorldRelease>();
  readonly benefits = input.required<readonly Benefit[]>();

  protected readonly entries = computed<readonly BenefitEntry[]>(() =>
    this.benefits().map((benefit: Benefit): BenefitEntry => ({
      ...benefit,
      imageUrl: benefit.image === undefined ? null : this.content.assetUrl(this.release(), benefit.image),
      value: benefitValue(benefit),
    })),
  );
}
