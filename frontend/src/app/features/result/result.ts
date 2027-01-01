import { ChangeDetectionStrategy, Component, DestroyRef, EffectCleanupRegisterFn, computed, effect, inject, input, output, signal, untracked, viewChild, ElementRef } from '@angular/core';

import type { Achievement, PictureSequence, WorldContext } from '../../models/content.types';
import type { EarnedReward, Loot, ResourceAmount } from '../../models/world-actions.types';
import type { NextStep } from '../../services/next-step.rules';
import { ContentService } from '../../services/content.service';
import type { RewardLine } from '../../services/level-goals.rules';
import { NarrationService } from '../../services/narration.service';
import { Confetti } from '../../ui/confetti/confetti';
import { ImageSlot } from '../../ui/image-slot/image-slot';
import { MainButton } from '../../ui/main-button/main-button';
import { Icon } from '../../ui/icon/icon';
import type { IconName } from '../../ui/icon/icon-paths';
import { TrophyIcon } from '../../ui/trophy-icon/trophy-icon';
import { PictureSequencePlayer } from '../../ui/picture-sequence/picture-sequence';
import { ReadAloudButton } from '../../ui/read-aloud-button/read-aloud-button';


/** So lange gehört die Bühne dem Jubel, erst danach spricht die Erfolgsstimme. */
const CHEER_MS = 1500;

interface AwardReveal {
  readonly id: string;
  readonly category: string;
  readonly name: string;
  readonly imageUrl: string | null;
  readonly icon: IconName;
  readonly kind: string;
}

/** Eine erstmals erreichte Trophäe mit ihrer Beute. */
export interface TrophyView {
  readonly trophy: number;
  readonly text: string;
  readonly reward: readonly RewardLine[];
}

interface LootTile {
  readonly icon: IconName;
  readonly kind: string;
  readonly id: string;
  readonly name: string;
  readonly amount: number;
  readonly imageUrl: string | null;
}

