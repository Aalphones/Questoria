import { ClimbSegment } from './climb-look';
import { ColorMask } from './color-mask';
import { centerOf } from './effects';
import { Box, Cell, Level } from './level';
import { PlatformerState } from './physics';

type Finds = Pick<PlatformerState, 'takenThreads' | 'openedBoxes'>;

/** Bringt die Farbe zurück: um jeden Faden ein Stück, mit dem letzten Faden den ganzen Abschnitt. */
export class SegmentColors {
  readonly mask: ColorMask;

  private readonly finished: Set<ClimbSegment>;

  constructor(
    private readonly level: Level,
    private readonly segments: readonly ClimbSegment[],
    finds: Finds,
    isMotionReduced: boolean,
    extraRadius: number,
  ) {
    this.mask = new ColorMask(level, isMotionReduced, extraRadius);
    this.finished = new Set(
      segments.filter((segment: ClimbSegment) => this.isComplete(segment, finds)),
    );

    [...finds.takenThreads, ...[...finds.openedBoxes].filter(holdsThreads)].forEach((cell: Cell) =>
      this.mask.openSpot(centerOf(cell), true),
    );
    this.finished.forEach((segment: ClimbSegment) => this.mask.openSegment(segment, true));
  }

  /** @returns Abschnitte, in denen das der letzte Faden war. */
  collect(cell: Cell, finds: Finds): readonly ClimbSegment[] {
    this.mask.openSpot(centerOf(cell));

    const newlyFinished = this.segments.filter(
      (segment: ClimbSegment) => !this.finished.has(segment) && this.isComplete(segment, finds),
    );

    for (const segment of newlyFinished) {
      this.finished.add(segment);
      this.mask.openSegment(segment);
    }

    return newlyFinished;
  }

  /** Ein Abschnitt ohne Fäden ist von Anfang an fertig, sonst bliebe er für immer grau. */
  private isComplete({ from, to }: ClimbSegment, { takenThreads, openedBoxes }: Finds): boolean {
    const isInside = ({ column }: Cell): boolean => column >= from && column <= to;

    return (
      this.level.threads.every((cell: Cell) => !isInside(cell) || takenThreads.has(cell)) &&
      this.level.boxes
        .filter(holdsThreads)
        .every((box: Box) => !isInside(box) || openedBoxes.has(box))
    );
  }
}

function holdsThreads(box: Box): boolean {
  return box.content === 'threads';
}
