/** Rückmeldung für das Auge: Strecken und Stauchen, Staub, fliegende Fäden. Ändert nie den Spielverlauf. */

const DUST_SECONDS = 0.4;
const THREAD_FLIGHT_SECONDS = 0.45;
/** Rückweg der Figur in ihre normale Form. */
const RESHAPE_SECONDS = 0.09;
const HARD_LANDING_SPEED = 20;

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Dust {
  readonly x: number;
  readonly y: number;
  /** 1 frisch, 0 vergangen. */
  readonly strength: number;
}

interface DustParticle {
  x: number;
  y: number;
  readonly velocityX: number;
  readonly velocityY: number;
  age: number;
}

interface ThreadFlight {
  readonly from: Point;
  age: number;
}

/** Richtungen der Staubwölkchen — fest statt zufällig, das genügt dem Auge. */
const DUST_DIRECTIONS: readonly Point[] = [
  { x: -2.6, y: -0.7 },
  { x: -1.5, y: -1.4 },
  { x: 1.5, y: -1.4 },
  { x: 2.6, y: -0.7 },
];

export class ProbeEffects {
  /** Höhe der Figur im Verhältnis zur normalen: über 1 gestreckt, unter 1 gestaucht. */
  stretch = 1;

  private dust: DustParticle[] = [];
  private flights: ThreadFlight[] = [];

  constructor(private readonly isMotionReduced: boolean) {}

  leaveGround(feet: Point): void {
    this.deform(1.28);
    this.puff(feet);
  }

  hitGround(feet: Point, speed: number): void {
    this.deform(1 - 0.35 * Math.min(speed / HARD_LANDING_SPEED, 1));

    if (speed > HARD_LANDING_SPEED / 2) {
      this.puff(feet);
    }
  }

  /** @param from Bildschirmlage des Fadens in CSS-Pixeln. */
  sendThread(from: Point): void {
    if (!this.isMotionReduced) {
      this.flights.push({ from, age: 0 });
    }
  }

  advance(seconds: number): void {
    this.stretch += (1 - this.stretch) * (1 - Math.exp(-seconds / RESHAPE_SECONDS));

    for (const particle of this.dust) {
      particle.age += seconds;
      particle.x += particle.velocityX * seconds;
      particle.y += particle.velocityY * seconds;
    }

    for (const flight of this.flights) {
      flight.age += seconds;
    }

    this.dust = this.dust.filter((particle: DustParticle) => particle.age < DUST_SECONDS);
    this.flights = this.flights.filter(
      (flight: ThreadFlight) => flight.age < THREAD_FLIGHT_SECONDS,
    );
  }

  visibleDust(): readonly Dust[] {
    return this.dust.map((particle: DustParticle): Dust => ({
      x: particle.x,
      y: particle.y,
      strength: 1 - particle.age / DUST_SECONDS,
    }));
  }

  /** Bildschirmlagen der fliegenden Fäden auf dem Weg zu `target`. */
  threadPositions(target: Point): readonly Point[] {
    return this.flights.map((flight: ThreadFlight): Point => {
      const progress = (flight.age / THREAD_FLIGHT_SECONDS) ** 2;

      return {
        x: flight.from.x + (target.x - flight.from.x) * progress,
        y: flight.from.y + (target.y - flight.from.y) * progress,
      };
    });
  }

  clear(): void {
    this.stretch = 1;
    this.dust = [];
    this.flights = [];
  }

  private deform(stretch: number): void {
    if (!this.isMotionReduced) {
      this.stretch = stretch;
    }
  }

  private puff(feet: Point): void {
    if (this.isMotionReduced) {
      return;
    }

    for (const direction of DUST_DIRECTIONS) {
      this.dust.push({
        x: feet.x,
        y: feet.y - 0.08,
        velocityX: direction.x,
        velocityY: direction.y,
        age: 0,
      });
    }
  }
}
