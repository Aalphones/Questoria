import { ControlSurfaces, PlatformerControls } from '../events/platformer/controls';
import { FixedStepClock } from '../events/platformer/fixed-step';
import { Box, Cell } from '../events/platformer/level';
import { BOX_THREADS, PlatformerEvent } from '../events/platformer/physics';
import { Skills } from '../events/platformer/skills';
import { FrameMeter } from './frame-meter';
import { ATELIER_ARRIVAL_COLUMN, DoorTarget, SECTION_IDS, SectionId, sectionOf } from './levels';
import { ProbeAudio } from './probe-audio';
import { Point } from './probe-effects';
import { LINE_SECONDS, ProbeLine, nextLine } from './probe-lines';
import { ProbeMusic } from './probe-music';
import { ProbePalette, readProbePalette } from './probe-palette';
import { ProbeSounds } from './probe-sounds';
import { ProbeStage, centerOf } from './probe-stage';
import { NO_FINDS, ProbeSave, cellsFor, keyOf, newSave, storeSave } from './probe-store';

/** Mehr Auflösung kostet auf dem Telefon Bilder, ohne dass man sie sieht. */
const MAX_PIXEL_RATIO = 2;
/** So lange schließt und öffnet sich die Blende an einer Tür. */
const IRIS_SECONDS = 0.35;
/** Höchstens so oft wird während des Spielens gespeichert. */
const SAVE_SECONDS = 1;
/** Die Sprechblase sitzt so weit über den Füßen. */
const BUBBLE_ROWS = 2;
const BUBBLE_MARGIN_PX = 8;

export interface ProbeElements {
  readonly host: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  /** Fadenzahl oben links, dorthin fliegen die Fäden. */
  readonly counter: HTMLElement;
  readonly bubble: HTMLElement;
  readonly controls: ControlSurfaces;
}

export interface ProbeHandlers {
  readonly threadsChanged: (count: number) => void;
  readonly buttonsChanged: (count: number) => void;
  /** `null` heißt: niemand spricht. */
  readonly lineChanged: (line: ProbeLine | null) => void;
  /** Romy ist im Atelier, die Schleife steht bis `leaveAtelier`. */
  readonly atelierEntered: () => void;
  readonly pauseRequested: () => void;
  readonly touchDetected: () => void;
  readonly keyboardDetected: () => void;
  readonly measured: (summary: string) => void;
}

interface Passage {
  readonly target: DoorTarget;
  seconds: number;
}

/**
 * Spielschleife des Probestücks über alle Abschnitte. Läuft ohne Signale, damit nicht jedes
 * Bild die Änderungserkennung anstößt; nach außen geht nur, was die Oberfläche zeigt.
 */
export class ProbeGame {
  private readonly clock = new FixedStepClock();
  private readonly audio = new ProbeAudio();
  private readonly sounds = new ProbeSounds(this.audio);
  private readonly music: ProbeMusic;
  private readonly isMotionReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly controls: PlatformerControls;
  private readonly resizeObserver = new ResizeObserver(() => this.resize());
  private readonly detachControls: () => void;
  private readonly meter: FrameMeter | null;
  private readonly palette: ProbePalette;

  private stage: ProbeStage;
  private counterPosition: Point = { x: 0, y: 0 };
  /** `null`, solange die Schleife steht. */
  private frameHandle: number | null = null;
  private lastFrameTime: number | null = null;
  private playedSeconds = 0;
  private runSeconds = 0;
  private secondsSinceSave = 0;
  private hasUnsavedFinds = false;
  /** Hinter dieser Tür geht es weiter, sobald die Blende zu ist. */
  private passage: Passage | null = null;
  /** Restzeit der sich öffnenden Blende. */
  private openingSeconds = 0;
  private lineSeconds = 0;

