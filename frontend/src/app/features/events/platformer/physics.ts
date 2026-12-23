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
import { Bridge, NO_BRIDGE, bridgeLength, pointOnBridge, spanBridge } from './bridge';
import { CritterState, contactWith, foldCritter, startCritter, walkCritter } from './critters';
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
import { STEP_SECONDS } from './units';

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
/** So nah an ihrem Anfang geht es auf die Brücke. */
const BRIDGE_REACH = 1.2;

/** Links, keine, rechts. */
export type Direction = -1 | 0 | 1;

export interface PlatformerInput {
  readonly run: Direction;
  readonly isJumpHeld: boolean;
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
  readonly bridge: Bridge | null;
  /** Anteil des Wegs über die Brücke, `null` heißt: die Figur ist nicht darauf. */
  readonly bridgeProgress: number | null;
  /** Durch diese Tür ist die Figur gegangen, danach bewegt sie sich nicht mehr. */
  readonly door: Cell | null;
  readonly skills: Skills;
  /** Hängt am offenen Schirm. */
  readonly isGliding: boolean;
  /** Leuchtflächen, die gerade tragen. */
  readonly firmGlows: readonly Glow[];
  /** Gezählte Schritte, danach wechseln die Aufwinde. */
  readonly steps: number;
  readonly takenThreads: ReadonlySet<Cell>;
  readonly takenButtons: ReadonlySet<Cell>;
  readonly openedBoxes: ReadonlySet<Box>;
  readonly brokenCrates: ReadonlySet<Cell>;
  readonly powers: PowerSteps;
  /** Gewachsen ist sie erst, wenn der Platz reicht — nicht schon mit dem Riesenknopf. */
  readonly isBig: boolean;
  readonly items: readonly ItemState[];
  readonly pulledThreads: readonly PulledThread[];
  readonly critters: readonly CritterState[];
}

export type BounceSurface = 'awning' | 'critter';

export type PlatformerEvent =
  | { readonly kind: 'jump' }
  | { readonly kind: 'land'; readonly speed: number }
  | { readonly kind: 'bounce'; readonly surface: BounceSurface }
  | { readonly kind: 'thread' | 'button' | 'checkpoint' | 'crate'; readonly cell: Cell }
  | { readonly kind: 'box'; readonly cell: Cell; readonly content: BoxContent }
  | { readonly kind: 'power' | 'powerEnd'; readonly power: PowerKind }
  | { readonly kind: 'fold' }
  | { readonly kind: 'fall' }
  | { readonly kind: 'bridge' }
  | { readonly kind: 'door'; readonly cell: Cell };

export interface StepResult {
  readonly state: PlatformerState;
  readonly events: readonly PlatformerEvent[];
}

const NO_INPUT: PlatformerInput = { run: 0, isJumpHeld: false };

/** Womit ein Abschnitt beginnt, wenn die Figur nicht zum ersten Mal kommt. */
export interface StartOptions {
  readonly respawn?: Cell;
  readonly skills?: Skills;
  readonly takenThreads?: ReadonlySet<Cell>;
  readonly takenButtons?: ReadonlySet<Cell>;
  readonly openedBoxes?: ReadonlySet<Box>;
  readonly brokenCrates?: ReadonlySet<Cell>;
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
    bridge: NO_BRIDGE,
    door: null,
    skills: options.skills ?? NO_SKILLS,
    firmGlows: [],
    steps: 0,
    takenThreads: options.takenThreads ?? new Set<Cell>(),
    takenButtons: options.takenButtons ?? new Set<Cell>(),
    openedBoxes: options.openedBoxes ?? new Set<Box>(),
    brokenCrates: options.brokenCrates ?? new Set<Cell>(),
    powers: NO_POWERS,
    items: [],
    critters: level.critters.map(startCritter),
  };
}

/** Alle gesammelten Fäden, auch die aus Kästchen. */
export function countThreads(state: PlatformerState): number {
  const threadBoxes = [...state.openedBoxes].filter((box: Box) => box.content === 'threads');

  return state.takenThreads.size + threadBoxes.length * BOX_THREADS;
}

/** Rechnet genau einen Schritt von 1/60 Sekunde. */
export function step(state: PlatformerState, rawInput: PlatformerInput, level: Level): StepResult {
  const terrain = terrainOf(state, level);
  const critters = state.critters.map((critter: CritterState) => walkCritter(critter, terrain));
  const moved: PlatformerState = {
    ...state,
    steps: state.steps + 1,
    critters,
    items: state.items.map((item: ItemState) => moveItem(item, terrain)),
    firmGlows: firmGlows(level, state, critters),
  };

  if (state.fallSteps > 0) {
    return { state: continueFall(moved, rawInput), events: [] };
  }

  const events: PlatformerEvent[] = [];
  const ready = stepOntoBridge(updatePowers(moved, terrain, events), rawInput);
  let next: PlatformerState;

  if (ready.bridge !== null && ready.bridgeProgress !== null) {
    next = walkBridge(ready, ready.bridge, ready.bridgeProgress, rawInput, level, events);
  } else {
    next = moveFigure(ready, rawInput, level, events);
  }

  return { state: collect(next, level, events), events };
}

