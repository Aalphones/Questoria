import type { CityArea } from '../../../models/economy.types';
import type { CityGround, WaterDetail } from '../../../services/city-view.rules';
import { cellKey, contains, parseCell, type Cell } from '../../../services/city.rules';
import { brightWater } from './city-ground';
import { TILE_WIDTH, toWorld, type Camera, type Point, type Size } from './city-projection';

/** Weg eines Fischs um seinen Platz, in Feldern. */
const SWIM_CELLS = 0.7;
const SWIM_ALPHA = 0.6;
/** Ein Schimmer je so viele Wasserfelder. */
const SHIMMER_EVERY = 3;
/** Etwas nach vorn gerückt, damit die hintere Mauer nichts abschneidet. */
const FORWARD = 0.2;

interface Guest {
  readonly detail: WaterDetail;
  readonly x: number;
  readonly y: number;
  readonly phase: number;
  /** Fische schwimmen längs des Wassers, nie über dessen Rand. */
  readonly isAlongX: boolean;
  readonly reach: number;
}

export interface LifeView {
  readonly camera: Camera;
  readonly view: Size;
  /** Zeit der Bewegung. Steht sie, steht alles. */
  readonly time: number;
}

/** Fest verteilt: Dasselbe Wasser zeigt an jedem Tag dieselben Gäste an derselben Stelle. */
function scatter({ x, y }: Cell): number {
  return (Math.imul(x + 17, 73856093) ^ Math.imul(y + 31, 19349663)) >>> 0;
}

/** Enten, Seerosen und Glitzern auf dem offenen Wasser. */
export class CityWaterLife {
  private of: CityGround | null = null;
  private guests: readonly Guest[] = [];
  private shimmers: readonly Cell[] = [];

  constructor(
    private readonly glint: string,
    private readonly imageOf: (assetId: string) => HTMLImageElement | null,
  ) {}

  /** Rückgabe: Ist etwas davon zu sehen? Nur dann lohnt das nächste Bild. */
  draw(context: CanvasRenderingContext2D, ground: CityGround, view: LifeView): boolean {
    if (this.of !== ground) this.place(ground);
    let isVisible = false;
    for (const cell of this.shimmers) {
      const center = toWorld(cell.x + 0.5, cell.y + 0.5);
      if (!isNear(view, center)) continue;
      isVisible = true;
      this.drawShimmer(context, center, scatter(cell), view.time);
    }
    for (const guest of this.guests) {
      if (!isNear(view, toWorld(guest.x, guest.y))) continue;
      isVisible = true;
      this.drawGuest(context, guest, view.time);
    }

    return isVisible;
  }

  private place(ground: CityGround): void {
    this.of = ground;
    const roads = new Set(ground.roads);
    const open = [...brightWater(ground)]
      .filter((key: string) => !roads.has(key))
      .map((key: string): Cell => parseCell(key) ?? { x: 0, y: 0 })
      .sort((one: Cell, other: Cell) => scatter(one) - scatter(other));
    this.shimmers = open.filter((cell: Cell) => scatter(cell) % SHIMMER_EVERY === 0);

    let free = open;
    const guests = ground.waterDetails.flatMap((detail: WaterDetail, kind: number): Guest[] =>
      Array.from({ length: Math.floor(open.length / detail.every) }, (_: unknown, index: number): Guest[] => {
        const cell = free[(index * 3 + kind * 5) % Math.max(1, free.length)];
        if (cell === undefined) return [];
        // Kein Gast Kante an Kante mit dem nächsten.
        free = free.filter((other: Cell) => Math.abs(other.x - cell.x) + Math.abs(other.y - cell.y) > 1);

        return [guestAt(ground, detail, cell)];
      }).flat(),
    );
    // Was weiter vorn schwimmt, liegt obenauf.
    this.guests = guests.sort((one: Guest, other: Guest) => one.x + one.y - (other.x + other.y));
  }

