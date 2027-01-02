import { NgTemplateOutlet } from '@angular/common';
import { planGridMotion, type GridMotionStep } from './grid-motion';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  untracked,
  input,
  signal,
} from '@angular/core';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { GameSound } from '../../../services/game-sound.service';
import { NarrationService } from '../../../services/narration.service';
import { InputModeService, pulseHaptic } from '../../../services/input-mode.service';
import { EpisodeRun } from '../../episode/episode-run';
import { StagePause } from '../../episode/stage-pause';
import { SolvedTransition } from '../../../ui/solved-transition/solved-transition';
import { BoardNavigation } from '../assembly/board-navigation';
import { ActionPad } from '../action-pad';
import {
  applyGridTurn,
  gridReplay,
  gridAssessmentEvidence,
  openCell,
  placement,
  restoreGrid,
  startGrid,
} from './grid-puzzle.rules';
import { assessedRecipe, assessedSubmission, recipeForSelection, recipeSelectionCanContinue } from './grid-puzzle-recipes';
import {QuestionStrip} from '../../../ui/question-strip/question-strip';
import { ReadAloudButton } from '../../../ui/read-aloud-button/read-aloud-button';
import { questionAudioUrlOf } from '../question-audio';
import {
  gridLabelPresentation,
  type GridDirection,
  type GridKind,
  type GridMove,
  type GridPuzzleConfig,
  type GridShape,
  type GridState,
  type GridTurn,
} from './grid-puzzle.types';

