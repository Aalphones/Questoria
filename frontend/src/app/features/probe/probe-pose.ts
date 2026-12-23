import { PlatformerState } from '../events/platformer/physics';
import { variation } from './probe-surface';

/**
 * Romys Haltung in einem Bild. Atmen, Wippen und Neigen rechnet der Code, dafür braucht es keine
 * Bilder; welches Bild dazu gehört, steht in `frame`.
 */

export type RomyFrame = 'stand' | 'blink' | 'jump' | 'glide' | 'yawn' | 'phone' | 'curl' | 'sit';

export interface RomyPose {
  readonly frame: RomyFrame;
  /** Höhe im Verhältnis zur normalen, die Breite gleicht es aus. */
  readonly stretch: number;
  /** Verschiebung nach oben ist negativ, in Kacheln. */
  readonly lift: number;
  /** Neigung in Blickrichtung, im Bogenmaß. */
  readonly tilt: number;
}

/** Ohne Eingabe: nach dieser Zeit kommt die erste Langeweile-Szene. */
const BORED_AFTER_SECONDS = 8;
const SCENE_SECONDS = 4;
/** Szene und Pause danach. */
const SCENE_CYCLE_SECONDS = 7;
const SCENES: readonly RomyFrame[] = ['yawn', 'phone', 'curl', 'sit'];
const BREATH_SECONDS = 3.4;
const BREATH_DEPTH = 0.016;
const BLINK_EVERY_SECONDS = 3.8;
const BLINK_SECONDS = 0.14;
/** Ein Doppelschritt je so vielen Kacheln. */
const STRIDE_TILES = 1.7;
const RUN_BOB = 0.09;
const RUN_LEAN = 0.09;
const RUNNING_SPEED = 0.5;

const STILL: RomyPose = { frame: 'stand', stretch: 1, lift: 0, tilt: 0 };

export interface PoseClock {
  /** Gelaufene Lage, sie taktet die Schritte: so rutschen die Füße nicht. */
  readonly x: number;
  readonly seconds: number;
  /** So lange steht sie schon, ohne dass jemand etwas drückt. */
  readonly idleSeconds: number;
  /** Mischt die Reihenfolge der Szenen. */
  readonly seed: number;
}

export function romyPose(
  state: PlatformerState,
  clock: PoseClock,
  isMotionReduced: boolean,
): RomyPose {
  if (isMotionReduced) {
    return STILL;
  }

  if (!state.isGrounded) {
    if (state.isGliding) {
      return { ...STILL, frame: 'glide', tilt: 0.06 * Math.sin(clock.seconds * 2.4) };
    }

    return { ...STILL, frame: 'jump', tilt: RUN_LEAN / 2 };
  }

  if (Math.abs(state.velocityX) > RUNNING_SPEED) {
    const step = Math.abs(Math.sin((clock.x / STRIDE_TILES) * Math.PI * 2));

    return {
      frame: 'stand',
      stretch: 1 + 0.035 * (step - 0.5),
      lift: -RUN_BOB * step,
      tilt: RUN_LEAN,
    };
  }

  const breath = Math.sin((clock.seconds / BREATH_SECONDS) * Math.PI * 2);

  return { ...STILL, frame: standingFrame(clock), stretch: 1 + BREATH_DEPTH * breath };
}

function standingFrame({ seconds, idleSeconds, seed }: PoseClock): RomyFrame {
  const bored = idleSeconds - BORED_AFTER_SECONDS;

  if (bored >= 0 && bored % SCENE_CYCLE_SECONDS < SCENE_SECONDS) {
    const turn = Math.floor(bored / SCENE_CYCLE_SECONDS);
    const pick = Math.floor(variation(seed + turn) * SCENES.length);

    return SCENES[pick] ?? 'stand';
  }

  return seconds % BLINK_EVERY_SECONDS < BLINK_SECONDS ? 'blink' : 'stand';
}
