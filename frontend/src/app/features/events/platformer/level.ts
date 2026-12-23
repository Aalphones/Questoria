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
 * Aufwind trägt nur mit Schirm, Leuchtflächen (`glow`) tragen nur im Licht der Laterne.
 */
export type TileKind =
  'air' | 'solid' | 'platform' | 'awning' | 'gutter' | 'box' | 'crate' | 'glow' | UpdraftKind;

/** Weht immer, oder im Wechsel: erst `updraftFirst`, dann `updraftSecond`. */
export type UpdraftKind = 'updraft' | 'updraftFirst' | 'updraftSecond';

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

/** Eine Fläche, die nur im Licht trägt. */
export interface Glow extends Cell {
  /** Hierfür genügt Romys Laterne nicht, es muss ein Schnittling mit Licht in der Nähe sein. */
  readonly needsCritterLight: boolean;
}

export interface CritterStart extends Cell {
  readonly carriesLight: boolean;
}

export interface Level {
  readonly columns: number;
  readonly rows: number;
  readonly tiles: readonly (readonly TileKind[])[];
  readonly start: Cell;
  /** Türen zu anderen Abschnitten, von links nach rechts. Die letzte ist das Ziel des Wegs. */
  readonly doors: readonly Cell[];
  /** In der Reihenfolge des Wegs. */
  readonly checkpoints: readonly Cell[];
  readonly threads: readonly Cell[];
  readonly buttons: readonly Cell[];
  readonly critters: readonly CritterStart[];
  readonly boxes: readonly Box[];
  readonly crates: readonly Cell[];
  readonly glows: readonly Glow[];
}

type ThingKind = 'start' | 'doors' | 'checkpoints' | 'threads' | 'buttons';

const TILE_BY_SIGN: ReadonlyMap<string, TileKind> = new Map<string, TileKind>([
  ['.', 'air'],
  ['#', 'solid'],
  ['=', 'platform'],
  ['~', 'awning'],
  ['^', 'gutter'],
  ['x', 'crate'],
  ['u', 'updraft'],
  ['a', 'updraftFirst'],
  ['b', 'updraftSecond'],
]);

const GLOW_NEEDS_CRITTER_BY_SIGN: ReadonlyMap<string, boolean> = new Map<string, boolean>([
  ['l', false],
  ['L', true],
]);

const CRITTER_CARRIES_LIGHT_BY_SIGN: ReadonlyMap<string, boolean> = new Map<string, boolean>([
  ['w', false],
  ['W', true],
]);

const BOX_BY_SIGN: ReadonlyMap<string, BoxContent> = new Map<string, BoxContent>([
  ['?', 'threads'],
  ['M', 'magnet'],
  ['F', 'shoes'],
  ['G', 'giant'],
]);

const THING_BY_SIGN: ReadonlyMap<string, ThingKind> = new Map<string, ThingKind>([
  ['S', 'start'],
  ['T', 'doors'],
  ['C', 'checkpoints'],
  ['o', 'threads'],
  ['*', 'buttons'],
]);

/**
 * @param climbColumns So viele Spalten von links steigt der Weg nach oben, erst danach führt er
 * nach rechts. Danach richtet sich die Reihenfolge der Haltepunkte.
 * @throws Error mit Zeile und Spalte (ab 1 gezählt), wenn die Form nicht stimmt.
 */
export function parseLevel(rows: readonly string[], climbColumns = 0): Level {
  const columns = rows[0]?.length ?? 0;

  assertSize(rows, columns);

  const things: Record<ThingKind, Cell[]> = {
    start: [],
    doors: [],
    checkpoints: [],
    threads: [],
    buttons: [],
  };
  const critters: CritterStart[] = [];
  const boxes: Box[] = [];
  const crates: Cell[] = [];
  const glows: Glow[] = [];
  const tiles = rows.map((line: string, row: number): TileKind[] =>
    [...line].map((sign: string, column: number): TileKind => {
      const thing = THING_BY_SIGN.get(sign);

      if (thing !== undefined) {
        things[thing].push({ column, row });

        return tileBehind(rows, column, row);
      }

      const carriesLight = CRITTER_CARRIES_LIGHT_BY_SIGN.get(sign);

      if (carriesLight !== undefined) {
        critters.push({ column, row, carriesLight });

        return 'air';
      }

      const needsCritterLight = GLOW_NEEDS_CRITTER_BY_SIGN.get(sign);

      if (needsCritterLight !== undefined) {
        glows.push({ column, row, needsCritterLight });

        return 'glow';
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
    doors: [...atLeastOne(things.doors, 'eine Tür „T“', rows.length, columns)].sort(byColumn),
    checkpoints: alongTheWay(things.checkpoints, climbColumns),
    threads: things.threads,
    buttons: things.buttons,
    critters,
    boxes,
    crates,
    glows,
  };
}

export function isUpdraft(tile: TileKind): tile is UpdraftKind {
  return tile === 'updraft' || tile === 'updraftFirst' || tile === 'updraftSecond';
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

/** Ein Fund mitten im Aufwind unterbricht ihn nicht. */
function tileBehind(rows: readonly string[], column: number, row: number): TileKind {
  const above = TILE_BY_SIGN.get(rows[row - 1]?.[column] ?? '');
  const below = TILE_BY_SIGN.get(rows[row + 1]?.[column] ?? '');

  if (above === below && above !== undefined && isUpdraft(above)) {
    return above;
  }

  return 'air';
}

function byColumn(first: Cell, second: Cell): number {
  return first.column - second.column;
}

/** Erst die Haltepunkte des Aufstiegs von unten nach oben, dann die übrigen nach rechts. */
function alongTheWay(cells: readonly Cell[], climbColumns: number): readonly Cell[] {
  const climb = cells.filter((cell: Cell) => cell.column < climbColumns);
  const walk = cells.filter((cell: Cell) => cell.column >= climbColumns);

  return [
    ...climb.sort((first: Cell, second: Cell) => second.row - first.row),
    ...walk.sort(byColumn),
  ];
}

function atLeastOne(
  cells: readonly Cell[],
  label: string,
  rows: number,
  columns: number,
): readonly Cell[] {
  if (cells.length === 0) {
    throw levelError(rows - 1, columns - 1, `es fehlt ${label}`);
  }

  return cells;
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
