import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { WorldContext } from '../../../models/content.types';
import type { NextGoal, ResourceView } from '../../../services/base-view.rules';
import type { LoadedCity } from '../../../services/city-scene.service';
import { GOOD_MOOD_BONUS, GREAT_MOOD_BONUS, type PeopleView } from '../../../services/city-view.rules';
import { ContentService } from '../../../services/content.service';
import { Icon } from '../../../ui/icon/icon';
import type { IconName } from '../../../ui/icon/icon-paths';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { RoundButton } from '../../../ui/round-button/round-button';

interface Mood {
  readonly id: PeopleView['mood'] & IconName;
  readonly label: string;
}

const MOODS: readonly Mood[] = [
  { id: 'joyLow', label: 'ruhig' },
  { id: 'joy', label: `gut ab ${100 + GOOD_MOOD_BONUS} %` },
  { id: 'joyHigh', label: `bestens ab ${100 + GREAT_MOOD_BONUS} %` },
];

/** „Lager und Freude“: Stimmung, Bewohner, Vorräte mit Grenzen und das nächste Ziel der Welt. */
@Component({
  selector: 'qst-store-sheet',
  imports: [Icon, ImageSlot, RoundButton, RouterLink],
  templateUrl: './store-sheet.html',
  styleUrl: './store-sheet.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StoreSheet {
  private readonly content = inject(ContentService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly world = input.required<WorldContext>();
  readonly worlds = input.required<readonly LoadedCity[]>();
  readonly people = input<PeopleView | null>(null);
  readonly goal = input<NextGoal | null>(null);
  /** Dem nächsten Ziel fehlt ein Ding, das im Atelier geflickt wird. */
  readonly needsAtelier = input(false);

  protected readonly moods = MOODS;
  protected readonly root = computed<readonly string[]>(() => ['/theme', this.world().world_id]);

  open(): void {
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected isFull({ limit, stock }: ResourceView): boolean {
    return limit > 0 && stock >= limit;
  }

  protected imageUrl(world: WorldContext, assetId: string | undefined): string | null {
    return assetId === undefined ? null : this.content.assetUrl(world, assetId);
  }
}
