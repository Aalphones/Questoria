import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';

import { RewardConfig } from '../../../models/content.types';
import { EventContext } from '../../../models/event-runtime.types';
import type { PendingReward } from '../../../models/game-state.types';
import type { Label } from '../../../models/world-actions.types';
import type { Award } from '../../../services/award.rules';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { MainButton } from '../../../ui/main-button/main-button';
import { ReadAloudButton } from '../../../ui/read-aloud-button/read-aloud-button';
import { EpisodeRun } from '../../episode/episode-run';

@Component({
  selector: 'qst-reward',
  imports: [MainButton, ReadAloudButton],
  templateUrl: './reward.html',
  styleUrl: './reward.scss',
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

  private labelOf(award: Pick<PendingReward, 'kind' | 'id'>): Label {
    const group = award.kind === 'card' ? 'cards' : 'rewards';
    const labels = this.rules()?.labels?.[group];
    return labels && Object.hasOwn(labels, award.id) ? labels[award.id] : { name: award.id };
  }

  protected readonly label = computed<Label | null>(() => {
    const award = this.award();
    return award ? this.labelOf(award) : null;
  });

  protected readonly imageUrl = computed<string | null>(() => {
    const image = this.label()?.image;
    return image ? this.content.assetUrl(this.context(), image) : null;
  });

  /** Was in dieser Mission schon vorgemerkt ist. Gebucht wird alles gemeinsam beim erfolgreichen Abschluss. */
  protected readonly pendingNames = computed<readonly string[]>(() =>
    this.run.pending().map((entry: PendingReward) => this.labelOf(entry).name),
  );

  protected readonly heading = computed(() => {
    const award = this.award();
    if (award === undefined) return 'Entdeckung …';
    if (award?.kind === 'card') return 'Neue Sammelkarte!';
    if (award?.kind === 'package') return 'Schatz gefunden!';
    return 'Alles entdeckt';
  });

  protected readonly message = computed<string>(() => {
    const award = this.award();
    const label = this.label();
    if (award === undefined) return '';
    if (!award || !label) {
      return this.config().choice
        ? 'Aus dieser Auswahl hast du schon alles. Diesmal gibt es nichts Neues.'
        : 'Weiter zum nächsten Schritt.';
    }
    return `${label.name} wartet in deiner Schatzsammlung auf den erfolgreichen Missionsabschluss.`;
  });

  /** Die Wahl steht vor der Anzeige im Spielstand, ein Neuladen zeigt dieselbe. */
  private readonly offer = effect(() => {
    const { choice } = this.config();
    const rules = this.rules();
    if (!choice || !rules) return;
    untracked(() => this.run.offerAward(choice, rules));
  });

  /** Wie bei jedem Story-Text: im Vorlesemodus spricht die Computerstimme von allein. */
  private readonly speakMessage = effect(() => {
    const message = this.message();
    if (!message) return;
    untracked(() => {
      if (this.narration.mode() === 'listen') {
        this.narration.speak(message);
      }
    });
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
