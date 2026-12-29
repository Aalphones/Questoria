import type { WorldContext } from '../models/content.types';
import type { WorldRules } from '../models/world-actions.types';
import { BUILDING_GROUPS, buildOptions, groupOf, type BaseSnapshot, type BuildOption } from './base-view.rules';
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
  text: '', world: '', style: '', size: '', height: '',
  unlocked: false, buildable: false, affordable: false, built: false,
  order: 'name', resource: '',
};

const collator = new Intl.Collator('de', { sensitivity: 'base', numeric: true });

export function catalogEntries(world: WorldContext, rules: WorldRules, snapshot: BaseSnapshot): CatalogEntry[] {
  const standing = new Set(snapshot.world.base.buildings.map(({ buildingId }) => buildingId));
  return buildOptions(world, rules, snapshot).map((option) => {
    const { buildingId } = option;
    const rule = rules.buildings[buildingId];
    const requirement = rule.levels[0]?.requires;
    return {
      ...option,
      id: cityId(world.world_id, buildingId),
      world,
      description: world.economy?.building[buildingId]?.description ?? '',
      style: rule.style ?? '',
      tall: rule.tall === true,
      unlocked: missingPlan(snapshot.world, rule, 1) === undefined &&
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
  return value.toLocaleLowerCase('de').replaceAll('ß', 'ss').normalize('NFD').replace(/\p{M}/gu, '');
}

export function filterCatalog(
  entries: readonly CatalogEntry[],
  filters: CatalogFilters,
  unlockedAt: ReadonlyMap<string, number>,
): CatalogEntry[] {
  const words = searchText(filters.text.trim()).split(/\s+/).filter(Boolean);
  const amount = (entry: CatalogEntry): number => entry.costs.find(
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
    const search = searchText([
      entry.name, entry.description, kindOf(entry), entry.world.title, ...entry.costs.map(({ name }) => name),
    ].join(' '));
    return words.every((word) => search.includes(word));
  });

  return found.sort((one, other) => {
    let order = 0;
    switch (filters.order) {
      case 'size': order = one.width * one.height - other.width * other.height; break;
      case 'kind': order = collator.compare(kindOf(one), kindOf(other)); break;
      case 'price': order = amount(one) - amount(other); break;
      case 'unlocked': order = (unlockedAt.get(other.id) ?? 0) - (unlockedAt.get(one.id) ?? 0); break;
    }
    return order || collator.compare(one.name, other.name) || collator.compare(one.world.title, other.world.title);
  });
}
