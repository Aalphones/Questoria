import type { CityArea } from '../../../models/economy.types';
import type { CityGround, DistrictView } from '../../../services/city-view.rules';
import { cellKey, contains, type Cell } from '../../../services/city.rules';
import type { CityPalette } from './city-palette';
import { TILE_HEIGHT, TILE_WIDTH, toWorld, type Point } from './city-projection';

/** So weit ist das Umland bewachsen. */
const OUTSIDE_REACH = 14;
/** Wie viele von hundert Feldern etwas tragen. */
const SHARE_INSIDE = 14;
const SHARE_OUTSIDE = 17;
const CLOSED_ALPHA = 0.55;
const POST_HEIGHT = 13;
const POST_WIDTH = 4;
const RAIL_HEIGHT = 7;

type DecoKind = 'bush' | 'stones' | 'flowers' | 'grass' | 'tree';

interface Deco {
  readonly key: string;
  readonly kind: DecoKind;
  readonly at: Point;
  readonly alpha: number;
  readonly hash: number;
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

function dot(context: CanvasRenderingContext2D, color: string, x: number, y: number, radius: number): void {
  context.fillStyle = color;
  context.beginPath();
  context.arc(x, y, radius, 0, 2 * Math.PI);
  context.fill();
}

/** Büsche, Steine, Blumen, Gras, Bäume und die Zäune verschlossener Viertel. Gezeichnete Formen. */
export class CityDeco {
  private planned: { readonly of: CityGround; readonly items: readonly Deco[] } | null = null;

  constructor(private readonly palette: CityPalette) {}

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

  private drawItem(context: CanvasRenderingContext2D, { kind, at: { x, y }, hash }: Deco): void {
    const { palette } = this;
    switch (kind) {
      case 'bush':
        dot(context, palette.leafDark, x - 6, y - 3, 6);
        dot(context, palette.leafDark, x + 6, y - 3, 6);
        dot(context, palette.leaf, x, y - 7, 7);
        break;
      case 'stones':
        dot(context, palette.stone, x - 4, y - 2, 6);
        dot(context, palette.stoneLight, x + 6, y, 4);
        break;
      case 'flowers':
        dot(context, palette.petalGold, x - 7, y - 2, 2.5);
        dot(context, palette.petalPale, x + 2, y - 5, 2.5);
        dot(context, palette.petalRed, x + 8, y + 2, 2.5);
        break;
      case 'grass':
        context.strokeStyle = palette.leafDark;
        context.lineWidth = 1.5;
        context.beginPath();
        for (const lean of [-5, 0, 5]) {
          context.moveTo(x + lean * 0.5, y);
          context.lineTo(x + lean, y - 8);
        }
        context.stroke();
        break;
      case 'tree': {
        const size = 12 + ((hash >>> 12) % 7);
        context.fillStyle = palette.trunk;
        context.fillRect(x - 2.5, y - size, 5, size);
        dot(context, palette.leafDark, x, y - size - 6, size * 0.75);
        dot(context, palette.leaf, x - 3, y - size - 9, size * 0.55);
        break;
      }
    }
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
      if (ground.rocks?.some((area) => contains(area, cell))) continue;
      const key = cellKey(x, y);
      if (roads.has(key) || (isOutsideGrid && fixed.has(cellKey(edge.x, edge.y)))) continue;
      const kind = (hash >>> 8) % 4;
      items.push({
        key,
        kind: district === undefined && kind < 2 ? 'tree' : (['bush', 'stones', 'flowers', 'grass'] as const)[kind] ?? 'grass',
        at: toWorld(x + 0.5, y + 0.5),
        alpha: district !== undefined && !district.isOpen ? CLOSED_ALPHA : 1,
        hash,
      });
    }
  }

  return items;
}
