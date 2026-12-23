/** So breit ist ein abgeschlossenes Haus in seinem Bild, in Kacheln. */
export const HOUSE_COLUMNS = 7;
/** Schmalere Häuser werden nicht gestaucht, sondern zeigen nur ihre beiden Ränder. */
const NARROWEST_STRETCHED = HOUSE_COLUMNS * 0.75;

/** Woher eine Spalte Fassade kommt. */
export interface FacadeSlice {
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
}

export function sliceKey(column: number, top: number): string {
  return `${column}:${top}`;
}

/**
 * Teilt jedes Dachstück in ganze Häuser mit eigenem linken und rechten Rand. So stoßen nie zwei
 * halbe Häuser aneinander, und jede Stufe und Lücke ist auch eine Hausgrenze.
 */
export function sliceHouses(ground: Ground): ReadonlyMap<string, FacadeSlice> {
  const slices = new Map<string, FacadeSlice>();
  let houses = 0;

  for (const stretch of findStretches(ground)) {
    const width = stretch.to - stretch.from + 1;
    const count = Math.max(Math.round(width / HOUSE_COLUMNS), 1);
    let from = stretch.from;

    for (let house = 0; house < count; house++) {
      const houseWidth = Math.floor(width / count) + (house < width % count ? 1 : 0);
      const variant = houses % 2 === 0 ? 0 : 1;

      for (let local = 0; local < houseWidth; local++) {
        slices.set(sliceKey(from + local, stretch.top), {
          variant,
          ...sourceOf(local, houseWidth),
        });
      }

      from += houseWidth;
      houses++;
    }
  }

  return slices;
}

function sourceOf(local: number, width: number): Pick<FacadeSlice, 'sourceX' | 'sourceWidth'> {
  if (width >= NARROWEST_STRETCHED) {
    const sourceWidth = HOUSE_COLUMNS / width;

    return { sourceX: local * sourceWidth, sourceWidth };
  }

  const sourceX = local < width / 2 ? local : HOUSE_COLUMNS - (width - local);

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
