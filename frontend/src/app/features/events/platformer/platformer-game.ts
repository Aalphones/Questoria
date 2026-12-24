import { ClimbColors } from './climb-colors';
import {
  ClimbFinds,
  ClimbSave,
  climbSave,
  newFinds,
  startOptions,
  withAnswer,
} from './climb-progress';
import { ControlSurfaces, PlatformerControls } from './controls';
import { Point } from './effects';
import { FixedStepClock } from './fixed-step';
import { AnswerBlock, Gate, gateAround } from './gates';
import { Cell, Level } from './level';
import {
  BOX_THREADS,
  PlatformerEvent,
  helpAcross,
  returnToCheckpoint,
} from './physics';
import { AnswerLabels, PlatformerRenderer } from './platformer-renderer';
import { PlatformerStage, centerOf } from './platformer-stage';

/** Mehr Auflösung kostet auf dem Telefon Bilder, ohne dass man sie sieht. */
const MAX_PIXEL_RATIO = 2;
/** So lange ist die Tür nach dem Betreten noch zu sehen. */
const ARRIVAL_SECONDS = 0.5;

export interface PlatformerElements {
  readonly canvas: HTMLCanvasElement;
  readonly context: CanvasRenderingContext2D;
  /** Vorrat oben rechts, dorthin fliegen die Fäden. */
  readonly stock: HTMLElement;
  readonly controls: ControlSurfaces;
}

export interface PlatformerSetup {
  readonly level: Level;
  readonly labels: AnswerLabels;
  readonly colors: ClimbColors;
  readonly save: ClimbSave;
  /** Knöpfe und Fundstücke dieser Mission aus früheren Läufen. */
  readonly foundBefore: readonly string[];
}

export interface GateAnswer {
  readonly gate: Gate;
  readonly answer: number;
  readonly isCorrect: boolean;
}

export interface PlatformerHandlers {
  readonly findsChanged: (finds: ClimbFinds) => void;
  /** Das geschlossene Tor, vor dem die Figur steht. */
  readonly gateChanged: (gate: Gate | null) => void;
  readonly answered: (answer: GateAnswer) => void;
  /** Haltepunkt, Antwort oder Ziel, sonst wird nichts gesichert. */
  readonly progressMade: (save: ClimbSave) => void;
  /** Die Figur ist durch die Tür. */
  readonly finished: () => void;
  readonly pauseRequested: () => void;
  readonly touchDetected: () => void;
  readonly keyboardDetected: () => void;
}

/**
 * Spielschleife eines Kletterlevels. Läuft ohne Signale, damit nicht jedes Bild die
 * Änderungserkennung anstößt. Nach außen geht nur, was die Oberfläche zeigt.
 */
export class PlatformerGame {
  private readonly clock = new FixedStepClock();
  private readonly stage: PlatformerStage;
  private readonly renderer: PlatformerRenderer;
  private readonly controls: PlatformerControls;
  private readonly detachControls: () => void;
  private readonly resizeObserver = new ResizeObserver(() => this.resize());

  private save: ClimbSave;
  private gate: Gate | null = null;
  /** `null`, solange die Schleife steht. */
  private frameHandle: number | null = null;
  private lastFrameTime: number | null = null;
  private playedSeconds = 0;
  /** Zeit seit der Tür, `null` vorher und nach der Meldung. */
  private arrivalSeconds: number | null = null;
  private stockPosition: Point = { x: 0, y: 0 };

  constructor(
    private readonly elements: PlatformerElements,
    private readonly setup: PlatformerSetup,
    private readonly handlers: PlatformerHandlers,
  ) {
    const { level, save, foundBefore, colors, labels } = setup;
    const isMotionReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.save = save;
    this.stage = new PlatformerStage(
      level,
      startOptions(level, save, foundBefore),
      isMotionReduced,
    );
    this.renderer = new PlatformerRenderer(
      elements.context,
      colors,
      level,
      labels,
      isMotionReduced,
    );
    this.controls = new PlatformerControls({
      isPlaying: () => this.frameHandle !== null,
      pauseRequested: handlers.pauseRequested,
      touchDetected: handlers.touchDetected,
      keyboardDetected: handlers.keyboardDetected,
      // Ton gibt es hier noch keinen, die Freigabe des Browsers braucht nur das Vorlesen.
      gestureMade: () => undefined,
    });
    this.detachControls = this.controls.attach(elements.controls);
    this.resizeObserver.observe(elements.canvas);
    this.resizeObserver.observe(elements.stock);
    this.resize();
  }

  play(): void {
    if (this.frameHandle !== null) {
      return;
    }

    this.controls.releaseAll();
    this.clock.reset();
    this.lastFrameTime = null;
    this.frameHandle = requestAnimationFrame(this.frame);
  }

  pause(): void {
    if (this.frameHandle !== null) {
      cancelAnimationFrame(this.frameHandle);
      this.frameHandle = null;
    }

    this.controls.releaseAll();
  }

  /** „Hilf mir rüber“ */
  help(): void {
    this.stage.place(helpAcross(this.stage.state, this.setup.level));
  }

  returnToCheckpoint(): void {
    if (this.stage.state.door === null) {
      this.stage.place(returnToCheckpoint(this.stage.state));
    }
  }

