import type {PhysicsCue} from '../../../services/physics/contact-feedback';
import { PlatformerDynamicLayer } from './dynamic-layer';
import type { PlatformerPhysicsProfile } from './dynamic-profile';
import type { PlatformerMagicEffect } from '../../../models/gesture.types';
import { PlatformerLine, SoundEvent } from '../../../models/content.types';
import type { CityPerks } from '../../../services/perks.rules';
import { ClimbColors } from './climb-colors';
import { ClimbLook, ClimbSegment, firstImageUrls } from './climb-look';
import {
  ClimbSave,
  climbSave,
  startOptions,
  withAnswer,
} from './climb-progress';
import { AssistedRun, ControlSurfaces, PlatformerControls } from './controls';
import { Point, centerOf } from './effects';
import { FixedStepClock } from './fixed-step';
import { AnswerBlock, Gate, gateAround } from './gates';
import { Cell, Level } from './level';
import { LookImages } from './look-images';
import { BOX_THREADS, PlatformerEvent, applyMagic, helpAcross, returnToCheckpoint } from './physics';
import { AnswerLabels, PlatformerRenderer } from './platformer-renderer';
import { PlatformerStage } from './platformer-stage';
import { RouteLines } from './route-lines';
import { SegmentColors } from './segment-colors';
import { Skills } from './skills';

/** Mehr Auflösung kostet auf dem Telefon Bilder, ohne dass man sie sieht. */
const MAX_PIXEL_RATIO = 2;
/** So lange ist die Tür nach dem Betreten noch zu sehen. */
const ARRIVAL_SECONDS = 0.5;

export interface PlatformerElements {
  readonly canvas: HTMLCanvasElement;
  readonly context: CanvasRenderingContext2D;
  /** Vorrat oben rechts, dorthin fliegen die Fäden. */
  readonly stock: HTMLElement;
  /** Sprechblase, sie folgt dem Begleiter. Ob sie zu sehen ist, entscheidet die Oberfläche. */
  readonly controls: ControlSurfaces;
}

export interface PlatformerSetup {
  readonly level: Level;
  readonly labels: AnswerLabels;
  readonly colors: ClimbColors;
  readonly look: ClimbLook;
  readonly lines: readonly PlatformerLine[];
  readonly save: ClimbSave;
  /** Knöpfe und Fundstücke dieser Mission aus früheren Läufen. */
  readonly foundBefore: readonly string[];
  readonly skills: Skills;
  readonly perks: CityPerks;
  readonly physics?: PlatformerPhysicsProfile;
  readonly requireArtwork?:boolean;
  readonly controlArtUrls?:readonly string[];
  readonly assetUrl?: (id:string)=>string|null;
}

export interface GateAnswer {
  readonly gate: Gate;
  readonly answer: number;
  readonly isCorrect: boolean;
}

export interface PlatformerHandlers {
  readonly findsChanged: (current: ClimbSave) => void;
  /** Das geschlossene Tor, vor dem die Figur steht. */
  readonly gateChanged: (gate: Gate | null) => void;
  readonly answered: (answer: GateAnswer) => void;
  readonly lineReached: (line: PlatformerLine) => void;
  /** Alle Fäden dieser Abschnitte sind gesammelt, ihre Farbe ist zurück. */
  readonly segmentsFinished: (segments: readonly ClimbSegment[]) => void;
  /** Haltepunkt, Antwort oder Ziel, sonst wird nichts gesichert. */
  readonly progressMade: (save: ClimbSave) => void;
  /** Die Figur ist durch die Tür. */
  readonly finished: () => void;
  readonly pauseRequested: () => void;
  readonly sounded: (event: SoundEvent) => void;
  readonly physicalSound?: (cues:readonly PhysicsCue[])=>void;
  readonly stopPhysicalSound?:()=>void;
  readonly touchDetected: () => void;
  readonly keyboardDetected: () => void;
  readonly gamepad?: () => Gamepad | null;
  readonly gamepadActive?: () => boolean;
  readonly physicsReset?: () => void;
  readonly positionChanged?: (column: number) => void;
  readonly contextChanged?:(available:boolean)=>void;
  readonly assistChanged?: (state: AssistedRun) => void;
}

/**
 * Spielschleife eines Kletterlevels. Läuft ohne Signale, damit nicht jedes Bild die
 * Änderungserkennung anstößt. Nach außen geht nur, was die Oberfläche zeigt.
 */
