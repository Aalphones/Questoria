import { Cell, Glow, Level, TileKind, UpdraftKind, tileAt } from './level';

/**
 * Was die Kollision unterscheidet: Kästchen und heile Kisten sind für sie einfach fest,
 * Leuchtflächen im Licht tragen wie ein Brett, Aufwind ist Luft.
 */
export type GroundKind = Exclude<TileKind, 'box' | 'crate' | 'glow' | UpdraftKind>;

/** Das Level im jetzigen Zustand: aufgebrochene Kisten und dunkle Leuchtflächen sind Luft. */
export class Terrain {
  constructor(
    private readonly level: Level,
    private readonly brokenCrates: ReadonlySet<Cell>,
    private readonly firmGlows: readonly Glow[],
  ) {}

  at(column: number, row: number): GroundKind {
    const tile = tileAt(this.level, column, row);

    switch (tile) {
      case 'box':
        return 'solid';
      case 'crate':
        return this.crateAt(column, row) === undefined ? 'air' : 'solid';
      case 'glow':
        return this.isFirmGlow(column, row) ? 'platform' : 'air';
      case 'updraft':
      case 'updraftFirst':
      case 'updraftSecond':
        return 'air';
      default:
        return tile;
    }
  }

  /** Die heile Kiste an dieser Stelle. */
  crateAt(column: number, row: number): Cell | undefined {
    return this.level.crates.find(
      (cell: Cell) => cell.column === column && cell.row === row && !this.brokenCrates.has(cell),
    );
  }

  /** Trägt die Kachel eine Figur, die von oben kommt? */
  isSupport(column: number, row: number): boolean {
    const ground = this.at(column, row);

    return ground === 'solid' || ground === 'platform' || ground === 'awning';
  }

  /** Fällt etwas von hier aus auf Boden, oder in die Tiefe? */
  hasLandingBelow(column: number, fromRow: number): boolean {
    for (let row = fromRow; row < this.level.rows; row++) {
      if (this.isSupport(column, row)) {
        return true;
      }
    }

    return false;
  }

  private isFirmGlow(column: number, row: number): boolean {
    return this.firmGlows.some((glow: Glow) => glow.column === column && glow.row === row);
  }
}
