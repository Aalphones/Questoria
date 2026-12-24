import { Body } from './body';
import { Box, Cell, PowerKind } from './level';
import { Terrain } from './terrain';
import { EDGE, GRAVITY, MAX_FALL_SPEED, STEPS_PER_SECOND, STEP_SECONDS } from './units';

/**
 * Items aus dem Nähkästchen: sie springen heraus, laufen los und wirken beim Berühren acht
 * Sekunden lang. Keines braucht einen eigenen Knopf, und keines kann man verlieren.
 */

export const ITEM_SIZE = 0.7;
export const POWER_STEPS = 8 * STEPS_PER_SECOND;
/** So lange steigt ein Item aus dem Kästchen. */
export const EMERGE_STEPS = 12;

/** Der Sprung aus dem Kästchen trägt es so weit, dass eine weiterlaufende Figur es trifft. */
const LAUNCH_SPEED = 7.5;
const LAUNCH_HOP_SPEED = 9;
const WALK_SPEED = 1.5;
const MAGNET_RADIUS = 4.5;
const MAGNET_CATCH_DISTANCE = 0.55;
const PULL_START_SPEED = 5;
const PULL_ACCELERATION = 45;
/** Der Faden hüpft erst hoch und fliegt dann zur Figur. */
const PULL_HOP_STEPS = 12;
const PULL_HOP_SPEED = 5;
/** So lange vor dem Ende blinkt eine Wirkung. */
const ENDING_STEPS = 120;
const BLINK_STEPS = 8;

/** Restschritte je Wirkung, null heißt aus. */
export type PowerSteps = Readonly<Record<PowerKind, number>>;

export const NO_POWERS: PowerSteps = { magnet: 0, shoes: 0, giant: 0 };

export interface ItemState {
  readonly power: PowerKind;
  /** Mitte zwischen den Füßen. */
  readonly x: number;
  readonly y: number;
  readonly velocityY: number;
  readonly direction: -1 | 1;
  /** Solange größer null, steigt es noch aus dem Kästchen. */
  readonly emergeSteps: number;
  /** Vom Herausspringen bis zur ersten Landung. */
  readonly isFlying: boolean;
}

/** Ein Faden auf dem Weg zum Magneten. */
export interface PulledThread {
  readonly cell: Cell;
  readonly x: number;
  readonly y: number;
  readonly steps: number;
}

/** Ist eine Wirkung gerade zu sehen? Kurz vor dem Ende blinkt sie. */
export function isShown(powers: PowerSteps, power: PowerKind): boolean {
  const rest = powers[power];

  return rest > ENDING_STEPS || Math.floor(rest / BLINK_STEPS) % 2 === 1;
}

export function tickPowers(powers: PowerSteps): PowerSteps {
  return {
    magnet: Math.max(powers.magnet - 1, 0),
    shoes: Math.max(powers.shoes - 1, 0),
    giant: Math.max(powers.giant - 1, 0),
  };
}

export function itemFrom(box: Box, power: PowerKind, direction: -1 | 1): ItemState {
  return {
    power,
    x: box.column + 0.5,
    y: box.row,
    velocityY: -LAUNCH_HOP_SPEED,
    direction,
    emergeSteps: EMERGE_STEPS,
    isFlying: true,
  };
}

export function moveItem(item: ItemState, terrain: Terrain): ItemState {
  if (item.emergeSteps > 0) {
    return { ...item, emergeSteps: item.emergeSteps - 1 };
  }

  return dropItem(advanceItem(item, terrain), terrain);
}

export function isTouchingItem(body: Body, item: ItemState): boolean {
  return (
    item.emergeSteps === 0 &&
    Math.abs(body.x - item.x) < body.shape.halfWidth + ITEM_SIZE / 2 &&
    body.y > item.y - ITEM_SIZE &&
    body.y - body.shape.height < item.y
  );
}

/** Welche Fäden der Magnet in diesem Schritt neu erfasst. */
export function attract(body: Body, threads: readonly Cell[]): readonly PulledThread[] {
  const centerY = body.y - body.shape.height / 2;

  return threads
    .filter(
      (cell: Cell) =>
        Math.hypot(cell.column + 0.5 - body.x, cell.row + 0.5 - centerY) < MAGNET_RADIUS,
    )
    .map((cell: Cell): PulledThread => ({
      cell,
      x: cell.column + 0.5,
      y: cell.row + 0.5,
      steps: 0,
    }));
}

/** Zieht einen Faden weiter, `null` heißt: er ist bei der Figur angekommen. */
export function pull(thread: PulledThread, body: Body): PulledThread | null {
  const offsetX = body.x - thread.x;
  const offsetY = body.y - body.shape.height / 2 - thread.y;
  const distance = Math.hypot(offsetX, offsetY);
  const travel =
    (PULL_START_SPEED + PULL_ACCELERATION * thread.steps * STEP_SECONDS) * STEP_SECONDS;

  if (distance - travel < MAGNET_CATCH_DISTANCE) {
    return null;
  }

  let hop = 0;

  if (thread.steps < PULL_HOP_STEPS) {
    hop = PULL_HOP_SPEED * STEP_SECONDS;
  }

  return {
    ...thread,
    x: thread.x + (offsetX / distance) * travel,
    y: thread.y + (offsetY / distance) * travel - hop,
    steps: thread.steps + 1,
  };
}

function advanceItem(item: ItemState, terrain: Terrain): ItemState {
  const speed = item.isFlying ? LAUNCH_SPEED : WALK_SPEED;
  const x = item.x + item.direction * speed * STEP_SECONDS;
  const column = Math.floor(x + (item.direction * ITEM_SIZE) / 2);
  const isBlocked = terrain.at(column, Math.floor(item.y - EDGE)) === 'solid';

  // Vom Kästchen darf es herunterfallen, in die Tiefe nicht.
  if (!isBlocked && terrain.hasLandingBelow(column, Math.floor(item.y + EDGE))) {
    return { ...item, x };
  }

  if (item.direction === 1) {
    return { ...item, direction: -1 };
  }

  return { ...item, direction: 1 };
}

function dropItem(item: ItemState, terrain: Terrain): ItemState {
  const velocityY = Math.min(item.velocityY + GRAVITY * STEP_SECONDS, MAX_FALL_SPEED);
  const nextY = item.y + velocityY * STEP_SECONDS;
  const footRow = Math.floor(nextY + EDGE);

  if (item.y <= footRow + EDGE && terrain.isSupport(Math.floor(item.x), footRow)) {
    return { ...item, y: footRow, velocityY: 0, isFlying: false };
  }

  return { ...item, y: nextY, velocityY };
}
