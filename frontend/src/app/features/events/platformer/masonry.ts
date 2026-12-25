import { ClimbSegment } from './climb-look';
import { Level, tileAt } from './level';

/**
 * Liest aus den festen Kacheln, was Haus ist und was nicht. Zum Haus gehört, was vom Boden an
 * zusammenhängt. Schornsteine auf dem Dach und freie Blöcke in der Luft bekommen kein Fassadenbild,
 * sonst rückte dessen Dachkante auf ihre Höhe.
 */

const CHIMNEY_COLUMNS = 2;
const CHIMNEY_ROWS = 4;

export interface Rectangle {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Das Haus eines Abschnitts. */
export interface House {
  readonly segment: ClimbSegment;
  /** Von der höchsten festen Kachel bis zum Boden, in der Breite seiner Mauern. */
  readonly bounds: Rectangle;
  readonly walls: readonly Rectangle[];
  /** Durchgänge zwischen Boden und Decke: dort ist man im Haus. */
  readonly rooms: readonly Rectangle[];
  /** Oberkanten, auf denen man steht, eine Kachel hoch. */
  readonly treads: readonly Rectangle[];
}

export interface Masonry {
  readonly houses: readonly House[];
  readonly chimneys: readonly Rectangle[];
  /** Alles Feste, das zu keinem Haus gehört. */
  readonly blocks: readonly Rectangle[];
}

type TileTest = (column: number, row: number) => boolean;

export function readMasonry(level: Level, segments: readonly ClimbSegment[]): Masonry {
  const { columns, rows } = level;
  const everywhere = { from: 0, to: columns - 1 };
  const isSolid: TileTest = (column: number, row: number) =>
    column >= 0 && column < columns && tileAt(level, column, row) === 'solid';
  const chimneys = mergeTiles(rows, everywhere, isSolid).filter(
    ({ left, top, width, height }: Rectangle) =>
      width <= CHIMNEY_COLUMNS && height <= CHIMNEY_ROWS && isSolid(left, top + height),
  );
  const chimneyTiles = tileSet(chimneys);
  const isWall: TileTest = (column: number, row: number) =>
    isSolid(column, row) && !chimneyTiles.has(tileKey(column, row));
  const isHouse = groundedTiles(level, isWall);
  const houses = segments
    .map((segment: ClimbSegment) => readHouse(segment, rows, isHouse))
    .filter((house: House | null): house is House => house !== null);
  const housed = tileSet(houses.flatMap(({ walls }: House) => walls));

  return {
    houses,
    chimneys,
    blocks: mergeTiles(
      rows,
      everywhere,
      (column: number, row: number) => isWall(column, row) && !housed.has(tileKey(column, row)),
    ),
  };
}

function readHouse(segment: ClimbSegment, rows: number, isHouse: TileTest): House | null {
  const walls = mergeTiles(rows, segment, isHouse);

  if (walls.length === 0) {
    return null;
  }

  const left = Math.min(...walls.map((wall: Rectangle) => wall.left));
  const right = Math.max(...walls.map((wall: Rectangle) => wall.left + wall.width));
  const top = Math.min(...walls.map((wall: Rectangle) => wall.top));
  const hasHouse = (column: number, fromRow: number, toRow: number): boolean =>
    Array.from({ length: toRow - fromRow }, (_: unknown, index: number) => fromRow + index).some(
      (row: number) => isHouse(column, row),
    );

  return {
    segment,
    bounds: { left, top, width: right - left, height: rows - top },
    walls,
    rooms: mergeTiles(
      rows,
      segment,
      (column: number, row: number) =>
        !isHouse(column, row) && hasHouse(column, 0, row) && hasHouse(column, row + 1, rows),
    ),
    treads: mergeTiles(
      rows,
      segment,
      (column: number, row: number) => isHouse(column, row) && !isHouse(column, row - 1),
    ),
  };
}

/** Was vom untersten Rand aus über feste Kacheln zu erreichen ist. Dünne Vorsprünge zählen nicht. */
function groundedTiles({ columns, rows }: Level, isWall: TileTest): TileTest {
  const isThin: TileTest = (column: number, row: number) =>
    row < rows - 1 && !isWall(column, row - 1) && !isWall(column, row + 1);
  const isCandidate: TileTest = (column: number, row: number) =>
    isWall(column, row) && !isThin(column, row);
  const reached = new Set<number>();
  const open = Array.from({ length: columns }, (_: unknown, column: number) => ({
    column,
    row: rows - 1,
  }));

  for (let next = open.pop(); next !== undefined; next = open.pop()) {
    const { column, row } = next;
    const key = tileKey(column, row);

    if (!reached.has(key) && isCandidate(column, row)) {
      reached.add(key);
      open.push(
        { column: column - 1, row },
        { column: column + 1, row },
        { column, row: row - 1 },
        { column, row: row + 1 },
      );
    }
  }

  return (column: number, row: number) => reached.has(tileKey(column, row));
}

/** Fasst passende Kacheln zu Rechtecken zusammen: erst je Zeile, dann gleich breite untereinander. */
export function mergeTiles(
  rows: number,
  { from, to }: Pick<ClimbSegment, 'from' | 'to'>,
  matches: TileTest,
): readonly Rectangle[] {
  const merged: (Rectangle & { height: number })[] = [];

  for (let row = 0; row < rows; row++) {
    for (let column = from; column <= to; column++) {
      const left = column;

      while (column <= to && matches(column, row)) {
        column++;
      }

      const width = column - left;
      const above = merged.find(
        (rectangle: Rectangle) =>
          rectangle.left === left &&
          rectangle.width === width &&
          rectangle.top + rectangle.height === row,
      );

      if (width > 0 && above !== undefined) {
        above.height++;
      } else if (width > 0) {
        merged.push({ left, top: row, width, height: 1 });
      }
    }
  }

  return merged;
}

function tileSet(rectangles: readonly Rectangle[]): ReadonlySet<number> {
  const tiles = new Set<number>();

  for (const { left, top, width, height } of rectangles) {
    for (let row = top; row < top + height; row++) {
      for (let column = left; column < left + width; column++) {
        tiles.add(tileKey(column, row));
      }
    }
  }

  return tiles;
}

/** Ein Level hat höchstens 160 Spalten, zwei Kacheln teilen sich also nie eine Zahl. */
function tileKey(column: number, row: number): number {
  return row * 1000 + column;
}
