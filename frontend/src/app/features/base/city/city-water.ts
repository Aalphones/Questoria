import type { CityArea } from '../../../models/economy.types';
import { contains, type Cell } from '../../../services/city.rules';

/** Breite der Deckplatten auf der Landseite, in Feldern. */
const COPING = 0.16;
/** So tief liegt der Wasserspiegel unter der Stadt. Schräg nach vorn gemessen, je ein Stück in x und y. */
export const SHORE_DEPTH = 0.4;
/** So viele Felder Uferlänge deckt ein Mauerbild. */
export const SHORE_FACE_CELLS = 1.2;
const CAP_STONE = 0.55;

export interface WaterBrushes {
  readonly water: CanvasPattern | string;
  readonly wall: CanvasPattern | string;
  readonly coping: CanvasPattern | string;
  readonly shade: string;
  readonly glint: string;
}

type Side = 'left' | 'back' | 'right' | 'front';

/** Gerades Stück Ufer. `line` ist die Kante, `from` der Anfang entlang der Kante. */
interface Run {
  readonly side: Side;
  readonly line: number;
  readonly from: number;
  readonly length: number;
  /** Läuft die Kante an diesem Ende als Ecke aus oder geht das Wasser dort weiter? */
  readonly isCornerBefore: boolean;
  readonly isCornerAfter: boolean;
  readonly brushes: WaterBrushes;
}

export interface Water {
  /** Die Flächen, die dieser Durchgang malt. */
  readonly areas: readonly CityArea[];
  /** Alles Wasser der Stadt, samt dem, was ins Umland läuft. */
  readonly all: readonly CityArea[];
  readonly brushesAt: (cell: Cell) => WaterBrushes;
}

/** Deckplatten, Wasser und die Mauern, die man von vorn sieht. */
export function paintWater(context: CanvasRenderingContext2D, { areas, all, brushesAt }: Water): void {
  const isWater = (cell: Cell): boolean => all.some((area: CityArea) => contains(area, cell));
  const runs = areas.flatMap((area: CityArea) => runsOf(area, isWater, brushesAt));

  for (const run of runs) paintCoping(context, run);
  for (const area of areas) {
    for (let y = area.y; y < area.y + area.rows; y++) {
      for (let x = area.x; x < area.x + area.columns; x++) {
        context.fillStyle = brushesAt({ x, y }).water;
        context.fillRect(x, y, 1.01, 1.01);
      }
    }
  }

  context.save();
  context.beginPath();
  for (const { x, y, columns, rows } of all) context.rect(x, y, columns, rows);
  context.clip();
  for (const run of runs) {
    if (run.side === 'left' || run.side === 'back') paintFace(context, run);
  }
  context.restore();

  for (const run of runs) paintEdge(context, run);
}

function runsOf(
  { x, y, columns, rows }: CityArea,
  isWater: (cell: Cell) => boolean,
  brushesAt: (cell: Cell) => WaterBrushes,
): Run[] {
  const sides = [
    { side: 'left', line: x, start: y, count: rows, inner: (at: number): Cell => ({ x, y: at }), step: { x: -1, y: 0 } },
    { side: 'back', line: y, start: x, count: columns, inner: (at: number): Cell => ({ x: at, y }), step: { x: 0, y: -1 } },
    {
      side: 'right',
      line: x + columns,
      start: y,
      count: rows,
      inner: (at: number): Cell => ({ x: x + columns - 1, y: at }),
      step: { x: 1, y: 0 },
    },
    {
      side: 'front',
      line: y + rows,
      start: x,
      count: columns,
      inner: (at: number): Cell => ({ x: at, y: y + rows - 1 }),
      step: { x: 0, y: 1 },
    },
  ] as const;

  return sides.flatMap(({ side, line, start, count, inner, step }): Run[] => {
    const isShore = (at: number): boolean => {
      const cell = inner(at);
      return !isWater({ x: cell.x + step.x, y: cell.y + step.y });
    };
    const runs: Run[] = [];
    let at = start;
    while (at < start + count) {
      if (!isShore(at)) {
        at += 1;
        continue;
      }
      const from = at;
      const brushes = brushesAt(inner(from));
      while (at < start + count && isShore(at) && brushesAt(inner(at)) === brushes) at += 1;
      runs.push({
        side,
        line,
        from,
        length: at - from,
        isCornerBefore: !isWater(inner(from - 1)),
        isCornerAfter: !isWater(inner(at)),
        brushes,
      });
    }

    return runs;
  });
}

/** Liegt auf dem Land. Was über die Ecke ins Wasser ragt, deckt das Wasser danach zu. */
function paintCoping(context: CanvasRenderingContext2D, run: Run): void {
  const { side, line, from, length, isCornerBefore, isCornerAfter, brushes } = run;
  const start = from - (isCornerBefore ? COPING : 0);
  const size = from + length + (isCornerAfter ? COPING : 0) - start;
  const offset = side === 'left' || side === 'back' ? -COPING : 0;
  const isUpright = side === 'left' || side === 'right';
  const fill = (along: number, extent: number): void => {
    if (isUpright) context.fillRect(line + offset, along, COPING, extent);
    else context.fillRect(along, line + offset, extent, COPING);
  };

  context.fillStyle = brushes.coping;
  fill(start, size);
  context.save();
  context.globalAlpha = 0.45;
  context.fillStyle = brushes.shade;
  for (let joint = Math.ceil(start / CAP_STONE) * CAP_STONE; joint < start + size; joint += CAP_STONE) fill(joint, 0.025);
  context.restore();
}

/** Die Mauer hängt von der hinteren Kante ins Wasser und wird dort schräg abgeschnitten. */
function paintFace(context: CanvasRenderingContext2D, { side, line, from, length, isCornerBefore, brushes }: Run): void {
  const start = isCornerBefore ? from : from - SHORE_DEPTH;
  const size = from + length - start;
  context.save();
  // Erste Achse entlang der Kante, zweite senkrecht nach unten auf dem Bildschirm.
  if (side === 'left') context.transform(0, 1, 1, 1, line, 0);
  else context.transform(1, 0, 1, 1, 0, line);
  context.fillStyle = brushes.wall;
  context.fillRect(start, 0, size, SHORE_DEPTH);
  context.fillStyle = brushes.shade;
  context.globalAlpha = side === 'left' ? 0.4 : 0.12;
  context.fillRect(start, 0, size, SHORE_DEPTH);
  context.globalAlpha = 0.45;
  context.fillRect(start, SHORE_DEPTH, size, 0.2);
  context.globalAlpha = 0.55;
  context.fillStyle = brushes.glint;
  context.fillRect(start, SHORE_DEPTH - 0.015, size, 0.04);
  context.restore();
}

/** Schmale dunkle Kante zwischen Deckplatte und Wasser. */
function paintEdge(context: CanvasRenderingContext2D, { side, line, from, length, brushes }: Run): void {
  context.save();
  context.globalAlpha = 0.7;
  context.fillStyle = brushes.shade;
  if (side === 'left' || side === 'right') context.fillRect(line - 0.02, from, 0.04, length);
  else context.fillRect(from, line - 0.02, length, 0.04);
  context.restore();
}
