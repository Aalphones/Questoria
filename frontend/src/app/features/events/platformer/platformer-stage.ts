import {PhysicsFeedback,contactSamples,type PhysicsCue} from '../../../services/physics/contact-feedback';
import {TILE_METERS} from './dynamic-profile';
import { DynamicView, PlatformerDynamicLayer } from './dynamic-layer';
import { returnToCheckpoint } from './physics';
import { CameraTarget, PlatformerCamera } from './camera';
import { CritterState } from './critters';
import { PlatformerEffects, Point, centerOf } from './effects';
import { AnswerBlock } from './gates';
import { Cell, Level } from './level';
import {
  PlatformerEvent,
  PlatformerInput,
  PlatformerState,
  StartOptions,
  startState,
  step,
} from './physics';
import { PulledThread } from './powers';
import { STEPS_PER_SECOND } from './units';

/** Darunter gilt die Figur als stehend, in Kacheln je Sekunde. */
const MOVING_SPEED = 0.5;
/** So lange wackelt ein Block nach der falschen Antwort. */
const SHAKE_SECONDS = 0.28;
/** 150 ms in gameplay ticks, not wall time: pauses and saved checkpoints never fabricate a landing. */
export const LANDING_STEPS = Math.round(STEPS_PER_SECOND * .15);
/** Der Begleiter schwebt so weit hinter und so hoch neben der Figur. */
const COMPANION_BEHIND = 0.95;
const COMPANION_ABOVE = 1.5;
/** In dieser Zeit holt er rund zwei Drittel seines Rückstands auf. */
const COMPANION_SECONDS = 0.16;

/** Was der Zeichner für ein Bild braucht. */
export interface PlatformerFrame {
  readonly state: PlatformerState;
  /** Gemittelte Lage zwischen zwei Rechenschritten. */
  readonly figure: PlatformerState;
  readonly landing?: boolean;
  readonly critters: readonly CritterState[];
  /** `null`, wenn die Figur allein unterwegs ist. */
  readonly companion: Point | null;
  readonly shake: Shake | null;
  readonly dynamic?: DynamicView;
}

/** Ein falscher Antwortblock, `share` läuft von 0 bis 1. */
export interface Shake {
  readonly block: AnswerBlock;
  readonly share: number;
}

/** Ein Kletterlevel, während es gespielt wird: Zustand, Kamera und Rückmeldung. */
export class PlatformerStage {
  readonly camera: PlatformerCamera;
  readonly effects: PlatformerEffects;
  dynamic?: PlatformerDynamicLayer;

  private current: PlatformerState;
  private previous: PlatformerState;
  private figure: PlatformerState;
  private companion: Point;
  private shaking: AnswerBlock | null = null;
  private shakeSeconds = 0;
  private stepDistance = 0;
  private landingSteps = 0;
  readonly contactFeedback = new PhysicsFeedback();
  private priorJoint=new Map<string,number>();
  private physicsTick=-1;
  physicsCues:readonly PhysicsCue[]=[];

  constructor(
    readonly level: Level,
    options: StartOptions,
    private readonly hasCompanion: boolean,
    private readonly isMotionReduced: boolean,
  ) {
    this.current = startState(level, options);
    this.previous = this.current;
    this.figure = this.current;
    this.companion = besideFigure(this.current);
    this.camera = new PlatformerCamera(level, isMotionReduced);
    this.effects = new PlatformerEffects(isMotionReduced);
  }

  get state(): PlatformerState {
    return this.current;
  }

  /** Versetzt die Figur, etwa zum letzten Haltepunkt. */
  place(state: PlatformerState): void {
    this.current = state;
    this.previous = state;
    this.figure = state;
    this.companion = besideFigure(state);
    this.effects.clearTrail();
    this.stepDistance = 0;
    this.landingSteps = 0;
    this.camera.snap(cameraTarget(state));
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.camera.resize(width, height, pixelRatio);
    this.camera.snap(cameraTarget(this.current));
  }

