import { ChangeDetectionStrategy, Component, model } from '@angular/core';

import {
  GALAXY_FILTERS,
  GALAXY_SEARCH_MAX_LENGTH,
  GalaxyFilterId,
  GalaxyFilterOption,
} from './galaxy-filter.types';

/**
 * Filterleiste und Titelsuche im Weltpanel der Planetenkarte. Sie blendet nur
 * aus — die Plätze der Welten bleiben, wo sie sind.
 */
@Component({
  selector: 'qst-galaxy-filter',
  templateUrl: './galaxy-filter.html',
  styleUrl: './galaxy-filter.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GalaxyFilter {
  readonly filter = model<GalaxyFilterId>('all');
  readonly search = model<string>('');

  protected readonly options: readonly GalaxyFilterOption[] = GALAXY_FILTERS;
  protected readonly searchMaxLength = GALAXY_SEARCH_MAX_LENGTH;

  protected choose(option: GalaxyFilterOption): void {
    this.filter.set(option.id);
  }

  protected updateSearch(value: string): void {
    this.search.set(value);
  }
}
