import { StageClock, type ClockCue, type CrossedCue } from './stage-clock';

export interface SceneHostOptions {
  readonly durationMs: number;
  readonly cues?: readonly ClockCue[];
  readonly reducedMotion?: boolean;
}

export interface SceneFrameTick {
  readonly time: number;
  readonly deltaMs: number;
  readonly cues: readonly CrossedCue[];
}

/**
 * Eine Bühne, eine Uhr. Der Host hält Uhr, Bildtakt, Bewegungswahl und
 * Gestenbesitz getrennt von der Darstellung. `SceneLayerView` und der Canvas
 * lesen dieselbe Pose; kein Bauteil startet für dieselbe Ebene einen zweiten Timer.
 */
export class SceneHost {
  readonly clock: StageClock;
  private reduced: boolean;
  private gestureToken = 0;
  private activeGesture: number | null = null;
  private lastFrame: number | null = null;
  private disposed = false;
  private size = { width: 0, height: 0 };

  constructor(options: SceneHostOptions) {
    this.clock = new StageClock(options.durationMs, options.cues ?? []);
    this.reduced = options.reducedMotion ?? false;
  }

  get reducedMotion(): boolean {
    return this.reduced;
  }

  get cameraLocked(): boolean {
    return this.activeGesture !== null;
  }

  get viewport(): { readonly width: number; readonly height: number } {
    return this.size;
  }

  setReducedMotion(reduced: boolean): void {
    this.reduced = reduced;
  }

  start(nowMs: number): void {
    this.lastFrame = nowMs;
  }

  /** Ein Bildtakt; Deltas werden wie in der bestehenden Bühne auf 100 ms gekappt. */
  frame(nowMs: number): SceneFrameTick {
    if (this.disposed) return { time: this.clock.time, deltaMs: 0, cues: [] };
    const previous = this.lastFrame;
    this.lastFrame = nowMs;
    if (previous === null) return { time: this.clock.time, deltaMs: 0, cues: [] };
    const deltaMs = Math.max(0, Math.min(100, nowMs - previous));
    const cues = this.clock.advance(deltaMs);
    return { time: this.clock.time, deltaMs, cues };
  }

  pause(): void {
    this.clock.pause();
    this.lastFrame = null;
  }

  resume(nowMs: number): void {
    this.clock.resume();
    this.lastFrame = nowMs;
  }

  restore(positionMs: number): void {
    this.clock.restore(positionMs);
  }

  /** Eine laufende Geste sperrt die Kamerafahrt. */
  beginGesture(): number {
    this.gestureToken += 1;
    this.activeGesture = this.gestureToken;
    return this.gestureToken;
  }

  endGesture(token: number): void {
    if (this.activeGesture === token) this.activeGesture = null;
  }

  /** Bei Größenwechsel oder Drehung wird die Geste neutral abgebrochen und neu gemessen. */
  resize(width: number, height: number): { readonly cancelledGesture: number | null } {
    const cancelledGesture = this.activeGesture;
    this.activeGesture = null;
    this.size = { width: Math.max(0, width), height: Math.max(0, height) };
    this.lastFrame = null;
    return { cancelledGesture };
  }

  /** Fortschritt für die Kamera: gesperrt, pausiert oder reduzierte Bewegung bleiben stehen. */
  cameraProgress(): number {
    if (this.clock.paused || this.reduced || this.cameraLocked) return 0;
    return Math.min(1, this.clock.time / Math.max(1, this.clock.durationMs));
  }

  dispose(): void {
    this.disposed = true;
    this.activeGesture = null;
    this.pause();
  }
}