  constructor(
    private readonly elements: ProbeElements,
    private readonly context: CanvasRenderingContext2D,
    private readonly handlers: ProbeHandlers,
    private save: ProbeSave,
    isMeasuring: boolean,
  ) {
    this.music = new ProbeMusic(this.audio, save.isMusicOn);
    this.meter = isMeasuring ? new FrameMeter() : null;
    this.palette = readProbePalette(elements.host);
    this.stage = this.createStage(save.section, save.respawn);
    this.controls = new PlatformerControls({
      isPlaying: () => this.frameHandle !== null,
      pauseRequested: handlers.pauseRequested,
      touchDetected: handlers.touchDetected,
      keyboardDetected: handlers.keyboardDetected,
      gestureMade: () => this.audio.unlock(),
    });
    this.detachControls = this.controls.attach(elements.controls);
    this.resizeObserver.observe(elements.canvas);
    this.resize();
    this.reportCounts();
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

  /** Auch bei verdecktem Tab und vor dem Neuladen: danach ist alles gespeichert. */
  pause(): void {
    if (this.frameHandle !== null) {
      cancelAnimationFrame(this.frameHandle);
      this.frameHandle = null;
    }

    this.music.hush();
    this.controls.releaseAll();
    this.store();
  }

  /** Alles von vorn, nur die Musikwahl bleibt. */
  restart(): void {
    this.save = newSave(this.save.isMusicOn);
    this.runSeconds = 0;
    this.passage = null;
    this.openingSeconds = 0;
    this.music.restart();
    this.endLine();
    this.enter('roofs', null);
    this.reportCounts();
    this.store();
  }

  setMusicOn(isMusicOn: boolean): void {
    this.save = { ...this.save, isMusicOn };
    this.music.setOn(isMusicOn);
    this.store();
  }

  /** @param repaired Was Romy dort geflickt hat. */
  leaveAtelier(repaired: Partial<Skills>): void {
    this.save = { ...this.save, skills: { ...this.save.skills, ...repaired } };
    this.arrive({ to: 'roofs', arrivalColumn: ATELIER_ARRIVAL_COLUMN });
    this.play();
  }

  get skills(): Skills {
    return this.save.skills;
  }

  hasFinished(id: SectionId): boolean {
    return this.save.finishedSections.includes(id);
  }

  destroy(): void {
    this.pause();
    this.detachControls();
    this.resizeObserver.disconnect();
    this.stage.release();
    this.audio.close();
  }

  private readonly frame = (time: number): void => {
    this.frameHandle = requestAnimationFrame(this.frame);

    // Das erste Bild nach einer Pause hat keine Dauer, sonst zählte die Pause mit.
    const frameSeconds = this.lastFrameTime === null ? 0 : (time - this.lastFrameTime) / 1000;

    this.lastFrameTime = time;

    const blend = this.clock.advance(frameSeconds, this.runStep);

    this.playedSeconds += frameSeconds;
    this.stage.advance(blend, frameSeconds);
    this.music.advance(this.stage.isMoving, this.stage.state.powers.shoes > 0);
    this.speak(frameSeconds);
    this.draw(blend, frameSeconds);
    this.storeSometimes(frameSeconds);
    this.measure(frameSeconds);
    this.advancePassage(frameSeconds);
  };

  private readonly runStep = (): void => {
    const { events, newlyFinishedHouses } = this.stage.step(this.controls.read());

    events.forEach((event: PlatformerEvent) => this.react(event));
    this.playSounds(events);

    for (const house of newlyFinishedHouses) {
      this.sounds.playHouse(this.stage.section.houses.indexOf(house));
    }
  };

  /** Drei Kisten brechen in einem Schritt: derselbe Klang zählt nur einmal. */
  private playSounds(events: readonly PlatformerEvent[]): void {
    const played = new Set<PlatformerEvent['kind']>();

    for (const event of events) {
      if (!played.has(event.kind)) {
        played.add(event.kind);
        this.sounds.play(event);
      }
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
      case 'crate':
        effects.burst('splinter', centerOf(event.cell));
        break;
      case 'power':
        effects.burst('spark', { x: state.x, y: state.y - 0.7 });
        break;
      case 'fold':
        effects.burst('dust', state);
        break;
      case 'button':
        effects.burst('spark', centerOf(event.cell));
        this.hasUnsavedFinds = true;
        this.reportCounts();
        break;
      case 'checkpoint':
        this.store();
        break;
      case 'door':
        this.passThrough(event.cell);
        break;
      case 'fall':
      case 'bridge':
      case 'powerEnd':
        break;
    }
  }

  private collectThreads(from: Point, count: number): void {
    this.stage.effects.sendThreads(this.stage.toScreen(from), count);
    this.hasUnsavedFinds = true;
    this.reportCounts();
  }

  // ── Türen und Abschnitte ───────────────────────────────────────────────────

  private passThrough(door: Cell): void {
    const { id, level, doorTargets } = this.stage.section;
    const index = level.doors.indexOf(door);
    const target = doorTargets[index];

    if (target === undefined) {
      return;
    }

    const isLastDoor = index === level.doors.length - 1;

    if (isLastDoor && !this.hasFinished(id)) {
      this.save = { ...this.save, finishedSections: [...this.save.finishedSections, id] };
    }

    this.endLine();
    this.passage = { target, seconds: 0 };
  }

  private advancePassage(frameSeconds: number): void {
    this.openingSeconds = Math.max(this.openingSeconds - frameSeconds, 0);

    if (this.passage === null) {
      return;
    }

    this.passage.seconds += frameSeconds;

    if (this.passage.seconds < IRIS_SECONDS && !this.isMotionReduced) {
      return;
    }

    const { target } = this.passage;

    this.passage = null;

    if (target.to === 'atelier') {
      // Neuladen im Atelier führt vor dessen Tür zurück, nicht in sie hinein.
      this.arrive({ to: 'roofs', arrivalColumn: ATELIER_ARRIVAL_COLUMN });
      this.pause();
      this.handlers.atelierEntered();

      return;
    }

    this.arrive(target);
  }

  private arrive({ to, arrivalColumn }: DoorTarget): void {
    if (to === 'atelier') {
      return;
    }

    const checkpoint = sectionOf(to).level.checkpoints.find(
      (cell: Cell) => cell.column === arrivalColumn,
    );

    this.rememberFinds();
    this.enter(to, checkpoint === undefined ? null : keyOf(checkpoint));
    this.openingSeconds = this.isMotionReduced ? 0 : IRIS_SECONDS;
    this.store();
  }

  private enter(id: SectionId, respawn: string | null): void {
    const previous = this.stage;

    this.stage = this.createStage(id, respawn);
    previous.release();
    this.clock.reset();
    this.resize();
  }

  private createStage(id: SectionId, respawn: string | null): ProbeStage {
    const section = sectionOf(id);
    const [checkpoint] = cellsFor(section.level.checkpoints, respawn === null ? [] : [respawn]);

    return new ProbeStage(section, this.context, this.palette, this.isMotionReduced, {
      respawn: checkpoint,
      skills: this.save.skills,
      finds: this.save.finds[id] ?? NO_FINDS,
      areLampsLit: this.hasFinished(id),
    });
  }

  // ── Sprechen ───────────────────────────────────────────────────────────────

  private speak(frameSeconds: number): void {
    if (this.stage.isMoving) {
      this.runSeconds += frameSeconds;
    }

    if (this.lineSeconds > 0) {
      this.lineSeconds -= frameSeconds;
      this.moveBubble();

      if (this.lineSeconds <= 0) {
        this.endLine();
      }

      return;
    }

    const line = nextLine(
      {
        section: this.stage.section.id,
        column: this.stage.figurePosition.x,
        runSeconds: this.runSeconds,
        threads: this.countThreads(),
        finishedHouses: this.stage.finishedHouseCount,
        skills: this.save.skills,
      },
      new Set(this.save.saidLines),
    );

    if (line === undefined || this.passage !== null || this.openingSeconds > 0) {
      return;
    }

    this.save = { ...this.save, saidLines: [...this.save.saidLines, line.id] };
    this.lineSeconds = LINE_SECONDS;
    this.handlers.lineChanged(line);
    this.moveBubble();
  }

  private endLine(): void {
    this.lineSeconds = 0;
    this.handlers.lineChanged(null);
  }

  /** Die Blase folgt der Figur und bleibt dabei ganz im Bild. */
  private moveBubble(): void {
    const { x, y } = this.stage.figurePosition;
    const spot = this.stage.toScreen({ x, y: y - BUBBLE_ROWS });
    const width = this.elements.canvas.clientWidth;
    const margin = `${BUBBLE_MARGIN_PX}px`;

    this.elements.bubble.style.transform = `translate(clamp(${margin}, calc(${spot.x}px - 50%), calc(${width}px - 100% - ${margin})), max(${margin}, calc(${spot.y}px - 100%)))`;
  }

  // ── Zählen und Speichern ───────────────────────────────────────────────────

  private reportCounts(): void {
    this.rememberFinds();
    this.handlers.threadsChanged(this.countThreads());
    this.handlers.buttonsChanged(
      SECTION_IDS.reduce(
        (sum: number, id: SectionId) => sum + (this.save.finds[id]?.buttons.length ?? 0),
        0,
      ),
    );
  }

  private countThreads(): number {
    return SECTION_IDS.reduce((sum: number, id: SectionId) => {
      const finds = this.save.finds[id] ?? NO_FINDS;

      return sum + finds.threads.length + finds.boxes.length * BOX_THREADS;
    }, 0);
  }

  private rememberFinds(): void {
    this.save = {
      ...this.save,
      finds: { ...this.save.finds, [this.stage.section.id]: this.stage.finds() },
    };
  }

  private store(): void {
    const { section, state } = this.stage;

    this.rememberFinds();
    this.save = {
      ...this.save,
      section: section.id,
      respawn: state.respawn === section.level.start ? null : keyOf(state.respawn),
    };
    storeSave(this.save);
    this.hasUnsavedFinds = false;
    this.secondsSinceSave = 0;
  }

  private storeSometimes(frameSeconds: number): void {
    this.secondsSinceSave += frameSeconds;

    if (this.hasUnsavedFinds && this.secondsSinceSave > SAVE_SECONDS) {
      this.store();
    }
  }

  // ── Bild ───────────────────────────────────────────────────────────────────

  private draw(blend: number, frameSeconds: number): void {
    let iris = this.openingSeconds / IRIS_SECONDS;

    if (this.passage !== null) {
      iris = Math.min(this.passage.seconds / IRIS_SECONDS, 1);
    }

    this.stage.draw(blend, this.playedSeconds, frameSeconds, iris, this.counterPosition);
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
    const width = Math.round(canvasBounds.width * pixelRatio);
    const height = Math.round(canvasBounds.height * pixelRatio);

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    this.counterPosition = {
      x: counterBounds.left - canvasBounds.left + counterBounds.height / 2,
      y: counterBounds.top - canvasBounds.top + counterBounds.height / 2,
    };
    this.stage.resize(canvasBounds.width, canvasBounds.height, pixelRatio);

    // Das Ändern der Größe leert die Fläche. Steht die Schleife, zeichnet es sonst niemand neu.
    this.draw(1, 0);
  }
}

/** So viele Fäden und Knöpfe gibt es in allen Abschnitten zusammen. */
export function countAllFinds(): { readonly threads: number; readonly buttons: number } {
  const levels = SECTION_IDS.map((id: SectionId) => sectionOf(id).level);

  return {
    threads: levels.reduce((sum: number, level) => {
      const boxes = level.boxes.filter((box: Box) => box.content === 'threads');

      return sum + level.threads.length + boxes.length * BOX_THREADS;
    }, 0),
    buttons: levels.reduce((sum: number, level) => sum + level.buttons.length, 0),
  };
}
