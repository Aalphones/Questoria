import { Cell, Level, TileKind, tileAt } from './level';

/**
 * Laufen und Springen als reine Rechnung: `step` rechnet genau 1/60 Sekunde und kennt
 * weder Uhr noch Bildschirm noch Zufall. Dieselben Eingaben ergeben immer denselben Verlauf.
 */

export const STEPS_PER_SECOND = 60;
export const STEP_SECONDS = 1 / STEPS_PER_SECOND;

export const BODY_WIDTH = 0.8;
export const BODY_HEIGHT = 1.4;
export const CRITTER_SIZE = 0.7;
/** So lange bleibt die Figur nach einem Sturz weg (300 Millisekunden). */
export const FALL_STEPS = 18;

const HALF_BODY = BODY_WIDTH / 2;
const ACCELERATION = 60;
const BRAKING = 70;
const MAX_FALL_SPEED = 20;
const AWNING_SPEED = 24;

/** 0,1 Sekunden nach der Kante. */
const COYOTE_STEPS = 6;
/** 0,12 Sekunden vor der Landung. */
const JUMP_BUFFER_STEPS = 7;
const JUMP_CUT = 0.45;
/** Auch ein ganz kurzer Tipp ergibt einen brauchbaren Hüpfer: gekürzt wird frühestens danach. */
const MIN_JUMP_STEPS = 4;
const CORNER_SLIP = 0.3;

const CRITTER_WALK_SPEED = 1.5;
const CRITTER_BOUNCE_SPEED = 20;
const CRITTER_FOLD_STEPS = 3 * STEPS_PER_SECOND;
const CRITTER_PUSH_SPEED = 9;
/** Wie tief die Füße schon im Schnittling stecken dürfen, damit es noch „von oben“ ist. */
const CRITTER_TOP_TOLERANCE = 0.35;

/** Sammelstücke sind großzügig: halbe Kantenlänge der Fläche, die der Körper berühren muss. */
const PICKUP_REACH = 0.45;
/** So tief steckt die Figur in der Dachrinne, bevor es als Sturz zählt. */
const GUTTER_DEPTH = 0.4;

const EDGE = 1e-6;

export const TUNING_NAMES = ['gemütlich', 'flott', 'wild'] as const;
export type TuningName = (typeof TUNING_NAMES)[number];

export interface Tuning {
  readonly runSpeed: number;
  readonly gravity: number;
  readonly jumpSpeed: number;
}

export const TUNINGS: Readonly<Record<TuningName, Tuning>> = {
  gemütlich: { runSpeed: 4.5, gravity: 40, jumpSpeed: 16 },
  flott: { runSpeed: 6.5, gravity: 44, jumpSpeed: 17 },
  wild: { runSpeed: 8, gravity: 50, jumpSpeed: 18.5 },
};

/** Links, keine, rechts. */
export type Direction = -1 | 0 | 1;

export interface PlatformerInput {
  readonly run: Direction;
  readonly isJumpHeld: boolean;
}

export interface CritterState {
  /** Mitte zwischen den Füßen. */
  readonly x: number;
  readonly y: number;
  readonly direction: -1 | 1;
  /** Solange größer null, liegt er zusammengefaltet da und tut nichts. */
  readonly foldedSteps: number;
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
  readonly isFinished: boolean;
  readonly takenThreads: ReadonlySet<Cell>;
  readonly takenButtons: ReadonlySet<Cell>;
  readonly critters: readonly CritterState[];
}

export type BounceSurface = 'awning' | 'critter';

export type PlatformerEvent =
  | { readonly kind: 'jump' }
  | { readonly kind: 'land'; readonly speed: number }
  | { readonly kind: 'bounce'; readonly surface: BounceSurface }
  | { readonly kind: 'thread' | 'button' | 'checkpoint'; readonly cell: Cell }
  | { readonly kind: 'fall' }
  | { readonly kind: 'exit' };

export interface StepResult {
  readonly state: PlatformerState;
  readonly events: readonly PlatformerEvent[];
}

const NO_INPUT: PlatformerInput = { run: 0, isJumpHeld: false };

