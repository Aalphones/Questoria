import type { PlatformerDynamicLayer } from './dynamic-layer';
import type { PlatformerMagicEffect } from '../../../models/gesture.types';
import {
  AirFlow,
  Body,
  BodyShape,
  bodyColumns,
  isFree,
  moveHorizontally,
  moveVertically,
  placeToGrow,
  shapeFor,
  STILL_AIR,
} from './body';
import {
  Bridge,
  BridgeRide,
  NO_BRIDGES,
  bridgeLength,
  isBridgeTo,
  pointOnBridge,
  spanBridges,
} from './bridge';
import { CritterState, contactWith, foldCritter, startCritter, walkCritter } from './critters';
import { AnswerBlock, Gate, cellOnBlock, gateAround } from './gates';
import { Box, BoxContent, Cell, Glow, Level, PowerKind } from './level';
import {
  ItemState,
  NO_POWERS,
  POWER_STEPS,
  PowerSteps,
  PulledThread,
  attract,
  isTouchingItem,
  itemFrom,
  moveItem,
  pull,
  tickPowers,
} from './powers';
import { NO_SKILLS, Skills, airAround, firmGlows } from './skills';
import { Terrain } from './terrain';
import { STEPS_PER_SECOND, STEP_SECONDS } from './units';

/**
 * Laufen und Springen als reine Rechnung: `step` rechnet genau 1/60 Sekunde und kennt
 * weder Uhr noch Bildschirm noch Zufall. Dieselben Eingaben ergeben immer denselben Verlauf.
 */

/** Einstellung „flott“, von Sascha auf dem Telefon gewählt. Die Schwerkraft steht in `units.ts`. */
export const RUN_SPEED = 6.5;
export const JUMP_SPEED = 17;

/** So lange bleibt die Figur nach einem Sturz weg (300 Millisekunden). */
export const FALL_STEPS = 18;
/** So viele Fäden springen aus einem Kästchen ohne Item. */
export const BOX_THREADS = 3;

/** Nach so vielen Stürzen zwischen denselben Haltepunkten hilft eine Brücke. */
export const FALLS_UNTIL_BRIDGE = 3;

/** So lange steht die Figur auf einem Antwortblock, bevor er zählt (600 Millisekunden). */
export const ANSWER_STEPS = 36;
/** Darunter gilt sie als stehend, wer nur über den Block läuft, antwortet nicht. */
const STANDING_SPEED = 0.5;

const SHOES_FACTOR = 1.5;
const ACCELERATION = 60;
const BRAKING = 70;
const AWNING_SPEED = 24;
const CRITTER_BOUNCE_SPEED = 20;
const CRITTER_PUSH_SPEED = 9;

/** 0,1 Sekunden nach der Kante. */
const COYOTE_STEPS = 6;
/** 0,12 Sekunden vor der Landung. */
const JUMP_BUFFER_STEPS = 7;
const JUMP_CUT = 0.45;
/** Auch ein ganz kurzer Tipp ergibt einen brauchbaren Hüpfer: gekürzt wird frühestens danach. */
const MIN_JUMP_STEPS = 4;

/** Sammelstücke sind großzügig: halbe Kantenlänge der Fläche, die der Körper berühren muss. */
const PICKUP_REACH = 0.45;
/** So tief steckt die Figur in der Dachrinne, bevor es als Sturz zählt. */
const GUTTER_DEPTH = 0.4;
/** So nah kommt die große Figur einer Kiste, bevor sie bricht. */
const CRATE_REACH = 0.12;
const BRIDGE_WALK_SPEED = 5;
/** So nah an ihrem Ende geht es auf die Brücke. */
const BRIDGE_REACH = 1.2;

/** Links, keine, rechts. */
export type Direction = -1 | 0 | 1;

export interface PlatformerInput {
  readonly run: Direction;
  readonly runStrength?: number;
  readonly isJumpHeld: boolean;
  /** Quantisierbare Stickachsen -1 bis 1; fehlen sie, zählt `run` samt Stärke. */
  readonly aimX?: number;
  readonly aimY?: number;
  /** Kontexttaste (Seil, Stab, Objekt) gehalten und ihre Flanke. */
  readonly contextHeld?: boolean;
  readonly contextPressed?: boolean;
  readonly downHeld?: boolean;
}

/** Exklusive Bewegungszustände des Profils Version 2. */
export type MovementMode = 'ground' | 'air' | 'climb' | 'hang' | 'swing' | 'pull' | 'staff_brace' | 'staff_push' | 'swim';
export const MOVEMENT_MODES: readonly MovementMode[] = ['ground', 'air', 'climb', 'hang', 'swing', 'pull', 'staff_brace', 'staff_push', 'swim'];
export interface MovementState {
  readonly mode: MovementMode;
  readonly anchorId: string | null;
  readonly tool: 'rope' | 'staff' | 'none';
}

