import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import { TextInputConfig } from '../../../models/content.types';
import { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { TaskCard } from '../../../ui/task-card/task-card';
import { EpisodeRun } from '../../episode/episode-run';
import { questionAudioUrlOf } from '../question-audio';
import { matchesAcceptedAnswer } from './text-input.types';

/**
 * Eventtyp `text_input`: eine Frage, ein Eingabefeld, ein Prüfen-Knopf.
 *
 * Wie beim Quiz ist eine falsche Eingabe kein Sackgassen-Ende — das Feld bleibt
 * bearbeitbar, bis die richtige Antwort steht. Für die Sterne zählt nur der
 * erste Versuch (Plan Meilenstein 3, „Entschieden vor dem Bauen" 1+2).
 */
@Component({
  selector: 'qst-text-input',
  imports: [TaskCard],
  templateUrl: './text-input.html',
  styleUrl: './text-input.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TextInput {
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);

  readonly config = input.required<TextInputConfig>();
  readonly context = input.required<EventContext>();

  private readonly retries = signal(0);
  private readonly firstAnswer = signal('');
  protected readonly value = signal('');
  protected readonly solved = signal(false);
  /** Nur der erste Prüf-Versuch entscheidet über den Stern. */
  private readonly firstTryCorrect = signal<boolean | null>(null);

  constructor() {
    this.run.trackInteraction({ firstTryCorrect: this.firstTryCorrect, firstAnswer: this.firstAnswer, retries: this.retries, solved: this.solved, value: this.value });
  }

  protected readonly questionAudioUrl = computed<string | undefined>(() =>
    questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path),
  );

  protected readonly questionText = computed<string>(() => {
    const config = this.config();

    return this.narration.textFor(config.question, config.question_simple);
  });

  protected readonly inputMode = computed<'numeric' | 'text'>(() =>
    this.config().input_type === 'number' ? 'numeric' : 'text',
  );

  protected readonly feedbackTitle = computed<string | null>(() => {
    if (this.firstTryCorrect() === null) {
      return null;
    }

    return this.solved() ? 'Richtig!' : 'Fast!';
  });

  protected readonly feedbackText = computed<string>(() =>
    this.solved()
      ? 'Super gemacht — weiter geht die Reise.'
      : 'Das war es noch nicht. Versuch es nochmal, du schaffst das.',
  );

  protected readonly stepDone = this.run.scoredCount;
  protected readonly stepTotal = this.run.scoredTotal;

  protected onInput(event: Event): void {
    const field = event.target as HTMLInputElement;

    this.value.set(field.value);
  }

  protected check(event: Event): void {
    event.preventDefault();

    if (this.solved()) {
      return;
    }

    const correct = matchesAcceptedAnswer(this.value(), this.config());

    if (this.firstTryCorrect() === null) {
      this.firstAnswer.set(this.value());
      this.firstTryCorrect.set(correct);
    }

    if (correct) {
      this.solved.set(true);
    } else {
      this.retries.update(n => n + 1);
    }
  }

  protected finish(): void {
    if (!this.solved()) {
      return;
    }

    this.narration.stop();
    this.finishStep({
      kind: 'scored',
      answer: this.firstAnswer(),
      correctFirstTry: this.firstTryCorrect() === true,
      retries: this.retries(),
    });
  }
}
