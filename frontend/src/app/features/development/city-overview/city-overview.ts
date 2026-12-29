import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import type { InstalledTheme, WorldContext } from '../../../models/content.types';
import type { WorldRules } from '../../../models/world-actions.types';
import { apiError } from '../../../services/api-error';
import { ContentService } from '../../../services/content.service';
import { legendaryId } from '../../../services/world-bonus.rules';

const LOAD_BATCH_SIZE = 8;

interface Row {
  readonly id: string;
  readonly title: string;
  readonly groups: readonly { readonly label: string; readonly names: string }[];
}

function toGroup(label: string, names: readonly string[]): Row['groups'][number] {
  return { label, names: names.length === 0 ? '–' : names.join(', ') };
}

function toRow(theme: InstalledTheme, world?: WorldContext, rules?: WorldRules): Row {
  const city = world?.base_id === undefined ? undefined : world.economy?.base[world.base_id]?.city;
  const buildings = rules?.labels?.['buildings'] ?? {};
  const legendary = rules === undefined ? undefined : legendaryId(rules);
  const legendaryName = rules === undefined || legendary === undefined ? [] : [
    `${buildings[legendary]?.name ?? legendary} (Stufen: ${rules.buildings[legendary].levels.length})`,
  ];

  return {
    id: theme.world_id,
    title: theme.title,
    groups: [
      toGroup('Legendär', legendaryName),
      toGroup('Viertel', city?.districts.map((district) => district.name) ?? []),
      toGroup('Rohstoffe', Object.values(rules?.labels?.['resources'] ?? {}).map(({ name }) => name)),
      toGroup('Gebäude', Object.values(buildings).map(({ name }) => name)),
    ],
  };
}

/** Was jede zugängliche Welt zur gemeinsamen Stadt beiträgt, aus den Daten, die auch die Stadt lädt. */
@Component({
  selector: 'qst-city-overview',
  templateUrl: './city-overview.html',
  styleUrl: './city-overview.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CityOverview implements OnInit {
  private readonly content = inject(ContentService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly rows = signal<readonly Row[]>([]);
  protected readonly missing = signal<readonly string[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.error.set('');
    this.loading.set(true);
    try {
      const { installed_themes } = await firstValueFrom(this.content.getCityThemes());
      const rows: Row[] = [];
      const missing: string[] = [];
      for (let index = 0; index < installed_themes.length && !this.destroyRef.destroyed; index += LOAD_BATCH_SIZE) {
        await Promise.all(installed_themes.slice(index, index + LOAD_BATCH_SIZE).map(async (theme: InstalledTheme) => {
          if (theme.has_base === false) {
            rows.push(toRow(theme));
            return;
          }
          try {
            const world = await firstValueFrom(this.content.cityWorld(theme));
            rows.push(toRow(theme, world, this.content.rulesFor(world.world_id, world.release_id)));
          } catch {
            missing.push(theme.title);
          }
        }));
      }
      this.rows.set(rows.sort((one: Row, other: Row) => one.title.localeCompare(other.title, 'de')));
      this.missing.set(missing);
    } catch (error) {
      this.error.set(apiError(error, 'Die Welten konnten nicht geladen werden. Versuche es noch einmal.'));
    } finally {
      this.loading.set(false);
    }
  }
}
