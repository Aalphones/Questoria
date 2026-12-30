import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef,
  inject, input, signal, viewChild } from '@angular/core';
import type { DataValue } from '../../../models/dynamic-data.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { GameSound } from '../../../services/game-sound.service';
import { NarrationService } from '../../../services/narration.service';
import { EpisodeRun } from '../../episode/episode-run';
import type { Action, InteractionConfig, InteractionState, SceneLayer } from './interaction-scene.types';
import { addProgress, available, inZone, percent, requirement, restoreState, solved, strokeCells } from './interaction-rules';

@Component({
  selector: 'qst-interaction-scene',
  templateUrl: './interaction-scene.html',
  styleUrl: './interaction-scene.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'episode-stage-fill' },
})
export class InteractionScene {
  readonly config = input.required<InteractionConfig>();
  readonly context = input.required<EventContext>();
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly sound = inject(GameSound);
  private readonly run = inject(EpisodeRun);
  private readonly destroy = inject(DestroyRef);
  private readonly finish = this.run.bindFinish(() => this.context().output);
  private readonly saved = signal<DataValue>(null);
  protected readonly state = computed(() => restoreState(this.config(), this.saved()));
  protected readonly scene = computed(() => this.config().scenes.find(s => s.id === this.state().scene)!);
  protected readonly tools = computed(() => this.config().tools);
  protected readonly selected = signal('');
  protected readonly currentTool = computed(() => this.tools().find(t => t.id === this.selected()) ?? this.tools()[0]);
  protected readonly choices = computed(() => this.config().actions.filter(a => available(this.config(), this.state(), a)));
  protected readonly chosenAction = signal('');
  protected readonly action = computed(() => this.choices().find(a => a.id === this.chosenAction()) ?? this.choices()[0]);
  protected readonly complete = computed(() => solved(this.config(), this.state()));
  protected readonly hint = signal(false);
  protected readonly notice = signal('');
  protected readonly cursor = signal<{ x: number; y: number } | null>(null);
  protected readonly touching = signal<Action | null>(null);
  protected readonly reaction = signal<{ action: Action; time: number } | null>(null);
  protected readonly time = signal(0);
  protected readonly cells = Array.from({ length: 36 }, (_, i) => i);
  protected readonly visibleLayers = computed(() => this.scene().layers.filter(layer =>
    !layer.when || requirement(this.config(), this.state(), layer.when)));
  protected readonly sceneActions = computed(() => this.config().actions.filter(action => action.scene === this.scene().id));
  protected readonly requiredCount = computed(() => this.config().actions.filter(action => !action.optional).length);
  protected readonly completedCount = computed(() => this.config().actions.filter(action =>
    !action.optional && this.state().completed.includes(action.id)).length);
  protected readonly canUndo = signal(false);
  private readonly history: InteractionState[] = [];
  private activePointer: number | null = null;
  private holdTimer: ReturnType<typeof setInterval> | undefined;
  private stopSound: (() => void) | null = null;
  private lastPrompt = '';
  private readonly feedbackActive = signal(false);
  private finished = false;
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private reduceMotion = false;

  constructor() {
    this.run.trackInteraction({ interactionScene: this.saved });
    effect(() => {
      const action = this.action();
      if (this.feedbackActive()) {
        if (this.narration.spokenLine()) return;
        this.feedbackActive.set(false);
      }
      if (!action || action.id === this.lastPrompt || this.finished) return;
      this.lastPrompt = action.id;
      if (this.narration.mode() === 'listen') this.narration.speak(action.prompt, this.audio(action.audio_path));
    });
    afterNextRender(() => {
      this.reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const timer = setInterval(() => {
        if (!this.reduceMotion && (this.visibleLayers().some(layer => layer.idle) || this.touching() || this.reaction())) {
          this.time.set(Date.now());
        }
      }, 50);
      this.time.set(Date.now());
      this.destroy.onDestroy(() => clearInterval(timer));
    });
    this.destroy.onDestroy(() => {
      clearInterval(this.holdTimer);
      this.stopSound?.();
      this.narration.stop();
    });
  }

