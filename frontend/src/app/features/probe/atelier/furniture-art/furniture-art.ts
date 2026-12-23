import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { Furnishing } from '../../probe-store';

/** Die Einrichtung, die es für Knöpfe gibt. */
@Component({
  selector: 'qst-probe-furniture',
  imports: [],
  templateUrl: './furniture-art.html',
  styleUrl: './furniture-art.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FurnitureArt {
  readonly item = input.required<Furnishing>();
}