export class PlatformerGame {
  private readonly clock = new FixedStepClock();
  private readonly stage: PlatformerStage;
  private readonly renderer: PlatformerRenderer;
  private readonly images = new LookImages((url: string) => this.renderer.refresh(url));
  /** `null`, wenn das Level keine Abschnitte nennt: dann ist alles von Anfang an farbig. */
  private readonly segmentColors: SegmentColors | null;
  private readonly lines: RouteLines;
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
  private width = 0;
  private reportedColumn = -1;
  /** Abschnitte, deren Fassade noch niemand angefordert hat. */
  private waitingSegments: readonly ClimbSegment[];
  /** Vor den ersten Bildern und nach dem Verlassen zeichnet nichts. */
  private canDraw = false;
  private isDestroyed = false;
  /** The first play preserves only actual held movement received during asset load. */
  private acceptInitialMovement = true;

  constructor(
    private readonly elements: PlatformerElements,
    private readonly setup: PlatformerSetup,
    private readonly handlers: PlatformerHandlers,
  ) {
    const { level, save, foundBefore, skills, perks, colors, labels, look, lines } = setup;
    const isMotionReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.save = save;
    this.stage = new PlatformerStage(
      level,
      {
        ...startOptions(level, save, foundBefore),
        skills,
        powerSeconds: perks.powerSeconds?.amount,
      },
      look.companion !== null,
      isMotionReduced,
    );
    this.lines = new RouteLines(
      lines,
      save.checkpoint === null ? null : this.stage.state.respawn.column,
    );
    this.waitingSegments = look.segments.filter(
      ({ facadeUrl }: ClimbSegment) => facadeUrl !== null,
    );
    this.segmentColors =
      look.segments.length === 0
        ? null
        : new SegmentColors(
            level,
            look.segments,
            this.stage.state,
            isMotionReduced,
            perks.colorRadius?.amount ?? 0,
          );
    this.renderer = new PlatformerRenderer(elements.context, {
      level,
      labels,
      colors,
      look,
      images: this.images,
      mask: this.segmentColors?.mask ?? null,
      naturalSurfaces:setup.requireArtwork,
      isMotionReduced,
    });
    this.controls = new PlatformerControls({
      isPlaying: () => this.frameHandle !== null,
      isPreparing: () => this.acceptInitialMovement && !this.isDestroyed,
      pauseRequested: () => {
        this.acceptInitialMovement = false;
        handlers.pauseRequested();
      },
      touchDetected: handlers.touchDetected,
      keyboardDetected: handlers.keyboardDetected,
      // Die Freigabe des Browsers für Ton holt sich `AudioOutputService` selbst.
      gestureMade: () => undefined,
      assistChanged: handlers.assistChanged,
      heroScreenX: () => elements.canvas.getBoundingClientRect().left + this.stage.toScreen(this.stage.state).x,
    });
    this.detachControls = this.controls.attach(elements.controls);
    this.resizeObserver.observe(elements.canvas);
    this.resizeObserver.observe(elements.stock);
    this.resize();
  }

  /** Lädt, was das erste Bild zeigt, und zeichnet es. */
  async prepare(): Promise<void> {
    const p=this.setup.physics;
    if(p){
      const layer=await PlatformerDynamicLayer.create(p,this.setup.level,this.setup.assetUrl!,this.save['platformerPhysics'],undefined,this.stage.state.respawn);
      if(this.isDestroyed){layer.dispose();return;}
      this.stage.dynamic=layer;
    }
    const art=p?.art.flatMap(a=>[a.sprite,a.reaction].filter((id):id is string=>!!id).map(id=>this.setup.assetUrl?.(id)).filter((url):url is string=>!!url))??[];
    const first=[...firstImageUrls(this.setup.look),...this.takeNearFacades(),...art,...(this.setup.controlArtUrls??[])];
    const required=this.setup.requireArtwork?[...new Set([...first,...this.setup.look.segments.flatMap(segment=>segment.facadeUrl??[])])]:first;
    await this.images.loadFirst(required);
    if(this.setup.requireArtwork&&!this.isDestroyed&&required.some(url=>!this.images.image(url))) {
      throw new Error('Registered platform artwork could not be loaded');
    }

    if (!this.isDestroyed) {
      this.canDraw = true;
      this.draw(1);
      this.reportPosition();
    }
  }

