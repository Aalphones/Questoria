import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { Piece } from '../../probe-store';

/** Romy als Standbild, in denselben Formen wie auf den Dächern (`probe-figure-art.ts`). */
@Component({
  selector: 'qst-probe-romy',
  imports: [],
  templateUrl: './romy-art.html',
  styleUrl: './romy-art.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RomyArt {
  /** Was sie in der Hand hält. */
  readonly holds = input<Piece | null>(null);
}