  destroy(): void {
    this.pause();
    this.detachControls();
    this.resizeObserver.disconnect();
  }

  private readonly frame = (time: number): void => {
    this.frameHandle = requestAnimationFrame(this.frame);

    // Das erste Bild nach einer Pause hat keine Dauer, sonst zählte die Pause mit.
    const frameSeconds = this.lastFrameTime === null ? 0 : (time - this.lastFrameTime) / 1000;

    this.lastFrameTime = time;

    const blend = this.clock.advance(frameSeconds, this.runStep);

    this.playedSeconds += frameSeconds;
    this.stage.advance(blend, frameSeconds);
    this.draw(blend);
    this.arrive(frameSeconds);
  };

  private readonly runStep = (): void => {
    this.stage
      .step(this.controls.read())
      .forEach((event: PlatformerEvent) => this.react(event));
    this.watchGate();
  };

  /** Nach der Lage der Figur, nicht nach den Ereignissen: ein Sturz im Tor fragt nicht neu. */
  private watchGate(): void {
    const { openGates, x } = this.stage.state;
    const gate = gateAround(this.setup.level.gates, openGates, x);

    if (gate !== this.gate) {
      this.gate = gate;
      this.handlers.gateChanged(gate);
    }
  }

  private react(event: PlatformerEvent): void {
    const { state, effects } = this.stage;

    switch (event.kind) {
      case 'jump':
      case 'bounce':
        effects.leaveGround(state);
        break;
      case 'land':
        effects.hitGround(state, event.speed);
        break;
      case 'thread':
        this.collectThreads(this.stage.threadPosition(event.cell), 1);
        break;
      case 'box':
        effects.bump(event.cell);

        if (event.content === 'threads') {
          this.collectThreads(centerOf(event.cell), BOX_THREADS);
        }

        break;
      case 'button':
      case 'treasure':
        effects.burst('spark', centerOf(event.cell));
        this.reportFinds();
        break;
      case 'crate':
        effects.burst('splinter', centerOf(event.cell));
        break;
      case 'power':
        effects.burst('spark', { x: state.x, y: state.y - 0.7 });
        break;
      case 'fold':
        effects.burst('dust', state);
        break;
      case 'checkpoint':
        this.store();
        break;
      case 'gate_answered':
        this.answer(event);
        break;
      case 'door':
        this.enterDoor(event.cell);
        break;
      case 'gate_entered':
      case 'gate_opened':
      case 'fall':
      case 'bridge':
      case 'powerEnd':
        break;
    }
  }

  private collectThreads(from: Point, count: number): void {
    this.stage.effects.sendThreads(this.stage.toScreen(from), count);
    this.reportFinds();
  }

  private answer({ gate, answer, isCorrect }: GateAnswer): void {
    const block = gate.blocks.find((candidate: AnswerBlock) => candidate.answer === answer);

    if (block !== undefined && isCorrect) {
      this.stage.effects.burst('spark', {
        x: (block.left + block.right + 1) / 2,
        y: block.row - 0.5,
      });
    } else if (block !== undefined) {
      this.stage.shake(block);
    }

    this.save = withAnswer(this.save, gate, answer, isCorrect);
    this.store();
    this.handlers.answered({ gate, answer, isCorrect });
  }

  private enterDoor(door: Cell): void {
    this.stage.effects.burst('spark', centerOf(door));
    this.arrivalSeconds = 0;
    this.store();
  }

  private arrive(frameSeconds: number): void {
    if (this.arrivalSeconds === null) {
      return;
    }

    this.arrivalSeconds += frameSeconds;

    if (this.arrivalSeconds >= ARRIVAL_SECONDS) {
      this.arrivalSeconds = null;
      this.handlers.finished();
    }
  }

  private reportFinds(): void {
    this.handlers.findsChanged(newFinds(this.currentSave()));
  }

  private store(): void {
    this.save = this.currentSave();
    this.handlers.progressMade(this.save);
  }

  private currentSave(): ClimbSave {
    const { level, foundBefore } = this.setup;

    return climbSave(this.stage.state, level, this.save, foundBefore);
  }

  private draw(blend: number): void {
    this.renderer.render(
      this.stage.frame(blend),
      this.stage.camera,
      this.stage.effects,
      this.playedSeconds,
      this.stockPosition,
    );
  }

  private resize(): void {
    const { canvas, stock } = this.elements;
    const pixelRatio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
    const canvasBounds = canvas.getBoundingClientRect();
    const stockBounds = stock.getBoundingClientRect();
    const width = Math.round(canvasBounds.width * pixelRatio);
    const height = Math.round(canvasBounds.height * pixelRatio);

    this.stockPosition = {
      x: stockBounds.left - canvasBounds.left + stockBounds.height / 2,
      y: stockBounds.top - canvasBounds.top + stockBounds.height / 2,
    };

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      this.stage.resize(canvasBounds.width, canvasBounds.height, pixelRatio);
      this.renderer.resize(this.stage.camera, pixelRatio);
    }

    // Das Ändern der Größe leert die Fläche. Steht die Schleife, zeichnet es sonst niemand neu.
    this.draw(1);
  }
}
