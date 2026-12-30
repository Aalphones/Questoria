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
  readonly casted = output<readonly (readonly GesturePoint[])[]>();
  readonly cancelled = output<void>();
  readonly attempted = output<boolean>();

  protected readonly progress = signal(0);
  protected readonly paths = computed(() => [this.spell().path, ...(this.spell().additional_paths ?? [])]);
  protected readonly points = signal<readonly GesturePoint[]>([]);
  protected readonly completed = signal<readonly (readonly GesturePoint[])[]>([]);
  protected readonly completedTrails = computed(() => this.completed().map(path => this.svgPoints(path)));
  protected readonly head = computed(() => this.points().at(-1));
  protected readonly startPoint = computed(() => this.paths()[this.progress()]?.[0]);
  protected readonly targetEnd = computed(() => this.paths()[this.progress()]?.at(-1));
  protected readonly isDone = signal(false);
  protected readonly failed = signal(false);
  protected readonly showHint = signal(false);
  protected readonly demonstration = signal(false);
  protected readonly guideVisible = computed(() => this.spell().guide !== 'memory' || this.showHint() || this.demonstration());
  protected readonly trail = computed(() => this.svgPoints(this.points()));
  protected readonly guide = computed(() => this.svgPoints(this.paths()[this.progress()]));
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
    if (matchesGesture(this.points(), { ...this.spell(), path: this.paths()[this.progress()] })) {
      this.completed.update(strokes => [...strokes, this.points()]);
      if (this.progress() + 1 === this.paths().length) this.cast();
      else { this.progress.update(n => n + 1); this.points.set([]); }
    } else { this.failed.set(true); this.attempted.emit(false); }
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
    this.attempted.emit(true);
    const strokes = this.completed();
    // Bei Hilfe wird nur der fehlende Pfad ergänzt, eigene gültige Striche bleiben erhalten.
    this.casted.emit([...strokes, ...this.paths().slice(strokes.length)]);
  }

  private point(event: PointerEvent, element: SVGSVGElement): GesturePoint {
    const rect = element.getBoundingClientRect();
    const clamp = (value: number): number => Math.min(1, Math.max(0, value));
    return [clamp((event.clientX - rect.left) / Math.max(1, rect.width)), clamp((event.clientY - rect.top) / Math.max(1, rect.height))];
  }

  private svgPoints(points: readonly GesturePoint[]): string {
    return points.map(([x, y]) => `${100 * x},${100 * y}`).join(' ');
  }
}
