import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';

import type { Achievement, PictureSequence, WorldContext } from '../../models/content.types';
import type { NextStep } from '../../services/next-step.rules';
import { ContentService } from '../../services/content.service';
import { NarrationService } from '../../services/narration.service';
import { STORAGE_FULL_PREFIX } from '../../services/reward.rules';
import { ImageSlot } from '../../ui/image-slot/image-slot';
import { MainButton } from '../../ui/main-button/main-button';
import { PictureSequencePlayer } from '../../ui/picture-sequence/picture-sequence';
import { ReadAloudButton } from '../../ui/read-aloud-button/read-aloud-button';
import { StarRow } from '../../ui/star-row/star-row';

interface AwardReveal {
  readonly id: string;
  readonly category: string;
  readonly name: string;
  readonly imageUrl: string | null;
}

@Component({
  selector: 'qst-result',
  imports: [ImageSlot, MainButton, PictureSequencePlayer, ReadAloudButton, StarRow],
  templateUrl: './result.html',
  styleUrl: './result.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'episode-stage-fill',
    '[class.result--celebrating]': 'shownCelebration() !== null',
  },
})
export class Result {
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);

  readonly release = input.required<WorldContext>();
  readonly gains = input.required<readonly string[]>();
  readonly nextStep = input.required<NextStep | null>();
  readonly stars = input.required<number>();
  readonly bestStars = input.required<number>();
  readonly isRated = input.required<boolean>();
  readonly location = input.required<string | null>();
  readonly achievements = input.required<readonly Achievement[]>();
  readonly cardIds = input.required<readonly string[]>();
  readonly medalIds = input.required<readonly string[]>();
  readonly celebration = input.required<PictureSequence | null>();
  readonly rewardAudioUrl = input<string>();
  readonly mapLink = input.required<readonly string[]>();

  private readonly revealIndex = signal(0);
  /** Gefeiert wird einmal, neben dem Ersten, was erscheint. */
  protected readonly shownCelebration = computed<PictureSequence | null>(() =>
    this.revealIndex() === 0 ? this.celebration() : null,
  );

  protected readonly received = computed(() =>
    this.gains().filter((line) => !line.startsWith(STORAGE_FULL_PREFIX))
      .map((line) => line.replace(/^Ressource /, '')),
  );
  protected readonly lost = computed(() =>
    this.gains().filter((line) => line.startsWith(STORAGE_FULL_PREFIX)),
  );
  protected readonly rewardText = computed(() => this.gains().join('. '));
  private readonly reveals = computed<readonly AwardReveal[]>(() => {
    const world = this.release();
    const cards = new Map((world.cards?.cards ?? []).map((card) => [card.id, card]));
    return [
      ...this.cardIds().map((id) => {
        const card = cards.get(id);
        return {
          id, category: 'Neue Sammelkarte', name: card?.name ?? id,
          imageUrl: card?.asset ? this.content.assetUrl(world, card.asset) : null,
        };
      }),
      ...this.medalIds().map((id: string) => {
        const medal = world.economy?.medal[id];
        return {
          id, category: 'Neue Medaille', name: medal?.name ?? id,
          imageUrl: medal ? this.content.assetUrl(world, medal.icon_asset_id) : null,
        };
      }),
      ...this.achievements().map(({ key, title, icon }) => ({
        id: key, category: 'Neuer Erfolg', name: title, imageUrl: this.content.assetUrl(world, icon),
      })),
    ];
  });
  protected readonly reveal = computed(() => this.reveals()[this.revealIndex()] ?? null);

  constructor() {
    effect(() => {
      const reveal = this.reveal();
      const audioUrl = this.rewardAudioUrl();
      if (reveal === null && audioUrl) untracked(() => {
        if (this.narration.mode() === 'listen') this.narration.speak(this.rewardText(), audioUrl);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      if (this.rewardAudioUrl()) this.narration.stop();
    });
  }

  protected revealNext(): void {
    this.revealIndex.update((index: number) => index + 1);
  }
}
