import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { NarrationService } from '../../services/narration.service';
import { MainButton } from '../main-button/main-button';
import { QuestionStrip } from '../question-strip/question-strip';
import { SolvedTransition } from '../solved-transition/solved-transition';

/**
 * Die Hülle, die sich alle Aufgaben-Typen teilen: Fragezeile mit Rückmeldung und
 * Vorlese-Knopf, darunter die freie Fläche der Aufgabe und unten rechts der
 * Hauptknopf. Wie weit die Mission ist, zeigt die Leiste über der Bühne.
 *
 * Vorlesen lebt hier — im Vorlesemodus spricht die Frage beim Öffnen von
 * allein, sonst nur auf Knopfdruck. Ein Aufgaben-Typ kümmert sich damit nur
 * noch um seine eigene Mechanik.
 */
@Component({
  selector: 'qst-task-card',
  imports: [MainButton, QuestionStrip, SolvedTransition],
  templateUrl: './task-card.html',
  styleUrl: './task-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'group',
    '[attr.aria-label]': 'tag()',
    '[class.task-card--fill]': 'fill()',
  },
})
export class TaskCard {
  private readonly narration = inject(NarrationService);

  /** Name der Aufgabe für Vorleseprogramme, z. B. „Aufgabe · Quiz". */
  readonly tag = input.required<string>();
  /** Bereits in der Fassung, die zum Vorlesemodus passt. */
  readonly question = input.required<string>();
  /** A self-explanatory illustrated activity may keep its instruction audible and accessible without showing prose. */
  readonly questionVisible=input(true);
  readonly questionAudioUrl = input<string>();
  /** Für Aufgaben, die die freie Fläche selbst aufteilen, statt darin mittig zu stehen. */
  readonly fill = input<boolean>(false);
  /** Sobald das bewertete Rätsel gelöst ist, erfolgt der gemeinsame Übergang. */
  readonly solved = input<boolean>(false);
  /** Freie Atelier- und Erkundungsmodi bleiben absichtlich selbstbestimmt. */
  readonly autoAdvance = input(true);
  readonly successBadge = input(true);
  readonly successDelayMs = input(850);
  /** Rückmeldung zur letzten Antwort, in der Fragezeile. */
  readonly notice = input<string | null>(null);
  /** Aufnahme der Rückmeldung, sofern der Content eine mitbringt. */
  readonly noticeAudioUrl = input<string>();

  readonly next = output<void>();
  /** Einmal je Frage, auch wenn Ton aus ist oder die Wiedergabe scheitert. */
  readonly questionFinished = output<void>();
  private readonly awaitingQuestion = signal(false);

  private readonly actions = viewChild.required<ElementRef<HTMLElement>>('actions');

  constructor() {
    // Ein Szenenwechsel beendet die Stimme der vorigen Aufgabe.
    inject(DestroyRef).onDestroy(() => this.narration.stop());
  }
  /** Wer mit der Tastatur gelöst hat, steht gleich auf „Weiter“. */
  private readonly focusNext = afterRenderEffect(() => {
    if (this.solved() && !this.autoAdvance()) {
      this.actions().nativeElement.querySelector('button')?.focus();
    }
  });

  /**
   * Jede neue Frage wird im Vorlesemodus von allein gesprochen. Der Modus ist
   * bewusst keine Abhängigkeit — ein Umschalten mitten in der Aufgabe soll
   * nicht neu vorlesen (gleiche Regel wie im Dialog).
   */
  private readonly speakQuestion = effect(() => {
    const question = this.question();

    untracked(() => {
      if (this.narration.autoSpeaks()) {
        this.narration.speak(question, this.questionAudioUrl());
      } else {
        this.narration.stop();
      }
      this.awaitingQuestion.set(true);
    });
  });

  private readonly finishQuestion = effect(() => {
    if (this.awaitingQuestion() && this.narration.spokenLine() === null) {
      this.awaitingQuestion.set(false);
      untracked(() => this.questionFinished.emit());
    }
  });
}
