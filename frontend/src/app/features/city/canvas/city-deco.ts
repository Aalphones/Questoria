import type { CityArea, GroundKind } from '../../../models/economy.types';
import type { CityGround, DistrictView } from '../../../services/city-view.rules';
import { cellKey, contains, type Cell } from '../../../services/city.rules';
import type { CityPalette } from './city-palette';
import { TILE_HEIGHT, TILE_WIDTH, toWorld, type Point } from './city-projection';
import type { CitySprites } from './city-sprites';

/** So weit ist das Umland bewachsen. */
const OUTSIDE_REACH = 14;
/** Wie viele von hundert Feldern etwas tragen. */
const SHARE_INSIDE = 14;
const SHARE_OUTSIDE = 17;
/** So viele von hundert Gewächsen im Umland sind das erste Bild der Wiese, der Baum. */
const OUTSIDE_TREES = 50;
const CLOSED_ALPHA = 0.55;
/** So weit unter der Feldmitte steht der Fuß eines Bildes. */
const FOOT = 6;
const POST_HEIGHT = 13;
const POST_WIDTH = 4;
const RAIL_HEIGHT = 7;

interface DecoImage {
  readonly name: string;
  /** Breite in Weltpunkten; eine Kachel ist 64 breit. */
  readonly width: number;
}

/** Je Bodenart die Bilder unter `public/deco/`. */
const DECO_IMAGES: Readonly<Record<GroundKind, readonly DecoImage[]>> = {
  grass: [
    { name: 'grass-tree', width: 46 },
    { name: 'grass-bush', width: 26 },
    { name: 'grass-flowers', width: 22 },
    { name: 'grass-tuft', width: 18 },
    { name: 'grass-stones', width: 22 },
  ],
  paved: [
    { name: 'paved-planter', width: 20 },
    { name: 'paved-crates', width: 24 },
    { name: 'paved-barrel', width: 17 },
  ],
  forest: [
    { name: 'forest-fir', width: 40 },
    { name: 'forest-fern', width: 28 },
    { name: 'forest-mushrooms', width: 18 },
    { name: 'forest-stump', width: 24 },
  ],
  sand: [
    { name: 'sand-grass', width: 22 },
    { name: 'sand-shells', width: 20 },
    { name: 'sand-driftwood', width: 30 },
  ],
  snow: [
    { name: 'snow-fir', width: 40 },
    { name: 'snow-bush', width: 26 },
    { name: 'snow-stones', width: 24 },
  ],
  rock: [
    { name: 'rock-boulder', width: 34 },
    { name: 'rock-shrub', width: 24 },
    { name: 'rock-pebbles', width: 22 },
  ],
};

interface Deco {
  readonly key: string;
  readonly image: DecoImage;
  readonly at: Point;
  readonly alpha: number;
}

/** Sichtbarer Ausschnitt in Weltpunkten. */
export interface DecoView {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** Derselbe Ort trägt immer dasselbe, ohne dass etwas im Spielstand steht. */
function hashOf({ x, y }: Cell): number {
  return (Math.imul(x + 101, 73856093) ^ Math.imul(y + 211, 19349663)) >>> 0;
}

/** Büsche, Steine, Blumen, Bäume und die Zäune verschlossener Viertel. */
export class CityDeco {
  private planned: { readonly of: CityGround; readonly items: readonly Deco[] } | null = null;

  constructor(
    private readonly palette: CityPalette,
    private readonly sprites: CitySprites,
  ) {}

  /** `taken` sind die Felder unter Gebäuden, Ruinen und dem Umriss. Dort verschwindet der Bewuchs. */
  draw(context: CanvasRenderingContext2D, ground: CityGround, taken: ReadonlySet<string>, view: DecoView): void {
    for (const item of this.itemsOf(ground)) {
      const { x, y } = item.at;
      if (x < view.left - TILE_WIDTH || x > view.right + TILE_WIDTH) continue;
      if (y < view.top - TILE_HEIGHT || y > view.bottom + 2 * TILE_HEIGHT || taken.has(item.key)) continue;
      context.globalAlpha = item.alpha;
      this.drawItem(context, item);
    }
    context.globalAlpha = 1;
  }

