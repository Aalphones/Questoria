import { ControlSurfaces, PlatformerControls } from '../events/platformer/controls';
import { Point } from '../events/platformer/effects';
import { FixedStepClock } from '../events/platformer/fixed-step';
import { Box, Cell } from '../events/platformer/level';
import { BOX_THREADS, PlatformerEvent, PlatformerInput } from '../events/platformer/physics';
import { FrameMeter } from './frame-meter';
import { ATELIER_ARRIVAL_COLUMN, DoorTarget, SECTION_IDS, SectionId, sectionOf } from './levels';
import { ProbeAudio } from './probe-audio';
import { FINALE_LINE, LINE_SECONDS, LineId, ProbeLine, nextLine } from './probe-lines';
import { ProbeMedia } from './probe-media';
import { ProbeMusic } from './probe-music';
import { ProbePalette, readProbePalette } from './probe-palette';
import { ProbeRecord } from './probe-record';
import { ProbeSounds } from './probe-sounds';
import { ProbeStage, centerOf } from './probe-stage';
import { ProbeVoices } from './probe-voices';
import {
  PLACE_OF,
  atelierLine,
  buttonBalance,
  foundButtons,
  foundThreads,
  furnish,
  isDoorHeld,
  isFinaleDue,
  repair,
  threadBalance,
  topUp,
} from './probe-state';
import {
  Furnishing,
  NO_FINDS,
  Piece,
  ProbeSave,
  cellsFor,
  keyOf,
  newSave,
  storeSave,
} from './probe-store';

/** Mehr Auflösung kostet auf dem Telefon Bilder, ohne dass man sie sieht. */
const MAX_PIXEL_RATIO = 2;
/** So lange bleibt die Sprechblase nach der Aufnahme noch stehen. */
const AFTER_VOICE_SECONDS = 0.5;
/** So lange schließt und öffnet sich die Blende an einer Tür. */
const IRIS_SECONDS = 0.35;
/** Höchstens so oft wird während des Spielens gespeichert. */
const SAVE_SECONDS = 1;
/** Die Sprechblase sitzt so weit über den Füßen. */
const BUBBLE_ROWS = 2;
const BUBBLE_MARGIN_PX = 8;
const IDLE_INPUT: PlatformerInput = { run: 0, isJumpHeld: false };

export interface ProbeElements {
  readonly host: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  /** Fadenzahl oben links, dorthin fliegen die Fäden. */
  readonly counter: HTMLElement;
  readonly bubble: HTMLElement;
  readonly controls: ControlSurfaces;
}

/** Was über dem Spiel liegt. Außer bei `play` steht die Schleife. */
export type ProbeScreen =
  | { readonly kind: 'play' }
  /** `gift`: so viele Fäden hat Zwirn beim Hereinkommen dazugelegt. */
  | { readonly kind: 'atelier'; readonly save: ProbeSave; readonly gift: number }
  | { readonly kind: 'finale'; readonly save: ProbeSave };

export interface ProbeCounts {
  /** Was Romy gerade besitzt. */
  readonly threads: number;
  readonly buttons: number;
  /** Was sie unterwegs gefunden hat, auch wenn es ausgegeben ist. */
  readonly foundThreads: number;
  readonly foundButtons: number;
}

export interface ProbeHandlers {
  readonly countsChanged: (counts: ProbeCounts) => void;
  /** `null` heißt: niemand spricht. */
  readonly lineChanged: (line: ProbeLine | null) => void;
  readonly screenChanged: (screen: ProbeScreen) => void;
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
  private readonly audio: ProbeAudio;
  private readonly sounds: ProbeSounds;
  private readonly music: ProbeMusic;
  private readonly record: ProbeRecord;
  private readonly voices: ProbeVoices;
  /** Damit die Zeile im Atelier nur einmal erklingt, auch wenn sich der Raum ändert. */
  private roomLine: LineId | null = null;
  private readonly isMotionReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly controls: PlatformerControls;
  private readonly resizeObserver = new ResizeObserver(() => this.resize());
  private readonly detachControls: () => void;
  private readonly meter: FrameMeter | null;
  private readonly palette: ProbePalette;

  private stage: ProbeStage;
  private counterPosition: Point = { x: 0, y: 0 };
  /** Höher rückt die Sprechblase nicht, sonst verdeckt sie Fadenzahl und Pausenknopf. */
  private bubbleTop = BUBBLE_MARGIN_PX;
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
  /** Die Schleife der Musik im Atelier, nur mit Plattenspieler. */
  private roomFrameHandle: number | null = null;

