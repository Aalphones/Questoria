import { Gate } from './gates';
import { Cell, Glow, Level, TileKind, UpdraftKind, tileAt } from './level';

/**
 * Was die Kollision unterscheidet: Kästchen und heile Kisten sind für sie einfach fest,
 * Leuchtflächen im Licht und Antwortblöcke tragen wie ein Brett, Aufwind und eine offene
 * Schranke sind Luft.
 */
export type GroundKind = Exclude<
  TileKind,
  'box' | 'crate' | 'glow' | 'answer' | 'barrier' | UpdraftKind
>;

/** Was sich am Level während des Spiels ändert. */
export interface TerrainState {
  readonly brokenCrates: ReadonlySet<Cell>;
  readonly firmGlows: readonly Glow[];
  readonly openGates: ReadonlySet<Gate>;
}

/** Das Level im jetzigen Zustand: aufgebrochene Kisten und dunkle Leuchtflächen sind Luft. */
export class Terrain {
  private readonly closedColumns: readonly number[];

  constructor(
    private readonly level: Level,
    private readonly state: TerrainState,
  ) {
    this.closedColumns = level.gates
      .filter((gate: Gate) => !state.openGates.has(gate))
      .map((gate: Gate) => gate.barrierColumn);
  }

  at(column: number, row: number): GroundKind {
    // Zu ist die ganze Spalte, sonst käme man über dem oberen Rand oder durch einen Gang darunter vorbei.
    if (this.closedColumns.includes(column)) {
      return 'solid';
    }

    const tile = tileAt(this.level, column, row);

    switch (tile) {
      case 'box':
        return 'solid';
      case 'crate':
        return this.crateAt(column, row) === undefined ? 'air' : 'solid';
      case 'glow':
        return this.isFirmGlow(column, row) ? 'platform' : 'air';
      case 'answer':
        return 'platform';
      case 'barrier':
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
      (cell: Cell) =>
        cell.column === column && cell.row === row && !this.state.brokenCrates.has(cell),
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
    return this.state.firmGlows.some((glow: Glow) => glow.column === column && glow.row === row);
  }
}
