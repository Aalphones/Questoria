import {MotionPresenter} from '../../services/motion/motion-presenter';
import type {MotionCatalog} from '../../services/motion/motion';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { pulseHaptic } from '../../services/haptics';
import { GameSound } from '../../services/game-sound.service';
import { StagePause } from '../../features/episode/stage-pause';
import { ReadAloudButton } from '../read-aloud-button/read-aloud-button';

export type RewardPresentation = 'chest' | 'booster' | 'spotlight';

export interface RewardTile {
  readonly key: string;
  readonly name: string;
  readonly amount: string;
  readonly imageUrl: string | null;
  readonly card?: boolean;
}

/** Pure presentation of an existing grant. Emits intent, never calculates or books rewards. */
@Component({
  selector: 'qst-reward-stage',
  imports: [ReadAloudButton,MotionPresenter],
  templateUrl: './reward-stage.html',
  styleUrl: './reward-stage.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RewardStage {
  private readonly sound = inject(GameSound);
  private readonly pause = inject(StagePause, { optional: true });
  protected readonly paused = computed(() => this.pause?.isOpen() ?? false);
  private openingRemaining = 650;
  private skipChestClick = false;
  private tearStart: { id: number; x: number; y: number } | null = null;
  readonly presentation = input.required<RewardPresentation>();
  readonly tiles = input.required<readonly RewardTile[]>();
  readonly ready = input(true);
  readonly loading = input(false);
  readonly preview = input(false);
  readonly motionId = input<string|undefined>();
  readonly motionCatalog = input<MotionCatalog|undefined>();
  readonly opened = output<void>();
  readonly finished = output<void>();

  protected readonly opening = signal(false);
  protected readonly animationDone = signal(false);
  protected readonly revealed = signal(false);
  protected readonly index = signal(0);
  protected readonly all = signal(false);
  protected readonly isOpen = computed(() => this.opening() || this.presentation() === 'spotlight');
  protected readonly rewardText = computed(() => this.tiles().map((tile) => tile.name + ' ' + tile.amount).join('. '));
  protected readonly cards = computed(() => this.tiles().filter((tile) => tile.card));
  protected readonly current = computed(() => this.cards()[this.index()]);
  protected readonly canReveal = computed(() => this.ready() && (this.animationDone() || this.presentation() === 'spotlight'));
  protected readonly summary = computed(() => this.isOpen() && this.canReveal() &&
    (this.presentation() !== 'booster' || this.all() || this.cards().length === 0));

  constructor() {
    effect(onCleanup => {
      if (!this.opening() || this.animationDone() || this.paused()) return;
      const start = performance.now();
      const timer = setTimeout(() => this.animationDone.set(true), this.openingRemaining);
      onCleanup(() => {
        clearTimeout(timer);
        this.openingRemaining = Math.max(0, this.openingRemaining - (performance.now() - start));
      });
    });
  }

  protected open(): void {
    if (this.opening() || this.loading() || this.paused()) return;
    const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.openingRemaining = reduced ? 0 : 650;
    this.opening.set(true);
    this.sound.play('collect');
    pulseHaptic(18);
    this.opened.emit();
  }

  protected startTear(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0 || this.opening()) return;
    this.tearStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
    this.skipChestClick=false;
    try {(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);} catch { /* native click fallback */ }
  }

  protected endTear(event: PointerEvent): void {
    const start = this.tearStart;
    this.tearStart = null;
    if (start?.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) >= 24) this.open();
  }

  protected endChestTap(event: PointerEvent): void {
    const start=this.tearStart;
    this.tearStart=null;
    if (start?.id!==event.pointerId) return;
    this.skipChestClick=Math.hypot(event.clientX-start.x,event.clientY-start.y)>24;
    if (!this.skipChestClick) this.open();
  }

  protected chestClick(event: MouseEvent): void {
    if (event.detail === 0 || !this.skipChestClick) this.open();
    this.skipChestClick=false;
  }

  protected cancelTear(): void {
    this.tearStart = null;
  }

  protected flip(): void {
    if (!this.ready() || !this.current() || this.revealed() || this.paused()) return;
    this.revealed.set(true);
    this.sound.play('collect');
    pulseHaptic(18);
  }

  protected next(): void {
    if (!this.revealed() || this.paused()) return;
    if (this.index() + 1 >= this.cards().length) {
      this.all.set(true);
    } else {
      this.revealed.set(false);
      this.index.update((index) => index + 1);
    }
  }

  protected showAll(): void {
    if (this.ready() && !this.paused()) this.all.set(true);
  }
}
