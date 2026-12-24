import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { RoundButton } from '../round-button/round-button';

/** Neutraler Rahmen der Seiten ohne Welt: Zurück oben links, darunter oder daneben die eine rollende Fläche. */
@Component({
  selector: 'qst-page-frame',
  imports: [RoundButton],
  templateUrl: './page-frame.html',
  styleUrl: './page-frame.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageFrame {
  /** Ziel von „Zurück“; ohne Ziel gibt es den Knopf nicht. */
  readonly backLink = input<readonly string[] | null>(null);
}
