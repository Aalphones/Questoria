import { PlatformerCamera } from '../events/platformer/camera';
import { Point } from '../events/platformer/effects';
import { Level } from '../events/platformer/level';
import { House } from './levels';
import { createSurface } from './probe-surface';

/**
 * Nimmt der Stadt die Farbe, wo noch kein Faden gesammelt ist. Gezeichnet wird alles einmal in
 * Farbe, danach legt sich diese Maske im Modus `saturation` darüber: ihr Grau behält Farbton und
 * Helligkeit des Untergrunds und entzieht nur die Sättigung. Das spart ein zweites, graues Bild
 * der ganzen Stadt samt allen Ebenen dahinter.
 */

const PIXELS_PER_TILE = 8;
/** Ist das Bild höher als das Level, reicht die Maske auch darüber. */
const ROWS_ABOVE = 14;
const THREAD_RADIUS = 4;
const THREAD_SECONDS = 0.4;
const HOUSE_SECONDS = 0.9;
/** So weit läuft die Farbe eines fertigen Hauses zu den Nachbarn aus. */
const HOUSE_EDGE = 1.5;
/** Ohne Sättigung zählt nur, dass es grau ist, nicht welches Grau. */
const GREY = '#808080';

interface Opening {
  readonly paint: (context: CanvasRenderingContext2D, progress: number) => void;
  readonly seconds: number;
  age: number;
}

export class ProbeColorMask {
  /** Alles, was fertig eingefärbt ist. */
  private readonly settled;
  /** Dazu das, was gerade aufgeht. */
  private readonly shown;
  private openings: Opening[] = [];

  constructor(
    level: Level,
    private readonly isMotionReduced: boolean,
  ) {
    const width = level.columns * PIXELS_PER_TILE;
    const height = (level.rows + ROWS_ABOVE) * PIXELS_PER_TILE;

    this.settled = createSurface(width, height);
    this.shown = createSurface(width, height);
    this.settled.context.fillStyle = GREY;
    this.settled.context.fillRect(0, 0, width, height);
    this.settled.context.globalCompositeOperation = 'destination-out';
    this.showSettled();
  }

  openThread(center: Point, isInstant = false): void {
    this.open(
      {
        age: 0,
        seconds: THREAD_SECONDS,
        paint: (context: CanvasRenderingContext2D, progress: number) =>
          paintSpot(context, center, THREAD_RADIUS * progress),
      },
      isInstant,
    );
  }

  openHouse(house: House, isInstant = false): void {
    this.open(
      {
        age: 0,
        seconds: HOUSE_SECONDS,
        paint: (context: CanvasRenderingContext2D, progress: number) =>
          paintHouse(context, house, progress),
      },
      isInstant,
    );
  }

  advance(seconds: number): void {
    if (this.openings.length === 0) {
      return;
    }

    for (const opening of this.openings) {
      opening.age += seconds;

      if (opening.age >= opening.seconds) {
        opening.paint(this.settled.context, 1);
      }
    }

    this.openings = this.openings.filter((opening: Opening) => opening.age < opening.seconds);
    this.showSettled();

    const { context } = this.shown;

    context.globalCompositeOperation = 'destination-out';
    this.openings.forEach((opening: Opening) =>
      opening.paint(context, easeOut(opening.age / opening.seconds)),
    );
    context.globalCompositeOperation = 'source-over';
  }

  /** @param width, @param height Bildgröße in Gerätepixeln. */
  draw(
    context: CanvasRenderingContext2D,
    camera: PlatformerCamera,
    width: number,
    height: number,
  ): void {
    context.globalCompositeOperation = 'saturation';
    context.drawImage(
      this.shown.canvas,
      camera.left * PIXELS_PER_TILE,
      (camera.top + ROWS_ABOVE) * PIXELS_PER_TILE,
      camera.viewColumns * PIXELS_PER_TILE,
      camera.viewRows * PIXELS_PER_TILE,
      0,
      0,
      width,
      height,
    );
    context.globalCompositeOperation = 'source-over';
  }

  private open(opening: Opening, isInstant: boolean): void {
    if (isInstant || this.isMotionReduced) {
      opening.paint(this.settled.context, 1);
      this.showSettled();

      return;
    }

    this.openings.push(opening);
  }

  private showSettled(): void {
    const { canvas, context } = this.shown;

    context.globalCompositeOperation = 'copy';
    context.drawImage(this.settled.canvas, 0, 0, canvas.width, canvas.height);
    context.globalCompositeOperation = 'source-over';
  }
}

function paintSpot(context: CanvasRenderingContext2D, center: Point, radius: number): void {
  if (radius <= 0) {
    return;
  }

  const x = center.x * PIXELS_PER_TILE;
  const y = (center.y + ROWS_ABOVE) * PIXELS_PER_TILE;
  const reach = radius * PIXELS_PER_TILE;
  const spot = context.createRadialGradient(x, y, 0, x, y, reach);

  spot.addColorStop(0, '#000');
  spot.addColorStop(0.6, '#000');
  spot.addColorStop(1, 'transparent');
  context.fillStyle = spot;
  context.fillRect(x - reach, y - reach, reach * 2, reach * 2);
}

function paintHouse(context: CanvasRenderingContext2D, house: House, progress: number): void {
  const left = (house.from - HOUSE_EDGE) * PIXELS_PER_TILE;
  const width = (house.to + 1 - house.from + 2 * HOUSE_EDGE) * PIXELS_PER_TILE;
  const edge = (HOUSE_EDGE * PIXELS_PER_TILE) / width;
  const wash = context.createLinearGradient(left, 0, left + width, 0);

  wash.addColorStop(0, 'transparent');
  wash.addColorStop(edge, '#000');
  wash.addColorStop(1 - edge, '#000');
  wash.addColorStop(1, 'transparent');
  context.fillStyle = wash;
  context.globalAlpha = progress;
  context.fillRect(left, 0, width, context.canvas.height);
  context.globalAlpha = 1;
}

function easeOut(share: number): number {
  return 1 - (1 - Math.min(share, 1)) ** 2;
}
