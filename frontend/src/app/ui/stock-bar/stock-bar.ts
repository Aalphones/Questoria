import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export interface StockItem {
  readonly id: string;
  /** Wird vorgelesen und steht sichtbar da, solange kein Bild vorliegt. */
  readonly name: string;
  readonly amount: number;
  readonly imageUrl: string | null;
}

/** Vorrat oben rechts: Bild und Zahl je Material. */
@Component({
  selector: 'qst-stock-bar',
  templateUrl: './stock-bar.html',
  styleUrl: './stock-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {'[class.stock-bar--compact]': 'compact()'},
})
export class StockBar {
  readonly items = input.required<readonly StockItem[]>();
  readonly compact = input(false);
}
