import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** Der gelbe Hauptknopf des Nachtrahmens: Streifen, Text links, rechts der schwarze Kreis mit Pfeil. */
@Component({
  selector: 'qst-night-button',
  templateUrl: './night-button.html',
  styleUrl: './night-button.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NightButton {
  readonly text = input.required<string>();
  /** Grau und ohne Wirkung, etwa an einem verschlossenen Level. */
  readonly isDisabled = input(false);

  readonly pressed = output<void>();
}
