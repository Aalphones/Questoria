import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import type { GesturePoint } from '../../../models/gesture.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { EpisodeRun } from '../../episode/episode-run';
import { TaskCard } from '../../../ui/task-card/task-card';
import { questionAudioUrlOf } from '../question-audio';
import { findTraceStroke, TraceConfig } from './trace-path.rules';
import { svgPoints } from '../creative/creative.rules';

@Component({
  selector: 'qst-trace-path',
  imports: [TaskCard],
  templateUrl: './trace-path.html',
  styleUrl: './trace-path.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'episode-stage-fill' },
})
export class TracePath {
  readonly config = input.required<TraceConfig>();
  readonly context = input.required<EventContext>();
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly run = inject(EpisodeRun);
  private readonly finish = this.run.bindFinish(() => this.context().output);
  private readonly destroy = inject(DestroyRef);
  protected readonly audio = computed(() => questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path));
  protected readonly question = computed(() => this.narration.textFor(this.config().question, undefined));
  protected readonly matched = signal<readonly number[]>([]);
  protected readonly retries = signal(0);
  protected readonly free = computed(() => this.config().mode === 'free');
  protected readonly solved = computed(() => this.free() || this.matched().length === this.config().strokes.length);
  protected readonly active = computed(() => this.config().strokes.findIndex((_, i) => !this.matched().includes(i)));
  protected readonly trail = signal<readonly GesturePoint[]>([]);
  protected readonly freePaths = signal<readonly (readonly GesturePoint[])[]>([]);
  protected readonly hints = signal(false);
  protected readonly demo = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected readonly assistIndex = signal(0);
  protected readonly time = signal<number | null>(null);
  private pointer: number | null = null;
  private clock: ReturnType<typeof setInterval> | null = null;
  private demoTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.run.trackInteraction({ matched: this.matched, retries: this.retries });
    this.destroy.onDestroy(() => {
      if (this.clock !== null) clearInterval(this.clock);
      if (this.demoTimer !== null) clearTimeout(this.demoTimer);
    });
  }
  protected svg(p: readonly GesturePoint[]): string { return svgPoints(p); }
  protected illustration(): string | null {
    return this.config().illustration ? this.content.assetUrl(this.context(), this.config().illustration!) : null;
  }
  protected begin(e: PointerEvent): void {
    if ((this.solved() && !this.free()) || e.button !== 0 || this.pointer !== null) return;
    e.preventDefault();
    const surface = e.currentTarget as SVGSVGElement;
    const p = this.point(e, surface);
    const previous = this.trail();
    if (!previous.length || Math.hypot(previous.at(-1)![0] - p[0], previous.at(-1)![1] - p[1]) > (this.config().tolerance ?? .09)) {
      if (previous.length > 1 && !this.free()) this.retries.update(n => n + 1);
      this.trail.set([p]);
    }
    else this.trail.update(points => [...points, p]);
    this.pointer = e.pointerId;
    surface.setPointerCapture(e.pointerId);
    this.notice.set(null);
    this.startClock();
  }
  protected move(e: PointerEvent): void {
    if (this.pointer !== e.pointerId) return;
    const next = [...this.trail(), this.point(e, e.currentTarget as SVGSVGElement)];
    this.trail.set(next.length > 1024 ? next.filter((_, n) => n % 2 === 0 || n === next.length - 1) : next);
  }
  protected end(e: PointerEvent): void {
    if (this.pointer !== e.pointerId) return;
    this.move(e);
    this.pointer = null;
    if (this.free()) {
      if (this.trail().length > 1) this.freePaths.update(paths => [...paths, this.trail()].slice(-40));
      this.trail.set([]);
      return;
    }
    const index = findTraceStroke(this.config(), this.trail(), this.matched());
    if (index >= 0) this.accept(index);
    else {
      const targets = this.config().strokes.filter((_, n) => !this.matched().includes(n));
      const last = this.trail().at(-1);
      if (last && targets.some(path => Math.hypot(last[0] - path.at(-1)![0], last[1] - path.at(-1)![1]) <= (this.config().tolerance ?? .09))) {
        this.retries.update(n => n + 1);
        this.trail.set([]);
        this.notice.set('Fast! Zeichne die Spur noch einmal.');
      } else this.notice.set('Fahre vom Ende der Spur weiter oder beginne neu.');
    }
  }
  protected cancel(e: PointerEvent): void {
    if (this.pointer !== e.pointerId) return;
    this.pointer = null; // A lost touch keeps the already drawn part.
  }
  protected reset(): void {
    if (this.trail().length > 1 && !this.free()) this.retries.update(n => n + 1);
    this.trail.set([]);
    this.pointer = null;
    this.assistIndex.set(0);
    this.notice.set(null);
  }
  protected undo(): void {
    if (this.free()) { this.freePaths.update(paths => paths.slice(0, -1)); return; }
    if (this.solved()) return;
    if (this.matched().length) {
      this.matched.update(m => m.slice(0, -1));
      this.retries.update(n => n + 1);
    }
    this.reset();
  }
  protected hint(): void {
    if (this.solved()) return;
    this.retries.update(n => n + 1);
    this.hints.set(true);
    this.demo.set(true);
    if (this.demoTimer !== null) clearTimeout(this.demoTimer);
    this.demoTimer = setTimeout(() => this.demo.set(false), 1800);
  }
  protected tapCheckpoint(index: number, p: number): void {
    if (this.solved() || this.free() || (this.config().stroke_order !== false && index !== this.active()) ||
        this.matched().includes(index)) return;
    const path = this.config().strokes[index];
    if (p === 0) {
      this.trail.set([path[0]]);
      this.assistIndex.set(index * 100 + 1);
      return;
    }
    if (this.assistIndex() !== index * 100 + p) {
      if (this.config().mode === 'connect') this.retries.update(n => n + 1);
      this.notice.set('Verbinde die Punkte der Reihe nach.');
      return;
    }
    this.trail.update(points => [...points, path[p]]);
    this.assistIndex.set(index * 100 + p + 1);
    if (p === path.length - 1) {
      if (this.config().mode !== 'connect') this.retries.update(n => n + 1);
      this.accept(index);
    }
  }
  protected done(): void {
    if (!this.solved()) return;
    this.finish(this.free() ? { kind: 'story' } : { kind: 'scored',
      correctFirstTry: this.retries() === 0, retries: Math.min(this.retries(), 999), answer: this.matched() });
  }
  private accept(index: number): void {
    this.matched.update(m => [...m, index]);
    this.trail.set([]);
    this.assistIndex.set(0);
    this.notice.set(this.solved() ? 'Geschafft!' : 'Weiter mit dem nächsten Strich.');
    if (this.solved() && this.clock !== null) { clearInterval(this.clock); this.clock = null; }
  }
  private startClock(): void {
    const limit = this.config().time_limit_ms;
    if (!limit || this.clock !== null || this.time() !== null) return;
    this.time.set(Math.ceil(limit / 1000));
    this.clock = setInterval(() => {
      const remaining = Math.max(0, (this.time() ?? 1) - 1);
      this.time.set(remaining);
      if (!remaining) {
        this.notice.set('Du kannst in Ruhe weiterzeichnen.');
        if (this.clock !== null) clearInterval(this.clock);
        this.clock = null;
      }
    }, 1000);
  }
  private point(e: PointerEvent, element: SVGSVGElement): GesturePoint {
    const rect = element.getBoundingClientRect();
    const clamp = (x: number): number => Math.max(0, Math.min(1, x));
    return [clamp((e.clientX - rect.left) / rect.width), clamp((e.clientY - rect.top) / rect.height)];
  }
}
