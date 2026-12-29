import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { WorldContext } from '../../../models/content.types';
import type { NextGoal, ResourceView } from '../../../services/base-view.rules';
import type { LoadedCity } from '../../../services/city-scene.service';
import { JOY_STAGES, type JoyStage, type PeopleView } from '../../../services/city-view.rules';
import { ContentService } from '../../../services/content.service';
import { Icon } from '../../../ui/icon/icon';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { RoundButton } from '../../../ui/round-button/round-button';

interface StageView extends JoyStage {
  /** Die Schwelle in Freude, mit den Bewohnern von heute. */
  readonly threshold: string;
}

function stagesOf({ residents, happyJoy }: PeopleView): readonly StageView[] {
  const thresholds = [`unter ${residents}`, `ab ${residents}`, `ab ${happyJoy}`];

  return JOY_STAGES.map((stage: JoyStage, index: number) => ({ ...stage, threshold: `${thresholds[index]} Freude` }));
}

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

  protected readonly stages = computed<readonly StageView[]>(() => {
    const people = this.people();
    // Ohne Bewohner gibt es keine Schwellen.
    return people === null || people.residents === 0 ? [] : stagesOf(people);
  });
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
