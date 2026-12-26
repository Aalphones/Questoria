/**
 * Anordnung eines Kapitelpfads, rein gerechnet: Hauptknoten von links nach rechts im Zickzack
 * Mitte, unten, Mitte, oben. Abzweige hängen am Hauptknoten davor und stehen in der Spalte des
 * folgenden, auf der Gegenseite. Die Koordinaten im Content spielen hier keine Rolle.
 */

/** 0 oben, 1 Mitte, 2 unten. */
export type PathRow = 0 | 1 | 2;

export interface PathItem {
  readonly id: string;
  readonly isMain: boolean;
  /** Abzweige: von welchem Knoten sie ausgehen. Ohne Angabe vom Hauptknoten davor. */
  readonly parentId?: string;
}

export interface PathSpot {
  readonly id: string;
  readonly column: number;
  readonly row: PathRow;
}

export interface PathLink {
  readonly from: PathSpot;
  readonly to: PathSpot;
}

export interface PathLayout {
  readonly spots: ReadonlyMap<string, PathSpot>;
  readonly links: readonly PathLink[];
  readonly columns: number;
}

const MIDDLE: PathRow = 1;
const MAIN_ROWS: readonly PathRow[] = [MIDDLE, 2, MIDDLE, 0];
const OUTER_ROWS: readonly PathRow[] = [0, 2];

function mainRow(index: number): PathRow {
  return MAIN_ROWS[index % MAIN_ROWS.length] ?? MIDDLE;
}

function opposite(row: PathRow): PathRow {
  return row === 0 ? 2 : 0;
}

/** Freie Plätze neben dem nächsten Hauptknoten. */
function freeRows(parentRow: PathRow, nextRow: PathRow): readonly PathRow[] {
  if (nextRow !== MIDDLE) return [opposite(nextRow)];
  if (parentRow === MIDDLE) return OUTER_ROWS;

  return [opposite(parentRow), parentRow];
}

export function pathLayout(items: readonly PathItem[]): PathLayout {
  // Ein Gebiet ohne Hauptmission reiht alles auf, sonst hätte kein Abzweig eine Wurzel.
  const hasMain = items.some((item: PathItem) => item.isMain);
  const mains = hasMain ? items.filter((item: PathItem) => item.isMain) : items;
  const branches = new Map<string, PathItem[]>();
  let previous = mains[0]?.id;
  for (const item of hasMain ? items : []) {
    if (item.isMain) {
      previous = item.id;
      continue;
    }
    const parent = mains.some(({ id }: PathItem) => id === item.parentId) ? item.parentId : previous;
    if (parent === undefined) continue;
    branches.set(parent, [...(branches.get(parent) ?? []), item]);
  }

  const spots = new Map<string, PathSpot>();
  const links: PathLink[] = [];
  const place = (id: string, column: number, row: PathRow, from: PathSpot | undefined): PathSpot => {
    const spot = { id, column, row };
    spots.set(id, spot);
    if (from !== undefined) links.push({ from, to: spot });

    return spot;
  };

  let column = 0;
  let last: PathSpot | undefined;
  mains.forEach((main: PathItem, index: number) => {
    const spot = place(main.id, column, mainRow(index), last);
    const waiting = [...(branches.get(main.id) ?? [])];
    let rows = freeRows(spot.row, mainRow(index + 1));
    let branchColumn = column + 1;
    let extraColumns = 0;
    while (waiting.length > 0) {
      for (const row of rows) {
        const branch = waiting.shift();
        if (branch === undefined) break;
        place(branch.id, branchColumn, row, spot);
      }
      // Was nicht mehr danebenpasst, bekommt eigene Spalten vor dem nächsten Hauptknoten.
      if (waiting.length > 0) {
        rows = OUTER_ROWS;
        branchColumn += 1;
        extraColumns += 1;
      }
    }
    column += 1 + extraColumns;
    last = spot;
  });

  const columns = 1 + Math.max(0, ...[...spots.values()].map(({ column: used }: PathSpot) => used));

  return { spots, links, columns };
}
