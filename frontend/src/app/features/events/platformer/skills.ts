import { ItemPower } from '../../../models/economy.types';
import { AirFlow, BODY_HEIGHT, Body, bodyColumns, shapeFor } from './body';
import { CRITTER_SIZE, CritterState } from './critters';
import { Glow, Level, TileKind, tileAt } from './level';
import { STEPS_PER_SECOND } from './units';

/** Schirm und Laterne: bleiben für immer, öffnen Wege und brauchen keinen eigenen Knopf. */
export interface Skills {
  readonly hasUmbrella: boolean;
  readonly hasLantern: boolean;
}

export const NO_SKILLS: Skills = { hasUmbrella: false, hasLantern: false };

export function skillsFrom(powers: readonly ItemPower[]): Skills {
  return { hasUmbrella: powers.includes('glide'), hasLantern: powers.includes('light') };
}

export const LANTERN_RADIUS = 6;
export const CRITTER_LIGHT_RADIUS = 5;
/** So lange weht jeder der beiden wechselnden Aufwinde. */
export const UPDRAFT_STEPS = 2 * STEPS_PER_SECOND;

const GLIDE_FALL_SPEED = 2.5;
const UPDRAFT_SPEED = 7;

/** Was die Leuchtflächen von der Figur wissen müssen. */
export interface LightCarrier {
  readonly x: number;
  readonly y: number;
  readonly isGrounded: boolean;
  readonly isBig: boolean;
  readonly skills: Skills;
  readonly firmGlows: readonly Glow[];
}

export function isBlowing(tile: TileKind, steps: number): boolean {
  const isFirstTurn = Math.floor(steps / UPDRAFT_STEPS) % 2 === 0;

  return (
    tile === 'updraft' ||
    (tile === 'updraftFirst' && isFirstTurn) ||
    (tile === 'updraftSecond' && !isFirstTurn)
  );
}

/** Die Luft unter dem offenen Schirm. */
export function airAround(level: Level, body: Body, steps: number): AirFlow {
  const row = Math.floor(body.y - body.shape.height / 2);
  const isRising = isBlowing(tileAt(level, Math.floor(body.x), row), steps);

  return {
    maximumFallSpeed: GLIDE_FALL_SPEED,
    riseSpeed: isRising ? UPDRAFT_SPEED : null,
  };
}

/** Leuchtflächen, die in diesem Schritt tragen. Ohne Laterne ist es keine. */
export function firmGlows(
  level: Level,
  carrier: LightCarrier,
  critters: readonly CritterState[],
): readonly Glow[] {
  if (!carrier.skills.hasLantern || level.glows.length === 0) {
    return [];
  }

  const lights = critters.filter((critter: CritterState) => critter.carriesLight);
  const feet = bodyColumns(carrier.x, shapeFor(carrier.isBig));

  return level.glows.filter(
    (glow: Glow) =>
      (!glow.needsCritterLight &&
        isWithin(glow, carrier.x, carrier.y - BODY_HEIGHT / 2, LANTERN_RADIUS)) ||
      lights.some((light: CritterState) =>
        isWithin(glow, light.x, light.y - CRITTER_SIZE / 2, CRITTER_LIGHT_RADIUS),
      ) ||
      isStoodOn(glow, carrier, feet),
  );
}

function isWithin(glow: Glow, x: number, y: number, radius: number): boolean {
  const distanceX = glow.column + 0.5 - x;
  const distanceY = glow.row + 0.5 - y;

  return distanceX * distanceX + distanceY * distanceY <= radius * radius;
}

/** Wer schon auf der Fläche steht, fällt nicht, wenn das Licht weiterzieht. */
function isStoodOn(glow: Glow, carrier: LightCarrier, feet: readonly number[]): boolean {
  return (
    carrier.isGrounded &&
    glow.row === carrier.y &&
    feet.includes(glow.column) &&
    carrier.firmGlows.includes(glow)
  );
}
