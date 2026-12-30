import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core';

import { groupOf } from '../../../services/base-view.rules';
import {
  MENU_TABS,
  stateIcon,
  type MenuTab,
  type MenuTabView,
} from '../../../services/build-menu.rules';
import {
  cityId,
  DEFAULT_CATALOG_FILTERS,
  filterCatalog,
  housingChoices,
  type CatalogEntry,
  type CatalogFilters,
} from '../../../services/city-catalog.rules';
import type { RoadTool } from '../../../services/city-view.rules';
import { ContentService } from '../../../services/content.service';
import { Icon } from '../../../ui/icon/icon';
import type { IconName } from '../../../ui/icon/icon-paths';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { RoundButton } from '../../../ui/round-button/round-button';
import { Price } from '../price/price';

interface MenuCard {
  readonly option: CatalogEntry;
  readonly key: string;
  readonly name: string;
  readonly shared: boolean;
  readonly imageUrl: string | null;
  readonly state: IconName | null;
  /** Was statt der Kosten dasteht, wenn die keine Rolle spielen. */
  readonly note: string | null;
}

/** Das Baumenü: Reiter, Suche und Karten. Die Stadt daneben bleibt sichtbar und bedienbar. */
@Component({
  selector: 'qst-build-menu',
  imports: [Icon, ImageSlot, Price, RoundButton],
  templateUrl: './build-menu.html',
  styleUrl: './build-menu.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BuildMenu {
  private readonly content = inject(ContentService);

  readonly options = input.required<readonly CatalogEntry[]>();
  readonly unlockedAt = input.required<ReadonlyMap<string, number>>();
  readonly filters = model<CatalogFilters>(DEFAULT_CATALOG_FILTERS);
  readonly tab = model<MenuTab>('all');
  readonly isSearching = model(false);
  readonly hasRoads = input(false);
  readonly hasIdeas = input(false);

  readonly chosen = output<CatalogEntry>();
  readonly asked = output<CatalogEntry>();
  readonly roadChosen = output<RoadTool>();
  readonly ideasOpened = output<void>();
  readonly closed = output<void>();

  /** Nur Reiter, hinter denen etwas liegt. */
  protected readonly tabs = computed<readonly MenuTabView[]>(() => {
    const groups = new Set(this.options().map(({ category }) => groupOf(category)));

    return MENU_TABS.filter(
      ({ id }: MenuTabView) => id === 'all' || (id === 'road' ? this.hasRoads() : groups.has(id)),
    );
  });
  protected readonly showsRoads = computed<boolean>(
    () =>
      this.hasRoads() && (this.tab() === 'road' || (this.tab() === 'all' && !this.isSearching())),
  );
  protected readonly worlds = computed(() =>
    [...new Map(this.options().map(({ world }) => [world.world_id, world.title]))].sort(
      (one, other) => one[1].localeCompare(other[1], 'de'),
    ),
  );
  protected readonly styles = computed(() =>
    [
      ...new Set(
        this.options()
          .map(({ style }) => style)
          .filter(Boolean),
      ),
    ].sort((one, other) => one.localeCompare(other, 'de')),
  );
  protected readonly resources = computed(() =>
    [
      ...new Map(
        this.options().flatMap(({ costs, world }) =>
          costs.map(({ resourceId, name }): [string, string] => [
            cityId(world.world_id, resourceId),
            `${name} · ${world.title}`,
          ]),
        ),
      ),
    ].sort((one, other) => one[1].localeCompare(other[1], 'de')),
  );
  protected readonly cards = computed<readonly MenuCard[]>(() => {
    const tab = this.tab();
    const entries = this.options().filter(
      ({ category }) => tab === 'all' || groupOf(category) === tab,
    );
    const found = filterCatalog(entries, this.filters(), this.unlockedAt());

    return housingChoices(found).map(({ option, key, name, shared }): MenuCard => ({
      option,
      key,
      name,
      shared,
      imageUrl:
        option.image === undefined ? null : this.content.assetUrl(option.world, option.image),
      state: stateIcon(option),
      note: option.blocker?.label === 'Steht schon' ? 'Steht schon' : null,
    }));
  });

  protected update<K extends keyof CatalogFilters>(key: K, value: CatalogFilters[K]): void {
    this.filters.update((filters) => ({ ...filters, [key]: value }));
  }

  protected reset(): void {
    this.filters.set(DEFAULT_CATALOG_FILTERS);
    this.tab.set('all');
  }

  protected pick(option: CatalogEntry): void {
    if (option.blocker === null) this.chosen.emit(option);
    else this.asked.emit(option);
  }
}
