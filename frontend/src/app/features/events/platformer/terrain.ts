import { Cell, Level, TileKind, tileAt } from './level';

/** Was die Kollision unterscheidet: Kästchen und heile Kisten sind für sie einfach fest. */
export type GroundKind = Exclude<TileKind, 'box' | 'crate'>;

/** Das Level im jetzigen Zustand: aufgebrochene Kisten sind Luft. */
export class Terrain {
  constructor(
    private readonly level: Level,
    private readonly brokenCrates: ReadonlySet<Cell>,
  ) {}

  at(column: number, row: number): GroundKind {
    const tile = tileAt(this.level, column, row);

    if (tile === 'box') {
      return 'solid';
    }

    if (tile !== 'crate') {
      return tile;
    }

    if (this.crateAt(column, row) === undefined) {
      return 'air';
    }

    return 'solid';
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
}