export interface PlatformerState {
  /** Mitte zwischen den Füßen, in Kacheln. */
  readonly x: number;
  readonly y: number;
  readonly velocityX: number;
  readonly velocityY: number;
  readonly facing: -1 | 1;
  readonly isGrounded: boolean;
  /** Schritte, in denen ein Absprung noch gelingt, auch kurz nach der Kante. */
  readonly coyoteSteps: number;
  /** Schritte, in denen ein zu früher Tipp noch zählt. */
  readonly jumpBufferSteps: number;
  readonly wasJumpHeld: boolean;
  /** Schritte seit dem Absprung; `null`, sobald der Sprung nicht mehr gekürzt werden kann. */
  readonly jumpSteps: number | null;
  /** Restschritte eines Sturzes, null heißt: die Figur spielt. */
  readonly fallSteps: number;
  /** Hier geht es nach einem Sturz weiter. */
  readonly respawn: Cell;
  /** Stürze seit dem letzten neuen Haltepunkt. */
  readonly fallsHere: number;
  /** Mehrere hintereinander gibt es nur vor einem Tor: eine führt zu jedem Antwortblock. */
  readonly bridges: readonly Bridge[];
  /** `null` heißt: die Figur ist auf keiner Brücke. */
  readonly bridgeRide: BridgeRide | null;
  readonly openGates: ReadonlySet<Gate>;
  /** Das geschlossene Tor, vor dessen Schranke die Figur ist. */
  readonly activeGate: Gate | null;
  /** Auf diesem Antwortblock ist die Figur gerade. */
  readonly answerBlock: AnswerBlock | null;
  /** So lange steht sie schon dort. Bei `ANSWER_STEPS` ist geantwortet, bis sie den Block verlässt. */
  readonly answerSteps: number;
  /** Durch diese Tür ist die Figur gegangen, danach bewegt sie sich nicht mehr. */
  readonly door: Cell | null;
  readonly skills: Skills;
  /** Hängt am offenen Schirm. */
  readonly isGliding: boolean;
  /** Leuchtflächen, die gerade tragen. */
  readonly firmGlows: readonly Glow[];
  /** Durch einen Zauber dauerhaft tragende Leuchtflächen. */
  readonly magicGlows: readonly Glow[];
  /** Gezählte Schritte, danach wechseln die Aufwinde. */
  readonly steps: number;
  readonly takenThreads: ReadonlySet<Cell>;
  readonly takenButtons: ReadonlySet<Cell>;
  readonly takenTreasures: ReadonlySet<Cell>;
  readonly openedBoxes: ReadonlySet<Box>;
  readonly brokenCrates: ReadonlySet<Cell>;
  readonly powers: PowerSteps;
  /** So viele Schritte wirkt eine Kraft. */
  readonly powerDuration: number;
  /** Gewachsen ist sie erst, wenn der Platz reicht — nicht schon mit dem Riesenknopf. */
  readonly isBig: boolean;
  readonly items: readonly ItemState[];
  readonly pulledThreads: readonly PulledThread[];
  readonly critters: readonly CritterState[];
  /** Nur in Profilen ab Version 2 gesetzt; ohne Feld gilt der bisherige Weg. */
  readonly motion?: MovementState | undefined;
}

export type BounceSurface = 'awning' | 'critter';

type FindKind = 'thread' | 'button' | 'treasure';

export type PlatformerEvent =
  | { readonly kind: 'jump' }
  | { readonly kind: 'land'; readonly speed: number }
  | { readonly kind: 'bounce'; readonly surface: BounceSurface }
  | { readonly kind: FindKind | 'checkpoint' | 'crate'; readonly cell: Cell }
  | { readonly kind: 'gate_entered' | 'gate_opened'; readonly gate: Gate }
  | {
      readonly kind: 'gate_answered';
      readonly gate: Gate;
      readonly answer: number;
      readonly isCorrect: boolean;
    }
  | { readonly kind: 'box'; readonly cell: Cell; readonly content: BoxContent }
  | { readonly kind: 'power' | 'powerEnd'; readonly power: PowerKind }
  | { readonly kind: 'fold' }
  | { readonly kind: 'fall' }
  | { readonly kind: 'bridge' }
  | { readonly kind: 'physics-reset' }
  | { readonly kind: 'physics-sensor' }
  | { readonly kind: 'door'; readonly cell: Cell };

export interface StepResult {
  readonly state: PlatformerState;
  readonly events: readonly PlatformerEvent[];
}

const NO_INPUT: PlatformerInput = { run: 0, isJumpHeld: false };
const NO_ANSWER: Pick<PlatformerState, 'answerBlock' | 'answerSteps'> = {
  answerBlock: null,
  answerSteps: 0,
};