  drawFences(context: CanvasRenderingContext2D, ground: CityGround): void {
    for (const { x, y, columns, rows, isOpen } of ground.districts) {
      if (isOpen) continue;
      const sides: readonly (readonly [Cell, Cell, number])[] = [
        [{ x, y }, { x: x + columns, y }, columns],
        [{ x, y }, { x, y: y + rows }, rows],
        [{ x: x + columns, y }, { x: x + columns, y: y + rows }, rows],
        [{ x, y: y + rows }, { x: x + columns, y: y + rows }, columns],
      ];
      for (const [from, to, length] of sides) this.drawFence(context, toWorld(from.x, from.y), toWorld(to.x, to.y), length);
    }
  }

  private drawFence(context: CanvasRenderingContext2D, from: Point, to: Point, length: number): void {
    context.strokeStyle = this.palette.fenceRail;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(from.x, from.y - RAIL_HEIGHT);
    context.lineTo(to.x, to.y - RAIL_HEIGHT);
    context.stroke();
    context.fillStyle = this.palette.fencePost;
    for (let index = 0; index <= length; index++) {
      const share = index / length;
      const x = from.x + (to.x - from.x) * share;
      const y = from.y + (to.y - from.y) * share;
      context.fillRect(x - POST_WIDTH / 2, y - POST_HEIGHT, POST_WIDTH, POST_HEIGHT);
    }
  }

  /** Solange ein Bild lädt, bleibt das Feld leer. */
  private drawItem(context: CanvasRenderingContext2D, { image: { name, width }, at: { x, y } }: Deco): void {
    const image = this.sprites.imageOf(`deco/${name}.webp`);
    if (!image) return;
    const height = (width * image.naturalHeight) / image.naturalWidth;
    context.drawImage(image, x - width / 2, y + FOOT - height, width, height);
  }

  private itemsOf(ground: CityGround): readonly Deco[] {
    if (this.planned?.of !== ground) this.planned = { of: ground, items: plan(ground) };

    return this.planned.items;
  }
}

/** Alles, was wächst, von hinten nach vorn. Wasser, Wege und ihre Ausläufer bleiben frei. */
function plan(ground: CityGround): Deco[] {
  const { columns, rows } = ground;
  const roads = new Set(ground.roads);
  const fixed = new Set(ground.fixedRoads);
  const clamped = (value: number, max: number): number => Math.max(0, Math.min(max - 1, value));
  const items: Deco[] = [];
  for (let sum = -2 * OUTSIDE_REACH; sum <= columns + rows + 2 * OUTSIDE_REACH; sum++) {
    for (let x = -OUTSIDE_REACH; x < columns + OUTSIDE_REACH; x++) {
      const y = sum - x;
      if (y < -OUTSIDE_REACH || y >= rows + OUTSIDE_REACH) continue;
      const cell = { x, y };
      const district = ground.districts.find((area: DistrictView) => contains(area, cell));
      const hash = hashOf(cell);
      if (hash % 100 >= (district === undefined ? SHARE_OUTSIDE : SHARE_INSIDE)) continue;
      const isOutsideGrid = x < 0 || y < 0 || x >= columns || y >= rows;
      // Am Rand des Rasters laufen Wasser und Straßen der Welt ins Umland weiter.
      const edge = { x: clamped(x, columns), y: clamped(y, rows) };
      if (ground.water.some((area: CityArea) => contains(area, edge))) continue;
      if (ground.rocks?.some((area: CityArea) => contains(area, cell))) continue;
      const key = cellKey(x, y);
      if (roads.has(key) || (isOutsideGrid && fixed.has(cellKey(edge.x, edge.y)))) continue;
      const images = DECO_IMAGES[district?.ground ?? 'grass'];
      const pick = hash >>> 8;
      const isTree = district === undefined && pick % 100 < OUTSIDE_TREES;
      const image = images[isTree ? 0 : pick % images.length];
      if (image === undefined) continue;
      items.push({
        key,
        image,
        at: toWorld(x + 0.5, y + 0.5),
        alpha: district !== undefined && !district.isOpen ? CLOSED_ALPHA : 1,
      });
    }
  }

  return items;
}
