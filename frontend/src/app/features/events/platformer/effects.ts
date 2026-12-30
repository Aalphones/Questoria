import { BIG_SCALE } from './body';
import { Cell } from './level';

/** Rückmeldung für das Auge: Formänderung, Staub, Splitter, Spuren. Ändert nie den Spielverlauf. */

const PARTICLE_SECONDS = 0.45;
const THREAD_FLIGHT_SECONDS = 0.45;
/** Abstand der Fäden, die zusammen aus einem Kästchen kommen. */
const THREAD_SPACING_SECONDS = 0.09;
/** Rückweg der Figur in ihre normale Form. */
const RESHAPE_SECONDS = 0.09;
const HARD_LANDING_SPEED = 20;
const BUMP_SECONDS = 0.2;
const BUMP_HEIGHT = 0.28;
const TRAIL_SECONDS = 0.4;
const SPLINTER_GRAVITY = 26;

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Staub vom Boden, Splitter einer Kiste, Funken um ein Item. */
export type ParticleKind = 'dust' | 'splinter' | 'spark' | 'magic';

export interface Particle {
  readonly kind: ParticleKind;
  readonly x: number;
  readonly y: number;
  /** 1 frisch, 0 vergangen. */
  readonly strength: number;
}

interface MovingParticle {
  readonly kind: ParticleKind;
  x: number;
  y: number;
  readonly velocityX: number;
  velocityY: number;
  age: number;
}

interface Aging {
  age: number;
}

interface ThreadFlight extends Aging {
  readonly from: Point;
}

interface Bump extends Aging {
  readonly cell: Cell;
}

interface TrailPoint extends Aging, Point {}

/** Feste Richtungen statt Zufall, das genügt dem Auge. */
const DIRECTIONS: Readonly<Record<ParticleKind, readonly Point[]>> = {
  dust: [
    { x: -2.6, y: -0.7 },
    { x: -1.5, y: -1.4 },
    { x: 1.5, y: -1.4 },
    { x: 2.6, y: -0.7 },
  ],
  splinter: [
    { x: -3.4, y: -6 },
    { x: -1.4, y: -8.5 },
    { x: 1.8, y: -7.5 },
    { x: 4.2, y: -5 },
  ],
  magic: Array.from({ length: 12 }, (_, i) => ({ x: Math.cos(i * Math.PI / 6) * 3.8, y: Math.sin(i * Math.PI / 6) * 3.8 })),
  spark: [
    { x: 0, y: -3.6 },
    { x: 3.1, y: -1.8 },
    { x: 3.1, y: 1.8 },
    { x: 0, y: 3.6 },
    { x: -3.1, y: 1.8 },
    { x: -3.1, y: -1.8 },
  ],
};

export interface ActionWave extends Point { readonly kind: 'land' | 'magic'; readonly progress: number; }

export class PlatformerEffects {
  /** Höhe der Figur im Verhältnis zur normalen: über 1 gestreckt, unter 1 gestaucht. */
  stretch = 1;
  /** Größe der Figur im Verhältnis zur normalen, der Riesenknopf lässt sie weich wachsen. */
  size = 1;

  private particles: MovingParticle[] = [];
  private flights: ThreadFlight[] = [];
  private bumps: Bump[] = [];
  private trail: TrailPoint[] = [];
  private waves: { x:number; y:number; kind: ActionWave['kind']; age:number }[] = [];

  constructor(private readonly isMotionReduced: boolean) {}

  leaveGround(feet: Point): void {
    this.deform(1.28);
    this.burst('dust', { x: feet.x, y: feet.y - 0.08 });
  }

  hitGround(feet: Point, speed: number): void {
    this.deform(1 - 0.35 * Math.min(speed / HARD_LANDING_SPEED, 1));

    if (speed > HARD_LANDING_SPEED / 2) {
      this.burst('dust', { x: feet.x, y: feet.y - 0.08 });
      this.wave('land', feet);
    }
  }

  wave(kind: ActionWave['kind'], center: Point): void {
    if (!this.isMotionReduced) this.waves.push({ ...center, kind, age: 0 });
  }

  visibleWaves(): readonly ActionWave[] {
    return this.waves.map(({x,y,kind,age}) => ({x,y,kind,progress:age/.65}));
  }

