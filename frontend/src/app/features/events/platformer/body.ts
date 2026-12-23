import { Terrain } from './terrain';
import { EDGE, GRAVITY, MAX_FALL_SPEED, STEP_SECONDS } from './units';

export const BODY_WIDTH = 0.8;
export const BODY_HEIGHT = 1.4;
/** So viel größer macht der Riesenknopf. */
export const BIG_SCALE = 1.6;

const CORNER_SLIP = 0.3;
/** Beim Wachsen darf die Figur so weit zur Seite rücken, bis sie passt. */
const GROW_SHIFTS: readonly number[] = [0, 0.15, -0.15, 0.3, -0.3, 0.45, -0.45];

export interface BodyShape {
  readonly halfWidth: number;
  readonly height: number;
}

const SMALL_SHAPE: BodyShape = { halfWidth: BODY_WIDTH / 2, height: BODY_HEIGHT };
const BIG_SHAPE: BodyShape = {
  halfWidth: (BODY_WIDTH / 2) * BIG_SCALE,
  height: BODY_HEIGHT * BIG_SCALE,
};

/** Der Körper während eines Schritts — die Teilschritte rechnen darauf weiter. */
export interface Body {
  /** Mitte zwischen den Füßen. */
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  isGrounded: boolean;
  readonly shape: BodyShape;
}

export interface VerticalMove {
  /** Aufprall-Tempo bei einer Landung, sonst `null`. */
  readonly landingSpeed: number | null;
  readonly isOnAwning: boolean;
  /** Zeile, an der sich der Kopf gestoßen hat, sonst `null`. */
  readonly headRow: number | null;
}

const FREE_MOVE: VerticalMove = { landingSpeed: null, isOnAwning: false, headRow: null };

export function shapeFor(isBig: boolean): BodyShape {
  if (isBig) {
    return BIG_SHAPE;
  }

  return SMALL_SHAPE;
}

/** Alle Spalten, die der Körper bei dieser Lage berührt, von links nach rechts. */
export function bodyColumns(centerX: number, shape: BodyShape): readonly number[] {
  const left = Math.floor(centerX - shape.halfWidth + EDGE);
  const right = Math.floor(centerX + shape.halfWidth - EDGE);

  return Array.from({ length: right - left + 1 }, (_: unknown, index: number) => left + index);
}

/** Wo die große Figur Platz hat, oder `null`: dann bleibt sie vorerst klein. */
export function placeToGrow(terrain: Terrain, centerX: number, feetY: number): number | null {
  for (const shift of GROW_SHIFTS) {
    if (isFree(terrain, centerX + shift, feetY, BIG_SHAPE)) {
      return centerX + shift;
    }
  }

  return null;
}

export function moveHorizontally(body: Body, terrain: Terrain): void {
  if (body.velocityX === 0) {
    return;
  }

  const { halfWidth } = body.shape;
  const direction = Math.sign(body.velocityX);
  const nextX = body.x + body.velocityX * STEP_SECONDS;
  const leadingColumn = Math.floor(nextX + direction * (halfWidth - EDGE));

  if (!isWall(terrain, leadingColumn, body.y, body.shape)) {
    body.x = nextX;

    return;
  }

  if (direction > 0) {
    body.x = leadingColumn - halfWidth;
  } else {
    body.x = leadingColumn + 1 + halfWidth;
  }

  body.velocityX = 0;
}

export function moveVertically(body: Body, terrain: Terrain): VerticalMove {
  const previousVelocity = body.velocityY;

  body.velocityY = Math.min(previousVelocity + GRAVITY * STEP_SECONDS, MAX_FALL_SPEED);

  // Mittleres Tempo des Schritts: so stimmen Sprunghöhen genau mit v² / 2g überein.
  const nextY = body.y + ((previousVelocity + body.velocityY) / 2) * STEP_SECONDS;

  if (nextY < body.y) {
    return rise(body, terrain, nextY);
  }

  return sink(body, terrain, nextY);
}

function isWall(terrain: Terrain, column: number, feetY: number, shape: BodyShape): boolean {
  const topRow = Math.floor(feetY - shape.height + EDGE);
  const bottomRow = Math.floor(feetY - EDGE);

  for (let row = topRow; row <= bottomRow; row++) {
    if (terrain.at(column, row) === 'solid') {
      return true;
    }
  }

  return false;
}

function isFree(terrain: Terrain, centerX: number, feetY: number, shape: BodyShape): boolean {
  return !bodyColumns(centerX, shape).some((column: number) =>
    isWall(terrain, column, feetY, shape),
  );
}

function rise(body: Body, terrain: Terrain, nextY: number): VerticalMove {
  const { shape } = body;
  const headRow = Math.floor(nextY - shape.height);
  const isBlocked = (centerX: number): boolean =>
    bodyColumns(centerX, shape).some((column: number) => terrain.at(column, headRow) === 'solid');

  if (!isBlocked(body.x)) {
    body.y = nextY;

    return FREE_MOVE;
  }

  const slippedX = slipPastCorner(body.x, shape, isBlocked);

  if (slippedX !== null && isFree(terrain, slippedX, body.y, shape)) {
    body.x = slippedX;
    body.y = nextY;

    return FREE_MOVE;
  }

  body.y = headRow + 1 + shape.height;
  body.velocityY = 0;

  return { ...FREE_MOVE, headRow };
}

/** Steht nur eine Ecke im Weg, liefert das die Lage knapp daneben. */
function slipPastCorner(
  centerX: number,
  shape: BodyShape,
  isBlocked: (centerX: number) => boolean,
): number | null {
  const left = centerX - shape.halfWidth;
  const right = centerX + shape.halfWidth;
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

function sink(body: Body, terrain: Terrain, nextY: number): VerticalMove {
  const footRow = Math.floor(nextY + EDGE);
  // Nur wer eben noch darüber war, landet — durch Plattformen kommt man von unten hindurch.
  const wasAbove = body.y <= footRow + EDGE;
  const supports = bodyColumns(body.x, body.shape).filter((column: number) =>
    terrain.isSupport(column, footRow),
  );

  if (!wasAbove || supports.length === 0) {
    body.y = nextY;

    return FREE_MOVE;
  }

  const landingSpeed = body.velocityY;
  const centerColumn = Math.floor(body.x);
  const isOnAwning =
    supports.some((column: number) => terrain.at(column, footRow) === 'awning') &&
    (terrain.at(centerColumn, footRow) === 'awning' || !terrain.isSupport(centerColumn, footRow));

  body.y = footRow;
  body.velocityY = 0;
  body.isGrounded = !isOnAwning;

  return { landingSpeed, isOnAwning, headRow: null };
}
