import { PlatformerCamera } from '../events/platformer/camera';
import { fillCircle } from '../events/platformer/item-art';
import { Level, tileAt } from '../events/platformer/level';
import { ProbeArt } from './probe-art';
import { ProbePalette } from './probe-palette';
import { variation } from './probe-surface';

/**
 * Schornsteine und Wäscheleinen dicht vor der Kamera, sie ziehen schneller vorbei als die Figur.
 * Wo dahinter ein Weg, ein Fund oder ein Schnittling liegt, blenden sie aus.
 */

const SPEED = 1.4;
const SPACING_COLUMNS = 13;
const CHIMNEY_ROWS = 1.5;
const LINE_ROWS = 1.35;
const LINE_COLUMNS = 6;
const FADE_SECONDS = 0.12;
const OPACITY = 0.92;

type Kind = 'chimney' | 'line';

interface Piece {
  readonly kind: Kind;
  /** Lage in der Ebene, in Kacheln. */
  readonly x: number;
  readonly width: number;
  readonly seed: number;
  opacity: number;
}

export class ProbeForeground {
  private readonly pieces: readonly Piece[];
  /** Je Zeile die Spalten, die frei bleiben müssen. */
  private readonly neededCells: readonly ReadonlySet<number>[];

  constructor(
    private readonly palette: ProbePalette,
    private readonly level: Level,
    private readonly art: ProbeArt,
  ) {
    this.pieces = Array.from(
      { length: Math.ceil((level.columns * SPEED) / SPACING_COLUMNS) },
      (_: unknown, index: number): Piece => {
        const kind: Kind = index % 3 === 1 ? 'line' : 'chimney';

        return {
          kind,
          x: (index + 0.6 * variation(index + 5)) * SPACING_COLUMNS + 4,
          width: kind === 'line' ? LINE_COLUMNS : 1.7 + variation(index),
          seed: index,
          opacity: 0,
        };
      },
    );
    this.neededCells = findNeededCells(level);
  }

  /** Zeichnet in Kacheln ab der linken oberen Ecke des Bilds. */
  draw(context: CanvasRenderingContext2D, camera: PlatformerCamera, seconds: number): void {
    for (const piece of this.pieces) {
      const left = piece.x - camera.left * SPEED;

      if (left > camera.viewColumns + 1 || left + piece.width < -1) {
        piece.opacity = 0;
        continue;
      }

      const target = this.isInTheWay(piece, left, camera) ? 0 : OPACITY;

      piece.opacity += (target - piece.opacity) * (1 - Math.exp(-seconds / FADE_SECONDS));

      if (piece.opacity > 0.02) {
        context.globalAlpha = piece.opacity;

        if (piece.kind === 'line') {
          this.paintLine(context, left, piece);
        } else {
          this.paintChimney(context, left, camera.viewRows, piece);
        }
      }
    }

    context.globalAlpha = 1;
  }

  private isInTheWay(piece: Piece, left: number, camera: PlatformerCamera): boolean {
    let top = camera.top + camera.viewRows - CHIMNEY_ROWS;
    let bottom = camera.top + camera.viewRows;

    if (piece.kind === 'line') {
      top = camera.top;
      bottom = camera.top + LINE_ROWS;
    }

    // Eine Kachel Vorlauf zu beiden Seiten, damit das Ausblenden rechtzeitig fertig ist.
    const firstColumn = Math.floor(camera.left + left - 1.5);
    const lastColumn = Math.floor(camera.left + left + piece.width + 1.5);

    for (let row = Math.floor(top); row <= Math.floor(bottom); row++) {
      for (let column = firstColumn; column <= lastColumn; column++) {
        if (this.neededCells[row]?.has(column)) {
          return true;
        }
      }
    }

    return false;
  }

  private paintChimney(
    context: CanvasRenderingContext2D,
    left: number,
    viewRows: number,
    piece: Piece,
  ): void {
    const top = viewRows - CHIMNEY_ROWS + 0.5 * variation(piece.seed + 9);
    const image = this.art.image('foreground.chimney');

    if (image !== null) {
      const height = (piece.width * image.naturalHeight) / image.naturalWidth;

      context.drawImage(image, left, top - 0.2, piece.width, height);

      return;
    }

    context.fillStyle = this.palette.foreground;
    context.fillRect(left + 0.15, top + 0.3, piece.width - 0.3, CHIMNEY_ROWS);
    context.fillRect(left, top + 0.12, piece.width, 0.26);
    context.fillRect(left + 0.35, top - 0.2, 0.3, 0.4);
    context.fillRect(left + piece.width - 0.65, top - 0.2, 0.3, 0.4);
  }

  private paintLine(context: CanvasRenderingContext2D, left: number, piece: Piece): void {
    const { palette } = this;
    const sag = (share: number): number => 0.2 + 0.5 * 4 * share * (1 - share) * 0.6;

    context.strokeStyle = palette.foreground;
    context.lineWidth = 0.05;
    context.beginPath();
    context.moveTo(left, 0.2);
    context.quadraticCurveTo(left + piece.width / 2, 0.8, left + piece.width, 0.2);
    context.stroke();
    context.fillStyle = palette.foreground;

    // Hemd, Socke, Tuch.
    const shirtX = left + piece.width * 0.24;
    const sockX = left + piece.width * 0.52;
    const clothX = left + piece.width * 0.76;

    context.fillRect(shirtX - 0.32, sag(0.24), 0.64, 0.75);
    context.fillRect(shirtX - 0.55, sag(0.24), 1.1, 0.26);
    context.fillRect(sockX - 0.1, sag(0.52), 0.22, 0.5);
    fillCircle(context, sockX + 0.1, sag(0.52) + 0.5, 0.15);
    context.fillRect(clothX - 0.4, sag(0.76), 0.8, 0.6);
  }
}

/** Überall, wo jemand stehen kann, samt Kopfraum und Kante, dazu alle Funde und Türen. */
function findNeededCells(level: Level): readonly ReadonlySet<number>[] {
  const needed = Array.from({ length: level.rows }, () => new Set<number>());
  const mark = (column: number, row: number): void => {
    needed[row]?.add(column);
  };

  for (let row = 0; row < level.rows; row++) {
    for (let column = 0; column < level.columns; column++) {
      const tile = tileAt(level, column, row);
      const isPassable = tile !== 'solid' && tile !== 'gutter' && tile !== 'air';
      const isTop = tile === 'solid' && tileAt(level, column, row - 1) !== 'solid';

      if (isPassable || isTop) {
        [row, row - 1, row - 2].forEach((markedRow: number) => mark(column, markedRow));
      }
    }
  }

  for (const { column, row } of [...level.threads, ...level.buttons, ...level.doors]) {
    [row, row - 1].forEach((markedRow: number) => mark(column, markedRow));
  }

  return needed;
}
