import { Body } from './body';
import { CritterStart } from './level';
import { Terrain } from './terrain';
import { STEPS_PER_SECOND, STEP_SECONDS } from './units';

export const CRITTER_SIZE = 0.7;

const WALK_SPEED = 1.5;
const FOLD_STEPS = 3 * STEPS_PER_SECOND;
/** Wie tief die Füße schon im Schnittling stecken dürfen, damit es noch „von oben“ ist. */
const TOP_TOLERANCE = 0.35;

export interface CritterState {
  /** Mitte zwischen den Füßen. */
  readonly x: number;
  readonly y: number;
  readonly direction: -1 | 1;
  /** Solange größer null, liegt er zusammengefaltet da und tut nichts. */
  readonly foldedSteps: number;
  /** Leuchtet auch zusammengefaltet weiter. */
  readonly carriesLight: boolean;
}

/** `top`: draufgesprungen, `side`: angerempelt, `none`: nicht berührt. */
export type CritterContact = 'none' | 'top' | 'side';

export function startCritter(start: CritterStart): CritterState {
  return {
    x: start.column + 0.5,
    y: start.row + 1,
    direction: -1,
    foldedSteps: 0,
    carriesLight: start.carriesLight,
  };
}

export function foldCritter(critter: CritterState): CritterState {
  return { ...critter, foldedSteps: FOLD_STEPS };
}

export function walkCritter(critter: CritterState, terrain: Terrain): CritterState {
  if (critter.foldedSteps > 0) {
    return { ...critter, foldedSteps: critter.foldedSteps - 1 };
  }

  const x = critter.x + critter.direction * WALK_SPEED * STEP_SECONDS;
  const column = Math.floor(x + (critter.direction * CRITTER_SIZE) / 2);
  const canWalkOn =
    terrain.at(column, critter.y - 1) !== 'solid' && terrain.isSupport(column, critter.y);

  if (canWalkOn) {
    return { ...critter, x };
  }

  if (critter.direction === 1) {
    return { ...critter, direction: -1 };
  }

  return { ...critter, direction: 1 };
}

export function contactWith(body: Body, critter: CritterState): CritterContact {
  const isTouching =
    critter.foldedSteps === 0 &&
    Math.abs(body.x - critter.x) < body.shape.halfWidth + CRITTER_SIZE / 2 &&
    body.y > critter.y - CRITTER_SIZE &&
    body.y - body.shape.height < critter.y;

  if (!isTouching) {
    return 'none';
  }

  if (body.velocityY > 0 && body.y <= critter.y - CRITTER_SIZE + TOP_TOLERANCE) {
    return 'top';
  }

  return 'side';
}