  burst(kind: ParticleKind, center: Point): void {
    if (this.isMotionReduced) {
      return;
    }

    for (const direction of DIRECTIONS[kind]) {
      this.particles.push({
        kind,
        x: center.x,
        y: center.y,
        velocityX: direction.x,
        velocityY: direction.y,
        age: 0,
      });
    }
  }

  /** @param from Bildschirmlage in CSS-Pixeln. */
  sendThreads(from: Point, count: number): void {
    if (this.isMotionReduced) {
      return;
    }

    for (let index = 0; index < count; index++) {
      this.flights.push({ from, age: -index * THREAD_SPACING_SECONDS });
    }
  }

  /** Das Kästchen hüpft, wenn der Kopf dagegenstößt. */
  bump(cell: Cell): void {
    if (!this.isMotionReduced) {
      this.bumps.push({ cell, age: 0 });
    }
  }

  /** Hinter den Flitzeschuhen bleibt kurz ein Faden in der Luft. */
  leaveTrail(point: Point): void {
    if (!this.isMotionReduced) {
      this.trail.push({ x: point.x, y: point.y, age: 0 });
    }
  }

  advance(seconds: number, isBig: boolean): void {
    this.stretch += (1 - this.stretch) * approach(seconds);
    this.resize(isBig ? BIG_SCALE : 1, seconds);

    for (const particle of this.particles) {
      particle.age += seconds;
      particle.x += particle.velocityX * seconds;
      particle.y += particle.velocityY * seconds;

      if (particle.kind === 'splinter') {
        particle.velocityY += SPLINTER_GRAVITY * seconds;
      }
    }

    this.particles = this.particles.filter(
      (particle: MovingParticle) => particle.age < PARTICLE_SECONDS,
    );
    this.flights = growOlder(this.flights, seconds, THREAD_FLIGHT_SECONDS);
    this.bumps = growOlder(this.bumps, seconds, BUMP_SECONDS);
    this.trail = growOlder(this.trail, seconds, TRAIL_SECONDS);
    this.waves = growOlder(this.waves, seconds, .65);
  }

  visibleParticles(): readonly Particle[] {
    return this.particles.map((particle: MovingParticle): Particle => ({
      kind: particle.kind,
      x: particle.x,
      y: particle.y,
      strength: 1 - particle.age / PARTICLE_SECONDS,
    }));
  }

  visibleTrail(): readonly Point[] {
    return this.trail;
  }

  /** Verschiebung eines Kästchens nach oben, in Kacheln. */
  bumpHeight(cell: Cell): number {
    const bump = this.bumps.find((candidate: Bump) => candidate.cell === cell);

    if (bump === undefined) {
      return 0;
    }

    return BUMP_HEIGHT * Math.sin((bump.age / BUMP_SECONDS) * Math.PI);
  }

  /** Bildschirmlagen der fliegenden Fäden auf dem Weg zu `target`. */
  threadPositions(target: Point): readonly Point[] {
    return this.flights
      .filter((flight: ThreadFlight) => flight.age >= 0)
      .map((flight: ThreadFlight): Point => {
        const progress = (flight.age / THREAD_FLIGHT_SECONDS) ** 2;

        return {
          x: flight.from.x + (target.x - flight.from.x) * progress,
          y: flight.from.y + (target.y - flight.from.y) * progress,
        };
      });
  }

  /** Nach einem Sturz oder von vorn: die Spur soll nicht quer durchs Bild führen. */
  clearTrail(): void {
    this.trail = [];
    this.waves = [];
  }

  private deform(stretch: number): void {
    if (!this.isMotionReduced) {
      this.stretch = stretch;
    }
  }

  private resize(target: number, seconds: number): void {
    if (this.isMotionReduced) {
      this.size = target;

      return;
    }

    this.size += (target - this.size) * approach(seconds);
  }
}

/** Mitte einer Kachel. */
export function centerOf({ column, row }: Cell): Point {
  return { x: column + 0.5, y: row + 0.5 };
}

function approach(seconds: number): number {
  return 1 - Math.exp(-seconds / RESHAPE_SECONDS);
}

function growOlder<T extends Aging>(things: readonly T[], seconds: number, maximum: number): T[] {
  for (const thing of things) {
    thing.age += seconds;
  }

  return things.filter((thing: T) => thing.age < maximum);
}