/** Womit ein Abschnitt beginnt, wenn die Figur nicht zum ersten Mal kommt. */
export interface StartOptions {
  readonly respawn?: Cell;
  readonly skills?: Skills;
  /** Sekunden, die eine Kraft länger wirkt. */
  readonly powerSeconds?: number;
  readonly takenThreads?: ReadonlySet<Cell>;
  readonly takenButtons?: ReadonlySet<Cell>;
  readonly takenTreasures?: ReadonlySet<Cell>;
  readonly openedBoxes?: ReadonlySet<Box>;
  readonly brokenCrates?: ReadonlySet<Cell>;
  readonly openGates?: ReadonlySet<Gate>;
}

export function startState(level: Level, options: StartOptions = {}): PlatformerState {
  const respawn = options.respawn ?? level.start;

  return {
    ...standingAt(respawn),
    facing: 1,
    wasJumpHeld: false,
    fallSteps: 0,
    respawn,
    fallsHere: 0,
    bridges: NO_BRIDGES,
    openGates: options.openGates ?? new Set<Gate>(),
    door: null,
    skills: options.skills ?? NO_SKILLS,
    firmGlows: [],
    magicGlows: [],
    steps: 0,
    takenThreads: options.takenThreads ?? new Set<Cell>(),
    takenButtons: options.takenButtons ?? new Set<Cell>(),
    takenTreasures: options.takenTreasures ?? new Set<Cell>(),
    openedBoxes: options.openedBoxes ?? new Set<Box>(),
    brokenCrates: options.brokenCrates ?? new Set<Cell>(),
    powers: NO_POWERS,
    powerDuration: POWER_STEPS + (options.powerSeconds ?? 0) * STEPS_PER_SECOND,
    items: [],
    critters: level.critters.map(startCritter),
  };
}

/** Wirkt nur die typisierten Effekte. Eine Brücke nutzt vorhandene Leuchtkacheln mit Kollision. */
export function applyMagic(state: PlatformerState, level: Level, effect: PlatformerMagicEffect): PlatformerState {
  if (effect.kind === 'light') {
    const next = { ...state, skills: { ...state.skills, hasLantern: true } };
    return { ...next, firmGlows: [...new Set([...state.magicGlows, ...firmGlows(level, next, next.critters)])] };
  }
  const magicGlows = [...new Set([...state.magicGlows, ...level.glows.filter(glow =>
    !glow.needsCritterLight && effect.cells.some(cell => cell.column === glow.column && cell.row === glow.row),
  )])];
  return { ...state, magicGlows, firmGlows: [...new Set([...state.firmGlows, ...magicGlows])] };
}

/** Alle gesammelten Fäden, auch die aus Kästchen. */
export function countThreads(state: PlatformerState): number {
  const threadBoxes = [...state.openedBoxes].filter((box: Box) => box.content === 'threads');

  return state.takenThreads.size + threadBoxes.length * BOX_THREADS;
}

/** Rechnet genau einen Schritt von 1/60 Sekunde. */
export function step(state: PlatformerState, rawInput: PlatformerInput, level: Level, dynamic?: PlatformerDynamicLayer): StepResult {
  if (dynamic?.handlesMovement) return dynamic.controlStep(state, rawInput, level);
  return stepClassic(state, rawInput, level, dynamic);
}

/** Shared walking, collision, loot and exit step, also used by the v2 controller. */
export function stepClassic(state: PlatformerState, rawInput: PlatformerInput, level: Level, dynamic?: PlatformerDynamicLayer): StepResult {
  const terrain = terrainOf(state, level);
  const critters = state.critters.map((critter: CritterState) => walkCritter(critter, terrain));
  const moved: PlatformerState = {
    ...state,
    steps: state.steps + 1,
    critters,
    items: state.items.map((item: ItemState) => moveItem(item, terrain)),
    firmGlows: [...new Set([...state.magicGlows, ...firmGlows(level, state, critters)])],
  };

  if (state.fallSteps > 0) {
    return { state: continueFall(moved, rawInput), events: [] };
  }

  const events: PlatformerEvent[] = [];
  const ready = stepOntoBridge(updatePowers(moved, terrain, events), rawInput);
  let next: PlatformerState;

  if (ready.bridgeRide === null) {
    next = moveFigure(ready, rawInput, level, events, dynamic);
  } else {
    next = walkBridge(ready, ready.bridgeRide, rawInput, level, events);
  }

  return { state: answerGate(collect(next, level, events, dynamic?.canExit ?? true), level, events), events };
}

/** „Hilf mir rüber“: eine Brücke zum nächsten Halt, vor einem geschlossenen Tor zu den Antworten. */
export function helpAcross(state: PlatformerState, level: Level): PlatformerState {
  const { bridgeRide } = state;
  // Am Haltepunkt angekommen ist die Brücke fertig, auch wenn noch ein Schritt fehlt.
  const isUnderway = bridgeRide !== null && !isBridgeTo(bridgeRide.bridge, state.respawn);

  if (isUnderway || state.door !== null) {
    return state;
  }

  const here: Cell = { column: Math.floor(state.x), row: state.y - 1 };
  const gate = gateAround(level.gates, state.openGates, state.respawn.column);
  // Wer schon zwischen den Antworten steht, beginnt wieder am Auslöser: von dort führt der Weg zu allen.
  const isAmongAnswers =
    gate !== null && gate.blocks.some((block: AnswerBlock) => here.column >= block.left);
  const canStartHere =
    state.isGrounded && bridgeRide === null && state.fallSteps === 0 && !isAmongAnswers;
  const placed: PlatformerState = canStartHere ? state : returnToCheckpoint(state);
  const start = canStartHere ? here : state.respawn;

  return { ...placed, bridges: spanBridges(terrainOf(placed, level), stopsAhead(placed, level, start)) };
}

