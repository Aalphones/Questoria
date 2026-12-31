import { learningControls } from '../learning-controls';
import { learningHaptic } from '../learning-haptic';
import { GameSound } from '../../../services/game-sound.service';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';

import { WordMatchConfig, WordPair } from '../../../models/content.types';
import { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { seededRandom, shuffle } from '../../../services/variation';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { EdgeDragScroll, DragPoint, startPointer, capturePointer, releasePointer, touchSlop, pointedElement, FingerDragPreview } from '../../../ui/pick-place/pointer-drag';
import { ReadAloudButton } from '../../../ui/read-aloud-button/read-aloud-button';
import { TaskCard } from '../../../ui/task-card/task-card';
import { MISS_NOTICE } from '../../../ui/task-card/task-card.types';
import { EpisodeRun } from '../../episode/episode-run';
import { questionAudioUrlOf } from '../question-audio';
import { ImageTileView, SlotState, WordCardView } from './word-match.types';

/** Wie lange ein falsch gelegtes Paar rot stehen bleibt, bevor beides wieder aufgeht. */
const WRONG_FEEDBACK_MS = 900;

/**
 * Eventtyp `word_match`: drei oder vier Bilder, ebenso viele Wortkarten, das
 * Kind legt zusammen, was zusammengehört — erst ein Bild antippen, dann die
 * Karte (oder umgekehrt).
 *
 * Die Aufgabe, bei der wirklich gelesen wird: **Die Wörter werden nie
 * vorgelesen**, auch im Vorlesemodus nicht. Gesprochen wird nur die Frage, und
 * die spricht die Aufgaben-Hülle von allein.
 *
 * Ein Fehlgriff ist kein Sackgassen-Ende — beide Karten gehen wieder auf. Für
 * den Stern zählt die ganze Aufgabe: nur wenn **jedes** Paar beim ersten
 * Versuch saß, gibt es ihn (ADR-014).
 */
@Component({
  selector: 'qst-word-match',
  imports: [TaskCard, ImageSlot, ReadAloudButton],
  templateUrl: './word-match.html',
  styleUrl: './word-match.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WordMatch {
  private readonly haptic=learningHaptic();
  private readonly sound = inject(GameSound);
  private readonly preview=new FingerDragPreview();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private stopSound?: () => void;
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);
  private readonly destroyRef = inject(DestroyRef);

  readonly config = input.required<WordMatchConfig>();
  readonly context = input.required<EventContext>();

  /**
   * Die Reihenfolge der Wortkarten — sonst stünde Wort 1 neben Bild 1 und die
   * Aufgabe löste sich von selbst. Bewusst kein `computed`: Die Mischung wird
   * einmal beim Öffnen der Aufgabe gezogen und bleibt dann stehen, sonst
   * sprängen die Karten bei jedem Neuzeichnen.
   *
   * Der Startwert kommt aus dem Lauf, nicht aus der Komponente (Plan Phase 1,
   * AK 3) — derselbe Lauf zeigt dieselbe Mischung wieder.
   */
  private readonly wordOrder = linkedSignal<
    { readonly config: WordMatchConfig; readonly seed: number },
    readonly number[]
  >({
    source: () => ({ config: this.config(), seed: this.run.eventSeed() ?? 0 }),
    computation: ({ config, seed }) => {
      const indexes = Array.from(
        { length: config.pairs.length },
        (_unused: unknown, index: number) => index,
      );

      return shuffle(indexes, seededRandom(seed));
    },
  });

  /** Gelegte Paare in der Reihenfolge des Legens — daraus kommt die Paarnummer. */
  private readonly matchedPairs = signal<readonly number[]>([]);
  private readonly selectedImage = signal<number | null>(null);
  private readonly selectedWord = signal<number | null>(null);
  /** Das zuletzt falsch gelegte Paar, solange die Rückmeldung steht. */
  private readonly wrongAttempt = signal<{ readonly image: number; readonly word: number } | null>(
    null,
  );
  /** Ein einziger Fehlgriff kostet den Stern für die ganze Aufgabe. */
  private readonly mistakeCount = signal(0);
  /** Der Hinweis bleibt bis zum nächsten richtigen Paar, die rote Markierung nur kurz. */
  private readonly isMissed = signal(false);

  protected readonly tapOnly=signal(false);
  protected readonly spokenEverything = this.narration.spokenEverything;
  protected toggleTapOnly():void{if(this.pointer===null)this.tapOnly.update(v=>!v);}
  protected readonly drag = signal<{ index: number; hover: number | null } | null>(null);
  private pointer: { id: number; index: number; x: number; y: number; source:HTMLElement; threshold:number } | null = null;
  private readonly dragScroll=new EdgeDragScroll();
  private suppressClick = false;
  protected readonly matchCount = computed(() => this.matchedPairs().length);
  private wrongTimeout: ReturnType<typeof setTimeout> | undefined;

  protected readonly solved = computed<boolean>(
    () => this.matchedPairs().length === this.config().pairs.length,
  );

  protected readonly questionAudioUrl = computed<string | undefined>(() =>
    questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path),
  );

  protected readonly noticeAudioUrl = computed<string | undefined>(() => {
    const config = this.config();
    let audioPath: string | undefined;
    if (this.solved()) audioPath = config.feedback_correct_audio_path;
    else if (this.isMissed()) audioPath = config.feedback_wrong_audio_path;

    return questionAudioUrlOf(this.content, this.context(), audioPath);
  });

  protected readonly questionText = computed<string>(() => {
    const config = this.config();

    return this.narration.textFor(config.question, config.question_simple);
  });

  protected readonly imageTiles = computed<readonly ImageTileView[]>(() => {
    const wrong = this.wrongAttempt();
    const selected = this.selectedImage();

    return this.config().pairs.map((pair: WordPair, pairIndex: number) => {
      const state = this.slotState(pairIndex, selected, wrong?.image ?? null);
      const badge = this.pairBadge(pairIndex);

      return {
        pairIndex,
        imageUrl: this.content.assetUrl(this.context(), pair.image),
        placeholderLabel: pair.image,
        state,
        badge,
        stateLabel: stateLabelFor(state, badge),
        locked: state === 'matched',
      };
    });
  });

  protected readonly wordCards = computed<readonly WordCardView[]>(() => {
    const pairs = this.config().pairs;
    const wrong = this.wrongAttempt();
    const selected = this.selectedWord();

    return this.wordOrder().map((pairIndex: number) => {
      const state = this.slotState(pairIndex, selected, wrong?.word ?? null);
      const badge = this.pairBadge(pairIndex);

      return {
        pairIndex,
        word: pairs[pairIndex].word,
        audioUrl: pairs[pairIndex].audio_path === undefined ? null : this.content.assetUrl(this.context(), pairs[pairIndex].audio_path),
        state,
        badge,
        stateLabel: stateLabelFor(state, badge),
        locked: state === 'matched',
      };
    });
  });

  protected readonly notice = computed<string | null>(() => {
    if (!this.solved()) {
      return this.isMissed() ? MISS_NOTICE : null;
    }

    return this.mistakeCount() === 0 ? 'Alles richtig!' : 'Geschafft!';
  });

  /** Vor dieser Aufgabe abgeschlossene Aufgaben — daraus werden die Fortschrittspunkte. */

  constructor() {
    learningControls(()=>{if(this.pointer===null&&this.selectedImage()===null&&this.selectedWord()===null)return false;if(this.pointer)this.suppressClick=true;this.endWord();this.selectedImage.set(null);this.selectedWord.set(null);return true;});
    this.destroyRef.onDestroy(()=>{this.stopSound?.();this.endWord();});
    this.run.trackInteraction({ matchedPairs: this.matchedPairs, selectedImage: this.selectedImage, selectedWord: this.selectedWord, mistakeCount: this.mistakeCount });
    this.destroyRef.onDestroy(() => clearTimeout(this.wrongTimeout));
  }

  protected pickImage(event:MouseEvent,pairIndex: number): void {
    if (this.isLocked(pairIndex) || this.pointer!==null || (event.detail>0&&'isPrimary' in event&&!(event as PointerEvent).isPrimary)) {
      return;
    }

    this.clearWrongAttempt();

    const chosenWord = this.selectedWord();

    if (chosenWord === null) {
      this.selectedImage.update(old=>old===pairIndex?null:pairIndex);

      return;
    }

    this.resolveAttempt(pairIndex, chosenWord);
  }

  protected hearWord(pairIndex:number):void {
    const pair = this.config().pairs[pairIndex];
    this.stopSound?.();
    if(pair.sound_asset_id) this.stopSound=this.sound.playFile(this.content.assetUrl(this.context(),pair.sound_asset_id),true);
    if(pair.audio_path) this.narration.speak(pair.word,this.content.assetUrl(this.context(),pair.audio_path));
  }
  protected wordDown(event: PointerEvent, index: number): void {
    if(this.tapOnly()){if(startPointer(event))this.suppressClick=false;return;}
    if (!startPointer(event) || this.pointer || this.isLocked(index)) return;
    this.suppressClick = false;
    const source=event.currentTarget as HTMLElement;
    this.pointer = { id: event.pointerId, index, x: event.clientX, y: event.clientY, source, threshold:touchSlop(event.pointerType) };
    if(!capturePointer(source,event.pointerId)){this.suppressClick=true;this.endWord();}
  }
  private updateDrag(point:DragPoint):void {
    const p=this.pointer;
    if(!p)return;
    this.preview.move(point);
    const hover=pointedElement(this.host.ownerDocument,point.x,point.y,'[data-word-target]',this.host);
    this.drag.set({index:p.index,hover:hover?Number(hover.dataset['wordTarget']):null});
  }
  protected wordMove(event: PointerEvent): void {
    const p = this.pointer;
    if (!p || p.id !== event.pointerId) return;
    const point={x:event.clientX,y:event.clientY};
    if (!this.drag()) {
      if(Math.hypot(point.x-p.x,point.y-p.y)<p.threshold)return;
      this.preview.begin(p.source,{x:p.x,y:p.y});
      this.dragScroll.begin(p.source,point=>this.updateDrag(point));
    }
    this.dragScroll.move(point);
    this.updateDrag(point);
  }
  protected wordUp(event: PointerEvent): void {
    if (this.pointer?.id !== event.pointerId) return;
    this.wordMove(event);
    const drag = this.drag();
    this.endWord();
    if (!drag) return;
    this.suppressClick = true;
    if (drag.hover !== null && !this.isLocked(drag.hover)) {
      this.clearWrongAttempt();
      this.resolveAttempt(drag.hover, drag.index);
    }
  }
  protected wordCancel(event:PointerEvent):void {
    if(this.pointer?.id!==event.pointerId)return;
    this.suppressClick=true;
    this.endWord();
  }
  private endWord():void{
    const p=this.pointer;this.pointer=null;this.drag.set(null);this.preview.stop();this.dragScroll.stop();
    if(p)releasePointer(p.source,p.id);
  }
  protected pickWord(event: MouseEvent, pairIndex: number): void {
    if (event.detail > 0 && (this.suppressClick || this.pointer!==null || ('isPrimary' in event&&!(event as PointerEvent).isPrimary))) { this.suppressClick = false; return; }

    if (this.isLocked(pairIndex)) {
      return;
    }

    this.clearWrongAttempt();

    const chosenImage = this.selectedImage();

    if (chosenImage === null) {
      this.selectedWord.update(old=>old===pairIndex?null:pairIndex);

      return;
    }

    this.resolveAttempt(chosenImage, pairIndex);
  }

  protected finish(): void {
    if (!this.solved()) {
      return;
    }

    this.narration.stop();
    this.finishStep({
      kind: 'scored',
      answer: this.matchedPairs(),
      correctFirstTry: this.mistakeCount() === 0,
      retries: this.mistakeCount(),
    });
  }

  /** Beide Tipps liegen vor: Passen sie zusammen, bleibt das Paar liegen, sonst geht es auf. */
  private resolveAttempt(imagePairIndex: number, wordPairIndex: number): void {
    this.selectedImage.set(null);
    this.selectedWord.set(null);

    if (imagePairIndex === wordPairIndex) {
      this.matchedPairs.update((matched: readonly number[]) => [...matched, imagePairIndex]);
      this.isMissed.set(false);
      this.sound.play('collect');this.haptic(24);

      return;
    }

    this.sound.play('gate_wrong');this.haptic(12);
    this.mistakeCount.update((count: number) => count + 1);
    this.isMissed.set(true);
    this.wrongAttempt.set({ image: imagePairIndex, word: wordPairIndex });

    clearTimeout(this.wrongTimeout);
    this.wrongTimeout = setTimeout(() => this.wrongAttempt.set(null), WRONG_FEEDBACK_MS);
  }

  private clearWrongAttempt(): void {
    clearTimeout(this.wrongTimeout);
    this.wrongAttempt.set(null);
  }

  private isLocked(pairIndex: number): boolean {
    return this.solved() || this.matchedPairs().includes(pairIndex);
  }

  private slotState(
    pairIndex: number,
    selectedPairIndex: number | null,
    wrongPairIndex: number | null,
  ): SlotState {
    if (this.matchedPairs().includes(pairIndex)) {
      return 'matched';
    }

    if (pairIndex === wrongPairIndex) {
      return 'wrong';
    }

    if (pairIndex === selectedPairIndex) {
      return 'selected';
    }

    return 'open';
  }

  /** Gelegte Paare tragen beidseitig dieselbe Nummer — der Zustand hängt nie allein an der Farbe. */
  private pairBadge(pairIndex: number): string | null {
    const position = this.matchedPairs().indexOf(pairIndex);

    if (position === -1) {
      return null;
    }

    return String(position + 1);
  }
}

/** Fassung des Zustands für Screenreader — offene Karten sagen nichts dazu. */
function stateLabelFor(state: SlotState, badge: string | null): string | null {
  if (state === 'matched') {
    return `Zugeordnet als Paar ${badge}`;
  }

  if (state === 'selected') {
    return 'Ausgewählt';
  }

  if (state === 'wrong') {
    return 'Passt nicht zusammen';
  }

  return null;
}
