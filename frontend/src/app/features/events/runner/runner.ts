import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import type { DataObject } from '../../../models/dynamic-data.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { GameSound } from '../../../services/game-sound.service';
import { EpisodeRun } from '../../episode/episode-run';
import { StagePause } from '../../episode/stage-pause';
import { advance, Command, gateCount, pieceLabel, RunnerConfig, RunnerState, startRunner, TICK_MS } from './runner.rules';

@Component({
  selector: 'qst-runner',
  templateUrl: './runner.html',
  styleUrl: './runner.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'episode-stage-fill', role: 'group', '[attr.aria-label]': 'config().title',
    '(window:keydown)': 'key($event)', '(window:blur)': 'freeze()', '(document:visibilitychange)': 'visibility()' },
})
export class Runner {
  private readonly content = inject(ContentService);
  private readonly sound = inject(GameSound);
  private readonly run = inject(EpisodeRun);
  private readonly stagePause = inject(StagePause);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);
  readonly config = input.required<RunnerConfig>();
  readonly context = input.required<EventContext>();
  private readonly saved = signal<DataObject | null>(null);
  protected readonly active = signal(false);
  protected readonly state = signal<RunnerState | null>(null);
  protected readonly feedback = signal('');
  protected readonly progress = computed(() => Math.floor((this.state()?.distance ?? 0) / this.config().length));
  protected readonly upcoming = computed(() => {
    const state = this.state();
    if (!state) return [];
    const range = this.config().speed * 100 * 5;
    return this.config().rows.slice(state.row, state.row + 5).filter(row => row.at * 100 - state.distance <= range)
      .map(row => {
        const depth = 1 - (row.at * 100 - state.distance) / range;
        return { at: row.at, pieces: row.pieces.map(piece => ({
          piece, x: 50 + (piece.lane - 1) * (12 + 19 * depth),
          y: 12 + depth * 65 - (this.config().profile === 'flight' ? ((piece.altitude ?? 1) - 1) * (8 + 14 * depth) : 0),
          scale: 0.6 + depth * 0.65, label: piece.kind === 'gate' ? pieceLabel(piece) + ' → ' + gateCount(state.troop, piece.operation, piece.amount ?? 0, this.config().max_troop ?? 200) : pieceLabel(piece),
        })) };
      }).reverse();
  });
  protected readonly members = computed(() => Array.from({ length: Math.min(this.state()?.troop ?? 1, 16) }, (_, index) => index));
  private commands: Command[] = [];
  private frame = 0;
  private lastFrame = 0;
  private accum = 0;
  private pointer: { id: number; x: number; y: number } | null = null;
  private previousGamepad: readonly boolean[] = [];
  private submitted = false;
  constructor() {
    this.run.trackInteraction({ runnerState: this.saved });
    effect(() => {
      if (this.stagePause.isOpen()) untracked(() => this.freeze());
    });
    afterNextRender(() => {
      const restored = this.saved();
      const state = restored as unknown as RunnerState | null;
      const config = this.config();
      // The decoder checks fields; configuration-specific bounds protect a restored course too.
      this.state.set(state && state.distance <= config.length * 100 && state.row <= config.rows.length &&
        state.health <= config.health && state.troop <= (config.max_troop ?? 200) &&
        state.row === config.rows.filter(row => row.at * 100 <= state.distance).length &&
        (state.result === 'running' ? state.health > 0 && state.distance < config.length * 100 :
          state.result === 'success' ? state.health > 0 && state.distance === config.length * 100 &&
            state.pickups >= (config.required_collect ?? 0) : state.health === 0 || state.distance === config.length * 100)
          ? state : startRunner(config));
      this.frame = requestAnimationFrame(this.loop);
    });
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.frame);
      this.commands = [];
      this.pointer = null;
    });
  }
  protected asset(id: string): string { return this.content.assetUrl(this.context(), id); }
  protected move(command: Command): void {
    if (!this.active() || this.stagePause.isOpen() || this.state()?.result !== 'running') return;
    if (this.commands.length < 4) this.commands.push(command);
  }
  protected key(event: KeyboardEvent): void {
    const keys: Record<string, Command> = { ArrowLeft:'left', ArrowRight:'right', ArrowUp:'up', ArrowDown:'down',
      a:'left', d:'right', w:'up', s:'down', ' ':'action', x:'boost' };
    const cmd = keys[event.key];
    if (!cmd || !this.active() || this.stagePause.isOpen() || event.altKey || event.ctrlKey || event.metaKey ||
        (event.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName))) return;
    if (event.key === ' ' && event.target instanceof HTMLButtonElement) return;
    event.preventDefault();
    if (!event.repeat) this.move(cmd);
  }
  protected pointerDown(event: PointerEvent): void {
    if (!this.active() || this.pointer) return;
    this.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }
  protected pointerUp(event: PointerEvent): void {
    const pointer = this.pointer;
    this.pointer = null;
    if (!pointer || pointer.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) {
      this.move('action'); return;
    }
    this.move(Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy < 0 ? 'up' : 'down'));
  }
  protected cancelPointer(): void { this.pointer = null; }
  protected start(): void {
    if (this.stagePause.isOpen() || this.state()?.result !== 'running') return;
    this.feedback.set('');
    this.commands = []; this.previousGamepad = []; this.lastFrame = 0; this.accum = 0;
    this.active.set(true);
  }
  protected freeze(): void {
    if (!this.active()) return;
    this.active.set(false); this.commands = []; this.pointer = null; this.accum = 0; this.lastFrame = 0; this.save();
  }
  protected visibility(): void { if (document.hidden) this.freeze(); }
  protected retry(): void {
    if (this.submitted) return;
    this.active.set(false); this.state.set(startRunner(this.config()));
    this.commands = []; this.feedback.set(''); this.save();
  }
  private save(): void {
    const state = this.state();
    if (state) this.saved.set({ ...state });
  }
  private controller(): void {
    const pad = navigator.getGamepads?.().find(p => p !== null);
    if (!pad) { this.previousGamepad = []; return; }
    const pressed = (i: number): boolean => pad.buttons[i]?.pressed ?? false;
    const values = [(pad.axes[0] ?? 0) < -0.5 || pressed(14), (pad.axes[0] ?? 0) > 0.5 || pressed(15),
      (pad.axes[1] ?? 0) < -0.5 || pressed(12), (pad.axes[1] ?? 0) > 0.5 || pressed(13), pressed(0), pressed(1), pressed(9)];
    const commands: Command[] = ['left','right','up','down','action','boost'];
    values.forEach((value,i) => {
      if (value && !this.previousGamepad[i]) {
        if (i === 6) this.freeze(); else this.move(commands[i]);
      }
    });
    this.previousGamepad = values;
  }
  private readonly loop = (now: number): void => {
    this.frame = requestAnimationFrame(this.loop);
    if (!this.active() || this.stagePause.isOpen()) return;
    if (!this.lastFrame) this.lastFrame = now;
    this.accum += Math.min(150, now - this.lastFrame); this.lastFrame = now;
    this.controller();
    while (this.active() && this.accum >= TICK_MS) {
      this.accum -= TICK_MS;
      const state = this.state();
      if (!state) return;
      const next = advance(this.config(), state, this.commands);
      this.commands = [];
      this.state.set(next);
      if (next.pickups > state.pickups) { this.sound.play('collect'); this.feedback.set('+' + (next.pickups - state.pickups) + ' Fundstücke'); }
      else if (next.hits > state.hits) { this.sound.play('gate_wrong'); this.feedback.set('Achtung, ein Treffer!'); }
      else if (next.gates > state.gates || next.troop > state.troop) { this.sound.play('gate_right'); this.feedback.set('Trupp: ' + next.troop); }
      else if (next.enemies > state.enemies) { this.sound.play('gate_right'); this.feedback.set('Hindernis überwunden!'); }
      if (next.result !== 'running') {
        this.freeze();
        if (next.result === 'success') this.sound.play('mission_done');
      } else if (next.row !== state.row || (this.config().checkpoints ?? []).some(at => state.distance < at * 100 && next.distance >= at * 100)) this.save();
    }
  };
  protected finish(): void {
    const state = this.state();
    if (!state || state.result !== 'success' || this.submitted) return;
    this.submitted = true;
    this.finishStep({ kind:'story', collected:state.collected, details: {
      team_power:state.troop, troop_count:state.troop, score:state.score, distance:Math.floor(state.distance/100),
      hits:state.hits, gates_passed:state.gates, enemies_defeated:state.enemies,
    }});
  }
}
