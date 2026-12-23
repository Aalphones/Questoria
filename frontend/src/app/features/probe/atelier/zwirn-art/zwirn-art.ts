import { ChangeDetectionStrategy, Component, input } from '@angular/core';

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
}
