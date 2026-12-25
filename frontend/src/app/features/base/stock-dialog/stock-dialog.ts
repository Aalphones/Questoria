import { ChangeDetectionStrategy, Component, ElementRef, inject, input, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { WorldContext } from '../../../models/content.types';
import type { NextGoal, ResourceView } from '../../../services/base-view.rules';
import { ContentService } from '../../../services/content.service';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { RoundButton } from '../../../ui/round-button/round-button';

/** Hinter dem Vorrat oben rechts: das Lager mit seinen Grenzen und das nächste Ziel der Welt. */
@Component({
  selector: 'qst-stock-dialog',
  imports: [ImageSlot, RoundButton, RouterLink],
  templateUrl: './stock-dialog.html',
  styleUrl: './stock-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StockDialog {
  private readonly content = inject(ContentService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly world = input.required<WorldContext>();
  readonly resources = input.required<readonly ResourceView[]>();
  readonly goal = input<NextGoal | null>(null);
  /** Dem nächsten Ziel fehlt ein Ding, das im Atelier geflickt wird. */
  readonly needsAtelier = input(false);

  open(): void {
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected isFull({ limit, stock, ready }: ResourceView): boolean {
    return limit > 0 && stock + ready >= limit;
  }

  protected imageUrl(assetId: string | undefined): string | null {
    return assetId === undefined ? null : this.content.assetUrl(this.world(), assetId);
  }

  protected path(...segments: string[]): readonly string[] {
    return ['/theme', this.world().world_id, ...segments];
  }
}
