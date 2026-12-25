import { PlatformerCamera } from './camera';
import { ClimbSegment } from './climb-look';
import { Point } from './effects';
import { Level } from './level';
import { Surface, createSurface, releaseSurface } from './surface';

/**
 * Nimmt der Welt die Farbe, wo noch kein Faden gesammelt ist. Gezeichnet wird alles einmal in
 * Farbe, danach legt sich diese Maske im Modus `saturation` darüber: ihr Grau behält Farbton und
 * Helligkeit des Untergrunds und entzieht nur die Sättigung. Das spart ein zweites, graues Bild
 * der ganzen Welt samt allen Ebenen dahinter.
 */

const PIXELS_PER_TILE = 8;
/** Ist das Bild höher als das Level, reicht die Maske auch darüber. */
const ROWS_ABOVE = 20;
const THREAD_RADIUS = 4;
const THREAD_SECONDS = 0.4;
const SEGMENT_SECONDS = 0.9;
/** So weit läuft die Farbe eines fertigen Abschnitts zu den Nachbarn aus. */
const SEGMENT_EDGE = 1.5;
/** Ohne Sättigung zählt nur, dass es grau ist, nicht welches Grau. */
const GREY = '#808080';

interface Opening {
  readonly paint: (context: CanvasRenderingContext2D, progress: number) => void;
  readonly seconds: number;
  age: number;
}

export class ColorMask {
  /** Alles, was fertig eingefärbt ist. */
  private readonly settled: Surface;
  /** Dazu das, was gerade aufgeht. */
  private readonly shown: Surface;
  private openings: Opening[] = [];

  constructor(
    level: Level,
    private readonly isMotionReduced: boolean,
    /** So viel weiter reicht die Farbe um einen Faden, in Kacheln. */
    private readonly extraRadius = 0,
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

  openSpot(center: Point, isInstant = false): void {
    this.open(
      {
        age: 0,
        seconds: THREAD_SECONDS,
        paint: (context: CanvasRenderingContext2D, progress: number) =>
          paintSpot(context, center, (THREAD_RADIUS + this.extraRadius) * progress),
      },
      isInstant,
    );
  }

  openSegment(segment: ClimbSegment, isInstant = false): void {
    this.open(
      {
        age: 0,
        seconds: SEGMENT_SECONDS,
        paint: (context: CanvasRenderingContext2D, progress: number) =>
          paintSegment(context, segment, progress),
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

  release(): void {
    this.openings = [];
    releaseSurface(this.settled);
    releaseSurface(this.shown);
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

function paintSegment(
  context: CanvasRenderingContext2D,
  { from, to }: ClimbSegment,
  progress: number,
): void {
  const left = (from - SEGMENT_EDGE) * PIXELS_PER_TILE;
  const width = (to + 1 - from + 2 * SEGMENT_EDGE) * PIXELS_PER_TILE;
  const edge = (SEGMENT_EDGE * PIXELS_PER_TILE) / width;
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