  constructor(
    private readonly elements: ProbeElements,
    private readonly context: CanvasRenderingContext2D,
    private readonly handlers: ProbeHandlers,
    private save: ProbeSave,
    private readonly media: ProbeMedia,
    isMeasuring: boolean,
  ) {
    this.audio = new ProbeAudio(save.isSoundOn);
    this.sounds = new ProbeSounds(this.audio);
    this.music = new ProbeMusic(this.audio, save.isMusicOn);
    this.record = new ProbeRecord(this.audio, save.isMusicOn);
    this.voices = new ProbeVoices(this.audio, (id: LineId) => media.recording(id));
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

    if (save.isInAtelier) {
      this.openAtelier();
    }
  }

  /** Im Atelier läuft nicht das Spiel, sondern höchstens der Plattenspieler. */
  play(): void {
    if (this.save.isInAtelier) {
      this.playRoomMusic();

      return;
    }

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

    this.stopRoomMusic();
    this.music.hush();
    this.voices.stop();
    this.controls.releaseAll();
    this.store();
  }

  /** Alles von vorn, nur die Wahl zu Ton und Musik bleibt. */
  restart(): void {
    this.save = newSave(this.save.isSoundOn, this.save.isMusicOn);
    this.voices.stop();
    this.roomLine = null;
    this.runSeconds = 0;
    this.passage = null;
    this.openingSeconds = 0;
    this.stopRoomMusic();
    this.music.restart();
    this.handlers.screenChanged({ kind: 'play' });
    this.endLine();
    this.enter('roofs', null);
    this.reportCounts();
    this.store();
  }

  setMusicOn(isMusicOn: boolean): void {
    this.save = { ...this.save, isMusicOn };
    this.music.setOn(isMusicOn);
    this.record.setOn(isMusicOn);
    this.store();
  }

  setSoundOn(isSoundOn: boolean): void {
    this.save = { ...this.save, isSoundOn };
    this.audio.setOn(isSoundOn);
    this.store();
  }

  /** Nachgeladene Bilder gelten ab dem nächsten Bild. */
  refreshArt(): void {
    this.stage.release();
    this.resize();
  }

  repairPiece(piece: Piece): void {
    const repaired = repair(this.save, piece);

    if (repaired === this.save) {
      return;
    }

    // Die Zeile zum Stück spricht das Atelier, im Spiel käme sie sonst noch einmal.
    this.save = { ...repaired, saidLines: [...repaired.saidLines, piece] };
    this.audio.unlock();
    this.sounds.playHouse(piece === 'umbrella' ? 0 : 1);
    this.showRoomChange();
  }

  furnishRoom(item: Furnishing): void {
    const furnished = furnish(this.save, item);

    if (furnished === this.save) {
      return;
    }

    this.save = furnished;
    this.audio.unlock();
    this.sounds.playHouse(2);
    this.showRoomChange();
    this.playRoomMusic();
  }

  /** Durch die Tür des Ateliers: hinaus auf das Dach oder, wenn alles geschafft ist, zum Schluss. */
  leaveAtelier(): void {
    if (!this.save.isInAtelier || isDoorHeld(this.save)) {
      return;
    }

    if (isFinaleDue(this.save)) {
      this.handlers.screenChanged({ kind: 'finale', save: this.save });
      void this.voices.say(FINALE_LINE.id);

      return;
    }

    this.exitAtelier();
  }

