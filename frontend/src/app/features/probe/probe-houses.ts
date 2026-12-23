/** So breit ist ein abgeschlossenes Haus in seinem Bild, in Kacheln. */
export const HOUSE_COLUMNS = 7;
/** Schmalere Häuser werden nicht gestaucht, sondern zeigen nur ihre beiden Ränder. */
const NARROWEST_STRETCHED = HOUSE_COLUMNS * 0.75;
/** So viele Häuser stehen der Reihe nach aneinandergebaut, dazwischen bleibt ein Spalt. */
const GROUP_SIZES: readonly number[] = [1, 2, 1, 3, 1, 2];
/** So viel gibt jedes der beiden Häuser an einem Spalt her, in Kacheln. */
const HALF_GAP = 0.15;

/** Woher eine Spalte Fassade kommt. */
export interface FacadeSlice {
  /** Nachbarhäuser wechseln zwischen den beiden Bildern ihrer Bauart. */
  readonly variant: 0 | 1;
  /** Ausschnitt des Bilds in Kacheln. */
  readonly sourceX: number;
  readonly sourceWidth: number;
  /** So viel von der Spalte bleibt links und rechts frei, in Kacheln. */
  readonly insetLeft: number;
  readonly insetRight: number;
}

/** Zusammenhängende Spalten eines Gebiets, deren Dach auf gleicher Höhe liegt. */
interface Stretch {
  readonly area: string;
  readonly top: number;
  readonly from: number;
  to: number;
}

/** Der Platz eines Hauses. */
interface Plot {
  readonly top: number;
  readonly from: number;
  readonly width: number;
  gapLeft: boolean;
  gapRight: boolean;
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
  const plots = findStretches(ground).flatMap(divide);

  openGaps(plots);

  plots.forEach((plot: Plot, index: number) => {
    const variant = index % 2 === 0 ? 0 : 1;

    for (let local = 0; local < plot.width; local++) {
      slices.set(sliceKey(plot.from + local, plot.top), {
        variant,
        ...sourceOf(local, plot.width),
        insetLeft: plot.gapLeft && local === 0 ? HALF_GAP : 0,
        insetRight: plot.gapRight && local === plot.width - 1 ? HALF_GAP : 0,
      });
    }
  });

  return slices;
}

function divide(stretch: Stretch): Plot[] {
  const width = stretch.to - stretch.from + 1;
  const houses = Math.max(Math.round(width / HOUSE_COLUMNS), 1);
  const plots: Plot[] = [];
  let from = stretch.from;

  for (let house = 0; house < houses; house++) {
    const houseWidth = Math.floor(width / houses) + (house < width % houses ? 1 : 0);

    plots.push({ top: stretch.top, from, width: houseWidth, gapLeft: false, gapRight: false });
    from += houseWidth;
  }

  return plots;
}

/** Nur zwischen Nachbarn: an einer Sprunglücke bleibt das Dach bis an die Kante. */
function openGaps(plots: readonly Plot[]): void {
  let group = 0;
  let size = 0;

  for (const plot of plots) {
    const neighbour = plots.find((other: Plot) => other.from === plot.from + plot.width);

    size++;

    if (neighbour !== undefined && size < GROUP_SIZES[group % GROUP_SIZES.length]) {
      continue;
    }

    if (neighbour !== undefined) {
      plot.gapRight = true;
      neighbour.gapLeft = true;
    }

    group++;
    size = 0;
  }
}

function sourceOf(
  local: number,
  houseWidth: number,
): Pick<FacadeSlice, 'sourceX' | 'sourceWidth'> {
  if (houseWidth >= NARROWEST_STRETCHED) {
    const sourceWidth = HOUSE_COLUMNS / houseWidth;

    return { sourceX: local * sourceWidth, sourceWidth };
  }

  const sourceX = local < houseWidth / 2 ? local : HOUSE_COLUMNS - (houseWidth - local);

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
