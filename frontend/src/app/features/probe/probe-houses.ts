import { RowName } from './assets';

/** So breit ist ein abgeschlossenes Haus in seinem Bild, in Kacheln. */
export const HOUSE_COLUMNS = 7;
/** Schmalere Häuser werden nicht gestaucht, sondern zeigen nur ihre beiden Ränder. */
const NARROWEST_STRETCHED = HOUSE_COLUMNS * 0.75;

interface Row {
  readonly name: RowName;
  /** Breite im Bild, in Kacheln. */
  readonly columns: number;
}

const THREE_HOUSES: readonly Row[] = [{ name: 'facade.row.a', columns: 3 * HOUSE_COLUMNS }];
const TWO_HOUSES: readonly Row[] = [
  { name: 'facade.row.b', columns: 2 * HOUSE_COLUMNS },
  { name: 'facade.row.c', columns: 2 * HOUSE_COLUMNS },
];
/** Ab dieser Breite eines Dachstücks passt eine Reihe aus zwei oder drei Häusern. */
const NARROWEST_TWO = 11;
const NARROWEST_THREE = 18;

/** Woher eine Spalte Fassade kommt. */
export interface FacadeSlice {
  /** Eine Reihe aus mehreren Häusern, `null` für ein einzelnes Haus seiner Bauart. */
  readonly row: RowName | null;
  /** Nachbarhäuser wechseln zwischen den beiden Bildern ihrer Bauart. */
  readonly variant: 0 | 1;
  /** Ausschnitt des Bilds in Kacheln. */
  readonly sourceX: number;
  readonly sourceWidth: number;
}

/** Zusammenhängende Spalten eines Gebiets, deren Dach auf gleicher Höhe liegt. */
interface Stretch {
  readonly area: string;
  readonly top: number;
  readonly from: number;
  to: number;
}

export interface Ground {
  readonly columns: number;
  readonly rows: number;
  readonly isHouse: (column: number, row: number) => boolean;
  /** Ein Haus reicht nie über die Grenze seines Gebiets. */
  readonly areaAt: (column: number) => string | undefined;
  /** Ob hier auch Reihen aus mehreren Häusern stehen. */
  readonly hasRows: boolean;
}

export function sliceKey(column: number, top: number): string {
  return `${column}:${top}`;
}

/**
 * Teilt jedes Dachstück in ganze Häuser mit eigenem linken und rechten Rand. So stoßen nie zwei
 * halbe Häuser aneinander, und jede Stufe und Lücke ist auch eine Hausgrenze. Jedes zweite breite
 * Dachstück trägt statt einzelner Häuser eine zusammengebaute Reihe.
 */
export function sliceHouses(ground: Ground): ReadonlyMap<string, FacadeSlice> {
  const slices = new Map<string, FacadeSlice>();
  let houses = 0;
  let wide = 0;
  let pairs = 0;

  const place = (
    top: number,
    from: number,
    width: number,
    row: RowName | null,
    columns: number,
  ): void => {
    const variant = houses % 2 === 0 ? 0 : 1;

    for (let local = 0; local < width; local++) {
      slices.set(sliceKey(from + local, top), {
        row,
        variant,
        ...sourceOf(local, width, columns),
      });
    }
  };

  for (const stretch of findStretches(ground)) {
    const width = stretch.to - stretch.from + 1;

    if (ground.hasRows && width >= NARROWEST_TWO && wide++ % 2 === 0) {
      const rows = width >= NARROWEST_THREE ? THREE_HOUSES : TWO_HOUSES;
      const row = rows === TWO_HOUSES ? rows[pairs++ % rows.length] : rows[0];

      place(stretch.top, stretch.from, width, row.name, row.columns);
      continue;
    }

    const count = Math.max(Math.round(width / HOUSE_COLUMNS), 1);
    let from = stretch.from;

    for (let house = 0; house < count; house++) {
      const houseWidth = Math.floor(width / count) + (house < width % count ? 1 : 0);

      place(stretch.top, from, houseWidth, null, HOUSE_COLUMNS);
      from += houseWidth;
      houses++;
    }
  }

  return slices;
}

/** @param columns Breite des Bilds in Kacheln. */
function sourceOf(
  local: number,
  width: number,
  columns: number,
): Pick<FacadeSlice, 'sourceX' | 'sourceWidth'> {
  if (width >= NARROWEST_STRETCHED) {
    const sourceWidth = columns / width;

    return { sourceX: local * sourceWidth, sourceWidth };
  }

  const sourceX = local < width / 2 ? local : columns - (width - local);

  return { sourceX, sourceWidth: 1 };
}

/** Von links nach rechts nach ihrem Anfang geordnet. */
function findStretches(ground: Ground): readonly Stretch[] {
  const stretches: Stretch[] = [];
  const open = new Map<number, Stretch>();

  for (let column = 0; column < ground.columns; column++) {
    const area = ground.areaAt(column);

    if (area === undefined) {
      continue;
    }

    for (let row = 0; row < ground.rows; row++) {
      if (!ground.isHouse(column, row) || (row > 0 && ground.isHouse(column, row - 1))) {
        continue;
      }

      const current = open.get(row);

      if (current && current.to === column - 1 && current.area === area) {
        current.to = column;
      } else {
        const stretch = { area, top: row, from: column, to: column };

        open.set(row, stretch);
        stretches.push(stretch);
      }
    }
  }

  return stretches;
}