export function returnToCheckpoint(state: PlatformerState): PlatformerState {
  return { ...state, ...standingAt(state.respawn), fallSteps: 0, motion: undefined };
}

function moveFigure(
  state: PlatformerState,
  rawInput: PlatformerInput,
  level: Level,
  events: PlatformerEvent[],
  dynamic?: PlatformerDynamicLayer,
): PlatformerState {
  const input = state.door === null ? rawInput : NO_INPUT;
  const body: Body = {
    x: state.x,
    y: state.y,
    velocityX: runVelocity(state.velocityX, input.run, state.powers.shoes > 0, input.runStrength),
    velocityY: state.velocityY,
    isGrounded: false,
    shape: shapeFor(state.isBig),
  };
  const jump = resolveJump(state, input, body, events);
  const brokenCrates = breakCrates(state, body, level, events);
  const terrain = terrainOf({ ...state, brokenCrates }, level);

  moveHorizontally(body, terrain);

  const air = airFor(state, input, body, level);
  let vertical = moveVertically(body, terrain, air ?? STILL_AIR);
  if (dynamic) vertical = dynamic.resolve(state, body, vertical, terrain);

  if (vertical.isOnAwning) {
    bounce(body, AWNING_SPEED, 'awning', events);
  } else if (vertical.landingSpeed !== null && !state.isGrounded) {
    events.push({ kind: 'land', speed: vertical.landingSpeed });
  }

  const facing = input.run === 0 ? state.facing : input.run;
  const hitBox = findHitBox(state, body, vertical.headRow, level);
  const critters = touchCritters(body, state, events);
  const hasBounced = events.some((event: PlatformerEvent) => event.kind === 'bounce');
  const next: PlatformerState = {
    ...state,
    x: body.x,
    y: body.y,
    velocityX: body.velocityX,
    velocityY: body.velocityY,
    facing,
    isGrounded: body.isGrounded,
    coyoteSteps: nextCoyoteSteps(body.isGrounded, jump.coyoteSteps, hasBounced),
    jumpBufferSteps: hasBounced ? 0 : jump.bufferSteps,
    wasJumpHeld: rawInput.isJumpHeld,
    isGliding: air !== null && !body.isGrounded && !hasBounced,
    jumpSteps: hasBounced || body.velocityY >= 0 ? null : jump.jumpSteps,
    brokenCrates,
    critters,
  };

  if (hitBox === undefined) {
    return next;
  }

  return openBox(next, hitBox, events);
}

function standingAt(
  cell: Cell,
): Pick<
  PlatformerState,
  | 'x'
  | 'y'
  | 'velocityX'
  | 'velocityY'
  | 'isGrounded'
  | 'coyoteSteps'
  | 'jumpBufferSteps'
  | 'jumpSteps'
  | 'isBig'
  | 'isGliding'
  | 'bridgeRide'
  | 'pulledThreads'
  | 'activeGate'
  | 'answerBlock'
  | 'answerSteps'
> {
  return {
    x: cell.column + 0.5,
    y: cell.row + 1,
    velocityX: 0,
    velocityY: 0,
    isGrounded: true,
    coyoteSteps: COYOTE_STEPS,
    jumpBufferSteps: 0,
    jumpSteps: null,
    isBig: false,
    isGliding: false,
    bridgeRide: null,
    pulledThreads: [],
    activeGate: null,
    ...NO_ANSWER,
  };
}

function continueFall(state: PlatformerState, input: PlatformerInput): PlatformerState {
  const fallSteps = state.fallSteps - 1;

  if (fallSteps > 0) {
    return { ...state, fallSteps, wasJumpHeld: input.isJumpHeld };
  }

  return {
    ...state,
    ...standingAt(state.respawn),
    fallSteps: 0,
    wasJumpHeld: input.isJumpHeld,
  };
}

function terrainOf(state: PlatformerState, level: Level): Terrain {
  return new Terrain(level, state);
}

function bodyOf(state: PlatformerState): Body {
  return { ...state, shape: shapeFor(state.isBig) };
}

// ── Laufen und Abspringen ──────────────────────────────────────────────────

