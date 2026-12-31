import { learningControls } from '../learning-controls';
import { learningHaptic } from '../learning-haptic';
import { GameSound } from '../../../services/game-sound.service';
import {
  ChangeDetectionStrategy,
  DestroyRef,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';

import { AnswerOption, MultipleChoiceConfig } from '../../../models/content.types';
import { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { seededRandom, shuffle } from '../../../services/variation';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import {frameImage,skinInk} from '../../../ui/learning-skin/learning-skin';
import { ReadAloudButton } from '../../../ui/read-aloud-button/read-aloud-button';
import { TaskCard } from '../../../ui/task-card/task-card';
import { MISS_NOTICE } from '../../../ui/task-card/task-card.types';
import { EpisodeRun } from '../../episode/episode-run';
import { questionAudioUrlOf } from '../question-audio';
import { AnswerState, AnswerView, authoredAnswerImage, correctSelection } from './multiple-choice.types';

const ANSWER_MARKS: Readonly<Record<AnswerState, string | null>> = {
  open: null,
  selected: '●',
  correct: '✓',
  wrong: '✕',
};

const ANSWER_STATE_LABELS: Readonly<Record<AnswerState, string | null>> = {
  open: null,
  selected: 'Ausgewählt',
  correct: 'Richtige Antwort',
  wrong: 'Falsche Antwort',
};

/**
 * Eventtyp `multiple_choice`: eine Frage, zwei bis vier Antworten in einer Reihe.
 *
 * Eine falsche Antwort ist kein Sackgassen-Ende — sie wird ausgegraut, das Kind
 * darf weitertippen, bis es richtig ist. Für die Sterne zählt ausschließlich der
 * erste Versuch (Plan Meilenstein 3, „Entschieden vor dem Bauen" 1+2).
 */
@Component({
  selector: 'qst-multiple-choice',
  imports: [TaskCard, ImageSlot, ReadAloudButton],
  templateUrl: './multiple-choice.html',
  styleUrl: './multiple-choice.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MultipleChoice {
  private readonly haptic=learningHaptic();
  private readonly sound = inject(GameSound);
  private stopSound?: () => void;
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);

  readonly config = input.required<MultipleChoiceConfig>();
  readonly context = input.required<EventContext>();

  /**
   * Die Anzeigereihenfolge der Antworten. Ohne sie steht die richtige Antwort
   * immer auf dem Platz, den `correct_index` in der Content-Datei vorgibt — das
   * Kind lernt dann die Kachel statt der Aufgabe. Bewusst kein `computed`: die
   * Mischung wird einmal beim Öffnen gezogen, sonst sprängen die Antworten bei
   * jedem Neuzeichnen.
   *
   * Der Startwert kommt aus dem Lauf, nicht aus der Komponente (Plan Phase 1,
   * AK 3) — derselbe Lauf zeigt dieselbe Mischung wieder.
   */
  private readonly answerOrder = linkedSignal<
    { readonly config: MultipleChoiceConfig; readonly seed: number },
    readonly number[]
  >({
    source: () => ({ config: this.config(), seed: this.run.eventSeed() ?? 0 }),
    computation: ({ config, seed }) => {
      const indexes = Array.from({ length: config.options.length }, (_unused: unknown, index: number) => index);

      return shuffle(indexes, seededRandom(seed));
    },
  });

  /** Alle bereits angetippten Antworten — jede bleibt sichtbar ausgewertet. */
  private readonly pickedIndexes = signal<readonly number[]>([]);
  /** Nur der erste Tipp entscheidet über den Stern (`correctFirstTry`). */
  private readonly firstPick = signal<number | null>(null);
  protected readonly answerArt=computed(()=>frameImage(this.config().ui_skin,id=>this.content.assetUrl(this.context(),id)));
  protected readonly spokenEverything = this.narration.spokenEverything;
  protected readonly numericAnswers=computed(()=>this.config().options.every(o=>!o.image&&/^\d{1,3}$/.test(o.label.trim())));
  protected readonly answerInk=computed(()=>skinInk(this.config().ui_skin));
  protected readonly multi = computed(() => this.config().correct_indices !== undefined);
  protected readonly selectionCount = computed(()=>this.pickedIndexes().length);
  private readonly firstMultiPick = signal<readonly number[]>([]);
  private readonly multiAttempts = signal(0);
  private readonly multiSolved = signal(false);

  constructor() {
    learningControls(()=>{if(!this.multi()||this.solved()||!this.selectionCount())return false;this.clearSelections();return true;});
    inject(DestroyRef).onDestroy(()=> this.stopSound?.());
    this.run.trackInteraction({ firstPick: this.firstPick, pickedIndexes: this.pickedIndexes, firstMultiPick:this.firstMultiPick, multiAttempts:this.multiAttempts, multiSolved:this.multiSolved });
  }

  protected playOption(index: number): void {
    this.stopSound?.();
    const option=this.config().options[index];
    if(option.audio_path) this.narration.speak(option.label,this.content.assetUrl(this.context(),option.audio_path));
    if(option.sound_asset_id) this.stopSound=this.sound.playFile(this.content.assetUrl(this.context(),option.sound_asset_id),true);
  }
  /** In Welten mit „alles hörbar“ bleibt das Geräusch getrennt von der gesprochenen Antwort. */
  protected playSound(index: number): void {
    const option = this.config().options[index];
    if (option.sound_asset_id) {
      this.stopSound?.();
      this.stopSound = this.sound.playFile(this.content.assetUrl(this.context(), option.sound_asset_id), true);
    }
  }
  protected playStimulus(): void {
    const id=this.config().stimulus_sound_asset_id;
    if(id) {this.stopSound?.();this.stopSound=this.sound.playFile(this.content.assetUrl(this.context(),id),true);}
  }
  protected readonly solved = computed<boolean>(() =>
    this.multi() ? this.multiSolved() && this.multiAttempts()>0 && correctSelection(this.pickedIndexes(),this.config().correct_indices ?? []) :
      this.config().correct_index !== undefined && this.pickedIndexes().includes(this.config().correct_index!),
  );

  protected readonly questionAudioUrl = computed<string | undefined>(() =>
    questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path),
  );

  protected readonly noticeAudioUrl = computed<string | undefined>(() => {
    const config = this.config();
    let audioPath: string | undefined;
    if (this.multi()) {
      if (this.solved()) audioPath = config.feedback_correct_audio_path;
      else if (this.multiAttempts() > 0) audioPath = config.feedback_wrong_audio_path;
    } else if (this.firstPick() !== null) {
      audioPath = this.solved() ? config.feedback_correct_audio_path : config.feedback_wrong_audio_path;
    }

    return questionAudioUrlOf(this.content, this.context(), audioPath);
  });

  protected readonly questionText = computed<string>(() => {
    const config = this.config();

    return this.narration.textFor(config.question, config.question_simple);
  });

  /** Die gemeinsame Vorlage gehört zur Frage und steht deshalb in beiden Lesemodi. */
  protected readonly questionImageUrl = computed<string | null>(() => {
    const image = this.config().question_image;

    return image === undefined ? null : this.content.assetUrl(this.context(), image);
  });

  /** Autorgegebene Bilder sind Aufgabeninhalt, nicht an den Vorlesemodus gebunden. */
  protected readonly showAnswerImages = computed<boolean>(
    () =>
      this.config().options.some((option: AnswerOption) => authoredAnswerImage(option)!==null),
  );

  protected readonly answers = computed<readonly AnswerView[]>(() => {
    const config = this.config();
    const picked = this.pickedIndexes();
    const solved = this.solved();

    // `index` bleibt der Platz aus der Content-Datei — daran hängen Auswertung
    // und `track`. Gemischt wird nur, an welcher Stelle die Antwort steht.
    return this.answerOrder().map((index: number) => {
      const option: AnswerOption = config.options[index];
      const state = this.multi()
        ? picked.includes(index) ? solved ? 'correct' : 'selected' : 'open'
        : answerState(index, config.correct_index, picked);

      return {
        index,
        label: option.label,
        imageUrl: this.answerImageUrl(option),
        audioUrl: this.answerAudioUrl(option),
        state,
        mark: ANSWER_MARKS[state],
        stateLabel: ANSWER_STATE_LABELS[state],
        locked: solved || (!this.multi() && picked.includes(index)),
      };
    });
  });

  /** Erscheint nach dem ersten Tipp. */
  protected readonly notice = computed<string | null>(() => {
    if (this.multi()) {
      if (this.solved()) return 'Alle richtigen Antworten gefunden!';
      if (this.multiAttempts() > 0) return 'Noch nicht ganz richtig. Ändere deine Auswahl und prüfe erneut.';
      return 'Wähle alle passenden Antworten und prüfe deine Auswahl.';
    }
    if (this.firstPick() === null) {
      return null;
    }

    return this.solved() ? 'Richtig!' : MISS_NOTICE;
  });

  /** Vor dieser Aufgabe abgeschlossene Aufgaben — daraus werden die Fortschrittspunkte. */

  protected pick(index: number): void {
    if(this.multi()){
      if(this.solved()||index<0||index>=this.config().options.length)return;
      this.pickedIndexes.update(picked=>picked.includes(index)?picked.filter(i=>i!==index):[...picked,index]);
      this.sound.play('tap');this.haptic(10);
      return;
    }
    if (this.solved() || this.pickedIndexes().includes(index)) {
      return;
    }

    if (this.firstPick() === null) {
      this.firstPick.set(index);
    }

    this.pickedIndexes.update((picked: readonly number[]) => [...picked, index]);
    this.sound.play(index === this.config().correct_index ? 'gate_right' : 'gate_wrong');this.haptic(index===this.config().correct_index?24:12);
  }

  protected confirm():void {
    const correct=this.config().correct_indices;
    if(!correct||this.solved()||!this.pickedIndexes().length)return;
    const selection=[...this.pickedIndexes()].sort((a,b)=>a-b);
    if(this.multiAttempts()===0)this.firstMultiPick.set(selection);
    this.multiAttempts.update(n=>n+1);
    const matched = correctSelection(selection,correct);
    if(matched)this.multiSolved.set(true);
    this.sound.play(matched ? 'gate_right' : 'gate_wrong');this.haptic(matched?24:12);
  }

  protected clearSelections(): void {
    if (this.multi() && !this.solved()) this.pickedIndexes.set([]);
  }

  protected finish(): void {
    if (!this.solved()) {
      return;
    }

    this.narration.stop();
    this.stopSound?.();
    if(this.multi()){
      this.finishStep({kind:'scored',answer:this.firstMultiPick(),retries:Math.max(0,this.multiAttempts()-1),
        correctFirstTry:this.multiAttempts()===1});
      return;
    }
    this.finishStep({
      kind: 'scored',
      answer: this.firstPick(),
      retries: this.pickedIndexes().length - 1,
      correctFirstTry: this.firstPick() === this.config().correct_index,
    });
  }

  /** Im Lesemodus trägt die Antwort keinen Bildplatz — dort steht nur Text. */
  private answerImageUrl(option: AnswerOption): string | null {
    const image=authoredAnswerImage(option);
    return image===null?null:this.content.assetUrl(this.context(),image);
  }

  private answerAudioUrl(option: AnswerOption): string | null {
    return option.audio_path === undefined ? null : this.content.assetUrl(this.context(), option.audio_path);
  }
}

function answerState(
  index: number,
  correctIndex: number | undefined,
  picked: readonly number[],
): AnswerState {
  if (!picked.includes(index)) {
    return 'open';
  }

  return index === correctIndex ? 'correct' : 'wrong';
}
