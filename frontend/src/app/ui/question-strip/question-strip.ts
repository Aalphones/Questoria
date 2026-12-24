import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { ReadAloudButton } from '../read-aloud-button/read-aloud-button';

/** Die Frage auf Papier mit Rückmeldung und Vorlese-Knopf, in jeder Aufgabe gleich. */
@Component({
  selector: 'qst-question-strip',
  imports: [ReadAloudButton],
  templateUrl: './question-strip.html',
  styleUrl: './question-strip.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuestionStrip {
  /** Bereits in der Fassung, die zum Vorlesemodus passt. */
  readonly question = input.required<string>();
  readonly audioUrl = input<string>();
  /** Rückmeldung zur letzten Antwort. */
  readonly notice = input<string | null>(null);
}