/** Der Körper während eines Schritts — die Teilschritte rechnen darauf weiter. */
interface Body {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  isGrounded: boolean;
}

export function startState(level: Level): PlatformerState {
  return {
    ...standingAt(level.start),
    facing: 1,
    wasJumpHeld: false,
    fallSteps: 0,
    respawn: level.start,
    isFinished: false,
    takenThreads: new Set<Cell>(),
    takenButtons: new Set<Cell>(),
    critters: level.critters.map((cell: Cell): CritterState => ({
      x: cell.column + 0.5,
      y: cell.row + 1,
      direction: -1,
      foldedSteps: 0,
    })),
  };
}

/** Rechnet genau einen Schritt von 1/60 Sekunde. */
export function step(
  state: PlatformerState,
  rawInput: PlatformerInput,
  level: Level,
  tuning: Tuning,
): StepResult {
  const critters = state.critters.map((critter: CritterState) => walkCritter(critter, level));

  if (state.fallSteps > 0) {
    return { state: continueFall({ ...state, critters }, rawInput), events: [] };
  }

  const input = state.isFinished ? NO_INPUT : rawInput;
  const events: PlatformerEvent[] = [];
  const body: Body = {
    x: state.x,
    y: state.y,
    velocityX: runVelocity(state.velocityX, input.run, tuning),
    velocityY: state.velocityY,
    isGrounded: false,
  };
  const jump = resolveJump(state, input, body, tuning, events);

  moveHorizontally(body, level);

  const landing = moveVertically(body, level, tuning.gravity);

  if (landing === 'awning') {
    bounce(body, AWNING_SPEED, 'awning', events);
  } else if (landing !== null && !state.isGrounded) {
    events.push({ kind: 'land', speed: landing });
  }

  const touchedCritters = touchCritters(body, critters, events);
  const hasBounced = events.some((event: PlatformerEvent) => event.kind === 'bounce');
  const next: PlatformerState = {
    ...state,
    x: body.x,
    y: body.y,
    velocityX: body.velocityX,
    velocityY: body.velocityY,
    facing: input.run === 0 ? state.facing : input.run,
    isGrounded: body.isGrounded,
    coyoteSteps: nextCoyoteSteps(body.isGrounded, jump.coyoteSteps, hasBounced),
    jumpBufferSteps: hasBounced ? 0 : jump.bufferSteps,
    wasJumpHeld: rawInput.isJumpHeld,
    jumpSteps: hasBounced || body.velocityY >= 0 ? null : jump.jumpSteps,
    critters: touchedCritters,
  };

  return { state: collect(next, level, events), events };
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

// ── Laufen und Abspringen ──────────────────────────────────────────────────

function runVelocity(velocityX: number, run: Direction, tuning: Tuning): number {
  const target = run * tuning.runSpeed;
  const isSpeedingUp = run !== 0 && velocityX * run >= 0 && Math.abs(velocityX) < tuning.runSpeed;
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
  tuning: Tuning,
  events: PlatformerEvent[],
): JumpTimers {
  let bufferSteps = state.jumpBufferSteps;

  if (input.isJumpHeld && !state.wasJumpHeld) {
    // Der Tipp zählt in diesem Schritt und in den folgenden JUMP_BUFFER_STEPS.
    bufferSteps = JUMP_BUFFER_STEPS + 1;
  }

  if (bufferSteps > 0 && state.coyoteSteps > 0) {
    body.velocityY = -tuning.jumpSpeed;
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

// ── Kollision ──────────────────────────────────────────────────────────────

/** Trägt die Kachel eine Figur, die von oben kommt? */
function isSupport(tile: TileKind): boolean {
  return tile === 'solid' || tile === 'platform' || tile === 'awning';
}

function bodyColumns(centerX: number): readonly number[] {
  const left = Math.floor(centerX - HALF_BODY + EDGE);
  const right = Math.floor(centerX + HALF_BODY - EDGE);

  if (left === right) {
    return [left];
  }

  return [left, right];
}

function isWall(level: Level, column: number, feetY: number): boolean {
  const topRow = Math.floor(feetY - BODY_HEIGHT + EDGE);
  const bottomRow = Math.floor(feetY - EDGE);

  for (let row = topRow; row <= bottomRow; row++) {
    if (tileAt(level, column, row) === 'solid') {
      return true;
    }
  }

  return false;
}

function moveHorizontally(body: Body, level: Level): void {
  if (body.velocityX === 0) {
    return;
  }

  const direction = Math.sign(body.velocityX);
  const nextX = body.x + body.velocityX * STEP_SECONDS;
  const leadingColumn = Math.floor(nextX + direction * (HALF_BODY - EDGE));

  if (!isWall(level, leadingColumn, body.y)) {
    body.x = nextX;

    return;
  }

  if (direction > 0) {
    body.x = leadingColumn - HALF_BODY;
  } else {
    body.x = leadingColumn + 1 + HALF_BODY;
  }

  body.velocityX = 0;
}

/** Liefert das Aufprall-Tempo bei einer Landung, `awning` auf einer Markise, sonst `null`. */
function moveVertically(body: Body, level: Level, gravity: number): number | 'awning' | null {
  const previousVelocity = body.velocityY;

  body.velocityY = Math.min(previousVelocity + gravity * STEP_SECONDS, MAX_FALL_SPEED);

  // Mittleres Tempo des Schritts: so stimmen Sprunghöhen genau mit v² / 2g überein.
  const nextY = body.y + ((previousVelocity + body.velocityY) / 2) * STEP_SECONDS;

  if (nextY < body.y) {
    rise(body, level, nextY);

    return null;
  }

  return sink(body, level, nextY);
}

function rise(body: Body, level: Level, nextY: number): void {
  const headRow = Math.floor(nextY - BODY_HEIGHT);
  const isBlocked = (centerX: number): boolean =>
    bodyColumns(centerX).some((column: number) => tileAt(level, column, headRow) === 'solid');

  if (!isBlocked(body.x)) {
    body.y = nextY;

    return;
  }

  const slippedX = slipPastCorner(body.x, isBlocked);

  if (
    slippedX !== null &&
    !bodyColumns(slippedX).some((column: number) => isWall(level, column, body.y))
  ) {
    body.x = slippedX;
    body.y = nextY;

    return;
  }

  body.y = headRow + 1 + BODY_HEIGHT;
  body.velocityY = 0;
}

/** Steht nur eine Ecke im Weg, liefert das die Lage knapp daneben. */
function slipPastCorner(centerX: number, isBlocked: (centerX: number) => boolean): number | null {
  const left = centerX - HALF_BODY;
  const right = centerX + HALF_BODY;
  const overlapLeft = Math.floor(left) + 1 - left;
  const overlapRight = right - Math.floor(right);

  if (overlapLeft < CORNER_SLIP && !isBlocked(centerX + overlapLeft)) {
    return centerX + overlapLeft;
  }

  if (overlapRight < CORNER_SLIP && !isBlocked(centerX - overlapRight)) {
    return centerX - overlapRight;
  }

  return null;
}

function sink(body: Body, level: Level, nextY: number): number | 'awning' | null {
  const footRow = Math.floor(nextY + EDGE);
  // Nur wer eben noch darüber war, landet — durch Plattformen kommt man von unten hindurch.
  const wasAbove = body.y <= footRow + EDGE;
  const supports = bodyColumns(body.x)
    .map((column: number) => tileAt(level, column, footRow))
    .filter(isSupport);

  if (!wasAbove || supports.length === 0) {
    body.y = nextY;

    return null;
  }

  const impactSpeed = body.velocityY;
  const centerTile = tileAt(level, Math.floor(body.x), footRow);
  const isAwning =
    supports.includes('awning') && (centerTile === 'awning' || !isSupport(centerTile));

  body.y = footRow;
  body.velocityY = 0;

  if (isAwning) {
    return 'awning';
  }

  body.isGrounded = true;

  return impactSpeed;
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

// ── Schnittlinge ───────────────────────────────────────────────────────────

function walkCritter(critter: CritterState, level: Level): CritterState {
  if (critter.foldedSteps > 0) {
    return { ...critter, foldedSteps: critter.foldedSteps - 1 };
  }

  const x = critter.x + critter.direction * CRITTER_WALK_SPEED * STEP_SECONDS;
  const column = Math.floor(x + (critter.direction * CRITTER_SIZE) / 2);
  const canWalkOn =
    tileAt(level, column, critter.y - 1) !== 'solid' && isSupport(tileAt(level, column, critter.y));

  if (canWalkOn) {
    return { ...critter, x };
  }

  if (critter.direction === 1) {
    return { ...critter, direction: -1 };
  }

  return { ...critter, direction: 1 };
}

function touchCritters(
  body: Body,
  critters: readonly CritterState[],
  events: PlatformerEvent[],
): readonly CritterState[] {
  return critters.map((critter: CritterState): CritterState => {
    if (critter.foldedSteps > 0 || !overlapsCritter(body, critter)) {
      return critter;
    }

    const isFromAbove =
      body.velocityY > 0 && body.y <= critter.y - CRITTER_SIZE + CRITTER_TOP_TOLERANCE;

    if (isFromAbove) {
      bounce(body, CRITTER_BOUNCE_SPEED, 'critter', events);

      return { ...critter, foldedSteps: CRITTER_FOLD_STEPS };
    }

    if (body.x < critter.x) {
      body.velocityX = -CRITTER_PUSH_SPEED;
    } else {
      body.velocityX = CRITTER_PUSH_SPEED;
    }

    return critter;
  });
}

function overlapsCritter(body: Body, critter: CritterState): boolean {
  return (
    Math.abs(body.x - critter.x) < HALF_BODY + CRITTER_SIZE / 2 &&
    body.y > critter.y - CRITTER_SIZE &&
    body.y - BODY_HEIGHT < critter.y
  );
}

// ── Aufsammeln, Haltepunkt, Sturz, Ausgang ─────────────────────────────────

function collect(state: PlatformerState, level: Level, events: PlatformerEvent[]): PlatformerState {
  if (state.isFinished) {
    return state;
  }

  if (hasFallen(state, level)) {
    events.push({ kind: 'fall' });

    return { ...state, fallSteps: FALL_STEPS, velocityX: 0, velocityY: 0 };
  }

  const takenThreads = take(state, level.threads, state.takenThreads, 'thread', events);
  const takenButtons = take(state, level.buttons, state.takenButtons, 'button', events);
  const checkpoint = level.checkpoints.find((cell: Cell) => touches(state, cell));
  let respawn = state.respawn;

  if (checkpoint !== undefined && checkpoint !== respawn) {
    respawn = checkpoint;
    events.push({ kind: 'checkpoint', cell: checkpoint });
  }

  const isFinished = isInDoorway(state, level.exit);

  if (isFinished) {
    events.push({ kind: 'exit' });
  }

  return { ...state, takenThreads, takenButtons, respawn, isFinished };
}

function take(
  state: PlatformerState,
  cells: readonly Cell[],
  taken: ReadonlySet<Cell>,
  kind: 'thread' | 'button',
  events: PlatformerEvent[],
): ReadonlySet<Cell> {
  const found = cells.filter((cell: Cell) => !taken.has(cell) && touches(state, cell));

  if (found.length === 0) {
    return taken;
  }

  found.forEach((cell: Cell) => events.push({ kind, cell }));

  return new Set<Cell>([...taken, ...found]);
}

function touches(state: PlatformerState, cell: Cell): boolean {
  const centerY = cell.row + 0.5;

  return (
    Math.abs(state.x - (cell.column + 0.5)) < HALF_BODY + PICKUP_REACH &&
    state.y > centerY - PICKUP_REACH &&
    state.y - BODY_HEIGHT < centerY + PICKUP_REACH
  );
}

/** Die Tür ist zwei Kacheln hoch: wer hineinhüpft, ist auch durch. */
function isInDoorway(state: PlatformerState, exit: Cell): boolean {
  return touches(state, exit) || touches(state, { column: exit.column, row: exit.row - 1 });
}

function hasFallen(state: PlatformerState, level: Level): boolean {
  if (state.y - BODY_HEIGHT > level.rows) {
    return true;
  }

  const row = Math.floor(state.y - GUTTER_DEPTH);

  return bodyColumns(state.x).some((column: number) => tileAt(level, column, row) === 'gutter');
}
