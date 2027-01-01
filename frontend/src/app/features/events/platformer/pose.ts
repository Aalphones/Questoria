import { PlatformerState } from './physics';

const RUNNING_SPEED = 0.5;
const RUN_BOB = 0.09;
const RUN_LEAN = 0.09;
const JUMP_LEAN = 0.045;
const JUMP_STRETCH = 1.07;
const GLIDE_SWAY = 0.06;
const BREATH_SECONDS = 3.4;
const BREATH_DEPTH = 0.016;

/** Welche Haltungen als Bild da sind. Was fehlt, rechnet die Haltung aus dem Standbild. */
export interface HeroFrames {
  readonly runCount: number;
  /** Kacheln je Durchgang aller Laufbilder: passt der Wert zum Bild, rutschen die Füße nicht. */
  readonly stride: number;
  readonly hasJump: boolean;
  readonly hasLanding?: boolean;
}

export interface HeroPose {
  readonly frame: 'idle' | 'jump' | 'run' | 'landing';
  /** Nummer des Laufbilds, sonst 0. */
  readonly runIndex: number;
  /** Höhe im Verhältnis zur normalen, die Breite gleicht es aus. */
  readonly stretch: number;
  /** Verschiebung nach oben ist negativ, in Kacheln. */
  readonly lift: number;
  /** Neigung in Blickrichtung, im Bogenmaß. */
  readonly tilt: number;
}

const STILL: HeroPose = { frame: 'idle', runIndex: 0, stretch: 1, lift: 0, tilt: 0 };

/** @param x Gelaufene Lage, sie taktet die Schritte. */
export function heroPose(
  state: PlatformerState,
  { runCount, stride, hasJump, hasLanding }: HeroFrames,
  x: number,
  seconds: number,
  isMotionReduced: boolean,
  landing = false,
): HeroPose {
  if (!state.isGrounded) {
    return airPose(state, hasJump, seconds, isMotionReduced);
  }

  // A registered landing sprite already contains the crouch; never stretch or tilt it.
  if (landing && hasLanding) return { ...STILL, frame: 'landing' };

  if (Math.abs(state.velocityX) > RUNNING_SPEED) {
    return runPose((state.facing * x) / stride, runCount, isMotionReduced);
  }

  if (isMotionReduced) {
    return STILL;
  }

  const breath = Math.sin((seconds / BREATH_SECONDS) * Math.PI * 2);

  return { ...STILL, stretch: 1 + BREATH_DEPTH * breath };
}

function airPose(
  { isGliding, velocityY }: PlatformerState,
  hasJump: boolean,
  seconds: number,
  isMotionReduced: boolean,
): HeroPose {
  const pose: HeroPose = { ...STILL, frame: hasJump ? 'jump' : 'idle' };

  if (isMotionReduced) {
    return pose;
  }

  if (isGliding) {
    return { ...pose, tilt: GLIDE_SWAY * Math.sin(seconds * 2.4) };
  }

  // Beim Aufsteigen führt der Oberkörper, beim Fallen kippt er leicht vor.
  // Die Kontur eines vorhandenen Sprungbilds wird dabei nicht aufgeblasen.
  const phase = Math.max(-1, Math.min(1, velocityY / 16));
  return { ...pose, tilt: JUMP_LEAN + phase * .09, stretch: hasJump ? 1 : 1 + (JUMP_STRETCH - 1) * Math.abs(phase) };
}

/** @param strides Durchgänge in Blickrichtung, rückwärts gelaufen wird nie. */
function runPose(strides: number, runCount: number, isMotionReduced: boolean): HeroPose {
  if (runCount > 0) {
    const share = strides - Math.floor(strides);

    return { ...STILL, frame: 'run', runIndex: Math.floor(share * runCount),
      tilt: isMotionReduced ? 0 : 0.035 };
  }

  if (isMotionReduced) {
    return STILL;
  }

  const step = Math.abs(Math.sin(strides * Math.PI * 2));

  return {
    ...STILL,
    stretch: 1 + 0.035 * (step - 0.5),
    lift: -RUN_BOB * step,
    tilt: RUN_LEAN,
  };
}
