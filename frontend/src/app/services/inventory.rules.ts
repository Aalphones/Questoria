import type { WorldConfig } from '../models/content.types';
import type { WorldProgress } from '../models/world-progress.types';
import { buildingImage, buildingName, entryOf, groupOf, type BuildingGroup } from './base-view.rules';

/** Gleiche Gebäude derselben Stufe liegen auf einer Karte. */
export interface InventoryEntry {
  readonly key: string;
  readonly instanceIds: readonly string[];
  readonly name: string;
  readonly level: number;
  readonly image: string | undefined;
  readonly text: string | undefined;
  readonly group: BuildingGroup;
}

export function inventoryEntries(config: WorldConfig, world: WorldProgress): InventoryEntry[] {
  const entries = new Map<string, InventoryEntry>();
  for (const { id, buildingId, level } of world.stored ?? []) {
    const key = `${buildingId}:${level}`;
    const known = entries.get(key);
    const building = entryOf(config.economy?.building, buildingId);
    entries.set(key, {
      key,
      instanceIds: [...(known?.instanceIds ?? []), id],
      name: buildingName(config, buildingId),
      level,
      image: buildingImage(config, buildingId, level),
      text: building?.description,
      group: groupOf(building?.category ?? null),
    });
  }

  return [...entries.values()].sort((one, other) => one.name.localeCompare(other.name, 'de') || one.level - other.level);
}
