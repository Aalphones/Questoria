/**
 * Lage der Weltinseln (ADR-057): aus dem festen Platz einer Welt, nie aus Koordinaten des Inhalts.
 * Je drei Plätze bilden zwei Spalten: der erste steht allein in der Mitte, der zweite und dritte
 * oben und unten in der Spalte daneben.
 */
export type FieldRow = 'top' | 'middle' | 'bottom';

export interface FieldPlace {
  /** Spalte, von links bei 0 gezählt. */
  readonly column: number;
  readonly row: FieldRow;
  /** Platz in der Galaxie; links der Heimat negativ und damit immer frei. */
  readonly slot: number;
}

export interface FieldLayout {
  readonly columns: number;
  readonly places: readonly FieldPlace[];
}

function columnOfSlot(slot: number): number {
  return 2 * Math.floor(slot / 3) + (slot % 3 === 0 ? 0 : 1);
}

function placesInColumn(column: number, first: number): readonly FieldPlace[] {
  const base = 3 * Math.floor(column / 2);
  if (column % 2 === 0) {
    return [{ column: column - first, row: 'middle', slot: base }];
  }

  return [
    { column: column - first, row: 'top', slot: base + 1 },
    { column: column - first, row: 'bottom', slot: base + 2 },
  ];
}

/**
 * Alle Plätze von der ersten bis zur letzten belegten Spalte. Passen mehr Spalten auf den
 * Bildschirm, kommen ringsum freie dazu, und die Welten stehen mittig.
 */
export function fieldLayout(slots: readonly number[], fittingColumns: number): FieldLayout {
  const occupied = slots.map(columnOfSlot);
  let first = occupied.length > 0 ? Math.min(...occupied) : 0;
  let last = occupied.length > 0 ? Math.max(...occupied) : 0;
  let extendsRight = true;

  while (last - first + 1 < fittingColumns) {
    if (extendsRight) {
      last += 1;
    } else {
      first -= 1;
    }
    extendsRight = !extendsRight;
  }

  const places: FieldPlace[] = [];
  for (let column = first; column <= last; column += 1) {
    places.push(...placesInColumn(column, first));
  }

  return { columns: last - first + 1, places };
}
