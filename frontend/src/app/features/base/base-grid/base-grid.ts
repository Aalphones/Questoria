import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import type { WorldRelease } from '../../../models/content.types';
import { placedAt, type PlacedView } from '../../../services/base-view.rules';
import { ContentService } from '../../../services/content.service';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { ARROW_STEPS, type CellView, type Coordinate, type PreviewView } from '../base.types';

/**
 * Das Raster der Basis: quadratische Zellen von mindestens 44 CSS-Pixeln, Gebäude als Bilder
 * darunter, eine Vorschau darüber. Jede Zelle ist ein Knopf, also gibt es nichts zu ziehen.
 * Pfeiltasten wandern über das Raster (ein Tabstopp, Fokus wandert mit), Enter wählt.
 */
@Component({
  selector: 'qst-base-grid',
  imports: [ImageSlot],
  templateUrl: './base-grid.html',
  styleUrl: './base-grid.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BaseGrid {
  private readonly content = inject(ContentService);

  readonly release = input.required<WorldRelease>();
  readonly columns = input.required<number>();
  readonly rows = input.required<number>();
  readonly placed = input.required<readonly PlacedView[]>();
  readonly preview = input<PreviewView | null>(null);
  readonly selectedCell = input<Coordinate | null>(null);
  readonly selectedBuildingId = input<string | null>(null);
  /** Das Gebäude, das gerade verschoben wird. Es bleibt gedimmt an seinem alten Platz. */
  readonly movingId = input<string | null>(null);
  /** Der Anker der Vorschau, solange platziert oder verschoben wird. */
  readonly anchor = input<Coordinate | null>(null);
  readonly isSaving = input(false);

  readonly cellPress = output<Coordinate>();
  readonly cursorMove = output<Coordinate>();
  readonly confirmRequest = output<void>();

  private readonly cursor = signal<Coordinate>({ x: 0, y: 0 });
  private readonly grid = viewChild<ElementRef<HTMLElement>>('grid');

  protected readonly cells = computed<readonly CellView[]>(() => {
    const placed = this.placed();
    const cursor = this.cursor();
    const cells: CellView[] = [];

    for (let y = 0; y < this.rows(); y++) {
      for (let x = 0; x < this.columns(); x++) {
        const occupant = placedAt(placed, x, y);
        cells.push({
          x,
          y,
          key: `${x}-${y}`,
          label: cellLabel(x, y, occupant),
          isTabStop: cursor.x === x && cursor.y === y,
          isSelected: this.isSelected(x, y, occupant),
          isTaken: occupant !== null,
        });
      }
    }
    return cells;
  });

  protected imageUrl(assetId: string | undefined): string | null {
    return assetId === undefined ? null : this.content.assetUrl(this.release(), assetId);
  }

  /** Setzt den Fokus auf ein Feld, auch nach einem Abbruch oder einem Zug, der den Knopf entfernt hat. */
  focusCell(x: number, y: number): void {
    this.cursor.set({ x, y });
    this.grid()?.nativeElement.querySelector<HTMLElement>(`[data-cell="${x}-${y}"]`)?.focus();
  }

  protected press(cell: CellView): void {
    if (this.isSaving()) return;
    this.cursor.set({ x: cell.x, y: cell.y });
    this.cellPress.emit({ x: cell.x, y: cell.y });
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (this.isSaving()) return;
    const step = ARROW_STEPS[event.key];
    if (step !== undefined) {
      event.preventDefault();
      this.moveCursor(step);
      return;
    }
    const cursor = this.cursor();
    const anchor = this.anchor();
    // Ein zweites Enter auf dem Anker bestätigt. Auf einem anderen Feld setzt es nur die Vorschau um.
    if (event.key === 'Enter' && anchor?.x === cursor.x && anchor.y === cursor.y) {
      event.preventDefault();
      this.confirmRequest.emit();
    }
  }

  private moveCursor(step: Coordinate): void {
    const current = this.cursor();
    const next: Coordinate = {
      x: Math.min(this.columns() - 1, Math.max(0, current.x + step.x)),
      y: Math.min(this.rows() - 1, Math.max(0, current.y + step.y)),
    };
    this.focusCell(next.x, next.y);
    this.cursorMove.emit(next);
  }

  private isSelected(x: number, y: number, occupant: PlacedView | null): boolean {
    const cell = this.selectedCell();
    if (cell !== null) return cell.x === x && cell.y === y;
    const id = this.selectedBuildingId();

    return id !== null && occupant !== null && occupant.instance.id === id;
  }
}

function cellLabel(x: number, y: number, occupant: PlacedView | null): string {
  const place = `Feld ${x + 1}, ${y + 1}`;
  if (occupant === null) return `${place}: frei`;
  const { instance } = occupant;
  const base = `${place}: ${occupant.name}, Stufe ${instance.level}`;
  if (instance.x !== x || instance.y !== y) return `${base} (Teil des Gebäudes)`;

  return occupant.ready > 0 ? `${base}, ${occupant.ready} bereit zum Einsammeln` : base;
}