  step(input: PlatformerInput): readonly PlatformerEvent[] {
    this.physicsCues=[];
    const { state, events } = step(this.current, input, this.level, this.dynamic);
    const physicalEvents: PlatformerEvent[]=[];
    if(this.dynamic){
      this.dynamic.advance();
      const frame=this.dynamic.contactFrame();
      if(frame.tick<=this.physicsTick)this.priorJoint.clear();
      const samples=[...contactSamples(frame.contacts),...this.dynamic.rollingSamples()];
      for(const j of frame.joints){
        const last=this.priorJoint.get(j.id);this.priorJoint.set(j.id,j.distance);
        if(last!==undefined&&frame.tick>this.physicsTick&&this.physicsTick>=0){
          samples.push({key:'joint/'+j.id,kind:'joint',material:this.dynamic.jointMaterial(j.id),speed:Math.abs(j.distance-last)*60/(frame.tick-this.physicsTick),point:j.anchorB});
        }
      }
      this.physicsTick=frame.tick;
      this.physicsCues=this.contactFeedback.consume(frame.tick,samples);
      for(const cue of this.physicsCues)if(cue.point&&cue.kind!=='joint')this.effects.burst('dust',{x:cue.point.x/TILE_METERS,y:cue.point.y/TILE_METERS});
      for(const point of this.dynamic.newlyLit){
        this.effects.wave('magic',point);
        this.effects.burst('spark',point);
        physicalEvents.push({kind:'physics-sensor'});
      }
      if(this.dynamic.exhausted && !state.door){
        this.dynamic.reset();this.physicsCues=[];this.contactFeedback.reset();this.priorJoint.clear();this.physicsTick=-1;
        this.place(returnToCheckpoint({...state,respawn:this.level.start}));
        return [...events.filter(e=>e.kind!=='checkpoint'&&e.kind!=='door'),{kind:'physics-reset'}];
      }
      if(events.some(e=>e.kind==='checkpoint'))this.dynamic.checkpoint();
    }
    const hasReturned = this.current.fallSteps > 0 && state.fallSteps === 0;
    if (!state.isGrounded || state.fallSteps > 0 || state.door || hasReturned) {
      this.landingSteps = 0;
    } else if (!this.current.isGrounded && this.current.fallSteps === 0 && events.some(event => event.kind === 'land')) {
      this.landingSteps = LANDING_STEPS;
    } else {
      this.landingSteps = Math.max(0, this.landingSteps - 1);
    }

    if (state.isGrounded && state.fallSteps === 0 && this.current.fallSteps === 0) {
      this.stepDistance += Math.abs(state.x - this.current.x);
      if (this.stepDistance >= 0.8) {
        this.stepDistance %= 0.8;
        this.effects.burst('dust', { x: state.x - state.facing * .18, y: state.y - .04 });
      }
    } else {
      this.stepDistance = 0;
    }
    this.previous = this.current;
    this.current = state;

    if (hasReturned) {
      // Kein Mittelwert zwischen Sturzstelle und Haltepunkt.
      this.dynamic?.restore();this.physicsCues=[];this.contactFeedback.reset();this.priorJoint.clear();this.physicsTick=-1;
      this.place(state);
    }

    return [...events,...physicalEvents];
  }

  /** Alles, was der Figur folgt. */
  advance(blend: number, seconds: number): void {
    this.figure = {
      ...this.current,
      x: mix(this.previous.x, this.current.x, blend),
      y: mix(this.previous.y, this.current.y, blend),
    };

    const isRunning = Math.abs(this.figure.velocityX) > MOVING_SPEED;

    if (this.figure.powers.shoes > 0 && isRunning && this.figure.fallSteps === 0) {
      this.effects.leaveTrail(this.figure);
    }

    this.effects.advance(seconds, this.figure.isBig);
    this.moveCompanion(seconds);
    this.camera.follow(cameraTarget(this.figure), seconds);
    this.shakeSeconds += seconds;

    if (this.shakeSeconds >= SHAKE_SECONDS) {
      this.shaking = null;
    }
  }

  shake(block: AnswerBlock): void {
    this.shaking = block;
    this.shakeSeconds = 0;
  }

  frame(blend: number): PlatformerFrame {
    return {
      state: this.current,
      dynamic: this.dynamic?.frame(blend),
      figure: this.figure,
      landing: this.landingSteps > 0,
      critters: this.current.critters.map((critter: CritterState, index: number) => ({
        ...critter,
        x: mix(this.previous.critters[index]?.x ?? critter.x, critter.x, blend),
      })),
      companion: this.hasCompanion ? this.companion : null,
      shake:
        this.shaking === null
          ? null
          : { block: this.shaking, share: this.shakeSeconds / SHAKE_SECONDS },
    };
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

  private moveCompanion(seconds: number): void {
    const spot = besideFigure(this.figure);
    const share = this.isMotionReduced ? 1 : 1 - Math.exp(-seconds / COMPANION_SECONDS);

    this.companion = {
      x: mix(this.companion.x, spot.x, share),
      y: mix(this.companion.y, spot.y, share),
    };
  }
}

function besideFigure({ x, y, facing }: PlatformerState): Point {
  return { x: x - facing * COMPANION_BEHIND, y: y - COMPANION_ABOVE };
}

function cameraTarget(state: PlatformerState): CameraTarget {
  return {
    x: state.x,
    y: state.y,
    facing: state.facing,
    isMoving: Math.abs(state.velocityX) > MOVING_SPEED,
    isGrounded: state.isGrounded,
  };
}

function mix(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}