function moveFigure(
  state: PlatformerState,
  rawInput: PlatformerInput,
  level: Level,
  events: PlatformerEvent[],
): PlatformerState {
  const input = state.door === null ? rawInput : NO_INPUT;
  const body: Body = {
    x: state.x,
    y: state.y,
    velocityX: runVelocity(state.velocityX, input.run, state.powers.shoes > 0),
    velocityY: state.velocityY,
    isGrounded: false,
    shape: shapeFor(state.isBig),
  };
  const jump = resolveJump(state, input, body, events);
  const brokenCrates = breakCrates(state, body, level, events);
  const terrain = new Terrain(level, brokenCrates, state.firmGlows);

  moveHorizontally(body, terrain);

  const air = airFor(state, input, body, level);
  const vertical = moveVertically(body, terrain, air ?? STILL_AIR);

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
  | 'bridgeProgress'
  | 'pulledThreads'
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
    bridgeProgress: null,
    pulledThreads: [],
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
  return new Terrain(level, state.brokenCrates, state.firmGlows);
}

function bodyOf(state: PlatformerState): Body {
  return { ...state, shape: shapeFor(state.isBig) };
}

// ── Laufen und Abspringen ──────────────────────────────────────────────────

function runVelocity(velocityX: number, run: Direction, hasShoes: boolean): number {
  const speed = RUN_SPEED * (hasShoes ? SHOES_FACTOR : 1);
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

/** Wer am Anfang der Brücke in ihre Richtung läuft, geht darauf weiter. */
function stepOntoBridge(state: PlatformerState, input: PlatformerInput): PlatformerState {
  const { bridge } = state;

  if (bridge === null || state.bridgeProgress !== null || !state.isGrounded) {
    return state;
  }

  const isAtStart = state.y === bridge.from.y && Math.abs(state.x - bridge.from.x) < BRIDGE_REACH;

  if (!isAtStart || input.run !== bridge.direction) {
    return state;
  }

  return { ...state, bridgeProgress: 0, isBig: false };
}

/** Die Brücke führt über alles hinweg: auf ihr gibt es keine Wände und keinen Sturz. */
function walkBridge(
  state: PlatformerState,
  bridge: Bridge,
  previous: number,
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
    bridgeProgress: progress,
  };

  if (progress === 1 || (progress === 0 && input.run === -bridge.direction)) {
    return { ...onBridge, bridgeProgress: null };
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
      bridgeProgress: null,
    };
  }

  return onBridge;
}

/** Der nächste Halt auf dem Weg, hinter dem letzten Haltepunkt ist es die Tür. */
function nextStop(level: Level, respawn: Cell): Cell | undefined {
  return level.checkpoints[level.checkpoints.indexOf(respawn) + 1] ?? level.doors.at(-1);
}

function countFall(
  state: PlatformerState,
  level: Level,
  events: PlatformerEvent[],
): PlatformerState {
  const fallsHere = state.fallsHere + 1;
  const goal = nextStop(level, state.respawn);

  if (fallsHere < FALLS_UNTIL_BRIDGE || state.bridge !== null || goal === undefined) {
    return { ...state, fallsHere };
  }

  events.push({ kind: 'bridge' });

  return { ...state, fallsHere, bridge: spanBridge(terrainOf(state, level), state.respawn, goal) };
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
    powers[power] = POWER_STEPS;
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

function collect(moved: PlatformerState, level: Level, events: PlatformerEvent[]): PlatformerState {
  if (moved.door !== null) {
    return moved;
  }

  if (moved.bridgeProgress === null && hasFallen(moved, level)) {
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
  const checkpoint = level.checkpoints.find((cell: Cell) => touches(state, shape, cell));
  const door = level.doors.find((cell: Cell) => isInDoorway(state, shape, cell)) ?? null;

  if (door !== null) {
    events.push({ kind: 'door', cell: door });
  }

  const collected: PlatformerState = { ...state, takenThreads, takenButtons, door };

  if (checkpoint === undefined || checkpoint === state.respawn) {
    return collected;
  }

  events.push({ kind: 'checkpoint', cell: checkpoint });

  return {
    ...collected,
    respawn: checkpoint,
    fallsHere: 0,
    bridge: NO_BRIDGE,
    bridgeProgress: null,
  };
}

function take(
  state: PlatformerState,
  cells: readonly Cell[],
  taken: ReadonlySet<Cell>,
  kind: 'thread' | 'button',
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
