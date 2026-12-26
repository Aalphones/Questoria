import { ChangeDetectionStrategy, Component } from '@angular/core';

const CONFETTI_PIECES = 24;

/** Ein kurzer Konfettiregen über der ganzen Fläche. Läuft einmal durch und bleibt unsichtbar. */
@Component({
  selector: 'qst-confetti',
  templateUrl: './confetti.html',
  styleUrl: './confetti.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
})
export class Confetti {
  protected readonly pieces: readonly number[] = Array.from(
    { length: CONFETTI_PIECES },
    (_: unknown, index: number) => index,
  );
}
