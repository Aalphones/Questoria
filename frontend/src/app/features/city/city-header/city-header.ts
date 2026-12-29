import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { PeopleView } from '../../../services/city-view.rules';
import { Icon } from '../../../ui/icon/icon';
import { StockBar, type StockItem } from '../../../ui/stock-bar/stock-bar';

/** Kopfleiste: zurück zur Galaxie, freie Bewohner mit Stimmung und der Vorrat. */
@Component({
  selector: 'qst-city-header',
  imports: [Icon, RouterLink, StockBar],
  templateUrl: './city-header.html',
  styleUrl: './city-header.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CityHeader {
  readonly people = input<PeopleView | null>(null);
  readonly stock = input.required<readonly StockItem[]>();

  readonly storeOpened = output<void>();
}