  private drawShimmer(context: CanvasRenderingContext2D, { x, y }: Point, seed: number, time: number): void {
    const wave = Math.sin(time / 900 + (seed % 628) / 100);
    context.save();
    context.globalAlpha = 0.2 + 0.18 * wave;
    context.strokeStyle = this.glint;
    context.lineWidth = 1.2;
    context.lineCap = 'round';
    context.beginPath();
    const shift = (seed % 17) - 8;
    context.moveTo(x + shift - 7, y + 1);
    context.quadraticCurveTo(x + shift, y - 2 - wave, x + shift + 7, y + 1);
    context.stroke();
    context.restore();
  }

  private drawGuest(context: CanvasRenderingContext2D, guest: Guest, time: number): void {
    const { detail, phase, isAlongX, reach } = guest;
    const image = this.imageOf(detail.image);
    if (image === null) return;
    const swim = detail.motion === 'swim' ? Math.sin(time / 3800 + phase) * reach : 0;
    const at = toWorld(guest.x + (isAlongX ? swim : 0), guest.y + (isAlongX ? 0 : swim));
    const bob = detail.motion === 'float' ? Math.sin(time / 700 + phase) * 0.9 : 0;
    const width = detail.cells * TILE_WIDTH;
    const height = (width * image.naturalHeight) / image.naturalWidth;

    context.save();
    if (detail.motion === 'swim') {
      context.globalAlpha = SWIM_ALPHA;
      context.translate(at.x, at.y);
      // Die Bilder schwimmen nach links unten. Spiegeln wendet sie in die drei anderen Richtungen.
      const way = Math.cos(time / 3800 + phase) > 0 ? 1 : -1;
      context.scale((isAlongX ? -1 : 1) * way, way);
      context.drawImage(image, -width / 2, -height / 2, width, height);
    } else {
      if (detail.motion === 'float') {
        context.globalAlpha = 0.35;
        context.strokeStyle = this.glint;
        context.lineWidth = 1;
        context.beginPath();
        context.ellipse(at.x, at.y + 1, width * (0.5 + 0.05 * Math.sin(time / 700 + phase)), width * 0.18, 0, 0, 2 * Math.PI);
        context.stroke();
        context.globalAlpha = 1;
      }
      context.drawImage(image, at.x - width / 2, at.y + bob - height * 0.82, width, height);
    }
    context.restore();
  }
}

function guestAt({ water, roads }: CityGround, detail: WaterDetail, cell: Cell): Guest {
  // Eine Brücke ist für einen Schwimmer das Ende, sonst schwämme er über sie hinweg.
  const isWater = (x: number, y: number): boolean =>
    !roads.includes(cellKey(x, y)) && water.some((area: CityArea) => contains(area, { x, y }));
  const extent = (stepX: number, stepY: number): number => {
    let count = 0;
    while (count < SWIM_CELLS + 1 && isWater(cell.x + stepX * (count + 1), cell.y + stepY * (count + 1))) count += 1;
    return count;
  };
  const alongX = [extent(-1, 0), extent(1, 0)] as const;
  const alongY = [extent(0, -1), extent(0, 1)] as const;
  const isAlongX = alongX[0] + alongX[1] >= alongY[0] + alongY[1];
  const [before, after] = isAlongX ? alongX : alongY;

  return {
    detail,
    x: cell.x + 0.5 + FORWARD,
    y: cell.y + 0.5 + FORWARD,
    phase: (scatter(cell) % 628) / 100,
    isAlongX,
    // Ein Stück vor dem Rand wenden, der Fisch ist selbst ein halbes Feld lang.
    reach: Math.max(0, Math.min(SWIM_CELLS, before, after) - 0.2),
  };
}

function isNear({ camera, view }: LifeView, { x, y }: Point): boolean {
  const margin = TILE_WIDTH;

  return (
    Math.abs(x - camera.x) < view.width / 2 / camera.zoom + margin &&
    Math.abs(y - camera.y) < view.height / 2 / camera.zoom + margin
  );
}
