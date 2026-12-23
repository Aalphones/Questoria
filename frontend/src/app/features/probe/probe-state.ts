import { Box, Cell } from '../events/platformer/level';
import { BOX_THREADS } from '../events/platformer/physics';
import { House, HouseLook, SECTION_IDS, SectionId, houseAt, sectionOf } from './levels';
import { CHOOSE_LINE, SpokenLine, lineOf } from './probe-lines';
import { Furnishing, NO_FINDS, PIECES, Piece, ProbeSave, cellsFor } from './probe-store';

/**
 * Regeln des Ateliers als reine Funktionen über dem Spielstand. Fäden und Knöpfe werden nie als
 * Kontostand gespeichert, sondern aus Funden, Geschenk und Gekauftem gerechnet: so kann Neuladen
 * nichts verdoppeln.
 */

export const REPAIR_PRICE = 40;

export const FURNISHING_PRICES: Readonly<Record<Furnishing, number>> = {
  nest: 1,
  lights: 1,
  player: 2,
};

/** Der Ort, zu dem eine Kraft führt. */
export const PLACE_OF: Readonly<Record<Piece, SectionId>> = { umbrella: 'tower', lantern: 'yard' };

/** Ein Haus, wie man es vom Fenster aus sieht. */
export interface TownHouse {
  readonly name: string;
  readonly look: HouseLook;
  /** Alle Fäden gesammelt: das Haus hat seine Farbe wieder. */
  readonly isColored: boolean;
}

export function foundThreads(save: ProbeSave): number {
  return SECTION_IDS.reduce((sum: number, id: SectionId) => {
    const finds = save.finds[id] ?? NO_FINDS;

    return sum + finds.threads.length + finds.boxes.length * BOX_THREADS;
  }, 0);
}

export function foundButtons(save: ProbeSave): number {
  return SECTION_IDS.reduce(
    (sum: number, id: SectionId) => sum + (save.finds[id]?.buttons.length ?? 0),
    0,
  );
}

export function isRepaired(save: ProbeSave, piece: Piece): boolean {
  return piece === 'umbrella' ? save.skills.hasUmbrella : save.skills.hasLantern;
}

export function repairedCount(save: ProbeSave): number {
  return PIECES.filter((piece: Piece) => isRepaired(save, piece)).length;
}

export function threadBalance(save: ProbeSave): number {
  return Math.max(rawThreads(save), 0);
}

export function buttonBalance(save: ProbeSave): number {
  const spent = save.furniture.reduce(
    (sum: number, item: Furnishing) => sum + FURNISHING_PRICES[item],
    0,
  );

  return Math.max(foundButtons(save) - spent, 0);
}

/** Ein Stück steht an: noch keines geflickt, oder der Ort des ersten ist geschafft. */
export function isRepairDue(save: ProbeSave): boolean {
  if (repairedCount(save) === PIECES.length) {
    return false;
  }

  return PIECES.every(
    (piece: Piece) => !isRepaired(save, piece) || save.finishedSections.includes(PLACE_OF[piece]),
  );
}

/** Steht ein Stück an, schenkt Zwirn die fehlenden Fäden. Ein zweiter Aufruf ändert nichts. */
export function topUp(save: ProbeSave): ProbeSave {
  const missing = REPAIR_PRICE - rawThreads(save);

  if (!isRepairDue(save) || missing <= 0) {
    return save;
  }

  return { ...save, giftedThreads: save.giftedThreads + missing };
}

export function canRepair(save: ProbeSave, piece: Piece): boolean {
  return !isRepaired(save, piece) && threadBalance(save) >= REPAIR_PRICE;
}

export function repair(save: ProbeSave, piece: Piece): ProbeSave {
  if (!canRepair(save, piece)) {
    return save;
  }

  const skills =
    piece === 'umbrella'
      ? { ...save.skills, hasUmbrella: true }
      : { ...save.skills, hasLantern: true };

  return { ...save, skills, newPiece: piece };
}

export function canFurnish(save: ProbeSave, item: Furnishing): boolean {
  return !save.furniture.includes(item) && buttonBalance(save) >= FURNISHING_PRICES[item];
}

export function furnish(save: ProbeSave, item: Furnishing): ProbeSave {
  if (!canFurnish(save, item)) {
    return save;
  }

  return { ...save, furniture: [...save.furniture, item] };
}

/** Solange ein Stück ansteht, lässt Zwirn niemanden hinaus: draußen ginge es nicht weiter. */
export function isDoorHeld(save: ProbeSave): boolean {
  return isRepairDue(save) && threadBalance(save) >= REPAIR_PRICE;
}

export function isFinaleDue(save: ProbeSave): boolean {
  return (
    !save.isFinaleSeen &&
    PIECES.every((piece: Piece) => save.finishedSections.includes(PLACE_OF[piece]))
  );
}

/** Höchstens eine Zeile im Atelier: nach dem Flicken die zum Stück, vor der ersten Wahl die Einladung. */
export function atelierLine(save: ProbeSave): SpokenLine | null {
  if (save.newPiece !== null) {
    return lineOf(save.newPiece) ?? null;
  }

  if (isDoorHeld(save) && repairedCount(save) === 0) {
    return CHOOSE_LINE;
  }

  return null;
}

/** Alle Häuser aller Abschnitte, in der Reihenfolge des Wegs. */
export function townHouses(save: ProbeSave): readonly TownHouse[] {
  return SECTION_IDS.flatMap((id: SectionId) => {
    const section = sectionOf(id);
    const finds = save.finds[id] ?? NO_FINDS;
    const threads = cellsFor(section.level.threads, finds.threads);
    const boxes = cellsFor(section.level.boxes, finds.boxes);
    const missing: readonly Cell[] = [
      ...section.level.threads.filter((cell: Cell) => !threads.has(cell)),
      ...section.level.boxes.filter((box: Box) => box.content === 'threads' && !boxes.has(box)),
    ];

    return section.houses.map((house: House): TownHouse => ({
      name: house.name,
      look: house.look,
      isColored: !missing.some((cell: Cell) => houseAt(section, cell.column) === house),
    }));
  });
}

/** Kann durch ein altes Geschenk oder ein geändertes Level unter null liegen. */
function rawThreads(save: ProbeSave): number {
  return foundThreads(save) + save.giftedThreads - repairedCount(save) * REPAIR_PRICE;
}
