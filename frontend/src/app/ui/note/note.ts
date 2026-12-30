import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { ReadAloudButton } from '../read-aloud-button/read-aloud-button';

/**
 * Zettel auf der Papierfläche der Welt: Titel, ein Satz zum Anhören und darunter, was der
 * Bildschirm einsetzt, etwa ein Nebenweg. Was `noteAside` trägt, steht am Ende der Zeile.
 * Den Platz bestimmt der Bildschirm.
 */
@Component({
  selector: 'qst-note',
  imports: [ReadAloudButton],
  templateUrl: './note.html',
  styleUrl: './note.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Note {
  readonly heading = input.required<string>();
  readonly text = input.required<string>();
  readonly audioUrl = input<string>();
  /** Hochkant rücken Vorlesen und Beiwerk unter den Text. */
  readonly wraps = input(false);
  readonly compact = input(false);
}
