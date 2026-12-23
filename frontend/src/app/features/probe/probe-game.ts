import { CameraTarget, PlatformerCamera } from '../events/platformer/camera';
import { ControlSurfaces, PlatformerControls } from '../events/platformer/controls';
import { FixedStepClock } from '../events/platformer/fixed-step';
import { Level, parseLevel } from '../events/platformer/level';
import {
  CritterState,
  PlatformerEvent,
  PlatformerState,
  STEP_SECONDS,
  TUNINGS,
  TuningName,
  startState,
  step,
} from '../events/platformer/physics';
import { FrameMeter } from './frame-meter';
import { Point, ProbeEffects } from './probe-effects';
import { PROBE_LEVEL_ROWS } from './probe-level';
import { readProbePalette } from './probe-palette';
import { ProbeRenderer } from './probe-renderer';
import { ProbeSounds } from './probe-sounds';

/** Mehr Auflösung kostet auf dem Telefon Bilder, ohne dass man sie sieht. */
const MAX_PIXEL_RATIO = 2;

export interface ProbeElements {
  readonly host: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  /** Fadenzahl oben links, dorthin fliegen die Fäden. */
  readonly counter: HTMLElement;
  readonly controls: ControlSurfaces;
}

export interface ProbeHandlers {
  readonly threadsChanged: (count: number) => void;
  readonly buttonsChanged: (count: number) => void;
  readonly finished: () => void;
  readonly pauseRequested: () => void;
  readonly touchDetected: () => void;
  readonly keyboardDetected: () => void;
  readonly measured: (summary: string) => void;
}

/**
 * Spielschleife des Probestücks. Läuft ohne Signale, damit nicht jedes Bild die
 * Änderungserkennung anstößt; nach außen geht nur, was die Oberfläche zeigt.
 */
export class ProbeGame {
  readonly threadTotal: number;
  readonly buttonTotal: number;

  private readonly level: Level = parseLevel(PROBE_LEVEL_ROWS);
  private readonly clock = new FixedStepClock();
  private readonly sounds = new ProbeSounds();
  private readonly isMotionReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly camera = new PlatformerCamera(this.level, this.isMotionReduced);
  private readonly effects = new ProbeEffects(this.isMotionReduced);
  private readonly controls: PlatformerControls;
  private readonly renderer: ProbeRenderer;
  private readonly resizeObserver = new ResizeObserver(() => this.resize());
  private readonly detachControls: () => void;
  private readonly meter: FrameMeter | null;

  private state: PlatformerState = startState(this.level);
  private previousState: PlatformerState = this.state;
  private counterPosition: Point = { x: 0, y: 0 };
  /** `null`, solange die Schleife steht. */
  private frameHandle: number | null = null;
  private lastFrameTime: number | null = null;
  private playedSeconds = 0;

