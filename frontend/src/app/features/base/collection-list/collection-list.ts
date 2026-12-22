import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import type { WorldRelease } from '../../../models/content.types';
import type { Collection, CollectionEntry } from '../../../services/base-view.rules';
import { ContentService } from '../../../services/content.service';
import { ImageSlot } from '../../../ui/image-slot/image-slot';

interface CollectionGroup {
  readonly title: string;
  readonly entries: readonly CollectionEntry[];
}

/** Medaillen, Gegenstände, Baupläne und Karten mit Namen und geschützten Bildern. Leere Gruppen fehlen. */
@Component({
  selector: 'qst-collection-list',
  imports: [ImageSlot],
  templateUrl: './collection-list.html',
  styleUrl: './collection-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CollectionList {
  private readonly content = inject(ContentService);

  readonly release = input.required<WorldRelease>();
  readonly collection = input.required<Collection>();

  protected readonly groups = computed<readonly CollectionGroup[]>(() => {
    const { medals, items, blueprints, cards } = this.collection();

    return [
      { title: 'Medaillen', entries: medals },
      { title: 'Gegenstände', entries: items },
      { title: 'Baupläne', entries: blueprints },
      { title: 'Sammelkarten', entries: cards },
    ].filter((group: CollectionGroup) => group.entries.length > 0);
  });

  protected imageUrl(assetId: string | undefined): string | null {
    return assetId === undefined ? null : this.content.assetUrl(this.release(), assetId);
  }
}