@Component({
  selector: 'qst-result',
  imports: [Confetti, Icon, ImageSlot, MainButton, PictureSequencePlayer, ReadAloudButton, TrophyIcon],
  templateUrl: './result.html',
  styleUrls: ['./result.scss', './result-details.scss'],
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
  /** Die Beute als Sätze, nur zum Vorlesen. */
  readonly gains = input.required<readonly string[]>();
  readonly loot = input.required<Loot | null>();
  readonly nextStep = input.required<NextStep | null>();
  readonly replayRequested=output<void>();
  readonly stars = input.required<number>();
  readonly trophyWins = input.required<readonly TrophyView[]>();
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
  private readonly detailsDialog = viewChild.required<ElementRef<HTMLDialogElement>>('detailsDialog');
  protected readonly trophySlots = computed(() => [1, 2, 3].map(trophy => ({
    trophy, earned: trophy <= this.stars(), fresh: this.trophyWins().some(win => win.trophy === trophy),
  })));
  protected readonly selectedAward = signal<(Omit<LootTile, 'amount'> & { amount: number | null }) | null>(null);
  protected showDetails(award?: Omit<LootTile, 'amount'> & { amount: number | null }): void {
    this.selectedAward.set(award ?? null);
    this.detailsDialog().nativeElement.showModal();
  }
  protected closeDetails(): void { this.detailsDialog().nativeElement.close(); }
  protected readonly hasDetails = computed(() => !!(this.trophyWins().length || this.gains().length || this.nextStep() || this.bestStars() > this.stars()));
  /** Konfetti und Jubel gibt es einmal je Ergebnis, nur beim ersten Anblick. */
  protected readonly isFirstView = computed<boolean>(() => this.revealIndex() === 0);
  protected readonly shownCelebration = computed<PictureSequence | null>(() =>
    this.isFirstView() ? this.celebration() : null,
  );

  protected readonly received = computed<readonly LootTile[]>(() =>
    this.tilesOf(this.loot()?.resources ?? []),
  );
  protected readonly lost = computed<readonly LootTile[]>(() =>
    this.tilesOf(this.loot()?.overflow ?? []),
  );
  protected readonly helpers = computed<readonly string[]>(() => {
    const economy = this.release().economy;
    return (this.loot()?.helpers ?? []).map(({ buildingId, id, amount }) => {
      const building = economy?.building[buildingId]?.name ?? buildingId;
      return `Davon +${amount} ${economy?.resource[id]?.name ?? id}: „${building}“ hilft`;
    });
  });
  protected readonly extras = computed<readonly string[]>(() => this.loot()?.extras ?? []);
  protected readonly earnedTiles = computed<readonly (Omit<LootTile, 'amount'> & { amount: number | null })[]>(() => {
    const world = this.release();
    const icons: Record<EarnedReward['kind'], IconName> = {
      items: 'box', blueprints: 'build', medals: 'check', cards: 'collection', unlockedAreas: 'map', unlockedMissions: 'next',
    };
    const catalogued: (Omit<LootTile, 'amount'> & { amount: number | null })[] = (this.loot()?.earned ?? []).map(row => ({
      id: row.kind + ':' + row.id, name: row.name, amount: row.amount, kind: row.kind,
      imageUrl: row.image ? this.content.assetUrl(world, row.image) : null, icon: icons[row.kind],
    }));
    // Includes card-only worlds with no economy catalogue, and achievements from the profile.
    for (const award of this.reveals()) {
      if (!catalogued.some(tile => tile.id === award.kind + ':' + award.id)) {
        catalogued.push({id: award.kind + ':' + award.id, name: award.name, amount: null,
          kind: award.kind, imageUrl: award.imageUrl, icon: award.icon});
      } else {
        const index = catalogued.findIndex(tile => tile.id === award.kind + ':' + award.id);
        const tile = catalogued[index];
        if (!tile.imageUrl) catalogued[index] = {...tile, imageUrl: award.imageUrl};
      }
    }
    return catalogued;
  });
  protected readonly rewardText = computed(() => this.gains().join('. '));
  private readonly reveals = computed<readonly AwardReveal[]>(() => {
    const world = this.release();
    const cards = new Map((world.cards?.cards ?? []).map((card) => [card.id, card]));
    return [
      ...this.cardIds().map((id) => {
        const card = cards.get(id);
        return {
          id, category: 'Neue Sammelkarte', name: card?.name ?? id, kind: 'cards', icon: 'collection' as const,
          imageUrl: card?.asset ? this.content.assetUrl(world, card.asset) : null,
        };
      }),
      ...this.medalIds().map((id: string) => {
        const medal = world.economy?.medal[id];
        return {
          id, category: 'Neue Medaille', name: medal?.name ?? id, kind: 'medals', icon: 'check' as const,
          imageUrl: medal ? this.content.assetUrl(world, medal.icon_asset_id) : null,
        };
      }),
      ...this.achievements().map(({ key, title, icon }) => ({
        id: key, category: 'Neuer Erfolg', name: title, kind: 'achievements', icon: 'check' as const, imageUrl: this.content.assetUrl(world, icon),
      })),
    ];
  });
  protected readonly reveal = computed(() => this.reveals()[this.revealIndex()] ?? null);

  constructor() {
    effect((onCleanup: EffectCleanupRegisterFn) => {
      const reveal = this.reveal();
      const audioUrl = this.rewardAudioUrl();
      if (reveal !== null || !audioUrl) return;
      untracked(() => {
        if (this.narration.mode() !== 'listen') return;
        const delay = this.shownCelebration() === null ? 0 : CHEER_MS;
        const timer = setTimeout(() => {
          // Wer in der Wartezeit selbst auf den Lautsprecher tippt, hört sie nicht zweimal.
          if (this.narration.spokenLine() === null) this.narration.speak(this.rewardText(), audioUrl);
        }, delay);
        onCleanup(() => clearTimeout(timer));
      });
    });
    inject(DestroyRef).onDestroy(() => {
      if (this.rewardAudioUrl()) this.narration.stop();
    });
  }

  protected revealNext(): void {
    this.revealIndex.update((index: number) => index + 1);
  }

  private tilesOf(amounts: readonly ResourceAmount[]): readonly LootTile[] {
    const world = this.release();
    return amounts.map(({ id, amount }: ResourceAmount) => {
      const resource = world.economy?.resource[id];
      return {
        id, amount, name: resource?.name ?? id, icon: 'box', kind: 'resources',
        imageUrl: resource ? this.content.assetUrl(world, resource.icon_asset_id) : null,
      };
    });
  }
}