function runVelocity(velocityX: number, run: Direction, hasShoes: boolean, strength = 1): number {
  const speed = RUN_SPEED * (hasShoes ? SHOES_FACTOR : 1) * (Number.isFinite(strength) ? Math.min(1, Math.max(0, strength)) : 1);
  const target = run * speed;
  const isSpeedingUp = run !== 0 && velocityX * run >= 0 && Math.abs(velocityX) < speed;
  const change = (isSpeedingUp ? ACCELERATION : BRAKING) * STEP_SECONDS;

  if (velocityX < target) {
    return Math.min(velocityX + change, target);
  }

  return Math.max(velocityX - change, target);
}

interface JumpTimers {
  readonly coyoteSteps: number;
  readonly bufferSteps: number;
  readonly jumpSteps: number | null;
}

function resolveJump(
  state: PlatformerState,
  input: PlatformerInput,
  body: Body,
  events: PlatformerEvent[],
): JumpTimers {
  let bufferSteps = state.jumpBufferSteps;

  if (input.isJumpHeld && !state.wasJumpHeld) {
    // Der Tipp zählt in diesem Schritt und in den folgenden JUMP_BUFFER_STEPS.
    bufferSteps = JUMP_BUFFER_STEPS + 1;
  }

  if (bufferSteps > 0 && state.coyoteSteps > 0) {
    body.velocityY = -JUMP_SPEED;
    events.push({ kind: 'jump' });

    return { coyoteSteps: 0, bufferSteps: 0, jumpSteps: 0 };
  }

  const timers = {
    coyoteSteps: Math.max(state.coyoteSteps - 1, 0),
    bufferSteps: Math.max(bufferSteps - 1, 0),
  };

  if (state.jumpSteps === null) {
    return { ...timers, jumpSteps: null };
  }

  const jumpSteps = state.jumpSteps + 1;

  if (!input.isJumpHeld && jumpSteps >= MIN_JUMP_STEPS) {
    body.velocityY *= JUMP_CUT;

    return { ...timers, jumpSteps: null };
  }

  return { ...timers, jumpSteps };
}

function nextCoyoteSteps(isGrounded: boolean, remaining: number, hasBounced: boolean): number {
  if (hasBounced) {
    return 0;
  }

  if (isGrounded) {
    // Einer mehr, weil der Schritt über die Kante selbst schon einen verbraucht.
    return COYOTE_STEPS + 1;
  }

  return remaining;
}

function bounce(
  body: Body,
  speed: number,
  surface: BounceSurface,
  events: PlatformerEvent[],
): void {
  body.velocityY = -speed;
  body.isGrounded = false;
  events.push({ kind: 'bounce', surface });
}

/** Hängt die Figur am Schirm? Dann liefert das, wie die Luft sie trägt, sonst `null`. */
function airFor(
  state: PlatformerState,
  input: PlatformerInput,
  body: Body,
  level: Level,
): AirFlow | null {
  const isInAir = !state.isGrounded || body.velocityY < 0;

  if (!state.skills.hasUmbrella || !input.isJumpHeld || !isInAir) {
    return null;
  }

  const air = airAround(level, body, state.steps);

  // Beim Absprung in stiller Luft bleibt der Schirm zu, bis es abwärts geht.
  if (air.riseSpeed === null && body.velocityY < 0) {
    return null;
  }

  return air;
}

// ── Brücke ─────────────────────────────────────────────────────────────────

/** Wer an einem Ende der Brücke zu ihr hin läuft, geht darauf weiter. */
function stepOntoBridge(state: PlatformerState, input: PlatformerInput): PlatformerState {
  if (input.run === 0 || state.bridgeRide !== null || !state.isGrounded) {
    return state;
  }

  const bridge = state.bridges.find((candidate: Bridge) => {
    const end = input.run === candidate.direction ? candidate.from : candidate.to;

    return state.y === end.y && Math.abs(state.x - end.x) < BRIDGE_REACH;
  });

  if (bridge === undefined) {
    return state;
  }

  const progress = input.run === bridge.direction ? 0 : 1;

  return { ...state, bridgeRide: { bridge, progress }, isBig: false };
}

/** Die Brücke führt über alles hinweg: auf ihr gibt es keine Wände und keinen Sturz. */
function walkBridge(
  state: PlatformerState,
  { bridge, progress: previous }: BridgeRide,
  input: PlatformerInput,
  level: Level,
  events: PlatformerEvent[],
): PlatformerState {
  const share = (BRIDGE_WALK_SPEED * STEP_SECONDS) / bridgeLength(bridge);
  const progress = Math.min(Math.max(previous + input.run * bridge.direction * share, 0), 1);
  const { x, y } = pointOnBridge(bridge, progress);
  const facing = input.run === 0 ? state.facing : input.run;
  const onBridge: PlatformerState = {
    ...state,
    x,
    y,
    facing,
    velocityX: input.run * BRIDGE_WALK_SPEED,
    velocityY: 0,
    isGrounded: true,
    isGliding: false,
    coyoteSteps: COYOTE_STEPS,
    wasJumpHeld: input.isJumpHeld,
    bridgeRide: { bridge, progress },
  };
  // Am Haltepunkt hat sie ihren Dienst getan, zwischen den Antworten bleibt sie hängen.
  const bridges = isBridgeTo(bridge, state.respawn) ? NO_BRIDGES : state.bridges;

  if (
    (progress === 1 && input.run !== -bridge.direction) ||
    (progress === 0 && input.run === -bridge.direction)
  ) {
    return { ...onBridge, bridges, bridgeRide: null };
  }

  const wantsToJump = input.isJumpHeld && !state.wasJumpHeld;

  if (wantsToJump && isFree(terrainOf(state, level), x, y, shapeFor(false))) {
    events.push({ kind: 'jump' });

    return {
      ...onBridge,
      velocityY: -JUMP_SPEED,
      isGrounded: false,
      coyoteSteps: 0,
      jumpSteps: 0,
      bridges,
      bridgeRide: null,
    };
  }

  return onBridge;
}

