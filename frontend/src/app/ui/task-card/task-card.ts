import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';

import { NarrationService } from '../../services/narration.service';
import { MainButton } from '../main-button/main-button';
import { ReadAloudButton } from '../read-aloud-button/read-aloud-button';
import { TaskStep, TaskStepState } from './task-card.types';

/**
 * Die Hülle, die sich alle Aufgaben-Typen teilen: Fragezeile mit Rückmeldung und
 * Vorlese-Knopf, darunter die Fortschrittspunkte, die freie Fläche der Aufgabe
 * und unten rechts der Hauptknopf.
 *
 * Vorlesen lebt hier — im Vorlesemodus spricht die Frage beim Öffnen von
 * allein, sonst nur auf Knopfdruck. Ein Aufgaben-Typ kümmert sich damit nur
 * noch um seine eigene Mechanik.
 */
@Component({
  selector: 'qst-task-card',
  imports: [MainButton, ReadAloudButton],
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
  readonly questionAudioUrl = input<string>();
  /** Wie viele bewertete Events dieser Episode vor dieser Aufgabe lagen. */
  readonly stepDone = input.required<number>();
  readonly stepTotal = input.required<number>();
  /** Für Aufgaben, die die freie Fläche selbst aufteilen, statt darin mittig zu stehen. */
  readonly fill = input<boolean>(false);
  /** Erst die gelöste Aufgabe zeigt „Weiter“. */
  readonly solved = input<boolean>(false);
  /** Rückmeldung zur letzten Antwort, in der Fragezeile. */
  readonly notice = input<string | null>(null);

  readonly next = output<void>();

  private readonly actions = viewChild.required<ElementRef<HTMLElement>>('actions');
  /** Wer mit der Tastatur gelöst hat, steht gleich auf „Weiter“. */
  private readonly focusNext = afterRenderEffect(() => {
    if (this.solved()) {
      this.actions().nativeElement.querySelector('button')?.focus();
    }
  });

  protected readonly steps = computed<readonly TaskStep[]>(() => {
    const done = this.stepDone();

    return Array.from({ length: this.stepTotal() }, (_unused: unknown, index: number) => ({
      position: index + 1,
      state: stepStateAt(index, done),
    }));
  });

  protected readonly stepsLabel = computed<string>(
    () => `Aufgabe ${this.stepDone() + 1} von ${this.stepTotal()}`,
  );

  /**
   * Jede neue Frage wird im Vorlesemodus von allein gesprochen. Der Modus ist
   * bewusst keine Abhängigkeit — ein Umschalten mitten in der Aufgabe soll
   * nicht neu vorlesen (gleiche Regel wie im Dialog).
   */
  private readonly speakQuestion = effect(() => {
    const question = this.question();

    untracked(() => {
      this.narration.stop();

      if (this.narration.mode() !== 'listen') {
        return;
      }

      this.narration.speak(question, this.questionAudioUrl());
    });
  });
}

function stepStateAt(index: number, done: number): TaskStepState {
  if (index < done) {
    return 'done';
  }

  if (index === done) {
    return 'current';
  }

  return 'open';
}
