import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';

import type { WorldRelease } from '../../../models/content.types';
import { ContentService } from '../../../services/content.service';
import type { OrdersView } from '../../../services/order.rules';
import { ImageSlot } from '../../../ui/image-slot/image-slot';

/** Die Aufträge eines Hauses: entweder der laufende oder die Karten zum Starten. */
@Component({
  selector: 'qst-order-list',
  imports: [ImageSlot],
  templateUrl: './order-list.html',
  styleUrl: './order-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderList {
  private readonly content = inject(ContentService);

  readonly release = input.required<WorldRelease>();
  readonly orders = input.required<OrdersView>();
  readonly isBusy = input(false);

  readonly started = output<string>();

  protected imageUrl(assetId: string | undefined): string | null {
    return assetId === undefined ? null : this.content.assetUrl(this.release(), assetId);
  }
}