  /** Wirkt unmittelbar in der selben Bühne; keine zweite Level- oder Kollisionsengine. */
  castMagic(effect: PlatformerMagicEffect, feedback = true): void {
    this.stage.place(applyMagic(this.stage.state, this.setup.level, effect));
    if (feedback) {
      const source = { x: this.stage.state.x, y: this.stage.state.y - .7 };
      this.stage.effects.burst('magic', source);
      this.stage.effects.wave('magic', source);
      if (effect.kind === 'bridge') {
        for (const cell of effect.cells) {
          this.stage.effects.wave('magic', centerOf(cell));
        }
      }
    }
    this.draw(1);
  }

  /** So viele CSS-Pixel am oberen Rand liegen Frage und Meldungen über dem Bild. */
  coverTop(pixels: number): void {
    this.stage.camera.coveredTop = pixels;
  }

  play(): void {
    if (this.frameHandle !== null) {
      return;
    }

    if (!this.acceptInitialMovement) this.controls.releaseAll();
    this.acceptInitialMovement = false;
    this.clock.reset();
    this.lastFrameTime = null;
    this.frameHandle = requestAnimationFrame(this.frame);
  }

  pause(): void {
    this.handlers.stopPhysicalSound?.();
    this.acceptInitialMovement = false;
    if (this.frameHandle !== null) {
      cancelAnimationFrame(this.frameHandle);
      this.frameHandle = null;
    }

    this.controls.releaseAll();
  }

  setAssistedMode(enabled: boolean): void {
    this.controls.setAssistedMode(enabled);
  }

  setFingerMode(enabled: boolean, resetInputs = true): void {
    this.controls.setFingerMode(enabled, resetInputs);
  }

  reverseAssistedRun(): void {
    this.controls.reverseAssistedRun();
  }

  toggleAssistedRun(): void {
    this.controls.toggleAssistedRun();
  }

  /** „Hilf mir rüber“ */
  help(): void {
    this.controls.stopAssistedRun();
    if(this.stage.dynamic){
      for(const point of this.stage.dynamic.hintPoints())this.stage.effects.wave('magic',point);
      return;
    }
    this.stage.place(helpAcross(this.stage.state, this.setup.level));
  }

  returnToCheckpoint(): void {
    if (this.stage.state.door === null) {
      this.controls.stopAssistedRun();
      this.stage.dynamic?.restore();
      this.stage.place(returnToCheckpoint(this.stage.state));
    }
  }

  destroy(): void {
    if(this.isDestroyed)return;
    this.pause();
    this.isDestroyed = true;
    this.canDraw = false;
    this.detachControls();
    this.resizeObserver.disconnect();
    this.stage.dynamic?.dispose();
    this.renderer.release();
    this.segmentColors?.mask.release();
    this.images.release();
  }

  private readonly frame = (time: number): void => {
    this.frameHandle = requestAnimationFrame(this.frame);

    // Das erste Bild nach einer Pause hat keine Dauer, sonst zählte die Pause mit.
    const frameSeconds = this.lastFrameTime === null ? 0 : (time - this.lastFrameTime) / 1000;

    this.lastFrameTime = time;

    this.controls.updateGamepad(this.handlers.gamepad?.() ?? null, this.handlers.gamepadActive?.() ?? false);
    const blend = this.clock.advance(frameSeconds, this.runStep);

    this.playedSeconds += frameSeconds;
    this.stage.advance(blend, frameSeconds);
    this.segmentColors?.mask.advance(frameSeconds);
    this.takeNearFacades().forEach((url: string) => void this.images.load(url));
    this.draw(blend);
    this.arrive(frameSeconds);
  };

  private readonly runStep = (): void => {
    this.stage.step(this.controls.read()).forEach((event: PlatformerEvent) => this.react(event));
    if(this.stage.physicsCues.length)this.handlers.physicalSound?.(this.stage.physicsCues);
    this.watchGate();
    this.reportPosition();
  };

  private reportedContext=false;
  private reportPosition(): void {
    const available=this.stage.dynamic?.contextAvailable(this.stage.state)??false;
    if(available!==this.reportedContext){this.reportedContext=available;this.handlers.contextChanged?.(available);}
    const column = Math.floor(this.stage.state.x);
    if (column === this.reportedColumn) return;
    this.reportedColumn = column;
    this.handlers.positionChanged?.(column);
  }