/**
 * Wohin die Brücken von `start` aus führen. Vor einem geschlossenen Tor zu allen Antworten, sonst
 * zum nächsten Haltepunkt, dem Auslöser des nächsten Tors oder zuletzt zur Tür.
 */
function stopsAhead(state: PlatformerState, level: Level, start: Cell): readonly Cell[] {
  const gate = gateAround(level.gates, state.openGates, state.respawn.column);

  if (gate !== null) {
    const answers = gate.blocks.map(cellOnBlock);

    return [
      start,
      ...answers.sort((first: Cell, second: Cell) => first.column - second.column),
    ];
  }

  const goal =
    level.checkpoints[level.checkpoints.indexOf(state.respawn) + 1] ?? level.doors.at(-1);

  return goal === undefined ? [start] : [start, goal];
}

function countFall(
  state: PlatformerState,
  level: Level,
  events: PlatformerEvent[],
): PlatformerState {
  const fallsHere = state.fallsHere + 1;
  const hadBridge = state.bridges.length > 0;

  if (fallsHere < FALLS_UNTIL_BRIDGE && !hadBridge) {
    return { ...state, fallsHere };
  }

  if (!hadBridge) {
    events.push({ kind: 'bridge' });
  }

  // Auch eine schon gespannte Brücke beginnt jetzt am Haltepunkt, sonst käme die Figur nicht an ihren Anfang.
  const stops = stopsAhead(state, level, state.respawn);

  return { ...state, fallsHere, bridges: spanBridges(terrainOf(state, level), stops) };
}

// ── Fragentore ─────────────────────────────────────────────────────────────

/** Geantwortet wird im Stehen. Falsch bleibt ohne Folge, richtig öffnet die Schranke. */
function answerGate(
  state: PlatformerState,
  level: Level,
  events: PlatformerEvent[],
): PlatformerState {
  if (state.fallSteps > 0 || state.door !== null) {
    return state;
  }

  const gate = gateAround(level.gates, state.openGates, state.x);

  if (gate !== null && gate !== state.activeGate) {
    events.push({ kind: 'gate_entered', gate });
  }

  const block = gate === null ? null : blockUnder(state, gate);

  if (gate === null || block === null) {
    return { ...state, activeGate: gate, ...NO_ANSWER };
  }

  const hasStayed = block === state.answerBlock;
  const isAnswered = hasStayed && state.answerSteps === ANSWER_STEPS;
  const standing: PlatformerState = { ...state, activeGate: gate, answerBlock: block };

  if (isAnswered) {
    return standing;
  }

  if (Math.abs(state.velocityX) > STANDING_SPEED) {
    return { ...standing, answerSteps: 0 };
  }

  const answerSteps = hasStayed ? state.answerSteps + 1 : 1;

  if (answerSteps < ANSWER_STEPS) {
    return { ...standing, answerSteps };
  }

  const { answer } = block;
  const isCorrect = answer === gate.correctAnswer;

  events.push({ kind: 'gate_answered', gate, answer, isCorrect });

  if (!isCorrect) {
    return { ...standing, answerSteps };
  }

  events.push({ kind: 'gate_opened', gate });

  return {
    ...state,
    ...NO_ANSWER,
    y: block.row,
    activeGate: null,
    openGates: new Set<Gate>([...state.openGates, gate]),
    bridges: NO_BRIDGES,
    bridgeRide: null,
  };
}

/** Der Block unter den Füßen. Wer auf einer Brücke knapp neben ihrem Ende anhält, steht auch darauf. */
function blockUnder(state: PlatformerState, gate: Gate): AnswerBlock | null {
  const { halfWidth } = shapeFor(state.isBig);
  const heightTolerance = state.bridgeRide === null ? 0 : 1;
  const distance = (block: AnswerBlock): number =>
    Math.abs((block.left + block.right + 1) / 2 - state.x);
  const [nearest] = gate.blocks
    .filter(
      (block: AnswerBlock) =>
        state.isGrounded &&
        Math.abs(state.y - block.row) <= heightTolerance &&
        state.x > block.left - halfWidth &&
        state.x < block.right + 1 + halfWidth,
    )
    .sort((first: AnswerBlock, second: AnswerBlock) => distance(first) - distance(second));

  return nearest ?? null;
}

