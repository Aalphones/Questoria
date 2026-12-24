import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { ICON_PATHS, IconName } from './icon-paths';

/** Zeichen des Rahmens. Trägt nie allein die Bedeutung, den Namen liefert der Knopf drumherum. */
@Component({
  selector: 'qst-icon',
  templateUrl: './icon.html',
  styleUrl: './icon.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Icon {
  readonly name = input.required<IconName>();

  protected readonly path = computed<string>(() => ICON_PATHS[this.name()]);
}
