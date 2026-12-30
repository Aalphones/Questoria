import { housingArchetypeKey } from './strategy-core/housing';
import type { WorldContext } from '../models/content.types';
import type { WorldRules } from '../models/world-actions.types';
import {
  BUILDING_GROUPS,
  buildOptions,
  groupOf,
  type BaseSnapshot,
  type BuildOption,
} from './base-view.rules';
import { missingPlan } from './economy.rules';
import { meets } from './requirement.rules';

export function cityId(worldId: string, id: string): string {
  return `${worldId}/${id}`;
}

export function cityOwner(id: string): string {
  return id.slice(0, id.indexOf('/'));
}

export function localCityId(id: string): string {
  return id.slice(id.indexOf('/') + 1);
}

export interface CatalogEntry extends BuildOption {
  readonly id: string;
  readonly world: WorldContext;
  readonly description: string;
  readonly style: string;
  readonly tall: boolean;
  readonly unlocked: boolean;
  readonly built: boolean;
  readonly housingKey?: string;
  readonly housingTiers?: readonly number[];
}

export interface CatalogFilters {
  readonly text: string;
  readonly world: string;
  readonly style: string;
  readonly size: string;
  readonly height: string;
  readonly unlocked: boolean;
  readonly buildable: boolean;
  readonly affordable: boolean;
  readonly built: boolean;
  readonly order: string;
  readonly resource: string;
}

export const DEFAULT_CATALOG_FILTERS: CatalogFilters = {
  text: '',
  world: '',
  style: '',
  size: '',
  height: '',
  unlocked: false,
  buildable: false,
  affordable: false,
  built: false,
  order: 'name',
  resource: '',
};

const collator = new Intl.Collator('de', { sensitivity: 'base', numeric: true });

export function catalogEntries(
  world: WorldContext,
  rules: WorldRules,
  snapshot: BaseSnapshot,
): CatalogEntry[] {
  const standing = new Set(snapshot.world.base.buildings.map(({ buildingId }) => buildingId));
  return buildOptions(world, rules, snapshot).map((option) => {
    const { buildingId } = option;
    const rule = rules.buildings[buildingId];
    const requirement = rule.levels[0]?.requires;
    const pureHome =
      (option.category === null || option.category === 'home') &&
      !rule.legendary &&
      rule.levels.some((l) => (l.residents ?? 0) > 0) &&
      rule.levels.every(
        (l) =>
          !l.effects.production &&
          !l.effects.storage?.length &&
          !l.recipes?.length &&
          !l.perks?.length &&
          !l.area &&
          !l.world_bonus &&
          !(l.workers ?? 0),
      );
    const tiers = rule.levels.map((l) => ({
      residents: l.residents ?? 0,
      workers: l.workers ?? 0,
      joy: l.joy ?? 0,
    }));
    return {
      ...option,
      ...(pureHome
        ? {
            category: 'home' as const,
            housingTiers: tiers.map((t) => t.residents),
            housingKey: housingArchetypeKey({
              width: rule.width,
              height: rule.height,
              road: !!rule.needs_road,
              water: !!rule.needs_water,
              tiers,
            }),
          }
        : {}),
      id: cityId(world.world_id, buildingId),
      world,
      description: world.economy?.building[buildingId]?.description ?? '',
      style: rule.style ?? '',
      tall: rule.tall === true,
      unlocked:
        missingPlan(snapshot.world, rule, 1) === undefined &&
        (requirement === undefined || meets(snapshot.world, rules, requirement)),
      built: standing.has(buildingId),
    };
  });
}

function kindOf(entry: CatalogEntry): string {
  return BUILDING_GROUPS.find(({ id }) => id === groupOf(entry.category))?.label ?? '';
}

function sizeOf({ width, height }: CatalogEntry): string {
  if (width === 1 && height === 1) return '1';
  return width <= 2 && height <= 2 ? '2' : 'large';
}

function searchText(value: string): string {
  return value
    .toLocaleLowerCase('de')
    .replaceAll('ß', 'ss')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

export function filterCatalog(
  entries: readonly CatalogEntry[],
  filters: CatalogFilters,
  unlockedAt: ReadonlyMap<string, number>,
): CatalogEntry[] {
  const words = searchText(filters.text.trim()).split(/\s+/).filter(Boolean);
  const amount = (entry: CatalogEntry): number =>
    entry.costs.find(
      ({ resourceId }) => cityId(entry.world.world_id, resourceId) === filters.resource,
    )?.amount ?? 0;
  const found = entries.filter((entry) => {
    if (filters.world && entry.world.world_id !== filters.world) return false;
    if (filters.style && entry.style !== filters.style) return false;
    if (filters.size && sizeOf(entry) !== filters.size) return false;
    if (filters.height && entry.tall !== (filters.height === 'tall')) return false;
    if (filters.unlocked && !entry.unlocked) return false;
    if (filters.buildable && entry.blocker !== null) return false;
    if (filters.affordable && entry.costs.some(({ have, amount }) => have < amount)) return false;
    if (filters.built && !entry.built) return false;
    const search = searchText(
      [
        entry.name,
        entry.description,
        kindOf(entry),
        entry.world.title,
        entry.housingKey ? 'Wohnhaus Wohnhäuser Einwohner Wohnen gemeinsame Stadt' : '',
        ...entry.costs.map(({ name }) => name),
      ].join(' '),
    );
    return words.every((word) => search.includes(word));
  });

  return found.sort((one, other) => {
    let order = 0;
    switch (filters.order) {
      case 'size':
        order = one.width * one.height - other.width * other.height;
        break;
      case 'kind':
        order = collator.compare(kindOf(one), kindOf(other));
        break;
      case 'price':
        order = amount(one) - amount(other);
        break;
      case 'unlocked':
        order = (unlockedAt.get(other.id) ?? 0) - (unlockedAt.get(one.id) ?? 0);
        break;
    }
    return (
      order ||
      collator.compare(one.name, other.name) ||
      collator.compare(one.world.title, other.world.title)
    );
  });
}

/** One shared catalogue choice per compatible home tier. Keep concrete world option
 * for cost, plan, limits and asset; never rewrite live building identities. */
export function housingChoices(entries: readonly CatalogEntry[]) {
  const groups = new Map<string, CatalogEntry[]>();
  for (const entry of entries) {
    const key = entry.housingKey ? 'home:' + entry.housingKey : entry.id;
    const group = groups.get(key) ?? [];
    group.push(entry);
    groups.set(key, group);
  }
  return [...groups].map(([key, alternatives]) => {
    const rank = (entry: CatalogEntry) => (entry.blocker === null ? 0 : entry.unlocked ? 1 : 2);
    const option = [...alternatives].sort(
      (a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id),
    )[0];
    const initial = option.housingTiers?.[0] ?? 0;
    const shared = !!option.housingKey;
    return {
      key,
      option,
      shared,
      alternatives,
      name: shared
        ? `${option.width * option.height > 1 ? 'Wohngebäude' : 'Wohnhaus'} · ${initial} Einwohner`
        : option.name,
    };
  });
}
