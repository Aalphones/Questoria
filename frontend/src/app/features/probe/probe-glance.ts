import { Point } from '../events/platformer/effects';

/** So lange wartet der Blick, bis die Blende an der Tür offen ist. */
const DELAY_SECONDS = 0.35;
const PAN_SECONDS = 0.6;
const HOLD_SECONDS = 0.5;
const RETURN_SECONDS = 0.5;

/** Ein Blick der Kamera zu einem Ort und zurück, ohne Worte. */
export class ProbeGlance {
  private seconds = 0;

  constructor(
    readonly spot: Point,
    private readonly isMotionReduced: boolean,
  ) {}

  get isOver(): boolean {
    return this.seconds >= DELAY_SECONDS + PAN_SECONDS + HOLD_SECONDS + RETURN_SECONDS;
  }

  /** Anteil des Wegs zum Ort für dieses Bild. */
  advance(seconds: number): number {
    this.seconds += seconds;

    const time = this.seconds - DELAY_SECONDS;

    if (time <= 0 || this.isOver) {
      return 0;
    }

    // Bei reduzierter Bewegung steht das Bild gleich am Ort und springt danach zurück.
    if (this.isMotionReduced) {
      return 1;
    }

    if (time < PAN_SECONDS) {
      return ease(time / PAN_SECONDS);
    }

    return 1 - ease(Math.max(time - PAN_SECONDS - HOLD_SECONDS, 0) / RETURN_SECONDS);
  }
}

function ease(share: number): number {
  const clamped = Math.min(share, 1);

  return clamped * clamped * (3 - 2 * clamped);
}
