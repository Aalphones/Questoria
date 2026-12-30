import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

import type { Achievement, WorldContext } from '../../../models/content.types';
import type { WorldProgress } from '../../../models/world-progress.types';
import type { WorldEffect, WorldRules } from '../../../models/world-actions.types';
import { AchievementService } from '../../../services/achievement.service';
import { ContentService } from '../../../services/content.service';
import { GameSound } from '../../../services/game-sound.service';
import { GameStateService } from '../../../services/game-state.service';
import { ProgressService } from '../../../services/progress.service';
import { WorldActions } from '../../../services/world-actions';
import { MainButton } from '../../../ui/main-button/main-button';
import { RoundButton } from '../../../ui/round-button/round-button';
import { RewardStage, type RewardTile, type RewardPresentation } from '../../../ui/reward-stage/reward-stage';

export interface ChestTarget {
  readonly episodeId: string;
  readonly name: string;
  readonly pictureUrl: string | null;
  /** Gesetzt, solange die Truhe verschlossen ist. */
  readonly lockReason: string | null;
}

interface ChestLoot {
  readonly tiles: readonly RewardTile[];
  /** Was nicht ins Lager passte. */
  readonly lost: readonly RewardTile[];
  readonly achievements: readonly Achievement[];
}

type ChestState =
  | { readonly kind: 'ready' | 'opening' | 'claimed' }
  | { readonly kind: 'locked' | 'failed'; readonly text: string }
  | ({ readonly kind: 'loot' } & ChestLoot);

type Claim = Extract<WorldEffect, { readonly type: 'mission_completed' }>;

const PIECES = ['blueprints', 'medals', 'cards'] as const;

/**
 * Die Truhe direkt auf der Karte: bucht beim Öffnen über den gemeinsamen Spielstand und zeigt genau das, was
 * dabei ankam. Ohne Lauf, ohne Wertung, jederzeit schließbar.
 */
@Component({
  selector: 'qst-chest-dialog',
  imports: [MainButton, RoundButton, RewardStage],
  templateUrl: './chest-dialog.html',
  styleUrl: './chest-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChestDialog {
  private readonly achievements = inject(AchievementService);
  private readonly actions = inject(WorldActions);
  private readonly content = inject(ContentService);
  private readonly gameState = inject(GameStateService);
  private readonly progress = inject(ProgressService);
  private readonly sound = inject(GameSound);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly themeId = input.required<string>();
  readonly world = input.required<WorldContext>();

  protected readonly target = signal<ChestTarget | null>(null);
  protected readonly state = signal<ChestState>({ kind: 'opening' });
  protected readonly presentation = computed<RewardPresentation>(() => {
    const target = this.target();
    const world = this.world();
    return target ? this.content.rulesFor(world.world_id, world.release_id)?.missions?.[target.episodeId]?.rewardPresentations?.['0'] ?? 'chest' : 'chest';
  });
  protected readonly tiles = computed(() => {
    const state = this.state();
    return state.kind === 'loot' ? state.tiles : [];
  });
  /** Zählt die Öffnungen, damit eine späte Antwort keine andere Truhe beschreibt. */
  private turn = 0;

  show(target: ChestTarget): void {
    const dialog = this.dialog().nativeElement;
    if (dialog.open) return;
    this.turn += 1;
    this.target.set(target);
    if (target.lockReason !== null) {
      this.state.set({ kind: 'locked', text: target.lockReason });
    } else if (this.progress.isEpisodeCompleted(this.themeId(), target.episodeId)) {
      this.state.set({ kind: 'claimed' });
    } else {
      this.state.set({ kind: 'ready' });
      if (this.presentation() === 'spotlight') this.open();
    }
    dialog.showModal();
  }

  protected open(): void {
    const target = this.target();
    if (!target || this.state().kind !== 'ready') return;
    this.state.set({ kind: 'opening' });
    void this.claim(target.episodeId, this.turn);
  }

  protected end(): void {
    this.turn += 1;
    this.target.set(null);
  }

  private async claim(episodeId: string, turn: number): Promise<void> {
    const themeId = this.themeId();
    const world = this.world();
    const profileId = this.gameState.playerKey();
    const before = this.progress.worldProgressOf(themeId);
    const result =
      profileId === null
        ? null
        : await this.actions.dispatch(themeId, {
            type: 'chest_opened',
            episodeId,
            releaseId: world.release_id,
            profileId,
          });
    const effect = result?.ok
      ? result.effects.find((entry): entry is Claim => entry.type === 'mission_completed')
      : undefined;
    // Gebucht ist gebucht: Erfolge zählen auch, wenn das Fenster schon zu ist.
    const achievements = effect
      ? this.achievements.unlockEarned(
          world,
          themeId,
          this.progress.store()[themeId] ?? {},
          this.progress.worldProgressOf(themeId),
        )
      : [];
    if (effect) this.sound.play('mission_done');
    if (turn !== this.turn) return;

    if (result?.ok && effect) {
      this.state.set({
        kind: 'loot',
        ...this.lootOf(world, effect, before, result.save.state.worldProgress),
        achievements,
      });
    } else if (result && !result.ok && result.error === 'already_owned') {
      this.state.set({ kind: 'claimed' });
    } else {
      const text =
        result && !result.ok && result.error === 'release'
          ? 'Die Welt wurde erneuert. Lade die Seite neu.'
          : 'Die Truhe klemmt. Versuche es gleich noch einmal.';
      this.state.set({ kind: 'failed', text });
    }
  }

  private lootOf(
    world: WorldContext,
    effect: Claim,
    before: WorldProgress,
    after: WorldProgress,
  ): Pick<ChestLoot, 'tiles' | 'lost'> {
    const rules: WorldRules | undefined = this.content.rulesFor(world.world_id, world.release_id);
    const tile = (group: string, id: string, amount: string): RewardTile => {
      const label = rules?.labels?.[group]?.[id];

      return {
        key: `${group}:${id}`,
        name: label?.name ?? id,
        amount,
        card: group === 'cards',
        imageUrl: label?.image ? this.content.assetUrl(world, label.image) : null,
      };
    };
    const items = Object.entries(after.items).flatMap(([id, total]: [string, number]) => {
      const added = total - (before.items[id] ?? 0);

      return added > 0 ? [tile('items', id, `+${added}`)] : [];
    });
    const pieces = PIECES.flatMap((group) =>
      after[group].filter((id: string) => !before[group].includes(id)).map((id: string) => tile(group, id, 'Neu')),
    );

    return {
      tiles: [
        ...effect.loot.resources.map(({ id, amount }) => tile('resources', id, `+${amount}`)),
        ...items,
        ...pieces,
      ],
      lost: effect.loot.overflow.map(({ id, amount }) => tile('resources', id, `${amount}`)),
    };
  }
}
