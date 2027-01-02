import { PlatformerCamera } from './camera';
import { Point } from './effects';
import { Cell, Glow, Level } from './level';
import { createSurface, releaseSurface } from './surface';

/**
 * Dunkelheit mit Löchern, wo Licht ist. Dunkel ist es dort, wo das Level Leuchtflächen hat: sie
 * tragen nur im Licht der Laterne. Grob gerechnet, die weichen Ränder macht die Vergrößerung.
 */

const PIXELS_PER_TILE = 6;
const DARKNESS = 0.95;
const NIGHT = '#0b0a1a';
/** So weit reicht sie um die Leuchtflächen. Nach unten nicht, dort läuft oft der helle Weg. */
const REACH_COLUMNS = 3;
const REACH_ROWS_ABOVE = 3;
/** Leuchtflächen in diesem Abstand liegen im selben dunklen Bereich. */
const JOINED_COLUMNS = 14;
/** So weit läuft die Dunkelheit nach außen aus, in Kacheln: sonst steht ein Kasten am Himmel. */
const FEATHER_TILES = 2;
const FEATHER_STEPS = 10;
/** Deckkraft je Lage, damit alle Lagen übereinander `DARKNESS` ergeben. */
const LAYER_ALPHA = 1 - (1 - DARKNESS) ** (1 / FEATHER_STEPS);

export interface Light extends Point {
  readonly radius: number;
  /** Lokale Lichtquelle mit lesbarem Rand statt weichem Verlauf. */
  readonly readableEdge?: boolean;
}

interface DarkArea {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export class Darkness {
  private readonly surface = createSurface(1, 1);
  private readonly areas: readonly DarkArea[];

  constructor(level: Level) {
    this.areas = darkAreas(level);
  }

  /** Zeichnet über das ganze Bild. @param width, @param height in Gerätepixeln. */
  draw(
    context: CanvasRenderingContext2D,
    camera: PlatformerCamera,
    lights: readonly Light[],
    width: number,
    height: number,
  ): void {
    const areas = this.areas.filter((area: DarkArea) => isInView(area, camera));

    if (areas.length === 0) {
      return;
    }

    const { canvas, context: dark } = this.surface;
    const columns = Math.ceil(camera.viewColumns * PIXELS_PER_TILE);
    const rows = Math.ceil(camera.viewRows * PIXELS_PER_TILE);

    if (canvas.width !== columns || canvas.height !== rows) {
      canvas.width = columns;
      canvas.height = rows;
    }

    dark.setTransform(1, 0, 0, 1, 0, 0);
    dark.clearRect(0, 0, columns, rows);
    dark.setTransform(
      PIXELS_PER_TILE,
      0,
      0,
      PIXELS_PER_TILE,
      -camera.left * PIXELS_PER_TILE,
      -camera.top * PIXELS_PER_TILE,
    );
    dark.globalCompositeOperation = 'source-over';
    dark.fillStyle = NIGHT;
    dark.globalAlpha = LAYER_ALPHA;
    areas.forEach((area: DarkArea) => shadeArea(dark, area));
    dark.globalAlpha = 1;
    dark.globalCompositeOperation = 'destination-out';
    lights.forEach((light: Light) => cutLight(dark, light));
    context.drawImage(
      canvas,
      0,
      0,
      camera.viewColumns * PIXELS_PER_TILE,
      camera.viewRows * PIXELS_PER_TILE,
      0,
      0,
      width,
      height,
    );
  }

  release(): void {
    releaseSurface(this.surface);
  }
}

function darkAreas({ glows }: Level): readonly DarkArea[] {
  const groups: Cell[][] = [];

  for (const glow of [...glows].sort((first: Glow, second: Glow) => first.column - second.column)) {
    const group = groups.at(-1);
    const nearest = group?.at(-1);

    if (nearest !== undefined && glow.column - nearest.column <= JOINED_COLUMNS) {
      group?.push(glow);
    } else {
      groups.push([glow]);
    }
  }

  return groups.map((group: readonly Cell[]) => {
    const columns = group.map(({ column }: Cell) => column);
    const rows = group.map(({ row }: Cell) => row);

    return {
      left: Math.min(...columns) - REACH_COLUMNS,
      right: Math.max(...columns) + 1 + REACH_COLUMNS,
      top: Math.min(...rows) - REACH_ROWS_ABOVE,
      bottom: Math.max(...rows) + 1,
    };
  });
}

/** Lagen von weit außen bis zur Fläche selbst: innen bleibt es voll dunkel. */
function shadeArea(context: CanvasRenderingContext2D, area: DarkArea): void {
  for (let layer = 0; layer < FEATHER_STEPS; layer++) {
    const spread = FEATHER_TILES * (1 - layer / (FEATHER_STEPS - 1));

    context.beginPath();
    context.roundRect(
      area.left - spread,
      area.top - spread,
      area.right - area.left + spread * 2,
      area.bottom - area.top + spread * 2,
      spread,
    );
    context.fill();
  }
}

function isInView(area: DarkArea, camera: PlatformerCamera): boolean {
  return (
    area.left - FEATHER_TILES < camera.left + camera.viewColumns &&
    area.right + FEATHER_TILES > camera.left &&
    area.top - FEATHER_TILES < camera.top + camera.viewRows &&
    area.bottom + FEATHER_TILES > camera.top
  );
}

function cutLight(context: CanvasRenderingContext2D, { x, y, radius, readableEdge }: Light): void {
  const glow = context.createRadialGradient(x, y, 0, x, y, radius);

  glow.addColorStop(0, '#000');
  if (readableEdge) {
    glow.addColorStop(0.82, '#000');
    glow.addColorStop(0.95, '#777');
  } else {
    glow.addColorStop(0.62, '#000');
  }
  glow.addColorStop(1, 'transparent');
  context.fillStyle = glow;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}