@Component({
  selector: 'qst-grid-puzzle',
  imports: [SolvedTransition, ReadAloudButton, NgTemplateOutlet, QuestionStrip],
  templateUrl: './grid-puzzle.html',
  styleUrl: './grid-puzzle.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'episode-stage-fill',
    tabindex: '-1',
    '[attr.aria-label]': 'config().title',
    '(keydown)': 'key($event)',
    '(window:pointermove)': 'pointerMove($event)',
    '(window:pointerup)': 'pointerUp($event)',
    '(window:pointercancel)': 'cancelPointer()',
    '(window:blur)': 'interruptMotion()',
    '(window:resize)': 'stopMotion()',
    '(document:visibilitychange)': 'visibilityChanged()',
  },
})
export class GridPuzzle {
  readonly config = input.required<GridPuzzleConfig>();
  readonly context = input.required<EventContext>();
  private readonly content = inject(ContentService);
  private readonly run = inject(EpisodeRun);
  private readonly pause = inject(StagePause);
  private readonly sound = inject(GameSound);
  private readonly narration = inject(NarrationService);
  private readonly mode = inject(InputModeService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly finishStep = this.run.bindFinish(() => this.context().output);
  private readonly destroy = inject(DestroyRef);
  protected readonly state = signal<GridState | null>(null);
  protected readonly busy = signal(false);
  protected readonly selected = signal<readonly number[]>([]);
  protected readonly slot = signal(-1);
  protected readonly rotation = signal(0);
  protected readonly hover = signal(-1);
  protected readonly affected = signal<readonly number[]>([]);
  protected readonly motionFrame = signal<GridMotionStep | null>(null);
  private motionTimer?: ReturnType<typeof setTimeout>;
  private motionGeneration = 0;
  private readonly motionPreference =
    typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  protected readonly notice = signal('');
  protected readonly listenMode = signal(false);
  protected readonly spokenEverything = this.narration.spokenEverything;
  protected readonly instructionText=computed(()=>this.config().assessment?.question ?? this.config().question);
  protected readonly instructionAudio=computed(()=>questionAudioUrlOf(this.content,this.context(),
    this.config().assessment ? this.config().assessment?.question_audio_path : this.config().question_audio_path));
  protected readonly canListenTiles=computed(()=>{
    const tiles=this.state()?.board.filter(tile=>tile!==null) ?? [];
    return this.narration.soundOn() && tiles.length>0 && tiles.every(tile=>this.canHearKind(this.kind(tile.kind)));
  });
  protected readonly goalAudio=computed(()=>questionAudioUrlOf(this.content,this.context(),this.goalKind()?.audio_path));
  protected readonly distinctGoalAudio=computed(()=>{
    const goal=this.goalKind(),audio=this.goalAudio();
    return !this.config().assessment && !!goal && !!audio && audio!==this.instructionAudio() &&
      this.narration.canSpeak(goal.label,audio) ? audio : undefined;
  });
  private canHearKind(kind:GridKind|undefined):boolean{
    return !!kind && (!!kind.audio_path || this.spokenEverything()) &&
      this.narration.canSpeak(kind.label,questionAudioUrlOf(this.content,this.context(),kind.audio_path));
  }
  protected replayInstruction():void{
    const question=this.config().assessment?.question ?? this.config().question;
    if(!question||!this.narration.soundOn()||!this.narration.canSpeak(question,this.instructionAudio()))return;
    this.narration.markHeard();
    this.narration.speak(question,this.instructionAudio());
  }
  protected toggleListen(): void {
    if(!this.listenMode()&&!this.canListenTiles())return;
    this.interruptMotion();
    this.listenMode.update((v) => !v);
    if (!this.listenMode()) this.narration.stop();
  }
  private hearCell(i: number): void {
    const tile = this.state()?.board[i];
    const kind = tile ? this.kind(tile.kind) : undefined;
    if (kind && this.narration.soundOn() && this.canHearKind(kind)) {
      this.narration.markAssisted();
      this.narration.speak(
        kind.label,
        questionAudioUrlOf(this.content, this.context(), kind.audio_path),
      );
    }
  }
  protected readonly assessmentRetries = signal(0);
  protected readonly assessmentRecipe = computed(() => assessedRecipe(this.config()));
  protected readonly showArrows = computed(
    () => this.mode.showTouchControls() || this.mode.device() === 'mouse',
  );
  protected readonly directions: readonly GridDirection[] = ['left', 'up', 'down', 'right'];
  protected readonly arrows: Readonly<Record<GridDirection, string>> = {
    left: '←',
    up: '↑',
    down: '↓',
    right: '→',
  };
  protected readonly preview = computed(() => {
    const s = this.state();
    return s && this.hover() >= 0
      ? (placement(this.config(), s, this.slot(), this.hover(), this.rotation()) ?? [])
      : [];
  });
  protected readonly goalKind = computed(() => {
    const g = this.config().goal;
    return g.type === 'score' ? null : this.kind(g.kind);
  });
  protected readonly progress = computed(() => {
    const g = this.config().goal,
      s = this.state();
    return !s
      ? 0
      : g.type === 'score'
        ? Math.min(g.target, s.score)
        : g.type === 'collect'
          ? Math.min(g.target, s.collected[g.kind] ?? 0)
          : Number(s.board.some((t) => t?.kind === g.kind));
  });
  protected readonly target = computed(() => {
    const g = this.config().goal;
    return g.type === 'reach' ? 1 : g.target;
  });
  private moves: readonly GridMove[] = [];
  private pointer: { id: number; x: number; y: number; cell: number; slot: number } | null = null;
  private suppressClick = 0;
  protected readonly rejected=signal<readonly number[]>([]);
  private rejectTimer?:ReturnType<typeof setTimeout>;
  private rejectRecipe(input:readonly number[]):void {
    this.selected.set([]);this.rejected.set(input);this.notice.set('Diese Steine passen nicht zusammen.');this.sound.play('gate_wrong');
    clearTimeout(this.rejectTimer);this.rejectTimer=setTimeout(()=>this.rejected.set([]),360);
  }
  private pulseTimer?: ReturnType<typeof setTimeout>;
  private padGate = new ActionPad();
  private previousPad: GridDirection | null = null;
  private padTimer?: ReturnType<typeof setInterval>;
  constructor() {
    effect(() => {
      if (this.pause.isOpen()) untracked(() => this.stopMotion());
    });
    const preferenceChanged = () => {
      if (this.motionPreference?.matches) this.stopMotion();
    };
    this.motionPreference?.addEventListener('change', preferenceChanged);
    this.destroy.onDestroy(() =>
      this.motionPreference?.removeEventListener('change', preferenceChanged),
    );
    effect(() => {
      const question=this.instructionText();
      untracked(() => {
        if(question&&this.narration.autoSpeaks())this.replayInstruction();
      });
    });
    // Do not trap play in a silent listening mode when audio becomes unavailable.
    effect(()=>{
      if(this.listenMode()&&!this.canListenTiles()){
        this.listenMode.set(false);
        this.narration.stop();
      }
    });
    const navigation = new BoardNavigation(this.host, false, {
      blocked: () =>
        this.pause.isOpen() ||
        (this.config().mode === 'slide' &&
          !this.listenMode() &&
          this.state()?.result === 'running') ||
        this.busy(),
      cancel: () => this.cancelSelection(),
    });
    this.destroy.onDestroy(navigation.attach());
    afterNextRender(() => {
      const raw = this.run.cursor()?.interaction?.['gridReplay'];
      const retries = this.run.cursor()?.interaction?.['gridAssessmentRetries'];
      if (
        this.config().assessment &&
        typeof retries === 'number' &&
        Number.isInteger(retries) &&
        retries >= 0 &&
        retries <= 1000
      )
        this.assessmentRetries.set(retries);
      const restored = typeof raw === 'string' ? restoreGrid(this.config(), raw) : null;
      if (restored) {
        this.moves = restored.moves;
        this.state.set(restored.state);
      } else {
        this.state.set(startGrid(this.config()));
        if (typeof raw === 'string')
          this.notice.set('Der gespeicherte Spielzug ist nicht mehr gültig.');
      }
      if (this.config().mode === 'slide') this.padTimer = setInterval(() => this.pollPad(), 70);
      this.host.focus({ preventScroll: true });
    });
    this.destroy.onDestroy(() => {
      this.narration.stop();
      clearInterval(this.padTimer);
      clearTimeout(this.pulseTimer);
      clearTimeout(this.rejectTimer);
      this.interruptMotion();
    });
  }
  /** Cancelled animation always reveals the already-committed board. A second
   * intentional input never waits behind a previous cascade. */
  protected stopMotion(): void {
    this.motionGeneration++;
    clearTimeout(this.motionTimer);
    this.motionTimer = undefined;
    this.motionFrame.set(null);
  }
  protected interruptMotion(): void {
    this.cancelPointer();
    this.stopMotion();
  }
  protected visibilityChanged(): void {
    if (document.hidden) this.interruptMotion();
  }
  private beginMotion(before: GridState, turn: GridTurn): void {
    this.stopMotion();
    if (this.motionPreference?.matches || this.pause.isOpen() || document.hidden) return;
    const plan = planGridMotion(this.config(), before.board, turn);
    if (!plan.steps.length) return;
    const generation = this.motionGeneration;
    const play = (i: number): void => {
      if (this.destroy.destroyed || generation !== this.motionGeneration) return;
      if (
        i >= plan.steps.length ||
        this.pause.isOpen() ||
        this.motionPreference?.matches ||
        document.hidden
      ) {
        this.stopMotion();
        return;
      }
      const step = plan.steps[i];
      this.motionFrame.set({
        ...step,
        sequence: generation * 32 + step.sequence,
        tiles: step.tiles.map((t) => ({ ...t, key: generation + ':' + t.key })),
      });
      this.motionTimer = setTimeout(() => play(i + 1), plan.steps[i].durationMs);
    };
    play(0);
  }
  protected labelPresentation(k: GridKind) {
    return gridLabelPresentation(k);
  }
  protected kind(id: string) {
    return this.config().palette.find((k) => k.id === id);
  }
  protected shape(id: string | null): GridShape | undefined {
    return this.config().shapes?.find((s) => s.id === id);
  }
  protected url(id: string | undefined): string | null {
    return id ? this.content.assetUrl(this.context(), id) : null;
  }
  protected background(id: string | undefined): string | null {
    const url = this.url(id);
    return url ? `url("${url}")` : null;
  }
  protected open(i: number): boolean {
    return openCell(this.config(), i);
  }
  protected shapeDots(
    shape: GridShape,
    slot: number,
  ): readonly { x: number; y: number; size: number }[] {
    let p = shape.cells.map(([x, y]) => ({ x, y }));
    for (let r = 0; r < (this.slot() === slot ? this.rotation() : 0); r++)
      p = p.map(({ x, y }) => ({ x: -y, y: x }));
    const x = Math.min(...p.map((v) => v.x)),
      y = Math.min(...p.map((v) => v.y));
    const w = Math.max(...p.map((v) => v.x)) - x + 1,
      h = Math.max(...p.map((v) => v.y)) - y + 1,
      size = 78 / Math.max(w, h, 2);
    return p.map((v) => ({
      x: (100 - w * size) / 2 + (v.x - x) * size,
      y: (100 - h * size) / 2 + (v.y - y) * size,
      size,
    }));
  }
  private allowed(): boolean {
    return (
      !this.listenMode() &&
      !this.busy() &&
      !this.pause.isOpen() &&
      this.state()?.result === 'running'
    );
  }
  private async commit(move: GridMove, confirmed = false): Promise<void> {
    if (
      !this.allowed() ||
      (move.type === 'recipe' && move.recipe === this.config().assessment?.recipe_id && !confirmed)
    )
      return;
    this.stopMotion();
    const before = this.state()!,
      next = applyGridTurn(this.config(), before, move);
    if (next.state === before) {
      this.notice.set('');
      this.sound.play('gate_wrong');
      return;
    }
    this.busy.set(true);
    const moves = [...this.moves, move];
    try {
      if (
        !(await this.run.commitInteraction({
          gridReplay: gridReplay(moves),
          ...(this.config().assessment ? { gridAssessmentRetries: this.assessmentRetries() } : {}),
        }))
      ) {
        this.notice.set('Nicht gespeichert. Bitte erneut versuchen.');
        return;
      }
      if (this.destroy.destroyed) return;
      this.moves = moves;
      this.state.set(next.state);
      this.beginMotion(before, next);
      this.selected.set([]);
      this.hover.set(-1);
      this.affected.set([...new Set(next.effects.flatMap((e) => e.cells))]);
      this.notice.set('');
      this.sound.play(
        next.effects.some((e) => e.type === 'clear' || e.type === 'merge') ? 'collect' : 'land',
      );
      pulseHaptic(15, this.mode.mode() === 'gamepad' ? this.mode.gamepad() : undefined);
      clearTimeout(this.pulseTimer);
      this.pulseTimer = setTimeout(() => this.affected.set([]), 240);
      if (this.config().mode === 'block') {
        this.slot.set(-1);
        this.rotation.set(0);
      }
    } finally {
      if (!this.destroy.destroyed) this.busy.set(false);
    }
  }
  protected pickCell(i: number): void {
    if (performance.now() < this.suppressClick) return;
    if (this.listenMode()) {
      this.stopMotion();
      if (!this.pause.isOpen() && this.open(i)) this.hearCell(i);
      return;
    }
    if (!this.allowed() || !this.open(i)) return;
    this.stopMotion();
    const s = this.state()!;
    switch (this.config().mode) {
      case 'match3': {
        if (!s.board[i]) return;
        const first = this.selected()[0];
        if (first === undefined || first === i) {
          this.selected.set(first === i ? [] : [i]);
          return;
        }
        void this.commit({ type: 'swap', from: first, to: i });
        this.selected.set([i]);
        break;
      }
      case 'block':
        this.hover.set(i);
        if (this.slot() >= 0)
          void this.commit({ type: 'place', slot: this.slot(), at: i, rotation: this.rotation() });
        break;
      case 'merge': {
        if (!s.board[i]) return;
        const old = this.selected();
        const sel = old.includes(i) ? old.filter((x) => x !== i) : [...old, i].slice(-4);
        this.selected.set(sel);
        for (const recipe of this.config().recipes ?? []) {
          if (recipe.id === this.config().assessment?.recipe_id) continue;
          const candidate = recipeForSelection(this.config(), s, recipe, sel, i);
          if (candidate) {
            void this.commit(candidate);
            return;
          }
        }
        if(!this.config().assessment&&sel.length>=2&&!recipeSelectionCanContinue(this.config(),s,sel))this.rejectRecipe(sel);
        break;
      }
    }
  }
  protected chooseSlot(i: number): void {
    if (!this.allowed() || performance.now() < this.suppressClick) return;
    this.stopMotion();
    this.slot.set(i);
    this.rotation.set(0);
    this.hover.set(-1);
  }
  protected rotate(): void {
    if (!this.allowed()) return;
    const shape = this.shape(this.state()?.tray[this.slot()] ?? null);
    if (shape?.rotatable) this.rotation.update((r) => (r + 1) % 4);
  }
  protected slide(direction: GridDirection): void {
    if (this.config().mode === 'slide') void this.commit({ type: 'slide', direction });
  }
  protected key(e: KeyboardEvent): void {
    if (
      this.config().mode !== 'slide' ||
      e.repeat ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      e.isComposing
    )
      return;
    const map: Record<string, GridDirection> = {
      ArrowLeft: 'left',
      ArrowRight: 'right',
      ArrowUp: 'up',
      ArrowDown: 'down',
      KeyA: 'left',
      KeyD: 'right',
      KeyW: 'up',
      KeyS: 'down',
    };
    const d = map[e.code];
    if (d && this.allowed()) {
      e.preventDefault();
      this.slide(d);
    }
  }
  private pollPad(): void {
    const read = this.padGate.read(
      this.mode.gamepad(),
      this.allowed() &&
        this.mode.mode() === 'gamepad' &&
        !this.host.closest('[inert]') &&
        this.host.contains(document.activeElement),
    );
    const p = read.pad;
    if (!p) {
      this.previousPad = null;
      return;
    }
    const x = p.axes[0] ?? 0,
      y = p.axes[1] ?? 0;
    const pressed = (i: number) => p.buttons[i]?.pressed;
    const dir: GridDirection | null = pressed(14)
      ? 'left'
      : pressed(15)
        ? 'right'
        : pressed(12)
          ? 'up'
          : pressed(13)
            ? 'down'
            : Math.max(Math.abs(x), Math.abs(y)) < 0.55
              ? null
              : Math.abs(x) > Math.abs(y)
                ? x < 0
                  ? 'left'
                  : 'right'
                : y < 0
                  ? 'up'
                  : 'down';
    if (dir && dir !== this.previousPad) this.slide(dir);
    this.previousPad = dir;
  }
  protected cellDown(e: PointerEvent, i: number): void {
    if (this.allowed() && e.button === 0) {
      this.stopMotion();
      this.suppressClick = 0;
      if (this.config().mode === 'block') return;
      this.pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, cell: i, slot: -1 };
    }
  }
  protected trayDown(e: PointerEvent, i: number): void {
    if (this.allowed() && e.button === 0) {
      this.stopMotion();
      this.suppressClick = 0;
      this.slot.set(i);
      this.rotation.set(0);
      this.pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, cell: -1, slot: i };
    }
  }
  private cellAt(x: number, y: number): number {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-grid-cell]');
    return el && this.host.contains(el) ? Number(el.dataset['gridCell']) : -1;
  }
  protected pointerMove(e: PointerEvent): void {
    if (this.pointer?.id === e.pointerId && this.pointer.slot >= 0 && this.allowed())
      this.hover.set(this.cellAt(e.clientX, e.clientY));
  }
  protected pointerUp(e: PointerEvent): void {
    const p = this.pointer;
    if (!p || p.id !== e.pointerId) return;
    this.pointer = null;
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    if (!this.allowed() || Math.hypot(dx, dy) < 12) return;
    this.suppressClick = performance.now() + 150;
    const direction =
      Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
    const target = this.cellAt(e.clientX, e.clientY);
    if (p.slot >= 0) {
      if (target >= 0)
        void this.commit({ type: 'place', slot: p.slot, at: target, rotation: this.rotation() });
      else this.hover.set(-1);
    } else if (this.config().mode === 'slide') this.slide(direction);
    else if (this.config().mode === 'match3') {
      const step =
        direction === 'left'
          ? -1
          : direction === 'right'
            ? 1
            : direction === 'up'
              ? -this.config().width
              : this.config().width;
      void this.commit({ type: 'swap', from: p.cell, to: p.cell + step });
    } else if (this.config().mode === 'merge' && target >= 0 && target !== p.cell) {
      const s = this.state()!;
      if (this.config().assessment && s.board[p.cell] && s.board[target])
        this.selected.set([p.cell, target]);
      for (const recipe of this.config().recipes ?? []) {
        if (recipe.id === this.config().assessment?.recipe_id) continue;
        const candidate = recipeForSelection(this.config(), s, recipe, [p.cell, target], target);
        if (candidate) {
          void this.commit(candidate);
          return;
        }
      }
      if(!this.config().assessment&&s.board[p.cell]&&s.board[target]){
        if(recipeSelectionCanContinue(this.config(),s,[p.cell,target]))this.selected.set([p.cell,target]);
        else this.rejectRecipe([p.cell,target]);
      }
    }
  }
  protected async confirmAssessment(): Promise<void> {
    if (!this.allowed()) return;
    const recipe = this.assessmentRecipe(),
      selection = this.selected();
    if (!recipe || selection.length !== recipe.inputs.length) return;
    const move = assessedSubmission(this.config(), this.state()!, selection);
    if (move) {
      await this.commit(move, true);
      return;
    }
    this.busy.set(true);
    try {
      const retries = Math.min(1000, this.assessmentRetries() + 1);
      if (
        await this.run.commitInteraction({
          gridReplay: gridReplay(this.moves),
          gridAssessmentRetries: retries,
        })
      ) {
        if (this.destroy.destroyed) return;
        this.assessmentRetries.set(retries);
        this.selected.set([]);
        this.sound.play('gate_wrong');
      } else this.notice.set('Nicht gespeichert. Bitte erneut versuchen.');
    } finally {
      if (!this.destroy.destroyed) this.busy.set(false);
    }
  }
  protected cancelPointer(): void {
    this.pointer = null;
    this.hover.set(-1);
  }
  private cancelSelection(): boolean {
    this.stopMotion();
    const has = this.selected().length > 0 || this.slot() >= 0;
    this.cancelPointer();
    this.selected.set([]);
    this.slot.set(-1);
    return has;
  }
  protected async retry(): Promise<void> {
    if (this.busy() || this.pause.isOpen() || this.state()?.result !== 'lost') return;
    this.stopMotion();
    this.busy.set(true);
    try {
      if (
        await this.run.commitInteraction({
          gridReplay: gridReplay([]),
          ...(this.config().assessment ? { gridAssessmentRetries: this.assessmentRetries() } : {}),
        })
      ) {
        if (this.destroy.destroyed) return;
        this.moves = [];
        this.state.set(startGrid(this.config()));
        this.cancelSelection();
        this.notice.set('');
      } else this.notice.set('Nicht gespeichert. Bitte erneut versuchen.');
    } finally {
      if (!this.destroy.destroyed) this.busy.set(false);
    }
  }
  protected finish(): void {
    const s = this.state();
    if (s?.result !== 'won') return;
    const details = { won: true, grid_score: s.score, turns: s.turn };
    const learningEvidence = gridAssessmentEvidence(
      this.config(),
      this.moves,
      this.assessmentRetries(),
    );
    if (this.config().assessment && learningEvidence.length) {
      const evidence = learningEvidence[0];
      this.finishStep({
        kind: 'scored',
        correctFirstTry: evidence.retries === 0,
        retries: evidence.retries,
        answer: [evidence.given ?? ''],
        details,
        learningEvidence,
      });
    } else if (!this.config().assessment)
      this.finishStep({ kind: 'story', details, learningEvidence: [] });
    else this.notice.set('Die bestätigte Aufgabe konnte nicht gelesen werden.');
  }
}
