import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';

import type { WorldRelease } from '../../../models/content.types';
import { ContentService } from '../../../services/content.service';
import type { ProductionView } from '../../../services/production-view.rules';
import { Icon } from '../../../ui/icon/icon';
import { ImageSlot } from '../../../ui/image-slot/image-slot';

/** Was ein Haus herstellt: Lagerstand, Zustand, Abholen und bei mehreren Arten die Wahl. */
@Component({
  selector: 'qst-production-panel',
  imports: [Icon, ImageSlot],
  templateUrl: './production-panel.html',
  styleUrl: './production-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductionPanel {
  private readonly content = inject(ContentService);

  readonly release = input.required<WorldRelease>();
  readonly production = input.required<ProductionView>();
  readonly isBusy = input(false);

  readonly collected = output<void>();
  readonly chosen = output<string>();

  protected imageUrl(assetId: string | undefined): string | null {
    return assetId === undefined ? null : this.content.assetUrl(this.release(), assetId);
  }
}
