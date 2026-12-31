import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Params, RouterLink } from '@angular/router';

import { Icon } from '../icon/icon';
import { IconName } from '../icon/icon-paths';

/**
 * `main` ist der eine nächste Zug unten rechts und trägt die Naht der Welt, `side` ein Nebenweg,
 * `way` ein Nebenweg über die ganze Breite.
 */
export type MainButtonKind = 'main' | 'side' | 'way';

/** Großer Knopf mit Text, als Link, wenn er ein Ziel hat. */
@Component({
  selector: 'qst-main-button',
  imports: [Icon, NgTemplateOutlet, RouterLink],
  templateUrl: './main-button.html',
  styleUrl: './main-button.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.main-button-host--way]': "kind() === 'way'" },
})
export class MainButton {
  readonly text = input.required<string>();
  /** Optional fuller accessible name for deliberately compact visible actions. */
  readonly ariaLabel = input<string | null>(null);
  /** Kleine Zeile über dem Text, etwa der Name des nächsten Orts. */
  readonly detail = input<string | null>(null);
  readonly icon = input<IconName | null>(null);
  readonly kind = input<MainButtonKind>('main');
  readonly link = input<readonly string[] | null>(null);
  readonly queryParams = input<Params | null>(null);
  readonly disabled = input(false);

  readonly pressed = output<void>();
}