// ── Schnittlinge ───────────────────────────────────────────────────────────

function touchCritters(
  body: Body,
  state: PlatformerState,
  events: PlatformerEvent[],
): readonly CritterState[] {
  return state.critters.map((critter: CritterState): CritterState => {
    const contact = contactWith(body, critter);

    if (contact === 'none') {
      return critter;
    }

    if (contact === 'top') {
      bounce(body, CRITTER_BOUNCE_SPEED, 'critter', events);

      return foldCritter(critter);
    }

    if (state.isBig) {
      events.push({ kind: 'fold' });

      return foldCritter(critter);
    }

    if (body.x < critter.x) {
      body.velocityX = -CRITTER_PUSH_SPEED;
    } else {
      body.velocityX = CRITTER_PUSH_SPEED;
    }

    return critter;
  });
}

// ── Nähkästchen, Kisten und Items ──────────────────────────────────────────

/** Lässt Wirkungen ablaufen und passt die Größe an, sobald Platz ist. */
function updatePowers(
  state: PlatformerState,
  terrain: Terrain,
  events: PlatformerEvent[],
): PlatformerState {
  const powers = tickPowers(state.powers);

  for (const power of ['magnet', 'shoes', 'giant'] as const) {
    if (state.powers[power] > 0 && powers[power] === 0) {
      events.push({ kind: 'powerEnd', power });
    }
  }

  if (powers.giant === 0) {
    return { ...state, powers, isBig: false };
  }

  if (state.isBig) {
    return { ...state, powers };
  }

  const roomyX = placeToGrow(terrain, state.x, state.y);

  if (roomyX === null) {
    return { ...state, powers };
  }

  return { ...state, powers, x: roomyX, isBig: true };
}

/** Das geschlossene Kästchen über dem Kopf, bei mehreren das nächste zur Körpermitte. */
function findHitBox(
  state: PlatformerState,
  body: Body,
  headRow: number | null,
  level: Level,
): Box | undefined {
  if (headRow === null) {
    return undefined;
  }

  const columns = bodyColumns(body.x, body.shape);
  const distance = (box: Box): number => Math.abs(box.column + 0.5 - body.x);

  return level.boxes
    .filter(
      (box: Box) =>
        box.row === headRow && columns.includes(box.column) && !state.openedBoxes.has(box),
    )
    .sort((first: Box, second: Box) => distance(first) - distance(second))
    .at(0);
}

function openBox(state: PlatformerState, box: Box, events: PlatformerEvent[]): PlatformerState {
  const openedBoxes = new Set<Box>([...state.openedBoxes, box]);

  events.push({ kind: 'box', cell: box, content: box.content });

  if (box.content === 'threads') {
    return { ...state, openedBoxes };
  }

  return {
    ...state,
    openedBoxes,
    items: [...state.items, itemFrom(box, box.content, state.facing)],
  };
}

function breakCrates(
  state: PlatformerState,
  body: Body,
  level: Level,
  events: PlatformerEvent[],
): ReadonlySet<Cell> {
  if (!state.isBig) {
    return state.brokenCrates;
  }

  const nextX = body.x + body.velocityX * STEP_SECONDS;
  const reach = body.shape.halfWidth + CRATE_REACH;
  const hit = level.crates.filter(
    (cell: Cell) =>
      !state.brokenCrates.has(cell) &&
      cell.column < nextX + reach &&
      cell.column + 1 > nextX - reach &&
      cell.row < body.y &&
      cell.row + 1 > body.y - body.shape.height - CRATE_REACH,
  );

  if (hit.length === 0) {
    return state.brokenCrates;
  }

  hit.forEach((cell: Cell) => events.push({ kind: 'crate', cell }));

  return new Set<Cell>([...state.brokenCrates, ...hit]);
}

function takeItems(state: PlatformerState, events: PlatformerEvent[]): PlatformerState {
  const body = bodyOf(state);
  const touched = state.items.filter((item: ItemState) => isTouchingItem(body, item));

  if (touched.length === 0) {
    return state;
  }

  const powers = { ...state.powers };

  for (const { power } of touched) {
    powers[power] = state.powerDuration;
    events.push({ kind: 'power', power });
  }

  return {
    ...state,
    powers,
    items: state.items.filter((item: ItemState) => !touched.includes(item)),
  };
}

