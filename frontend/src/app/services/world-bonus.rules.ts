import type { BuildingRule, Material, WorldBonus } from '../models/economy.types';
import type { WorldRules } from '../models/world-actions.types';
import type { BuildingInstance, WorldProgress } from '../models/world-progress.types';

/**
 * Das legendäre Gebäude einer Welt und was seine gebaute Stufe ihr bringt. Nur Typen als Abhängigkeit,
 * damit Lager, Arbeitskräfte und Stadtregeln alle hier fragen können.
 */

export function legendaryId(rules: WorldRules): string | undefined {
  return Object.keys(rules.buildings).find((id: string) => rules.buildings[id].legendary === true);
}

/** Jeder Stand bekommt den Grundbau einmal ins Inventar, unter fester Kennung. */
export function grantLegendary(world: WorldProgress, rules: WorldRules, limit: number): WorldProgress {
  const buildingId = legendaryId(rules);
  if (buildingId === undefined) return world;
  const stored = world.stored ?? [];
  const isOwned = [...world.base.buildings, ...stored].some(
    (building: BuildingInstance) => building.buildingId === buildingId,
  );
  if (isOwned || stored.length >= limit) return world;
  const granted: BuildingInstance = { id: `legendary:${buildingId}`, buildingId, level: 1, x: 0, y: 0 };

  return { ...world, stored: [...stored, granted] };
}

/** Boni der stehenden legendären Stufe. `isStill` nennt Häuser, die gerade nicht wirken. */
export function worldBonus(
  rules: WorldRules,
  buildings: readonly BuildingInstance[],
  isStill: (id: string) => boolean = () => false,
): Required<WorldBonus> {
  const standing = buildings.find(
    ({ id, buildingId }: BuildingInstance) => rules.buildings[buildingId]?.legendary === true && !isStill(id),
  );
  const rule: BuildingRule | undefined = standing === undefined ? undefined : rules.buildings[standing.buildingId];
  const bonus = standing === undefined ? undefined : rule?.levels[standing.level - 1]?.world_bonus;

  return {
    production_percent: bonus?.production_percent ?? 0,
    storage_percent: bonus?.storage_percent ?? 0,
    mission_percent: bonus?.mission_percent ?? 0,
  };
}

/**
 * Größe des Zentrallagers je Rohstoff mit diesen Gebäuden auf der Karte. Der Lagerbonus des legendären
 * Gebäudes gilt auch ohne Weg, sonst läge nach einer entfernten Straße mehr im Lager, als hineinpasst.
 */
export function storageCapacity(
  rules: WorldRules,
  buildings: readonly BuildingInstance[],
): ReadonlyMap<string, number> {
  const capacity = new Map<string, number>(Object.entries(rules.base?.capacity ?? {}));
  for (const { buildingId, level } of buildings) {
    const storage: readonly Material[] = rules.buildings[buildingId]?.levels[level - 1]?.effects.storage ?? [];
    for (const { resource_id, amount } of storage) {
      capacity.set(resource_id, (capacity.get(resource_id) ?? 0) + amount);
    }
  }
  const percent = worldBonus(rules, buildings).storage_percent;
  for (const [id, amount] of capacity) capacity.set(id, Math.floor((amount * (100 + percent)) / 100));

  return capacity;
}