  /** „Weiter spielen“ nach dem Schluss. */
  finishFinale(): void {
    this.save = { ...this.save, isFinaleSeen: true };
    this.exitAtelier();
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
    // Immer lesen: ein Tipp während des Kamerablicks soll danach nicht nachspringen.
    const input = this.controls.read();
    const { events, newlyFinishedHouses } = this.stage.step(
      this.stage.isGlancing ? IDLE_INPUT : input,
    );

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
      // Gespeichert wird der Platz vor der Tür: dort steht Romy, wenn sie wieder herauskommt.
      this.arrive({ to: 'roofs', arrivalColumn: ATELIER_ARRIVAL_COLUMN });
      this.openAtelier();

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

  private hasFinished(id: SectionId): boolean {
    return this.save.finishedSections.includes(id);
  }

  // ── Atelier ────────────────────────────────────────────────────────────────

  private openAtelier(): void {
    const giftedBefore = this.save.giftedThreads;

    this.save = { ...topUp(this.save), isInAtelier: true };
    this.pause();
    this.handlers.screenChanged({
      kind: 'atelier',
      save: this.save,
      gift: this.save.giftedThreads - giftedBefore,
    });
    this.reportCounts();
    this.roomLine = null;
    this.sayRoomLine();
    this.playRoomMusic();
  }

  private sayRoomLine(): void {
    const line = atelierLine(this.save);

    if (line === null || line.id === this.roomLine) {
      return;
    }

    this.roomLine = line.id;
    void this.voices.say(line.id);
  }

  private exitAtelier(): void {
    const { newPiece } = this.save;

    this.stopRoomMusic();
    this.music.hush();
    this.voices.stop();
    this.save = { ...this.save, isInAtelier: false, newPiece: null };
    this.handlers.screenChanged({ kind: 'play' });
    this.arrive({ to: 'roofs', arrivalColumn: ATELIER_ARRIVAL_COLUMN });

    if (newPiece !== null) {
      this.glanceAtPlace(PLACE_OF[newPiece]);
    }

    this.play();
  }

  /** Mit einer neuen Kraft schaut die Kamera kurz zu dem Ort, den sie öffnet. */
  private glanceAtPlace(place: SectionId): void {
    const { level, doorTargets } = this.stage.section;
    const door = level.doors[doorTargets.findIndex((target: DoorTarget) => target.to === place)];

    if (door !== undefined) {
      this.stage.glanceAt(door);
    }
  }

  private showRoomChange(): void {
    this.store();
    this.handlers.screenChanged({ kind: 'atelier', save: this.save, gift: 0 });
    this.reportCounts();
    this.sayRoomLine();
  }

  private playRoomMusic(): void {
    if (this.roomFrameHandle !== null || !this.save.furniture.includes('player')) {
      return;
    }

    const playOn = (): void => {
      this.record.advance();
      this.roomFrameHandle = requestAnimationFrame(playOn);
    };

    this.roomFrameHandle = requestAnimationFrame(playOn);
  }

  private stopRoomMusic(): void {
    if (this.roomFrameHandle !== null) {
      cancelAnimationFrame(this.roomFrameHandle);
      this.roomFrameHandle = null;
      this.record.hush();
    }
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

    return new ProbeStage(
      section,
      this.context,
      this.palette,
      this.isMotionReduced,
      {
        respawn: checkpoint,
        skills: this.save.skills,
        finds: this.save.finds[id] ?? NO_FINDS,
        areLampsLit: this.hasFinished(id),
      },
      this.media,
    );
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
        threads: foundThreads(this.save),
        finishedHouses: this.stage.finishedHouseCount,
        skills: this.save.skills,
      },
      new Set(this.save.saidLines),
    );

    const isBusy = this.passage !== null || this.openingSeconds > 0 || this.stage.isGlancing;

    if (line === undefined || isBusy) {
      return;
    }

    this.save = { ...this.save, saidLines: [...this.save.saidLines, line.id] };
    this.lineSeconds = LINE_SECONDS;
    this.handlers.lineChanged(line);
    this.moveBubble();
    void this.voices.say(line.id).then((seconds: number | null) => {
      if (seconds !== null && this.lineSeconds > 0) {
        this.lineSeconds = Math.max(this.lineSeconds, seconds + AFTER_VOICE_SECONDS);
      }
    });
  }

  private endLine(): void {
    this.lineSeconds = 0;
    this.handlers.lineChanged(null);
  }

  /**
   * Die Blase folgt der Figur und bleibt dabei ganz im Bild. Oben weicht sie Fadenzahl und
   * Pausenknopf zur Seite aus, statt sich über die Figur zu schieben. Reicht die Breite dafür
   * nicht, bleibt sie unter beiden.
   */
  private moveBubble(): void {
    const { x, y } = this.stage.figurePosition;
    const spot = this.stage.toScreen({ x, y: y - BUBBLE_ROWS });
    const width = this.elements.canvas.clientWidth;
    const { counter, bubble } = this.elements;
    // Der Pausenknopf gegenüber ist schmaler als die Fadenzahl, ein Maß genügt für beide Seiten.
    const cornerWidth = counter.offsetLeft + counter.offsetWidth + BUBBLE_MARGIN_PX;
    const fitsBetween = bubble.offsetWidth <= width - 2 * cornerWidth;
    const isHigh = spot.y - bubble.offsetHeight < this.bubbleTop;
    const side = fitsBetween && isHigh ? cornerWidth : BUBBLE_MARGIN_PX;
    const top = fitsBetween ? BUBBLE_MARGIN_PX : this.bubbleTop;

    bubble.style.transform = `translate(clamp(${side}px, calc(${spot.x}px - 50%), calc(${width - side}px - 100%)), max(${top}px, calc(${spot.y}px - 100%)))`;
  }

  // ── Zählen und Speichern ───────────────────────────────────────────────────

  private reportCounts(): void {
    this.rememberFinds();
    this.handlers.countsChanged({
      threads: threadBalance(this.save),
      buttons: buttonBalance(this.save),
      foundThreads: foundThreads(this.save),
      foundButtons: foundButtons(this.save),
    });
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
    this.bubbleTop = counterBounds.bottom - canvasBounds.top + BUBBLE_MARGIN_PX;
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