function pullThreads(
  state: PlatformerState,
  level: Level,
  events: PlatformerEvent[],
): PlatformerState {
  const body = bodyOf(state);
  const pulledCells = state.pulledThreads.map((thread: PulledThread) => thread.cell);
  let pulled = state.pulledThreads;

  if (state.powers.magnet > 0) {
    const free = level.threads.filter(
      (cell: Cell) => !state.takenThreads.has(cell) && !pulledCells.includes(cell),
    );

    pulled = [...pulled, ...attract(body, free)];
  }

  if (pulled.length === 0) {
    return state;
  }

  const takenThreads = new Set<Cell>(state.takenThreads);
  const pulledThreads: PulledThread[] = [];

  for (const thread of pulled) {
    const moved = pull(thread, body);

    if (moved === null) {
      takenThreads.add(thread.cell);
      events.push({ kind: 'thread', cell: thread.cell });
    } else {
      pulledThreads.push(moved);
    }
  }

  return { ...state, takenThreads, pulledThreads };
}

// ── Aufsammeln, Haltepunkt, Sturz, Ausgang ─────────────────────────────────

function collect(moved: PlatformerState, level: Level, events: PlatformerEvent[], canExit: boolean): PlatformerState {
  if (moved.door !== null) {
    return moved;
  }

  if (moved.bridgeRide === null && hasFallen(moved, level)) {
    events.push({ kind: 'fall' });

    // Fäden, die noch zum Magneten unterwegs sind, kehren an ihren Platz zurück.
    return {
      ...countFall(moved, level, events),
      fallSteps: FALL_STEPS,
      velocityX: 0,
      velocityY: 0,
      pulledThreads: [],
    };
  }

  const state = pullThreads(takeItems(moved, events), level, events);
  const shape = shapeFor(state.isBig);
  const pulledCells = state.pulledThreads.map((thread: PulledThread) => thread.cell);
  const restingThreads = level.threads.filter((cell: Cell) => !pulledCells.includes(cell));
  const takenThreads = take(state, restingThreads, state.takenThreads, 'thread', events);
  const takenButtons = take(state, level.buttons, state.takenButtons, 'button', events);
  const takenTreasures = take(state, level.treasures, state.takenTreasures, 'treasure', events);
  const checkpoint = reachedCheckpoint(state, level);
  const door = canExit ? level.doors.find((cell: Cell) => isInDoorway(state, shape, cell)) ?? null : null;

  if (door !== null) {
    events.push({ kind: 'door', cell: door });
  }

  const collected: PlatformerState = {
    ...state,
    takenThreads,
    takenButtons,
    takenTreasures,
    door,
  };

  if (checkpoint === undefined || checkpoint === state.respawn) {
    return collected;
  }

  events.push({ kind: 'checkpoint', cell: checkpoint });

  // Wer auf der Brücke ankommt, geht sie noch zu Ende. Sonst fiele die Figur kurz vor einer Kante.
  const bridges = state.bridgeRide === null ? NO_BRIDGES : state.bridges;

  return { ...collected, respawn: checkpoint, fallsHere: 0, bridges };
}

/** Der Auslöser eines Tors gilt auch, wenn die Figur über ihn hinwegspringt. */
function reachedCheckpoint(state: PlatformerState, level: Level): Cell | undefined {
  const shape = shapeFor(state.isBig);
  const touched = level.checkpoints.find((cell: Cell) => touches(state, shape, cell));

  if (touched !== undefined) {
    return touched;
  }

  const gate = gateAround(level.gates, state.openGates, state.x);

  if (gate === null || state.respawn.column >= gate.trigger.column) {
    return undefined;
  }

  return gate.trigger;
}

function take(
  state: PlatformerState,
  cells: readonly Cell[],
  taken: ReadonlySet<Cell>,
  kind: FindKind,
  events: PlatformerEvent[],
): ReadonlySet<Cell> {
  const shape = shapeFor(state.isBig);
  const found = cells.filter((cell: Cell) => !taken.has(cell) && touches(state, shape, cell));

  if (found.length === 0) {
    return taken;
  }

  found.forEach((cell: Cell) => events.push({ kind, cell }));

  return new Set<Cell>([...taken, ...found]);
}

function touches(state: PlatformerState, shape: BodyShape, cell: Cell): boolean {
  const centerY = cell.row + 0.5;

  return (
    Math.abs(state.x - (cell.column + 0.5)) < shape.halfWidth + PICKUP_REACH &&
    state.y > centerY - PICKUP_REACH &&
    state.y - shape.height < centerY + PICKUP_REACH
  );
}

/** Die Tür ist zwei Kacheln hoch: wer hineinhüpft, ist auch durch. */
function isInDoorway(state: PlatformerState, shape: BodyShape, door: Cell): boolean {
  return (
    touches(state, shape, door) || touches(state, shape, { column: door.column, row: door.row - 1 })
  );
}

function hasFallen(state: PlatformerState, level: Level): boolean {
  const shape = shapeFor(state.isBig);

  if (state.y - shape.height > level.rows) {
    return true;
  }

  const terrain = terrainOf(state, level);
  const row = Math.floor(state.y - GUTTER_DEPTH);

  return bodyColumns(state.x, shape).some((column: number) => terrain.at(column, row) === 'gutter');
}
