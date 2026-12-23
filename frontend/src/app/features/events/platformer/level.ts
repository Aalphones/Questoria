/**
 * Ein Level als Textzeilen (ADR-047): ein Zeichen je Kachel, Zeile 0 oben, Spalte 0 links.
 * Alle Koordinaten der Bewegung zählen in Kacheln, x nach rechts und y nach unten.
 */

const MIN_ROWS = 10;
const MAX_ROWS = 40;
const MIN_COLUMNS = 20;
const MAX_COLUMNS = 160;

/**
 * `solid` ist überall fest, `platform` und `awning` tragen nur von oben,
 * `awning` federt, in `gutter` stürzt die Figur ab. `box` ist ein Nähkästchen, das sich
 * beim Anspringen von unten öffnet, `crate` eine Kiste, die nur die große Figur aufbricht.
 */
export type TileKind = 'air' | 'solid' | 'platform' | 'awning' | 'gutter' | 'box' | 'crate';

/** Nadelmagnet, Flitzeschuhe, Riesenknopf. */
export type PowerKind = 'magnet' | 'shoes' | 'giant';

export type BoxContent = 'threads' | PowerKind;

export interface Cell {
  readonly column: number;
  readonly row: number;
}

export interface Box extends Cell {
  readonly content: BoxContent;
}

export interface Level {
  readonly columns: number;
  readonly rows: number;
  readonly tiles: readonly (readonly TileKind[])[];
  readonly start: Cell;
  readonly exit: Cell;
  readonly checkpoints: readonly Cell[];
  readonly threads: readonly Cell[];
  readonly buttons: readonly Cell[];
  readonly critters: readonly Cell[];
  readonly boxes: readonly Box[];
  readonly crates: readonly Cell[];
}

type ThingKind = 'start' | 'exit' | 'checkpoints' | 'threads' | 'buttons' | 'critters';

const TILE_BY_SIGN: ReadonlyMap<string, TileKind> = new Map<string, TileKind>([
  ['.', 'air'],
  ['#', 'solid'],
  ['=', 'platform'],
  ['~', 'awning'],
  ['^', 'gutter'],
  ['x', 'crate'],
]);

const BOX_BY_SIGN: ReadonlyMap<string, BoxContent> = new Map<string, BoxContent>([
  ['?', 'threads'],
  ['M', 'magnet'],
  ['F', 'shoes'],
  ['G', 'giant'],
]);

const THING_BY_SIGN: ReadonlyMap<string, ThingKind> = new Map<string, ThingKind>([
  ['S', 'start'],
  ['Z', 'exit'],
  ['C', 'checkpoints'],
  ['o', 'threads'],
  ['*', 'buttons'],
  ['w', 'critters'],
]);

/** @throws Error mit Zeile und Spalte (ab 1 gezählt), wenn die Form nicht stimmt. */
export function parseLevel(rows: readonly string[]): Level {
  const columns = rows[0]?.length ?? 0;

  assertSize(rows, columns);

  const things: Record<ThingKind, Cell[]> = {
    start: [],
    exit: [],
    checkpoints: [],
    threads: [],
    buttons: [],
    critters: [],
  };
  const boxes: Box[] = [];
  const crates: Cell[] = [];
  const tiles = rows.map((line: string, row: number): TileKind[] =>
    [...line].map((sign: string, column: number): TileKind => {
      const thing = THING_BY_SIGN.get(sign);

      if (thing !== undefined) {
        things[thing].push({ column, row });

        return 'air';
      }

      const content = BOX_BY_SIGN.get(sign);

      if (content !== undefined) {
        boxes.push({ column, row, content });

        return 'box';
      }

      const tile = TILE_BY_SIGN.get(sign);

      if (tile === undefined) {
        throw levelError(row, column, `unbekanntes Zeichen „${sign}“`);
      }

      if (tile === 'crate') {
        crates.push({ column, row });
      }

      return tile;
    }),
  );

  return {
    columns,
    rows: rows.length,
    tiles,
    start: exactlyOne(things.start, 'Start „S“', rows.length, columns),
    exit: exactlyOne(things.exit, 'Ausgang „Z“', rows.length, columns),
    checkpoints: things.checkpoints,
    threads: things.threads,
    buttons: things.buttons,
    critters: things.critters,
    boxes,
    crates,
  };
}

/** Seitlich ist die Welt zu Ende (fest), darüber und darunter ist Luft. */
export function tileAt(level: Level, column: number, row: number): TileKind {
  if (column < 0 || column >= level.columns) {
    return 'solid';
  }

  return level.tiles[row]?.[column] ?? 'air';
}

function assertSize(rows: readonly string[], columns: number): void {
  if (rows.length < MIN_ROWS || rows.length > MAX_ROWS) {
    throw levelError(
      rows.length - 1,
      0,
      `${rows.length} Zeilen, erlaubt sind ${MIN_ROWS} bis ${MAX_ROWS}`,
    );
  }

  if (columns < MIN_COLUMNS || columns > MAX_COLUMNS) {
    throw levelError(
      0,
      columns - 1,
      `${columns} Spalten, erlaubt sind ${MIN_COLUMNS} bis ${MAX_COLUMNS}`,
    );
  }

  rows.forEach((line: string, row: number) => {
    if (line.length !== columns) {
      throw levelError(
        row,
        Math.min(line.length, columns),
        `Zeile hat ${line.length} Spalten statt ${columns}`,
      );
    }
  });
}

function exactlyOne(cells: readonly Cell[], label: string, rows: number, columns: number): Cell {
  const first = cells.at(0);
  const second = cells.at(1);

  if (first === undefined) {
    throw levelError(rows - 1, columns - 1, `bis hierher kein ${label}`);
  }

  if (second !== undefined) {
    throw levelError(second.row, second.column, `zweiter ${label}`);
  }

  return first;
}

function levelError(row: number, column: number, message: string): Error {
  return new Error(
    `Level Zeile ${Math.max(row, 0) + 1}, Spalte ${Math.max(column, 0) + 1}: ${message}.`,
  );
}
