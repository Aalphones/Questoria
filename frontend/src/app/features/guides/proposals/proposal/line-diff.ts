/** Eine Zeile des Vergleichs. `null` heißt, auf dieser Seite steht hier nichts. */
export interface DiffRow {
  readonly before: string | null;
  readonly after: string | null;
  readonly isChanged: boolean;
}

/** Darüber wird der geänderte Block als ganz ersetzt gezeigt, statt Millionen Zellen zu füllen. */
const MAX_CELLS = 4_000_000;

function toLines(text: string): string[] {
  if (!text) return [];
  return text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
}

export function diffLines(beforeText: string, afterText: string): DiffRow[] {
  const before = toLines(beforeText);
  const after = toLines(afterText);
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  let end = 0;
  while (
    end < before.length - start &&
    end < after.length - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  ) end++;

  return [
    ...before.slice(0, start).map(same),
    ...diffMiddle(before.slice(start, before.length - end), after.slice(start, after.length - end)),
    ...before.slice(before.length - end).map(same),
  ];
}

function same(line: string): DiffRow {
  return { before: line, after: line, isChanged: false };
}

/** Längste gemeinsame Zeilenfolge; was nicht dazugehört, steht sich als entfernt und neu gegenüber. */
function diffMiddle(before: string[], after: string[]): DiffRow[] {
  if (before.length * after.length > MAX_CELLS) return pair(before, after);

  const width = after.length + 1;
  const lengths = new Uint32Array((before.length + 1) * width);
  const length = (row: number, column: number): number => lengths[row * width + column] ?? 0;
  for (let row = before.length - 1; row >= 0; row--) {
    for (let column = after.length - 1; column >= 0; column--) {
      lengths[row * width + column] =
        before[row] === after[column]
          ? length(row + 1, column + 1) + 1
          : Math.max(length(row + 1, column), length(row, column + 1));
    }
  }

  const rows: DiffRow[] = [];
  let removed: string[] = [];
  let added: string[] = [];
  let row = 0;
  let column = 0;
  while (row < before.length || column < after.length) {
    const oldLine = before[row];
    const newLine = after[column];
    if (oldLine !== undefined && oldLine === newLine) {
      rows.push(...pair(removed, added), same(oldLine));
      removed = [];
      added = [];
      row++;
      column++;
    } else if (oldLine !== undefined && (newLine === undefined || length(row + 1, column) >= length(row, column + 1))) {
      removed.push(oldLine);
      row++;
    } else if (newLine !== undefined) {
      added.push(newLine);
      column++;
    }
  }
  rows.push(...pair(removed, added));

  return rows;
}

function pair(removed: string[], added: string[]): DiffRow[] {
  return Array.from({ length: Math.max(removed.length, added.length) }, (_: unknown, index: number) => ({
    before: removed[index] ?? null,
    after: added[index] ?? null,
    isChanged: true,
  }));
}
