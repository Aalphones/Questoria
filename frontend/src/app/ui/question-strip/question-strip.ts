import { ChangeDetectionStrategy, Component, InjectionToken, computed, effect, inject, input, output, untracked, viewChild } from '@angular/core';
import type { HelpDegree } from '../../models/learning.types';
import { NarrationService } from '../../services/narration.service';
import { MISS_NOTICE } from '../task-card/task-card.types';

import { ReadAloudButton } from '../read-aloud-button/read-aloud-button';

export const QUESTION_HELP = new InjectionToken<(item: number) => {
  text: string; audioUrl?: string; visible: boolean; degree?:HelpDegree; onShown?:()=>void;
} | undefined>('question help');

/** Die Frage auf Papier mit Rückmeldung und Vorlese-Knopf, in jeder Aufgabe gleich. */
@Component({
  selector: 'qst-question-strip',
  imports: [ReadAloudButton],
  templateUrl: './question-strip.html',
  styleUrl: './question-strip.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host:{'[class.question-strip--replay]':'hasInstructionReplay()','[class.question-strip--replay-only]':'!showQuestion()'},
})
export class QuestionStrip {
  private readonly lookup = inject(QUESTION_HELP, { optional: true });
  private readonly narration = inject(NarrationService);
  protected readonly spokenEverything = this.narration.spokenEverything;
  readonly item = input(0);
  readonly missed = input(false);
  protected readonly help = computed(() => {
    const hint = this.lookup?.(this.item());
    const shown=hint?.visible || this.missed() || this.notice() === MISS_NOTICE ? hint : undefined;
    shown?.onShown?.();
    return shown;
  });
  /** Bereits in der Fassung, die zum Vorlesemodus passt. */
  readonly question = input.required<string>();
  readonly showInstructionReplay=input(true);
  readonly showQuestion=input(true);
  readonly externalInstructionReplay=input(false);
  /** Opt-in when this strip owns the simple instruction lifecycle. TaskCard and
   * staged mechanics keep their existing external owner (no second autoplay). */
  readonly autoNarrate=input(false);
  private readonly instructionButton = viewChild<ReadAloudButton>('instructionButton');
  replayInstruction():void {this.instructionButton()?.toggle();}

  constructor() {
    effect(cleanup => {
      if (!this.autoNarrate() || this.externalInstructionReplay()) return;
      const text=this.question(), url=this.audioUrl();
      untracked(() => {
        if (this.narration.autoSpeaks() && this.narration.canSpeak(text,url)) this.narration.speak(text,url);
      });
      // Stop only this instruction on event replacement or success/removal,
      // not a different narration already started by a new scene.
      cleanup(() => untracked(() => {
        const line=this.narration.spokenLine();
        if (line?.text===text && line.audioUrl===url) this.narration.stop();
      }));
    });
  }
  readonly instructionReplayRequested=output<void>();
  protected readonly hasInstructionReplay=computed(()=>this.showInstructionReplay()&&this.narration.canSpeak(this.question(),this.audioUrl()));
  readonly audioUrl = input<string>();
  /** Rückmeldung zur letzten Antwort. */
  readonly notice = input<string | null>(null);
  readonly noticeAudioUrl = input<string>();
}
