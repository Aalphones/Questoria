import { Cell, TileKind } from './level';
import { levelError } from './level-error';

/** Ein Fragentor: Auslöser, Antwortblöcke und die Schranke, die nur die richtige Antwort öffnet. */

const MIN_BLOCK_WIDTH = 2;
const MAX_BLOCK_WIDTH = 4;

/** Was das Level über die Frage wissen muss, der Text gehört nicht dazu. */
export interface GateRule {
  readonly answerCount: number;
  /** Zählt wie alle Antworten ab 0. */
  readonly correctAnswer: number;
}

/** Steht für eine Antwort und trägt wie ein Brett. */
export interface AnswerBlock {
  readonly answer: number;
  readonly row: number;
  readonly left: number;
  readonly right: number;
}

export interface Gate {
  readonly index: number;
  /** Zugleich Haltepunkt. */
  readonly trigger: Cell;
  readonly blocks: readonly AnswerBlock[];
  readonly barrierColumn: number;
  /** Bis hierher reicht die gezeichnete Schranke, die Zeile darunter ist Boden. */
  readonly barrierRow: number;
  readonly correctAnswer: number;
}

export interface AnswerCell extends Cell {
  readonly answer: number;
}

export interface GateParts {
  readonly triggers: readonly Cell[];
  readonly answers: readonly AnswerCell[];
  readonly barriers: readonly Cell[];
  readonly start: Cell;
  readonly doors: readonly Cell[];
  readonly tiles: readonly (readonly TileKind[])[];
}

/** @throws Error mit Zeile und Spalte, wenn Tore und Fragen nicht zusammenpassen. */
export function buildGates(parts: GateParts, rules: readonly GateRule[]): readonly Gate[] {
  const triggers = [...parts.triggers].sort(byColumn);

  if (triggers.length !== rules.length) {
    const place = triggers[rules.length] ?? triggers.at(-1) ?? parts.start;

    throw levelError(
      place.row,
      place.column,
      `${triggers.length} Tore „!“ im Level, aber ${rules.length} Fragen in „gates“`,
    );
  }

  const gates = triggers.map((trigger: Cell, index: number): Gate => {
    const rule = rules[index] ?? { answerCount: 0, correctAnswer: 0 };
    const barrierColumn = barrierBehind(parts, trigger, triggers[index + 1]?.column ?? Infinity);

    return {
      index,
      trigger,
      blocks: blocksOf(parts.answers, trigger, barrierColumn, rule.answerCount),
      barrierColumn,
      barrierRow: barrierEnd(parts, barrierColumn),
      correctAnswer: rule.correctAnswer,
    };
  });

  assertNothingOutside(parts, gates);

  return gates;
}

/** Das geschlossene Tor, in dessen Bereich `x` liegt: vom Auslöser bis zur Schranke. */
export function gateAround(
  gates: readonly Gate[],
  openGates: ReadonlySet<Gate>,
  x: number,
): Gate | null {
  const closed = gates.find(
    (gate: Gate) => !openGates.has(gate) && x >= gate.trigger.column && x < gate.barrierColumn,
  );

  return closed ?? null;
}

/** Die Kachel über der Mitte des Blocks. */
export function cellOnBlock(block: AnswerBlock): Cell {
  return { column: Math.floor((block.left + block.right) / 2), row: block.row - 1 };
}

function barrierBehind({ barriers }: GateParts, trigger: Cell, nextColumn: number): number {
  const columns = new Set(
    barriers
      .map((cell: Cell) => cell.column)
      .filter((column: number) => column > trigger.column && column < nextColumn),
  );
  const [column] = columns;

  if (column === undefined || columns.size > 1) {
    throw levelError(
      trigger.row,
      trigger.column,
      'das Tor braucht rechts von sich genau eine Spalte mit der Schranke „|“, noch vor dem nächsten Tor',
    );
  }

  return column;
}

function blocksOf(
  answers: readonly AnswerCell[],
  trigger: Cell,
  barrierColumn: number,
  answerCount: number,
): readonly AnswerBlock[] {
  const inside = answers.filter(
    (cell: AnswerCell) => cell.column > trigger.column && cell.column < barrierColumn,
  );
  const unasked = inside.find((cell: AnswerCell) => cell.answer >= answerCount);

  if (unasked !== undefined) {
    throw levelError(
      unasked.row,
      unasked.column,
      `Antwortblock „${unasked.answer + 1}“, die Frage hat nur ${answerCount} Antworten`,
    );
  }

  return Array.from({ length: answerCount }, (_: unknown, answer: number): AnswerBlock => {
    const cells = inside.filter((cell: AnswerCell) => cell.answer === answer).sort(byColumn);
    const [first] = cells;

    if (first === undefined) {
      throw levelError(trigger.row, trigger.column, `dem Tor fehlt Antwortblock „${answer + 1}“`);
    }

    const isOnePiece = cells.every(
      (cell: AnswerCell, index: number) =>
        cell.row === first.row && cell.column === first.column + index,
    );

    if (!isOnePiece || cells.length < MIN_BLOCK_WIDTH || cells.length > MAX_BLOCK_WIDTH) {
      throw levelError(
        first.row,
        first.column,
        `Antwortblock „${answer + 1}“ ist kein waagerechtes Stück aus ${MIN_BLOCK_WIDTH} bis ${MAX_BLOCK_WIDTH} Kacheln`,
      );
    }

    return {
      answer,
      row: first.row,
      left: first.column,
      right: first.column + cells.length - 1,
    };
  });
}

function barrierEnd({ barriers, tiles }: GateParts, column: number): number {
  const rows = barriers
    .filter((cell: Cell) => cell.column === column)
    .map((cell: Cell) => cell.row)
    .sort((first: number, second: number) => first - second);
  const gap = rows.findIndex((row: number, index: number) => row !== index);
  const end = rows.length - 1;

  if (gap !== -1) {
    throw levelError(gap, column, 'die Schranke „|“ reicht nicht lückenlos vom oberen Rand');
  }

  if (tiles[end + 1]?.[column] !== 'solid') {
    throw levelError(end, column, 'die Schranke „|“ endet nicht auf festem Boden „#“');
  }

  return end;
}

function assertNothingOutside(parts: GateParts, gates: readonly Gate[]): void {
  const stray =
    parts.barriers.find(
      (cell: Cell) => !gates.some((gate: Gate) => gate.barrierColumn === cell.column),
    ) ??
    parts.answers.find((cell: Cell) => gateAround(gates, new Set<Gate>(), cell.column) === null);

  if (stray !== undefined) {
    throw levelError(stray.row, stray.column, 'Antwortblock oder Schranke gehört zu keinem Tor');
  }

  const [first] = gates;
  const last = gates.at(-1);

  if (first === undefined || last === undefined) {
    return;
  }

  if (parts.start.column > first.trigger.column) {
    throw levelError(parts.start.row, parts.start.column, 'der Start „S“ liegt hinter einem Tor');
  }

  const early = parts.doors.find((door: Cell) => door.column <= last.barrierColumn);

  if (early !== undefined) {
    throw levelError(early.row, early.column, 'die Tür „T“ liegt vor der letzten Schranke');
  }
}

function byColumn(first: Cell, second: Cell): number {
  return first.column - second.column;
}
