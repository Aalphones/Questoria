import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../icon/icon';
import { IconName } from '../icon/icon-paths';

/** Runder Knopf in einer Ecke des Bildschirms, als Link, wenn er ein Ziel hat. */
@Component({
  selector: 'qst-round-button',
  imports: [Icon, NgTemplateOutlet, RouterLink],
  templateUrl: './round-button.html',
  styleUrl: './round-button.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoundButton {
  readonly icon = input.required<IconName>();
  /** Zugänglicher Name, weil nur das Zeichen zu sehen ist. */
  readonly label = input.required<string>();
  readonly link = input<readonly string[] | null>(null);
  /** Der Knopf öffnet eine Überlagerung. */
  readonly opensDialog = input(false);
  readonly disabled = input(false);

  readonly pressed = output<void>();
}
