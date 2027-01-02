import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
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
import { StagePause } from '../../features/episode/stage-pause';
import type { PauseWay } from '../game-menu/game-menu.types';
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
  private readonly pause=inject(StagePause,{optional:true});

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
  readonly contextReplay=input(true);
  readonly externalInstructionReplay=input(false);
  readonly instructionReplayRequested=output<void>();
  protected readonly instructionReplayAvailable=computed(()=>this.contextReplay()&&this.narration.canSpeak(this.question(),this.questionAudioUrl()));
  private readonly audioFailed=signal(false);
  private questionEpoch=0;
  protected readonly visibleInstruction=computed(()=>this.questionVisible()||!this.narration.canSpeak(this.question(),this.questionAudioUrl())||!this.narration.autoSpeaks()||this.narration.autoplayBlocked()||this.audioFailed());
  private readonly instructionWay:PauseWay={label:'Anleitung anhören',icon:'sound',run:()=>this.replayInstruction()};

  private readonly actions = viewChild.required<ElementRef<HTMLElement>>('actions');

  constructor() {
    // Ein Szenenwechsel beendet die Stimme der vorigen Aufgabe.
    inject(DestroyRef).onDestroy(()=>{this.questionEpoch++;this.pause?.ways.update(ways=>ways.filter(w=>w!==this.instructionWay));this.narration.stop();});
    effect(()=>{const available=this.instructionReplayAvailable();
      untracked(()=>this.pause?.ways.update(ways=>available?[...ways.filter(w=>w!==this.instructionWay),this.instructionWay]:ways.filter(w=>w!==this.instructionWay)));
    });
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
  protected replayInstruction():void {
    if(!this.instructionReplayAvailable()||!this.narration.soundOn())return;
    if(this.externalInstructionReplay()){this.instructionReplayRequested.emit();return;}
    this.narration.markHeard();this.repeatQuestion();
  }
  private repeatQuestion():void {
    const text=this.question(),url=this.questionAudioUrl();if(!text.trim()&&!url)return;
    const epoch=++this.questionEpoch;this.audioFailed.set(false);
    this.narration.speak(text,url,event=>{if(epoch===this.questionEpoch&&(event==='error'||event==='blocked'))this.audioFailed.set(true);});
  }
  private readonly speakQuestion=effect(()=>{
    const text=this.question(),url=this.questionAudioUrl();
    untracked(()=>{this.questionEpoch++;this.audioFailed.set(false);if(this.narration.autoSpeaks()&&(text.trim()||url))this.repeatQuestion();else this.narration.stop();this.awaitingQuestion.set(true);});
  });
  private readonly speakFeedback=effect(()=>{
    const text=this.notice(),url=this.noticeAudioUrl();if(!text||!url)return;
    untracked(()=>{if(!this.narration.autoSpeaks())return;const line=this.narration.spokenLine();if(line?.text!==text||line.audioUrl!==url)this.narration.speak(text,url);});
  });

  private readonly finishQuestion = effect(() => {
    if (this.awaitingQuestion() && this.narration.spokenLine() === null) {
      this.awaitingQuestion.set(false);
      untracked(() => this.questionFinished.emit());
    }
  });
}
