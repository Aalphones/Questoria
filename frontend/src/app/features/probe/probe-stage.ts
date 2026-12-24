import { CameraTarget, PlatformerCamera } from '../events/platformer/camera';
import { CritterState } from '../events/platformer/critters';
import { PlatformerEffects, Point } from '../events/platformer/effects';
import { Box, Cell } from '../events/platformer/level';
import {
  BOX_THREADS,
  PlatformerEvent,
  PlatformerInput,
  PlatformerState,
  startState,
  step,
} from '../events/platformer/physics';
import { PulledThread } from '../events/platformer/powers';
import { Skills } from '../events/platformer/skills';
import { STEP_SECONDS } from '../events/platformer/units';
import { House, Section, houseAt } from './levels';
import { ProbeArt } from './probe-art';
import { ProbeColorMask } from './probe-color-mask';
import { ProbeDarkness } from './probe-darkness';
import { ProbeGlance } from './probe-glance';
import { ProbePalette } from './probe-palette';
import { ProbeRenderer } from './probe-renderer';
import { SectionFinds, cellsFor, keyOf } from './probe-store';

/** Darunter gilt die Figur als stehend, in Kacheln je Sekunde. */
const MOVING_SPEED = 0.5;
/** Zwirn hängt so weit zurück und so hoch neben Romy. */
const COMPANION_BEHIND = 0.95;
const COMPANION_ABOVE = 1.5;
const COMPANION_SECONDS = 0.16;

export interface StageOptions {
  /** Haltepunkt, an dem es weitergeht, sonst beginnt der Abschnitt am Start. */
  readonly respawn: Cell | undefined;
  readonly skills: Skills;
  readonly finds: SectionFinds;
  readonly areLampsLit: boolean;
}

/** Was nach einem Rechenschritt zu melden ist. */
export interface StageStep {
  readonly events: readonly PlatformerEvent[];
  readonly newlyFinishedHouses: readonly House[];
}

/** Ein Abschnitt, während er gespielt wird: Zustand, Kamera, Farbe, Licht und Zeichnung. */
export class ProbeStage {
  readonly camera: PlatformerCamera;
  readonly effects: PlatformerEffects;

  private readonly mask: ProbeColorMask;
  private readonly darkness: ProbeDarkness;
  private readonly renderer: ProbeRenderer;
  private readonly finishedHouses = new Set<House>();
  private current: PlatformerState;
  private previous: PlatformerState;
  private figure: PlatformerState;
  private companion: Point;
  private glance: ProbeGlance | null = null;
  /** So lange steht Romy, ohne dass jemand etwas drückt. */
  private idleSeconds = 0;
  private readonly poseSeed = Math.floor(Math.random() * 1000);

  constructor(
    readonly section: Section,
    context: CanvasRenderingContext2D,
    palette: ProbePalette,
    private readonly isMotionReduced: boolean,
    options: StageOptions,
    art: ProbeArt,
  ) {
    const { level } = section;
    const { finds } = options;

    this.current = startState(level, {
      respawn: options.respawn ?? level.start,
      skills: options.skills,
      takenThreads: cellsFor(level.threads, finds.threads),
      takenButtons: cellsFor(level.buttons, finds.buttons),
      openedBoxes: cellsFor(level.boxes, finds.boxes),
      brokenCrates: cellsFor(level.crates, finds.crates),
    });
    this.previous = this.current;
    this.figure = this.current;
    this.companion = companionSpot(this.current);
    this.camera = new PlatformerCamera(level, isMotionReduced);
    this.effects = new PlatformerEffects(isMotionReduced);
    this.mask = new ProbeColorMask(level, isMotionReduced);
    this.darkness = new ProbeDarkness(section, palette, isMotionReduced, options.areLampsLit);
    this.renderer = new ProbeRenderer(
      context,
      palette,
      section,
      this.mask,
      this.darkness,
      isMotionReduced,
      Number(options.skills.hasUmbrella) + Number(options.skills.hasLantern),
      art,
    );
    this.showEarlierColors();
  }

  get state(): PlatformerState {
    return this.current;
  }

  get finishedHouseCount(): number {
    return this.finishedHouses.size;
  }

  /** Zuletzt gezeichnete Lage der Figur. */
  get figurePosition(): Point {
    return this.figure;
  }

  get isMoving(): boolean {
    return Math.abs(this.figure.velocityX) > MOVING_SPEED;
  }

  /** Solange die Kamera woanders hinschaut, bleibt die Figur stehen. */
  get isGlancing(): boolean {
    return this.glance !== null;
  }

  glanceAt(cell: Cell): void {
    this.glance = new ProbeGlance(centerOf(cell), this.isMotionReduced);
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.camera.resize(width, height, pixelRatio);
    this.camera.snap(this.cameraTarget(this.current));
    this.renderer.resize(this.camera, pixelRatio);
  }

  release(): void {
    this.renderer.release();
  }

  step(input: PlatformerInput): StageStep {
    const { state, events } = step(this.current, input, this.section.level);
    const hasReturned = this.current.fallSteps > 0 && state.fallSteps === 0;

    this.previous = this.current;
    this.current = state;
    this.countIdle(input, state);
    events.forEach((event: PlatformerEvent) => this.color(event));

    if (hasReturned) {
      // Kein Mittelwert zwischen Sturzstelle und Haltepunkt.
      this.previous = state;
      this.effects.clearTrail();
      this.companion = companionSpot(state);
      this.camera.snap(this.cameraTarget(state));
    }

    if (state.x >= this.section.lampsFromColumn) {
      this.darkness.lightLamps();
    }

    return { events, newlyFinishedHouses: this.finishHouses() };
  }

