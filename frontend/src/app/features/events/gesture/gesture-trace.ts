import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { GesturePoint, GestureSpell } from '../../../models/gesture.types';
import { matchesGesture } from './path-match';

const MAX_POINTS = 1024;

@Component({
  selector: 'qst-gesture-trace',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './gesture-trace.html',
  styleUrl: './gesture-trace.scss',
})
export class GestureTrace {
  readonly spell = input.required<GestureSpell>();
  readonly cancellable = input(false);
  readonly casted = output<void>();
  readonly cancelled = output<void>();

  protected readonly points = signal<readonly GesturePoint[]>([]);
  protected readonly isDone = signal(false);
  protected readonly failed = signal(false);
  protected readonly showHint = signal(false);
  protected readonly demonstration = signal(false);
  protected readonly guideVisible = computed(() => this.spell().guide !== 'memory' || this.showHint() || this.demonstration());
  protected readonly trail = computed(() => this.svgPoints(this.points()));
  protected readonly guide = computed(() => this.svgPoints(this.spell().path));
  private activePointer: number | null = null;

  protected start(event: PointerEvent): void {
    if (this.activePointer !== null || this.isDone() || event.button !== 0) return;
    event.preventDefault();
    const surface = event.currentTarget as SVGSVGElement;
    surface.setPointerCapture(event.pointerId);
    this.activePointer = event.pointerId;
    this.failed.set(false);
    this.demonstration.set(false);
    this.points.set([this.point(event, surface)]);
  }

  protected move(event: PointerEvent): void {
    if (event.pointerId !== this.activePointer) return;
    const surface = event.currentTarget as SVGSVGElement;
    const samples = event.getCoalescedEvents?.() ?? [];
    this.points.update(points => [...points, ...(samples.length ? samples : [event]).map(sample => this.point(sample, surface))]
      .filter((_, index, all) => all.length <= MAX_POINTS || index % 2 === 0));
  }

  protected end(event: PointerEvent): void {
    if (this.activePointer !== event.pointerId) return;
    this.move(event);
    this.activePointer = null;
    if (matchesGesture(this.points(), this.spell())) this.cast();
    else this.failed.set(true);
  }

  protected resetPointer(event: PointerEvent): void {
    if (event.pointerId !== this.activePointer) return;
    this.activePointer = null;
    this.points.set([]);
  }

  protected cast(): void {
    if (this.isDone()) return;
    this.activePointer = null;
    this.isDone.set(true);
    this.casted.emit();
  }

  private point(event: PointerEvent, element: SVGSVGElement): GesturePoint {
    const rect = element.getBoundingClientRect();
    const clamp = (value: number): number => Math.min(1, Math.max(0, value));
    return [clamp((event.clientX - rect.left) / rect.width), clamp((event.clientY - rect.top) / rect.height)];
  }

  private svgPoints(points: readonly GesturePoint[]): string {
    return points.map(([x, y]) => `${100 * x},${100 * y}`).join(' ');
  }
}
