import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { Piece } from '../../probe-store';

/** Schirm oder Laterne, kaputt, halb genäht oder geflickt. */
@Component({
  selector: 'qst-probe-piece',
  imports: [],
  templateUrl: './piece-art.html',
  styleUrl: './piece-art.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[style.--probe-piece-sewn]': 'sewn()',
    '[class.probe-piece--whole]': 'sewn() >= 1',
  },
})
export class PieceArt {
  readonly piece = input.required<Piece>();
  /** So weit ist die Bruchstelle genäht: 0 bis 1. */
  readonly sewn = input<number>(0);
}
