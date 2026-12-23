import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Ein Betrag in Fäden oder Knöpfen: Zeichen und Zahl, ohne Wort. */
@Component({
  selector: 'qst-probe-price',
  imports: [],
  templateUrl: './price.html',
  styleUrl: './price.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Price {
  readonly kind = input.required<'thread' | 'button'>();
  readonly amount = input.required<number>();
}