  /** Alles, was der Figur folgt: Effekte, Kamera, Farbe, Licht, Zwirn. */
  advance(blend: number, seconds: number): void {
    this.figure = {
      ...this.current,
      x: mix(this.previous.x, this.current.x, blend),
      y: mix(this.previous.y, this.current.y, blend),
    };

    if (this.figure.powers.shoes > 0 && this.isMoving && this.figure.fallSteps === 0) {
      this.effects.leaveTrail(this.figure);
    }

    this.effects.advance(seconds, this.figure.isBig);
    this.mask.advance(seconds);
    this.darkness.advance(seconds);
    this.camera.follow(this.cameraTarget(this.figure), seconds);
    this.advanceGlance(seconds);

    const spot = companionSpot(this.figure);
    const share = this.isMotionReduced ? 1 : 1 - Math.exp(-seconds / COMPANION_SECONDS);

    this.companion = {
      x: mix(this.companion.x, spot.x, share),
      y: mix(this.companion.y, spot.y, share),
    };
  }

  draw(blend: number, seconds: number, frameSeconds: number, iris: number, counter: Point): void {
    const critters = this.current.critters.map((critter: CritterState, index: number) => ({
      ...critter,
      x: mix(this.previous.critters[index]?.x ?? critter.x, critter.x, blend),
    }));

    this.renderer.render(
      {
        state: this.current,
        figure: this.figure,
        critters,
        companion: this.companion,
        finishedHouses: this.finishedHouses,
        counter,
        seconds,
        idleSeconds: this.idleSeconds,
        poseSeed: this.poseSeed,
        frameSeconds,
        iris,
      },
      this.camera,
      this.effects,
    );
  }

  /** Ein angezogener Faden ist nicht mehr dort, wo er im Level hing. */
  threadPosition(cell: Cell): Point {
    const pulled = this.previous.pulledThreads.find((thread: PulledThread) => thread.cell === cell);

    return pulled ?? centerOf(cell);
  }

  /** Lage auf dem Bildschirm in CSS-Pixeln. */
  toScreen(point: Point): Point {
    return {
      x: (point.x - this.camera.left) * this.camera.tileSize,
      y: (point.y - this.camera.top) * this.camera.tileSize,
    };
  }

  /** Was gespeichert wird. Kästchen mit Item und Kisten stehen beim nächsten Besuch wieder da. */
  finds(): SectionFinds {
    const { takenThreads, takenButtons, openedBoxes } = this.current;

    return {
      threads: [...takenThreads].map(keyOf),
      buttons: [...takenButtons].map(keyOf),
      boxes: [...openedBoxes].filter((box: Box) => box.content === 'threads').map(keyOf),
      crates: [],
    };
  }

  private countIdle(input: PlatformerInput, state: PlatformerState): void {
    const isBusy =
      input.run !== 0 ||
      input.isJumpHeld ||
      !state.isGrounded ||
      Math.abs(state.velocityX) > MOVING_SPEED;

    this.idleSeconds = isBusy ? 0 : this.idleSeconds + STEP_SECONDS;
  }

  private advanceGlance(seconds: number): void {
    if (this.glance === null) {
      return;
    }

    const { spot } = this.glance;

    this.camera.peek(spot.x, spot.y, this.glance.advance(seconds));

    if (this.glance.isOver) {
      this.glance = null;
    }
  }

  private color(event: PlatformerEvent): void {
    if (event.kind === 'thread' || (event.kind === 'box' && event.content === 'threads')) {
      this.mask.openThread(centerOf(event.cell));
    }
  }

  /** Häuser, in denen seit dem letzten Mal der letzte Faden gefunden wurde. */
  private finishHouses(): readonly House[] {
    const newlyFinished = this.section.houses.filter(
      (house: House) => !this.finishedHouses.has(house) && this.missingThreads(house) === 0,
    );

    for (const house of newlyFinished) {
      this.finishedHouses.add(house);
      this.mask.openHouse(house);
    }

    return newlyFinished;
  }

  private missingThreads(house: House): number {
    const { level } = this.section;
    const { takenThreads, openedBoxes } = this.current;
    const isInHouse = (cell: Cell): boolean => houseAt(this.section, cell.column) === house;
    const threads = level.threads.filter(
      (cell: Cell) => isInHouse(cell) && !takenThreads.has(cell),
    );
    const boxes = level.boxes.filter(
      (box: Box) => box.content === 'threads' && isInHouse(box) && !openedBoxes.has(box),
    );

    return threads.length + boxes.length * BOX_THREADS;
  }

  private showEarlierColors(): void {
    for (const cell of [...this.current.takenThreads, ...this.current.openedBoxes]) {
      this.mask.openThread(centerOf(cell), true);
    }

    for (const house of this.section.houses) {
      if (this.missingThreads(house) === 0) {
        this.finishedHouses.add(house);
        this.mask.openHouse(house, true);
      }
    }
  }

  private cameraTarget(state: PlatformerState): CameraTarget {
    return {
      x: state.x,
      y: state.y,
      facing: state.facing,
      isMoving: Math.abs(state.velocityX) > MOVING_SPEED,
      isGrounded: state.isGrounded,
    };
  }
}

export function centerOf(cell: Cell): Point {
  return { x: cell.column + 0.5, y: cell.row + 0.5 };
}

function companionSpot(state: PlatformerState): Point {
  return { x: state.x - state.facing * COMPANION_BEHIND, y: state.y - COMPANION_ABOVE };
}

function mix(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}
