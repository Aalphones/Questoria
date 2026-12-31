import { learningControls } from '../learning-controls';
import { learningHaptic } from '../learning-haptic';
import { GameSound } from '../../../services/game-sound.service';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';

import type { MemoryConfig } from '../../../models/content.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { seededRandom, shuffle } from '../../../services/variation';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { TaskCard } from '../../../ui/task-card/task-card';
import { EpisodeRun } from '../../episode/episode-run';
import { questionAudioUrlOf } from '../question-audio';
import { isMistake, memoryCards, memoryColumns } from './memory.types';
import type { MemoryCard } from './memory.types';

const CLOSE_DELAY_MS = 1200;

@Component({
  selector: 'qst-memory',
  imports: [TaskCard, ImageSlot],
  templateUrl: './memory.html',
  styleUrl: './memory.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Memory {
  private readonly haptic=learningHaptic();
  private readonly sound = inject(GameSound);
  private stopSound?: () => void;
  private readonly content = inject(ContentService);
  protected readonly narration = inject(NarrationService);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);
  private readonly destroyRef = inject(DestroyRef);

  readonly config = input.required<MemoryConfig>();
  readonly context = input.required<EventContext>();

  private readonly matched = signal<readonly number[]>([]);
  private readonly seen = signal<readonly number[]>([]);
  private readonly mistakes = signal(0);
  private readonly open = signal<readonly MemoryCard[]>([]);
  private closeTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly cards = linkedSignal(() =>
    shuffle(memoryCards(this.config().pairs), seededRandom(this.run.eventSeed() ?? 0)),
  );
  protected readonly pairCount = computed(() => this.matched().length);
  protected readonly comparing = computed(() => this.open().length === 2);
  protected readonly solved = computed(() => this.matched().length === this.config().pairs.length);
  protected readonly questionText = computed(() => {
    const { question, question_simple } = this.config();
    return this.narration.textFor(question, question_simple);
  });
  protected readonly questionAudioUrl = computed(() =>
    questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path),
  );
  protected readonly notice = computed(() => {
    if (this.solved()) return 'Alle Paare gefunden!';
    if (this.open().length === 2) return 'Kein Paar.';
    return null;
  });

  private readonly board = viewChild.required<ElementRef<HTMLElement>>('board');
  private readonly buttons = viewChildren<ElementRef<HTMLButtonElement>>('cardButton');
  protected readonly columns = signal(4);
  protected readonly rows = computed(() => Math.ceil(this.cards().length / this.columns()));
  protected readonly activePosition = signal(0);

  constructor() {
    learningControls();
    this.destroyRef.onDestroy(()=>this.stopSound?.());
    this.run.trackInteraction({ matched: this.matched, seen: this.seen, mistakes: this.mistakes });
    afterNextRender(() => {
      const board = this.board().nativeElement;
      const observer = new ResizeObserver(() => {
        const style = getComputedStyle(board);
        const minWidth = Number.parseFloat(style.getPropertyValue('--memory-card-min'));
        this.columns.set(memoryColumns(
          this.cards().length, board.clientWidth, board.clientHeight,
          Number.parseFloat(style.columnGap), minWidth,
        ));
      });
      observer.observe(board);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
    this.destroyRef.onDestroy(() => clearTimeout(this.closeTimer));
  }

  protected isMatched(card: MemoryCard): boolean {
    return this.matched().includes(card.pairNumber);
  }

  protected isOpen(card: MemoryCard): boolean {
    return this.isMatched(card) || this.open().some((openCard: MemoryCard) => openCard.id === card.id);
  }

  protected pictureOnly(card: MemoryCard): boolean {
    const pair = this.config().pairs[card.pairNumber-1];
    return !!card.image && !!pair?.first_image && pair.first_image === (pair.second_image ?? pair.first_image) &&
      (pair.second ?? pair.first) === pair.first;
  }
  protected cardLabel(card: MemoryCard, position: number): string {
    if (!this.isOpen(card)) return `Karte ${position + 1}, verdeckt`;
    const face = card.text || 'Bild';
    return this.isMatched(card) ? `${face}, gefunden als Paar ${card.pairNumber}` : face;
  }

  protected imageUrl(image: string): string {
    return this.content.assetUrl(this.context(), image);
  }

  protected turn(card: MemoryCard): void {
    if (this.comparing() && !this.isOpen(card)) return;
    if (this.isOpen(card)) {if(card.sound_asset_id){this.stopSound?.();this.stopSound=this.sound.playFile(this.imageUrl(card.sound_asset_id),true);}return;}
    const open = this.open();
    const first = open.length === 1 ? open[0] : undefined;
    clearTimeout(this.closeTimer);

    const seen = this.seen();
    if (!seen.includes(card.id)) this.seen.set([...seen, card.id]);
    if(card.sound_asset_id){this.stopSound?.();this.stopSound=this.sound.playFile(this.imageUrl(card.sound_asset_id),true);}
    if (this.config().speak_cards && card.text) {
      this.narration.markAssisted();
      this.narration.speak(card.text);
    }

    if (first === undefined) {
      this.open.set([card]);this.haptic(10);
    } else if (first.partnerId === card.id) {
      this.open.set([]);
      this.matched.update((matched: readonly number[]) => [...matched, card.pairNumber]);
      this.sound.play('collect');this.haptic(26);
    } else {
      this.sound.play('gate_wrong');this.haptic(12);
      if (isMistake(first, card, seen)) this.mistakes.update((count: number) => count + 1);
      this.open.set([first, card]);
      this.closeTimer = setTimeout(() => this.open.set([]), CLOSE_DELAY_MS);
    }
  }

  protected moveFocus(event: KeyboardEvent, position: number): void {
    const columns = this.columns();
    const delta=event.key==='ArrowLeft'?-1:event.key==='ArrowRight'?1:event.key==='ArrowUp'?-columns:event.key==='ArrowDown'?columns:0;
    if(!delta)return;
    const cards=this.cards();
    let next=position+delta;
    while(next>=0&&next<cards.length){
      if(Math.abs(delta)===1&&Math.floor(next/columns)!==Math.floor(position/columns))return;
      if(!this.isMatched(cards[next])&&(!this.comparing()||this.isOpen(cards[next]))){
        this.buttons()[next]?.nativeElement.focus();
        event.preventDefault();return;
      }
      next+=delta;
    }

  }

  protected finish(): void {
    if (!this.solved()) return;
    this.stopSound?.();
    this.narration.stop();
    this.finishStep({
      kind: 'scored',
      answer: this.matched(),
      correctFirstTry: this.mistakes() <= Math.floor(this.config().pairs.length / 2),
      retries: this.mistakes(),
    });
  }
}
