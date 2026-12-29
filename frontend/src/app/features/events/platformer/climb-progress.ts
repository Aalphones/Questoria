import { PlatformerLoot } from '../../../models/content.types';
import { DataObject } from '../../../models/dynamic-data.types';
import { Gate } from './gates';
import { Box, Cell, Level } from './level';
import { BOX_THREADS, PlatformerState, StartOptions } from './physics';

/** Zwischenstand und Ausbeute eines Kletterlevels. Stellen stehen überall als „spalte,zeile“. */

/** Ein Datenwert, damit er in den Spielstand passt. */
export interface ClimbSave extends DataObject {
  /** `null` heißt: noch am Start. */
  readonly checkpoint: string | null;
  /** Nummern der offenen Tore. */
  readonly openGates: readonly number[];
  /** Erste Wahl je Tor, in der Reihenfolge der Tore. */
  readonly firstAnswers: readonly number[];
  readonly mistakes: number;
  /** Fehlversuche je Tor. */
  readonly gateMistakes: readonly number[];
  readonly threads: readonly string[];
  /** Ohne die Stellen aus früheren Läufen. */
  readonly buttons: readonly string[];
  readonly treasures: readonly string[];
  readonly boxes: readonly string[];
}

export const NEW_CLIMB: ClimbSave = {
  checkpoint: null,
  openGates: [],
  firstAnswers: [],
  mistakes: 0,
  gateMistakes: [],
  threads: [],
  buttons: [],
  treasures: [],
  boxes: [],
};

/** Gezählte Funde. */
export type ClimbFinds = Readonly<Record<keyof PlatformerLoot, number>>;

export const NO_FINDS: ClimbFinds = { thread: 0, button: 0, treasure: 0 };

export function cellKey(cell: Cell): string {
  return `${cell.column},${cell.row}`;
}

/** @param foundBefore Knöpfe und Fundstücke dieser Mission aus früheren Läufen. */
export function startOptions(
  level: Level,
  save: ClimbSave,
  foundBefore: readonly string[],
): StartOptions {
  const [checkpoint] = cellsAt(level.checkpoints, [save.checkpoint ?? '']);

  return {
    respawn: checkpoint ?? level.start,
    openGates: new Set(level.gates.filter((gate: Gate) => save.openGates.includes(gate.index))),
    takenThreads: cellsAt(level.threads, save.threads),
    takenButtons: cellsAt(level.buttons, [...save.buttons, ...foundBefore]),
    takenTreasures: cellsAt(level.treasures, [...save.treasures, ...foundBefore]),
    openedBoxes: cellsAt(level.boxes, save.boxes),
  };
}

/** Der Stand der Figur, die Antworten bleiben, wie sie sind. */
export function climbSave(
  state: PlatformerState,
  level: Level,
  previous: ClimbSave,
  foundBefore: readonly string[],
): ClimbSave {
  const isNew = (key: string): boolean => !foundBefore.includes(key);

  return {
    ...previous,
    checkpoint: state.respawn === level.start ? null : cellKey(state.respawn),
    openGates: [...state.openGates].map((gate: Gate) => gate.index),
    threads: [...state.takenThreads].map(cellKey),
    buttons: [...state.takenButtons].map(cellKey).filter(isNew),
    treasures: [...state.takenTreasures].map(cellKey).filter(isNew),
    // Kästchen mit Item stehen beim nächsten Mal wieder da, ihre Wirkung ist ja verflogen.
    boxes: [...state.openedBoxes].filter((box: Box) => box.content === 'threads').map(cellKey),
  };
}

export function withAnswer(
  save: ClimbSave,
  gate: Gate,
  answer: number,
  isCorrect: boolean,
): ClimbSave {
  const isFirst = save.firstAnswers.length === gate.index;

  // Ein vor dem Lernprotokoll gesicherter Stand kennt das Feld nicht.
  const gateMistakes = Array.from(
    { length: Math.max(gate.index + 1, save.gateMistakes?.length ?? 0) },
    (_unused: unknown, index: number) => save.gateMistakes?.[index] ?? 0,
  );
  if (!isCorrect) gateMistakes[gate.index] = (gateMistakes[gate.index] ?? 0) + 1;

  return {
    ...save,
    gateMistakes,
    firstAnswers: isFirst ? [...save.firstAnswers, answer] : save.firstAnswers,
    mistakes: isCorrect ? save.mistakes : save.mistakes + 1,
  };
}

/** Was in diesem Lauf dazukam. */
export function newFinds(save: ClimbSave): ClimbFinds {
  return {
    thread: save.threads.length + save.boxes.length * BOX_THREADS,
    button: save.buttons.length,
    treasure: save.treasures.length,
  };
}

/** Alle gehaltenen Knöpfe und Fundstücke, auch die aus früheren Läufen. */
export function heldFinds(
  level: Level,
  save: ClimbSave,
  foundBefore: readonly string[],
): readonly string[] {
  const held = new Set([...save.buttons, ...save.treasures, ...foundBefore]);

  return [...level.buttons, ...level.treasures].map(cellKey).filter((key: string) => held.has(key));
}

/** Jeder Faden und jedes Fadenkästchen dieses Laufs gefunden? `null`, wenn das Level keine Fäden hat. */
export function hasAllThreads(level: Level, save: ClimbSave): boolean | null {
  const boxes = level.boxes.filter((box: Box) => box.content === 'threads').length;

  if (level.threads.length + boxes === 0) {
    return null;
  }

  return save.threads.length === level.threads.length && save.boxes.length === boxes;
}

/** Rohstoffe zu Fäden und gehaltenen Stellen. Was `loot` nicht nennt, zählt nicht. */
export function collected(
  level: Level,
  save: ClimbSave,
  held: readonly string[],
  loot: PlatformerLoot,
): Readonly<Record<string, number>> {
  const buttons = cellsAt(level.buttons, held).size;
  const amounts: ClimbFinds = {
    thread: newFinds(save).thread,
    button: buttons,
    treasure: held.length - buttons,
  };

  return amountByResource(amounts, loot);
}

function amountByResource(
  finds: ClimbFinds,
  loot: PlatformerLoot,
): Readonly<Record<string, number>> {
  const amounts: Record<string, number> = {};

  for (const kind of ['thread', 'button', 'treasure'] as const) {
    const resource = loot[kind];

    if (resource !== undefined && finds[kind] > 0) {
      amounts[resource] = (amounts[resource] ?? 0) + finds[kind];
    }
  }

  return amounts;
}

/** Zurück zu den Zellen des Levels. Was es dort nicht mehr gibt, entfällt. */
function cellsAt<T extends Cell>(cells: readonly T[], keys: readonly string[]): ReadonlySet<T> {
  return new Set<T>(cells.filter((cell: T) => keys.includes(cellKey(cell))));
}
