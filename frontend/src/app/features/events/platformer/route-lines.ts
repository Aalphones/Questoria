import { PlatformerLine } from '../../../models/content.types';

/** Was der Begleiter unterwegs sagt, jede Zeile einmal je Lauf. */
export class RouteLines {
  /** Von links nach rechts. */
  private waiting: readonly PlatformerLine[];

  /** @param resumedAt Spalte, in der es weitergeht. `null` beim ersten Aufbruch. */
  constructor(lines: readonly PlatformerLine[], resumedAt: number | null) {
    this.waiting = lines
      .filter(({ at }: PlatformerLine) => resumedAt === null || at > resumedAt)
      .sort((one: PlatformerLine, other: PlatformerLine) => one.at - other.at);
  }

  /** Die weiteste Zeile, deren Spalte erreicht ist. Übersprungene kämen am falschen Ort. */
  next(column: number): PlatformerLine | null {
    const reached = this.waiting.filter(({ at }: PlatformerLine) => at <= column);

    this.waiting = this.waiting.slice(reached.length);

    return reached.at(-1) ?? null;
  }
}
