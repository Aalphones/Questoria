import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { ProbeMedia } from '../../probe-media';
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

  private readonly media = inject(ProbeMedia);
  /** Beide Zustände oder keiner: beim Nähen blendet das eine ins andere. */
  protected readonly pictures = computed(() => {
    const broken = this.media.image(`${this.piece()}.broken`);
    const fixed = this.media.image(`${this.piece()}.fixed`);

    return broken === null || fixed === null ? null : { broken, fixed };
  });
}
