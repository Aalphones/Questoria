import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { ProbeMedia } from '../../probe-media';
import { Piece } from '../../probe-store';
import { PieceArt } from '../piece-art/piece-art';

/** Romy als Standbild, in denselben Formen wie auf den Dächern (`probe-figure-art.ts`). */
@Component({
  selector: 'qst-probe-romy',
  imports: [PieceArt],
  templateUrl: './romy-art.html',
  styleUrl: './romy-art.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RomyArt {
  /** Was sie in der Hand hält. */
  readonly holds = input<Piece | null>(null);

  private readonly media = inject(ProbeMedia);
  protected readonly image = computed(() => this.media.image('romy.stand'));
}