  /** Nach der Lage der Figur, nicht nach den Ereignissen: ein Sturz im Tor fragt nicht neu. */
  private watchGate(): void {
    const { openGates, x } = this.stage.state;
    const gate = gateAround(this.setup.level.gates, openGates, x);

    if (gate !== this.gate) {
      this.gate = gate;
      if (gate !== null) this.controls.stopAssistedRun();
      this.handlers.gateChanged(gate);
    }

    // Vor einem Tor spricht nur die Frage, die Zeile kommt danach.
    const line = gate === null ? this.lines.next(x) : null;

    if (line !== null) {
      this.handlers.lineReached(line);
    }
  }

  private react(event: PlatformerEvent): void {
    const { state, effects } = this.stage;

    switch (event.kind) {
      case 'jump':
      case 'bounce':
        effects.leaveGround(state);
        this.handlers.sounded('jump');
        break;
      case 'land':
        effects.hitGround(state, event.speed);
        this.handlers.sounded('land');
        break;
      case 'thread':
        this.collectThreads(event.cell, this.stage.threadPosition(event.cell), 1);
        break;
      case 'box':
        effects.bump(event.cell);

        if (event.content === 'threads') {
          this.collectThreads(event.cell, centerOf(event.cell), BOX_THREADS);
        }

        break;
      case 'button':
      case 'treasure':
        effects.burst('spark', centerOf(event.cell));
        this.handlers.sounded('collect');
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
        effects.wave('magic', centerOf(event.cell));
        effects.burst('spark', centerOf(event.cell));
        this.store();
        break;
      case 'gate_answered':
        this.controls.stopAssistedRun();
        this.answer(event);
        break;
      case 'door':
        this.controls.stopAssistedRun();
        this.enterDoor(event.cell);
        break;
      case 'gate_opened':
        effects.wave('magic', { x: event.gate.barrierColumn + .5, y: event.gate.barrierRow });
        effects.burst('magic', { x: event.gate.barrierColumn + .5, y: event.gate.barrierRow });
        break;
      case 'physics-reset':
        this.controls.stopAssistedRun();
        this.store();
        this.handlers.physicsReset?.();
        break;
      case 'physics-sensor':
        this.handlers.sounded('repair');
        break;
      case 'fall':
        this.controls.stopAssistedRun();
        break;
      case 'gate_entered':
      case 'bridge':
      case 'powerEnd':
        break;
    }
  }

  private collectThreads(cell: Cell, from: Point, count: number): void {
    this.stage.effects.sendThreads(this.stage.toScreen(from), count);
    this.handlers.sounded('collect');
    this.reportFinds();

    const finished = this.segmentColors?.collect(cell, this.stage.state) ?? [];

    if (finished.length > 0) {
      this.handlers.segmentsFinished(finished);
    }
  }

  /** Große Bilder erst, wenn ihr Abschnitt höchstens eine Bildbreite entfernt ist. */
  private takeNearFacades(): readonly string[] {
    const { left, viewColumns } = this.stage.camera;
    const isNear = ({ from, to }: ClimbSegment): boolean =>
      from <= left + 2 * viewColumns && to >= left - viewColumns;
    const near = this.waitingSegments.filter(isNear);

    if (near.length > 0) {
      this.waitingSegments = this.waitingSegments.filter(
        (segment: ClimbSegment) => !isNear(segment),
      );
    }

    return near.flatMap(({ facadeUrl }: ClimbSegment) => facadeUrl ?? []);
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

    this.handlers.sounded(isCorrect ? 'gate_right' : 'gate_wrong');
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
    this.handlers.findsChanged(this.currentSave());
  }

  private store(): void {
    this.save = this.currentSave();
    if(this.stage.dynamic)this.save={...this.save,platformerPhysics:this.stage.dynamic.save()};
    this.handlers.progressMade(this.save);
  }

  private currentSave(): ClimbSave {
    const { level, foundBefore } = this.setup;

    return climbSave(this.stage.state, level, this.save, foundBefore);
  }

  private draw(blend: number): void {
    if (!this.canDraw) {
      return;
    }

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

    this.width = canvasBounds.width;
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
