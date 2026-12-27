import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';

import type { LightSequenceConfig } from '../../../models/content.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { GameSound } from '../../../services/game-sound.service';
import { NarrationService } from '../../../services/narration.service';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { MainButton } from '../../../ui/main-button/main-button';
import { TaskCard } from '../../../ui/task-card/task-card';
import { EpisodeRun } from '../../episode/episode-run';
import { questionAudioUrlOf } from '../question-audio';
import { DEFAULT_START_LENGTH, lightPlaces, signalViews } from './light-sequence.types';
import type { LightSignalView } from './light-sequence.types';

const LIGHT_ON_MS = 600;
const LIGHT_OFF_MS = 250;
const MISS_MS = 900;
const NEXT_ROUND_MS = 900;
const PRESS_MS = 350;

/** `waiting` vor dem ersten Zeigen, `pausing` zwischen zwei Durchgängen. */
type Stage = 'waiting' | 'showing' | 'answering' | 'pausing';

interface LitSignal {
  readonly id: string;
  readonly position: number;
}

/**
 * Eventtyp `light_sequence`: eine Folge aus Lichtern merken und nachtippen (`repeat`) oder ein
 * Muster zu Ende führen (`continue`).
 */
@Component({
  selector: 'qst-light-sequence',
  imports: [TaskCard, MainButton, ImageSlot],
  templateUrl: './light-sequence.html',
  styleUrl: './light-sequence.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LightSequence {
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly sound = inject(GameSound);
  private readonly document = inject(DOCUMENT);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);

  readonly config = input.required<LightSequenceConfig>();
  readonly context = input.required<EventContext>();

  /** Bei `repeat` die längste geschaffte Folge, bei `continue` die gefüllten Plätze. */
  private readonly reached = signal(0);
  /** Je Stelle das zuerst getippte Signal. */
  private readonly answers = signal<readonly string[]>([]);
  private readonly mistakes = signal(0);

  private readonly stage = signal<Stage>('waiting');
  private questionDone = false;
  /** Richtig getippte Lichter der laufenden Länge, nach dem Neuladen wieder null. */
  private readonly entered = signal(0);
  private readonly feedback = signal<'miss' | 'longer' | null>(null);
  protected readonly lit = signal<LitSignal | null>(null);
  /** Das eben getippte Signal. Ein kurzer Fingertipp zeigt `:active` kaum. */
  protected readonly pressed = signal<string | null>(null);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private pressTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly isRepeat = computed(() => this.config().mode === 'repeat');
  protected readonly signals = computed(() => signalViews(this.config().signals));
  private readonly length = computed(() =>
    this.reached() ? this.reached() + 1 : (this.config().start_length ?? DEFAULT_START_LENGTH),
  );
  protected readonly solved = computed(() => {
    const { sequence, hidden = 0 } = this.config();
    return this.reached() >= (this.isRepeat() ? sequence.length : hidden);
  });
  protected readonly locked = computed(
    () => this.solved() || (this.isRepeat() && this.stage() !== 'answering'),
  );

  protected readonly places = computed(() => {
    const { sequence, hidden = 0 } = this.config();
    if (!this.isRepeat()) {
      const filled = sequence.length - hidden + this.reached();
      return lightPlaces(sequence.map((id: string, index: number) => (index < filled ? id : null)), this.signals());
    }
    const length = Math.min(this.length(), sequence.length);
    const filled = this.solved() ? length : this.entered();
    return lightPlaces(
      sequence.slice(0, length).map((id: string, index: number) => (index < filled ? id : null)),
      this.signals(),
    );
  });

  protected readonly questionText = computed(() => {
    const { question, question_simple } = this.config();
    return this.narration.textFor(question, question_simple);
  });
  protected readonly questionAudioUrl = computed(() =>
    questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path),
  );
  protected readonly notice = computed<string | null>(() => {
    if (this.solved()) return this.mistakes() === 0 ? 'Alle Lichter richtig!' : 'Geschafft!';
    if (this.feedback() === 'miss') return 'Schau noch einmal hin';
    if (this.feedback() === 'longer') return 'Richtig! Jetzt eins mehr.';
    if (this.stage() === 'showing') return 'Schau genau hin.';
    return this.stage() === 'answering' ? 'Jetzt du' : null;
  });
  /** Was die Live-Region beim Zeigen ansagt. Die Stelle unterscheidet zwei gleiche Lichter. */
  protected readonly announcement = computed(() => {
    const lit = this.lit();
    const label = this.signals().find((view: LightSignalView) => view.id === lit?.id)?.label;
    return lit && label ? `Licht ${lit.position + 1}: ${label}` : '';
  });

  constructor() {
    this.run.trackInteraction({ reached: this.reached, answers: this.answers, mistakes: this.mistakes });

    const onVisibilityChange = (): void => this.followVisibility();
    this.document.addEventListener('visibilitychange', onVisibilityChange);
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('visibilitychange', onVisibilityChange);
      this.halt();
    });
  }

  protected imageUrl(image: string): string {
    return this.content.assetUrl(this.context(), image);
  }

  protected startAfterQuestion(): void {
    if (this.questionDone) return;
    this.questionDone = true;
    this.show();
  }

  protected show(): void {
    if (!this.isRepeat() || this.solved() || this.document.hidden || !this.questionDone) return;
    this.halt();
    this.narration.stop();
    this.entered.set(0);
    this.feedback.set(null);
    this.stage.set('showing');
    this.light(0);
  }

  protected tap(view: LightSignalView): void {
    if (this.locked()) return;
    this.sound.tone(view.toneStep);
    this.flash(view.id);
    if (this.isRepeat()) this.repeat(view.id);
    else this.fill(view.id);
  }

  protected finish(): void {
    if (!this.solved()) return;
    this.halt();
    this.narration.stop();
    this.finishStep({
      kind: 'scored',
      answer: this.answers(),
      correctFirstTry: this.mistakes() === 0,
      retries: this.mistakes(),
    });
  }

  private flash(id: string): void {
    clearTimeout(this.pressTimer);
    this.pressed.set(id);
    this.pressTimer = setTimeout(() => this.pressed.set(null), PRESS_MS);
  }

  private light(position: number): void {
    const id = position < this.length() ? this.config().sequence[position] : undefined;
    if (id === undefined) {
      this.stage.set('answering');
      return;
    }
    this.lit.set({ id, position });
    this.sound.tone(this.signals().find((view: LightSignalView) => view.id === id)?.toneStep ?? 0);
    this.timer = setTimeout(() => {
      this.lit.set(null);
      this.timer = setTimeout(() => this.light(position + 1), LIGHT_OFF_MS);
    }, LIGHT_ON_MS);
  }

  private repeat(id: string): void {
    const position = this.entered();
    const length = this.length();
    this.remember(position, id);

    if (id !== this.config().sequence[position]) {
      this.mistakes.update((count: number) => count + 1);
      this.entered.set(0);
      this.replay('miss', MISS_MS);
      return;
    }

    this.feedback.set(null);
    this.entered.set(position + 1);
    if (position + 1 < length) return;
    this.reached.set(length);
    if (!this.solved()) {
      this.entered.set(0);
      this.replay('longer', NEXT_ROUND_MS);
    }
  }

  private replay(feedback: 'miss' | 'longer', delay: number): void {
    this.feedback.set(feedback);
    this.stage.set('pausing');
    this.timer = setTimeout(() => this.show(), delay);
  }

  private fill(id: string): void {
    const { sequence, hidden = 0 } = this.config();
    const place = this.reached();
    this.remember(place, id);
    clearTimeout(this.timer);

    if (id === sequence[sequence.length - hidden + place]) {
      this.feedback.set(null);
      this.reached.set(place + 1);
      return;
    }

    this.mistakes.update((count: number) => count + 1);
    this.feedback.set('miss');
    this.timer = setTimeout(() => this.feedback.set(null), MISS_MS);
  }

  private remember(place: number, id: string): void {
    if (this.answers().length === place) {
      this.answers.update((answers: readonly string[]) => [...answers, id]);
    }
  }

  private halt(): void {
    clearTimeout(this.timer);
    clearTimeout(this.pressTimer);
    this.lit.set(null);
    this.pressed.set(null);
    this.sound.stop();
  }

  /** Verdeckt steht alles still, bei der Rückkehr beginnt das Zeigen von vorn. */
  private followVisibility(): void {
    if (this.document.hidden) {
      this.halt();
      if (!this.isRepeat()) this.feedback.set(null);
    } else if (this.stage() !== 'answering') {
      this.show();
    }
  }
}
