import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';

import { RewardConfig } from '../../../models/content.types';
import { EventContext } from '../../../models/event-runtime.types';
import { NarrationService } from '../../../services/narration.service';
import { ReadAloudButton } from '../../../ui/read-aloud-button/read-aloud-button';
import { EpisodeRun } from '../../episode/episode-run';

@Component({
  selector: 'qst-reward',
  imports: [ReadAloudButton],
  templateUrl: './reward.html',
  styleUrl: './reward.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Reward {
  private readonly narration = inject(NarrationService);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);

  readonly config = input.required<RewardConfig>();
  readonly context = input.required<EventContext>();

  protected readonly message = computed(() => {
    const card = this.config().card_id;
    return card ? `Sammelkarte bei erfolgreichem Abschluss: ${card}` : 'Weiter zum nächsten Schritt.';
  });

  /** Wie bei jedem Story-Text: im Vorlesemodus spricht die Computerstimme von allein. */
  private readonly speakMessage = effect(() => {
    const message = this.message();
    untracked(() => {
      if (this.narration.mode() === 'listen') {
        this.narration.speak(message);
      }
    });
  });

  protected finish(): void {
    this.narration.stop();
    const cardId = this.config().card_id;
    this.finishStep(cardId ? { kind: 'story', cardId } : { kind: 'story' });
  }
}
