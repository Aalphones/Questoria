import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';

import type { WorldRelease } from '../../../models/content.types';
import { groupOf, type BuildOption } from '../../../services/base-view.rules';
import { MENU_TABS, menuOptions, stateIcon, type MenuTab, type MenuTabView } from '../../../services/build-menu.rules';
import type { RoadTool } from '../../../services/city-view.rules';
import { ContentService } from '../../../services/content.service';
import { Icon } from '../../../ui/icon/icon';
import type { IconName } from '../../../ui/icon/icon-paths';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { RoundButton } from '../../../ui/round-button/round-button';
import { Price } from '../../base/price/price';

interface MenuCard {
  readonly option: BuildOption;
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

  readonly release = input.required<WorldRelease>();
  readonly worldName = input.required<string>();
  readonly options = input.required<readonly BuildOption[]>();
  readonly hasRoads = input(false);
  readonly hasIdeas = input(false);

  readonly chosen = output<BuildOption>();
  readonly asked = output<BuildOption>();
  readonly roadChosen = output<RoadTool>();
  readonly ideasOpened = output<void>();
  readonly closed = output<void>();

  protected readonly tab = signal<MenuTab>('all');
  protected readonly isSearching = signal(false);
  protected readonly query = signal('');
  protected readonly isOnlyBuildable = signal(false);

  /** Nur Reiter, hinter denen etwas liegt. */
  protected readonly tabs = computed<readonly MenuTabView[]>(() => {
    const groups = new Set(this.options().map(({ category }: BuildOption) => groupOf(category)));

    return MENU_TABS.filter(
      ({ id }: MenuTabView) => id === 'all' || (id === 'road' ? this.hasRoads() : groups.has(id)),
    );
  });
  protected readonly showsRoads = computed<boolean>(
    () => this.hasRoads() && (this.tab() === 'road' || (this.tab() === 'all' && this.query() === '')),
  );
  protected readonly cards = computed<readonly MenuCard[]>(() => {
    const found = menuOptions(this.options(), this.tab(), this.query(), this.isOnlyBuildable(), this.worldName());

    return [...found]
      .sort((one: BuildOption, other: BuildOption) => Number(one.blocker !== null) - Number(other.blocker !== null))
      .map((option: BuildOption): MenuCard => ({
        option,
        imageUrl: option.image === undefined ? null : this.content.assetUrl(this.release(), option.image),
        state: stateIcon(option),
        note: option.blocker?.label === 'Steht schon' ? 'Steht schon' : null,
      }));
  });

  protected toggleSearch(): void {
    this.isSearching.update((isSearching: boolean) => !isSearching);
    this.query.set('');
    this.isOnlyBuildable.set(false);
  }

  protected type(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected toggleBuildable(): void {
    this.isOnlyBuildable.update((isOnly: boolean) => !isOnly);
  }

  protected pick(option: BuildOption): void {
    if (option.blocker === null) this.chosen.emit(option);
    else this.asked.emit(option);
  }
}
