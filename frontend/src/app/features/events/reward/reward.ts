import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';

import { RewardConfig } from '../../../models/content.types';
import { EventContext } from '../../../models/event-runtime.types';
import type { Label } from '../../../models/world-actions.types';
import type { Award } from '../../../services/award.rules';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { RewardStage, type RewardTile, type RewardPresentation } from '../../../ui/reward-stage/reward-stage';
import { EpisodeRun } from '../../episode/episode-run';

@Component({
  selector: 'qst-reward',
  imports: [RewardStage],
  templateUrl: './reward.html',
  styleUrl: './reward.scss',
  host:{class:'episode-stage-fill'},
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Reward {
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);

  readonly config = input.required<RewardConfig>();
  readonly context = input.required<EventContext>();

  private readonly rules = computed(() => this.content.rulesFor(this.context().world_id, this.context().release_id));

  /** `undefined`, solange eine Auswahl noch nichts gewählt hat. `null`, wenn es nichts zu vergeben gibt. */
  protected readonly award = computed<Award | null | undefined>(() => {
    const { card_id: cardId, reward_id: rewardId, choice } = this.config();
    if (choice) return this.run.cursor()?.award;
    if (cardId) return { kind: 'card', id: cardId };
    if (rewardId) return { kind: 'package', id: rewardId };
    return null;
  });

  protected readonly ready=computed(()=>this.award()!==undefined&&(!this.award()||!!this.rules()));

  protected readonly presentation = computed<RewardPresentation>(() => {
    const presentation = this.config().presentation;
    return typeof presentation === 'string' ? presentation : (this.award()?.kind === 'package' ? 'chest' : 'spotlight');
  });

  protected readonly tiles = computed<readonly RewardTile[]>(() => {
    const award = this.award();
    const rules = this.rules();
    if (!award || !rules) return [];
    const tile = (group: string, id: string, amount: string): RewardTile => {
      const labels = rules.labels?.[group];
      const label: Label = labels && Object.hasOwn(labels, id) ? labels[id] : { name: id };
      return { key: group + ':' + id, name: label.name, amount, card: group === 'cards',
        imageUrl: label.image ? this.content.assetUrl(this.context(), label.image) : null };
    };
    if (award.kind === 'card') return [tile('cards', award.id, '×1')];
    const grant = rules.rewards?.[award.id];
    if (!grant) return [];
    return [
      ...(['resources', 'items'] as const).flatMap((group) => Object.entries(grant[group] ?? {})
        .filter(([, amount]) => amount > 0).map(([id, amount]) => tile(group, id, '+' + amount))),
      ...(['cards', 'blueprints', 'medals', 'unlockedAreas', 'unlockedMissions'] as const)
        .flatMap((group) => [...new Set(grant[group] ?? [])].map((id) => tile(group, id, '×1'))),
    ];
  });

  /** Die Wahl steht vor der Anzeige im Spielstand, ein Neuladen zeigt dieselbe. */
  private readonly offer = effect(() => {
    const { choice } = this.config();
    const rules = this.rules();
    if (!choice || !rules) return;
    untracked(() => this.run.offerAward(choice, rules));
  });

  protected finish(): void {
    const award = this.award();
    if (award === undefined) return;
    this.narration.stop();
    if (award?.kind === 'card') {
      this.finishStep({ kind: 'story', cardId: award.id });
    } else if (award) {
      this.finishStep({ kind: 'story', rewardIds: [award.id] });
    } else {
      this.finishStep({ kind: 'story' });
    }
  }
}
