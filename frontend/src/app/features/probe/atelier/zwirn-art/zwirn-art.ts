import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { ProbeMedia } from '../../probe-media';

/** Zwirn, der kleine Garndrache mit zwei ungleichen Knopfaugen. */
@Component({
  selector: 'qst-probe-zwirn',
  imports: [],
  templateUrl: './zwirn-art.html',
  styleUrl: './zwirn-art.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ZwirnArt {
  /** Er zeigt nach links, auf den Nähtisch. */
  readonly isPointing = input<boolean>(false);

  private readonly media = inject(ProbeMedia);
  protected readonly image = computed(() => this.media.image('zwirn'));
}
