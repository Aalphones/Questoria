import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { GameSound } from '../../services/game-sound.service';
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
  imports: [ReadAloudButton],
  templateUrl: './reward-stage.html',
  styleUrl: './reward-stage.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RewardStage {
  private readonly sound = inject(GameSound);
  private readonly destroy = inject(DestroyRef);
  private tearStart: { id: number; x: number; y: number } | null = null;
  readonly presentation = input.required<RewardPresentation>();
  readonly tiles = input.required<readonly RewardTile[]>();
  readonly ready = input(true);
  readonly loading = input(false);
  readonly preview = input(false);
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

  protected open(): void {
    if (this.opening() || this.loading()) return;
    this.opening.set(true);
    this.sound.play('collect');
    this.opened.emit();
    const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(() => this.animationDone.set(true), reduced ? 0 : 650);
    this.destroy.onDestroy(() => clearTimeout(timer));
  }

  protected startTear(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0 || this.opening()) return;
    this.tearStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  }

  protected endTear(event: PointerEvent): void {
    const start = this.tearStart;
    this.tearStart = null;
    if (start?.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) >= 24) this.open();
  }

  protected cancelTear(): void {
    this.tearStart = null;
  }

  protected flip(): void {
    if (!this.ready() || !this.current() || this.revealed()) return;
    this.revealed.set(true);
    this.sound.play('collect');
  }

  protected next(): void {
    if (!this.revealed()) return;
    if (this.index() + 1 >= this.cards().length) {
      this.all.set(true);
    } else {
      this.revealed.set(false);
      this.index.update((index) => index + 1);
    }
  }

  protected showAll(): void {
    if (this.ready()) this.all.set(true);
  }
}