  constructor(
    private readonly elements: ProbeElements,
    context: CanvasRenderingContext2D,
    private readonly handlers: ProbeHandlers,
    private tuning: TuningName,
    isMeasuring: boolean,
  ) {
    this.threadTotal = this.level.threads.length;
    this.buttonTotal = this.level.buttons.length;
    this.meter = isMeasuring ? new FrameMeter() : null;
    this.renderer = new ProbeRenderer(
      context,
      readProbePalette(elements.host),
      this.level,
      this.isMotionReduced,
    );
    this.controls = new PlatformerControls({
      isPlaying: () => this.frameHandle !== null,
      pauseRequested: handlers.pauseRequested,
      touchDetected: handlers.touchDetected,
      keyboardDetected: handlers.keyboardDetected,
      gestureMade: () => this.sounds.unlock(),
    });
    this.detachControls = this.controls.attach(elements.controls);
    this.resizeObserver.observe(elements.canvas);
    this.resize();
    this.camera.snap(this.cameraTarget(this.state));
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

  restart(): void {
    this.state = startState(this.level);
    this.previousState = this.state;
    this.effects.clear();
    this.camera.snap(this.cameraTarget(this.state));
    this.handlers.threadsChanged(0);
    this.handlers.buttonsChanged(0);
    this.draw(1);
  }

  setTuning(tuning: TuningName): void {
    this.tuning = tuning;
  }

  destroy(): void {
    this.pause();
    this.detachControls();
    this.resizeObserver.disconnect();
    this.sounds.close();
  }

  private readonly frame = (time: number): void => {
    this.frameHandle = requestAnimationFrame(this.frame);

    // Das erste Bild nach einer Pause hat keine Dauer, sonst zählte die Pause mit.
    const frameSeconds = this.lastFrameTime === null ? 0 : (time - this.lastFrameTime) / 1000;

    this.lastFrameTime = time;

    const blend = this.clock.advance(frameSeconds, this.runStep);

    this.playedSeconds += frameSeconds;
    this.effects.advance(frameSeconds);
    this.camera.follow(this.cameraTarget(this.blendFigure(blend)), frameSeconds);
    this.draw(blend);
    this.measure(frameSeconds);
  };

  private readonly runStep = (): void => {
    const { state, events } = step(
      this.state,
      this.controls.read(),
      this.level,
      TUNINGS[this.tuning],
    );
    const hasReturned = this.state.fallSteps > 0 && state.fallSteps === 0;

    this.previousState = this.state;
    this.state = state;
    events.forEach((event: PlatformerEvent) => this.react(event));

    if (hasReturned) {
      // Kein Mittelwert zwischen Sturzstelle und Haltepunkt.
      this.previousState = state;
      this.camera.snap(this.cameraTarget(state));
    }
  };

  private react(event: PlatformerEvent): void {
    this.sounds.play(event);

    switch (event.kind) {
      case 'jump':
      case 'bounce':
        this.effects.leaveGround(this.state);
        break;
      case 'land':
        this.effects.hitGround(this.state, event.speed);
        break;
      case 'thread':
        this.effects.sendThread({
          x: (event.cell.column + 0.5 - this.camera.left) * this.camera.tileSize,
          y: (event.cell.row + 0.5 - this.camera.top) * this.camera.tileSize,
        });
        this.handlers.threadsChanged(this.state.takenThreads.size);
        break;
      case 'button':
        this.handlers.buttonsChanged(this.state.takenButtons.size);
        break;
      case 'exit':
        this.handlers.finished();
        break;
      case 'checkpoint':
      case 'fall':
        break;
    }
  }

  private draw(blend: number): void {
    const critters = this.state.critters.map((critter: CritterState, index: number) => ({
      ...critter,
      x: mix(this.previousState.critters[index]?.x ?? critter.x, critter.x, blend),
    }));

    this.renderer.render(
      this.state,
      this.blendFigure(blend),
      critters,
      this.camera,
      this.effects,
      this.counterPosition,
      this.playedSeconds,
    );
  }

  /** Gemittelte Lage zwischen den letzten beiden Rechenschritten, damit jede Bildrate ruhig aussieht. */
  private blendFigure(blend: number): PlatformerState {
    return {
      ...this.state,
      x: mix(this.previousState.x, this.state.x, blend),
      y: mix(this.previousState.y, this.state.y, blend),
    };
  }

  private cameraTarget(state: PlatformerState): CameraTarget {
    return {
      x: state.x,
      y: state.y,
      facing: state.facing,
      isMoving: Math.abs(state.velocityX) > STEP_SECONDS,
      isGrounded: state.isGrounded,
    };
  }

  private measure(frameSeconds: number): void {
    if (this.meter === null || frameSeconds === 0) {
      return;
    }

    const summary = this.meter.record(frameSeconds);

    if (summary !== null) {
      this.handlers.measured(summary);
    }
  }

  private resize(): void {
    const { canvas, counter } = this.elements;
    const pixelRatio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
    const canvasBounds = canvas.getBoundingClientRect();
    const counterBounds = counter.getBoundingClientRect();

    canvas.width = Math.round(canvasBounds.width * pixelRatio);
    canvas.height = Math.round(canvasBounds.height * pixelRatio);
    this.counterPosition = {
      x: counterBounds.left - canvasBounds.left + counterBounds.height / 2,
      y: counterBounds.top - canvasBounds.top + counterBounds.height / 2,
    };
    this.renderer.setPixelRatio(pixelRatio);
    this.camera.resize(canvasBounds.width, canvasBounds.height);

    // Das Ändern der Größe leert die Fläche. Steht die Schleife, zeichnet es sonst niemand neu.
    this.camera.snap(this.cameraTarget(this.state));
    this.draw(1);
  }
}

function mix(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}
