import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { StockItem } from '../stock-bar/stock-bar';

/**
 * Kopfleiste der drei Ebenen: Zurück (oder Menü), Titelbalken, Vorräte, Stadt, Menü und Heimat.
 * Das Menü selbst gehört dem Bildschirm, die Leiste meldet nur den Druck.
 */
@Component({
  selector: 'qst-night-bar',
  imports: [RouterLink],
  templateUrl: './night-bar.html',
  styleUrl: './night-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NightBar {
  readonly title = input.required<string>();
  /** Ohne Ziel steht links das Menü statt Zurück. */
  readonly backLink = input<readonly string[] | null>(null);
  readonly backLabel = input('Zurück');
  readonly stock = input<readonly StockItem[]>([]);
  readonly cityLink = input<readonly string[] | null>(null);
  readonly cityLabel = input('Stadt');
  readonly cityParams = input<Readonly<Record<string, string>> | null>(null);
  /** Optional collection navigation, in the same stripe as the city. */
  readonly collectionLink = input<readonly string[] | null>(null);
  readonly collectionLabel = input('Trophäenzimmer');
  /** Ohne Ziel meldet der Heimat-Knopf den Druck. */
  readonly homeLink = input<readonly string[] | null>(null);
  readonly homeLabel = input('Zur Galaxie');

  readonly menuPressed = output<void>();
  readonly homePressed = output<void>();
}