  protected url(asset: string): string { return this.content.assetUrl(this.context(), asset); }
  private audio(asset: string | undefined): string | undefined { return asset ? this.url(asset) : undefined; }
  protected replay(): void {
    const action = this.action();
    if (action) this.narration.speak(action.prompt, this.audio(action.audio_path));
  }
  protected choose(action: Action): void {
    this.stopTouch();
    this.chosenAction.set(action.id);
    this.notice.set('');
    this.hint.set(false);
  }
  protected select(tool: string): void {
    this.stopTouch();
    this.selected.set(tool);
    const matching = this.choices().find(action => action.tool === tool);
    if (matching) this.chosenAction.set(matching.id);
  }
  protected visit(id: string): void {
    if (!this.config().scene_choice || !this.config().scenes.some(scene => scene.id === id)) return;
    this.stopTouch();
    this.pushHistory();
    this.save({ ...this.state(), scene: id });
  }
  protected progress(action: Action): number { return percent(action, this.state()); }
  protected hasCell(action: Action, cell: number): boolean {
    return this.state().progress[action.id]?.includes(cell) ?? false;
  }
  protected layerSprite(layer: SceneLayer): string {
    const touching = this.touching();
    const reaction = this.reaction();
    const active = touching?.reaction?.layer === layer.id ? touching.reaction : undefined;
    const finished = reaction?.action.reaction?.layer === layer.id ? reaction.action.reaction : undefined;
    const clip = active ?? finished ?? layer.idle;
    if (!clip?.frames.length) return layer.sprite;
    const elapsed = active ? this.time() : finished && reaction ? this.time() - reaction.time : this.time();
    const index = Math.max(0, Math.floor(elapsed / (clip.frame_ms ?? 140)));
    if (finished && !active && index >= clip.frames.length && !clip.loop) return layer.sprite;
    return clip.frames[this.reduceMotion ? 0 : clip.loop || active || layer.idle === clip ?
      index % clip.frames.length : Math.min(index, clip.frames.length - 1)].sprite;
  }
  protected toolStart(event: PointerEvent, id: string): void {
    this.select(id);
    if (event.button !== 0 || !this.action() || this.action()?.gesture !== 'drop') return;
    this.activePointer = event.pointerId;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }
  protected pointerStart(event: PointerEvent): void {
    if (event.button !== 0 || this.activePointer !== null) return;
    const point = this.point(event);
    const action = this.findAction(point.x, point.y);
    if (!action) { this.notice.set('Probiere das passende Werkzeug an der richtigen Stelle.'); return; }
    this.pushHistory();
    this.activePointer = event.pointerId;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.cursor.set(point);
    this.touching.set(action);
    if (action.gesture === 'stroke') this.apply(action, strokeCells(action.zone, point.x, point.y));
    if (action.gesture === 'hold') {
      this.holdTimer = setInterval(() => {
        if (this.activePointer !== null && this.touching()?.id === action.id) this.apply(action);
      }, 180);
    }
    this.notice.set('');
  }
  protected pointerMove(event: PointerEvent): void {
    if (event.pointerId !== this.activePointer) return;
    const point = this.point(event);
    const previous = this.cursor();
    this.cursor.set(point);
    const action = this.touching();
    if (action?.gesture === 'stroke' && inZone(action.zone, point.x, point.y, .015)) {
      const cells = new Set<number>();
      const steps = previous ? Math.min(20, Math.ceil(Math.hypot(previous.x - point.x, previous.y - point.y) / .025)) : 0;
      for (let i = 0; i <= steps; i++) {
        const f = steps ? i / steps : 1;
        const x = previous ? previous.x + (point.x - previous.x) * f : point.x;
        const y = previous ? previous.y + (point.y - previous.y) * f : point.y;
        for (const cell of strokeCells(action.zone, x, y)) cells.add(cell);
      }
      this.apply(action, [...cells]);
    }
    if (action?.gesture === 'hold' && !inZone(action.zone, point.x, point.y, .04)) this.stopTouch();
  }
  protected pointerEnd(event: PointerEvent): void {
    if (event.pointerId !== this.activePointer) return;
    const point = this.point(event);
    const action = this.touching() ?? this.findAction(point.x, point.y);
    if (action && (action.gesture === 'tap' || action.gesture === 'drop') && inZone(action.zone, point.x, point.y, .035)) {
      if (!this.touching()) this.pushHistory();
      this.apply(action);
    }
    this.stopTouch();
  }
  protected pointerCancel(event: PointerEvent): void {
    if (event.pointerId === this.activePointer) this.stopTouch();
  }
  /** Eine gleichwertige Alternative für Tastatur, Schalter und Klick ohne Ziehen. */
  protected alternative(action: Action): void {
    if (action.tool !== this.currentTool().id) {
      this.notice.set('Wähle zuerst das passende Werkzeug.');
      return;
    }
    this.pushHistory();
    this.apply(action, action.gesture === 'stroke' ? this.cells.filter(cell => !this.hasCell(action, cell)).slice(0, 6) : []);
  }
  protected undo(): void {
    this.stopTouch();
    const previous = this.history.pop();
    if (previous) this.save(previous);
    this.canUndo.set(this.history.length > 0);
    this.reaction.set(null);
    this.notice.set('Ein Schritt zurück.');
  }
  protected end(skip = false): void {
    if (this.finished || (!skip && !this.complete() && this.config().mode !== 'free') ||
        (skip && !this.config().allow_skip)) return;
    this.finished = true;
    this.stopTouch();
    this.narration.stop();
    this.finish({ kind: 'story' });
  }
  private point(event: PointerEvent): { x: number; y: number } {
    const r = this.stage().nativeElement.getBoundingClientRect();
    return { x: (event.clientX - r.left) / r.width, y: (event.clientY - r.top) / r.height };
  }
  private findAction(x: number, y: number): Action | undefined {
    return [this.action(), ...this.choices()].find(action => action && action.tool === this.currentTool().id &&
      inZone(action.zone, x, y, .035));
  }
  private pushHistory(): void {
    this.history.push(this.state());
    if (this.history.length > 20) this.history.shift();
    this.canUndo.set(true);
  }
  private apply(action: Action, cells: readonly number[] = []): void {
    const prev = this.state();
    const next = addProgress(this.config(), prev, action, cells);
    if (next === prev) return;
    this.save(next);
    const finished = next.completed.length > prev.completed.length ||
      (action.repeatable && !next.progress[action.id]?.length);
    if (!finished) return;
    this.reaction.set({ action, time: Date.now() });
    this.notice.set(action.success ?? 'Gut gemacht!');
    this.stopSound?.();
    if (action.success && this.narration.mode() === 'listen' && this.narration.soundOn()) {
      this.feedbackActive.set(true);
      this.narration.speak(action.success, this.audio(action.feedback_asset_id));
    }
    this.stopSound = action.sound_asset_id ? this.sound.playFile(this.url(action.sound_asset_id)) : null;
    if (!action.sound_asset_id) this.sound.play('gate_right');
    // Do not immediately complete a second repeatable action with the same held pointer.
    this.stopTouch();
  }
  private stopTouch(): void {
    clearInterval(this.holdTimer);
    this.activePointer = null;
    this.touching.set(null);
    this.cursor.set(null);
  }
  private save(state: InteractionState): void {
    this.saved.set(state as unknown as DataValue);
  }
}
