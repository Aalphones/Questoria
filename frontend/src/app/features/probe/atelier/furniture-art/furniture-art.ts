import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { ProbeMedia } from '../../probe-media';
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

  private readonly media = inject(ProbeMedia);
  protected readonly image = computed(() => this.media.image(`furniture.${this.item()}`));
}
