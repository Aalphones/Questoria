import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import type { Achievement, WorldContext } from '../../../models/content.types';
import type { StepResult } from '../../../models/game-state.types';
import type { MissionRule } from '../../../models/world-actions.types';
import { AchievementService } from '../../../services/achievement.service';
import { buttonsOf, touchedButtons } from '../../../services/climb.rules';
import { ContentService } from '../../../services/content.service';
import { ProgressService } from '../../../services/progress.service';
import { Icon } from '../../../ui/icon/icon';
import { IconName } from '../../../ui/icon/icon-paths';
import { ReadAloudButton } from '../../../ui/read-aloud-button/read-aloud-button';
import { TrophyRow } from '../../../ui/trophy-row/trophy-row';
import { EpisodeRun } from '../episode-run';

/** `before`: aus einem früheren Lauf, `now`: in diesem Lauf gefunden. */
type FindState = 'before' | 'now' | 'open';

interface FindStep {
  readonly icon: IconName;
  readonly state: FindState;
}

/**
 * Leiste über der Bühne, gleich bei jedem Eventtyp: Aufgaben oder Funde dieses Laufs, daneben der
 * Bestwert und das nächste Sammelziel. Ohne Wertung und ohne Ziel nimmt sie keinen Platz.
 */
@Component({
  selector: 'qst-run-progress',
  imports: [Icon, ReadAloudButton, TrophyRow],
  templateUrl: './run-progress.html',
  styleUrl: './run-progress.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'group',
    '[attr.aria-label]': 'explanation()',
    '[class.run-progress-host--empty]': '!isRated() && goal() === null && roundNumber() === null',
  },
})
export class RunProgress {
  private readonly content = inject(ContentService);
  private readonly progress = inject(ProgressService);
  private readonly achievements = inject(AchievementService);
  private readonly run = inject(EpisodeRun);

  readonly world = input.required<WorldContext>();
  readonly episodeId = input.required<string>();
  readonly roundNumber = input<number | null>(null);
  readonly roundTotal = input<number | null>(null);

  private readonly mission = computed<MissionRule | undefined>(() => {
    const { world_id, release_id } = this.world();

    return this.content.rulesFor(world_id, release_id)?.missions?.[this.episodeId()];
  });
  private readonly worldProgress = computed(() =>
    this.progress.worldProgressOf(this.world().world_id),
  );

  protected readonly scoredCount = this.run.scoredCount;
  protected readonly scoredTotal = this.run.scoredTotal;
  protected readonly isFindMode = computed<boolean>(() => this.mission()?.star_mode === 'finds');
  protected readonly isRated = computed<boolean>(
    () => this.isFindMode() || this.scoredTotal() > 0,
  );
  protected readonly bestStars = computed<number>(
    () => this.progress.starsFor(this.world().world_id, this.episodeId()) ?? 0,
  );

  private readonly buttonStates = computed<readonly FindState[]>(() => {
    const mission = this.mission();
    const before = touchedButtons(this.worldProgress(), this.episodeId(), mission);
    // Abgeholte Knöpfe stehen auch im Ergebnis eines neuen Laufs, sie zählen aber als früher gefunden.
    const collectedBefore = this.run.foundBefore();
    const now = new Set([
      ...this.run.heldButtons(),
      ...this.run.results().flatMap(({ found }: StepResult) => found ?? []),
    ]);

    return buttonsOf(mission).map((cell: string) => {
      if (now.has(cell) && !collectedBefore.includes(cell)) return 'now';

      return before.includes(cell) ? 'before' : 'open';
    });
  });
  protected readonly findSteps = computed<readonly FindStep[]>(() => [
    ...this.buttonStates().map((state: FindState): FindStep => ({ icon: 'button', state })),
    {
      icon: 'door',
      state: this.progress.isEpisodeCompleted(this.world().world_id, this.episodeId())
        ? 'before'
        : 'open',
    },
  ]);

  /** Das Sammelziel dieser Mission, solange es fehlt. */
  protected readonly goal = computed<string | null>(() => {
    const world = this.world();
    const { card_id, medal_id, achievement_key } = this.mission()?.collectible ?? {};
    const { cards, medals } = this.worldProgress();

    if (card_id !== undefined && !cards.includes(card_id)) {
      const card = world.cards?.cards?.find(({ id }) => id === card_id);
      return `Sammelkarte „${card?.name ?? card_id}“`;
    }
    if (medal_id !== undefined && !medals.includes(medal_id)) {
      return `Medaille „${world.economy?.medal[medal_id]?.name ?? medal_id}“`;
    }
    if (
      achievement_key !== undefined &&
      !this.achievements.isUnlocked(world.world_id, achievement_key)
    ) {
      const achievement = world.achievements?.find(
        ({ key }: Achievement) => key === achievement_key,
      );
      return `Erfolg „${achievement?.title ?? achievement_key}“`;
    }

    return null;
  });

  protected readonly explanation = computed<string>(() => {
    const goal = this.goal();

    return [
      ...(this.isFindMode() ? this.findText() : this.taskText()),
      ...(this.roundNumber() === null ? [] : [`Runde ${this.roundNumber()}${this.roundTotal() === null ? '' : ' von ' + this.roundTotal()}.`]),
      ...(goal === null ? [] : [`Hier gibt es noch: ${goal}.`]),
    ].join(' ');
  });

  private taskText(): readonly string[] {
    const total = this.scoredTotal();
    if (total === 0) return [];
    const tasks = total === 1 ? 'einer Aufgabe' : `${total} Aufgaben`;

    return [`${this.scoredCount()} von ${tasks} geschafft.`, this.bestText()];
  }

  private findText(): readonly string[] {
    const count = (state: FindState): number =>
      this.buttonStates().filter((entry: FindState) => entry === state).length;
    const line = (amount: number, single: string, both: string): readonly string[] => {
      if (amount === 0) return [];

      return [amount === 1 ? single : both];
    };

    return [
      'Die Tür am Ende bringt eine Trophäe, jeder der zwei Knöpfe noch eine.',
      ...line(
        count('before'),
        'Einen Knopf kennst du schon von früher.',
        'Beide Knöpfe kennst du schon von früher.',
      ),
      ...line(
        count('now'),
        'Einen Knopf hast du gerade gefunden.',
        'Beide Knöpfe hast du gerade gefunden.',
      ),
      this.bestText(),
    ];
  }

  private bestText(): string {
    const stars = this.bestStars();

    return stars === 0
      ? 'Du kannst hier drei Trophäen sammeln.'
      : `Dein Bestwert ist ${stars} von 3 Trophäen.`;
  }
}
