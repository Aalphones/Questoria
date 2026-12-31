import { InputModeService } from '../../../services/input-mode.service';
import { learningControls } from '../learning-controls';
import {frameImage,keycapImage,skinInk} from '../../../ui/learning-skin/learning-skin';
import { learningHaptic } from '../learning-haptic';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, signal,viewChild } from '@angular/core';

import { TextInputConfig } from '../../../models/content.types';
import { EventContext } from '../../../models/event-runtime.types';
import { GameSound } from '../../../services/game-sound.service';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { TaskCard } from '../../../ui/task-card/task-card';
import { MISS_NOTICE } from '../../../ui/task-card/task-card.types';
import { EpisodeRun } from '../../episode/episode-run';
import { questionAudioUrlOf } from '../question-audio';
import { KeypadKey, keypadKeys, keypadEdit,matchesAcceptedAnswer } from './text-input.types';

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
  styleUrls: ['./text-input.scss', './text-input-art.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TextInput {
  private readonly haptic=learningHaptic();
  private readonly sound = inject(GameSound);
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);

  readonly config = input.required<TextInputConfig>();
  readonly context = input.required<EventContext>();

  private readonly field=viewChild<ElementRef<HTMLInputElement>>('answerField');
  private composing=false;
  private readonly inputDevice=inject(InputModeService);
  protected readonly controllerText=computed(()=>!this.hasKeypad()&&this.inputDevice.mode()==='gamepad');
  protected readonly lettersUpper=signal(false);
  protected readonly symbols=signal(false);
  protected readonly controllerKeys=computed(()=>Array.from(this.symbols()?'0123456789.,!?-+:/()@':this.lettersUpper()?'QWERTZUIOPÜASDFGHJKLÖÄYXCVBNMẞ':'qwertzuiopüasdfghjklöäyxcvbnmß'));
  private readonly retries = signal(0);
  private readonly firstAnswer = signal('');
  protected readonly value = signal('');
  protected readonly solved = signal(false);
  /** Nur der erste Prüf-Versuch entscheidet über den Stern. */
  private readonly firstTryCorrect = signal<boolean | null>(null);
  /** Falsch geprüft und noch nichts geändert. */
  protected readonly isMissed = signal(false);

  constructor() {
    learningControls();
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

  protected readonly notice = computed<string | null>(() => {
    if (this.solved()) {
      return 'Richtig!';
    }

    return this.isMissed() ? MISS_NOTICE : null;
  });

  protected readonly hasKeypad = computed<boolean>(
    () => this.config().input_type === 'number',
  );

  protected readonly keys = computed<readonly KeypadKey[]>(() => keypadKeys(this.config()));
  protected readonly frameArt=computed(()=>frameImage(this.config().ui_skin,id=>this.content.assetUrl(this.context(),id)));
  protected readonly ink=computed(()=>skinInk(this.config().ui_skin));
  protected keyArt(key:string,index:number):string|null{return keycapImage(this.config().ui_skin,key,index,id=>this.content.assetUrl(this.context(),id));}



  protected onInput(event: Event): void {
    const field = event.target as HTMLInputElement;

    this.enter(field.value);
  }

  protected press(char: string): void {
    this.editKeypad(char);
    this.sound.play('tap');this.haptic(10);
  }

  protected clear(): void { this.enter('');const field=this.field()?.nativeElement;if(field){field.value='';field.setSelectionRange(0,0);} }

  protected toggleCase():void {this.lettersUpper.update(v=>!v);}
  protected toggleSymbols():void {this.symbols.update(v=>!v);}

  protected erase(): void {
    this.editKeypad(null);
  }

  protected compositionStart():void {this.composing=true;}
  protected compositionEnd(event:CompositionEvent):void {this.composing=false;this.onInput(event);}
  private editKeypad(key:string|null):void{
    if(this.solved())return;
    const field=this.field()?.nativeElement;
    const edit=keypadEdit(this.value(),field?.selectionStart??null,field?.selectionEnd??null,key);
    this.enter(edit.value);
    if(field){field.value=edit.value;field.setSelectionRange(edit.caret,edit.caret);}
  }

  protected check(event?: Event): void {
    event?.preventDefault();

    if (this.solved()||this.composing) {
      return;
    }

    const correct = matchesAcceptedAnswer(this.value(), this.config());

    if (this.firstTryCorrect() === null) {
      this.firstAnswer.set(this.value());
      this.firstTryCorrect.set(correct);
    }

    if (correct) {
      this.solved.set(true);
      this.sound.play('gate_right');this.haptic(24);
    } else {
      this.sound.play('gate_wrong');this.haptic(12);
      this.retries.update(n => n + 1);
      this.isMissed.set(true);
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

  private enter(value: string): void {
    this.value.set(value);
    this.isMissed.set(false);
  }
}
