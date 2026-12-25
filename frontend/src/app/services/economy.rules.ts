import type { BaseCommand, ItemPower, Material, Requirement } from '../models/economy.types';
import type { WorldSave } from '../models/savegame.types';
import type {
  Reduction,
  Rejection,
  RejectReason,
  WorldEffect,
  WorldRules,
} from '../models/world-actions.types';
import type { BuildingInstance, WorldProgress } from '../models/world-progress.types';
import { aggregate, changeRecipes, natural, settle, type Settlement } from './production.rules';

export function baseLevel(world: WorldProgress, rules: WorldRules): number {
  return world.base.buildings.find((b) => b.buildingId === rules.base?.hq.building_id)?.level ?? 0;
}

export function ownsItem(world: WorldProgress, itemId: string): boolean {
  return Object.hasOwn(world.items, itemId) && world.items[itemId] > 0;
}

/** Kräfte der geflickten Dinge, jede einmal und in fester Reihenfolge. */
export function ownedPowers(world: WorldProgress, rules: WorldRules): readonly ItemPower[] {
  const powers = Object.entries(rules.items ?? {}).flatMap(([id, { power }]) =>
    power !== undefined && ownsItem(world, id) ? [power] : [],
  );
  return [...new Set(powers)].sort();
}

export function meets(world: WorldProgress, rules: WorldRules, condition: Requirement): boolean {
  switch (condition.type) {
    case 'all':
      return condition.conditions.every((child) => meets(world, rules, child));
    case 'any':
      return condition.conditions.some((child) => meets(world, rules, child));
    case 'blueprint_owned':
      return world.blueprints.includes(condition.blueprint_id);
    case 'item_owned':
      return ownsItem(world, condition.item_id);
    case 'mission_completed':
      return world.completedMissions.includes(condition.episode_id);
    case 'base_level_at_least':
      return natural(condition.level) && baseLevel(world, rules) >= condition.level;
    case 'building_level_at_least':
      return (
        natural(condition.level) &&
        world.base.buildings.some(
          (b) => b.buildingId === condition.building_id && b.level >= condition.level,
        )
      );
    default:
      return false;
  }
}

/**
 * Prüft das fertige Raster. Beim Verschieben ist das alte Rechteck bereits ersetzt. Auch die
 * Vorschau der Basisansicht fragt hier, damit sie genau so ablehnt wie der Zug.
 */
export function layout(buildings: readonly BuildingInstance[], rules: WorldRules): Rejection | null {
  const base = rules.base;
  if (!base || !natural(base.width) || !natural(base.height))
    return { error: 'invalid', path: 'base' };
  const counts = new Map<string, number>();
  const placed = new Map<string, { x: number; y: number; right: number; bottom: number }>();
  for (const { id, buildingId, x, y } of buildings) {
    const rule = rules.buildings[buildingId];
    const path = 'base.buildings.' + id;
    if (!id || placed.has(id) || !rule) return { error: 'invalid', path };
    const count = (counts.get(buildingId) ?? 0) + 1;
    if (!natural(rule.max_count) || count > rule.max_count) return { error: 'limit', path };
    counts.set(buildingId, count);
    const { width, height } = rule;
    if (
      !natural(x) ||
      !natural(y) ||
      !natural(width) ||
      !width ||
      !natural(height) ||
      !height ||
      x > base.width - width ||
      y > base.height - height
    )
      return { error: 'bounds', path };
    const right = x + width;
    const bottom = y + height;
    for (const other of placed.values()) {
      if (x < other.right && other.x < right && y < other.bottom && other.y < bottom) {
        return { error: 'occupied', path };
      }
    }
    placed.set(id, { x, y, right, bottom });
  }
  return counts.get(base.hq.building_id) === 1 ? null : { error: 'invalid', path: 'base.hq' };
}

/** Nur eine leere Basis erhält das kostenlose Startgebäude. */
export function openBase(
  world: WorldProgress,
  rules: WorldRules,
  nowMs: number,
  previous?: Settlement,
): Settlement | Rejection {
  if (!rules.base) return { error: 'unknown', path: 'base' };
  const { building_id, x, y } = rules.base.hq;
  const buildings = world.base.buildings.length
    ? world.base.buildings
    : [{ id: 'hq', buildingId: building_id, x, y, level: 1 }];
  const error = layout(buildings, rules);
  if (error) return error;
  const next =
    buildings === world.base.buildings
      ? world
      : {
          ...world,
          base: { buildings },
          resources: { ...rules.base.startingResources, ...world.resources },
          blueprints: [...new Set([...world.blueprints, ...(rules.base.startingBlueprints ?? [])])],
        };
  return previous ? changeRecipes(previous, next, rules, nowMs) : settle(next, rules, nowMs);
}

function success(save: WorldSave, worldProgress: WorldProgress, effect: WorldEffect): Reduction {
  return { state: { ...save, state: { ...save.state, worldProgress } }, effects: [effect] };
}

/** Zieht Kosten ab. `lack` ist die Ablehnung, wenn das Lager nicht reicht. */
function pay(
  { world, free }: Settlement,
  rows: readonly Material[],
  lack: RejectReason,
  path: string,
): { readonly resources: WorldProgress['resources'] } | Rejection {
  const costs = aggregate(rows);
  if (!costs) return { error: 'invalid', path: path + '.costs' };
  const resources = { ...world.resources };
  for (const [id, amount] of costs) {
    if (!free.has(id)) return { error: 'unknown', path: 'resources.' + id };
    const have = resources[id] ?? 0;
    if (have < amount) return { error: lack, path: 'resources.' + id };
    resources[id] = have - amount;
  }
  return { resources };
}

export function applyBaseCommand(
  save: WorldSave,
  input: BaseCommand,
  actionId: string,
  nowMs: number,
  rules: WorldRules,
  settled: Settlement,
): Reduction {
  const { world, recipes } = settled;
  const { buildings } = world.base;
  const instanceId = input.type === 'build' ? actionId : input.id;
  const old = buildings.find((b) => b.id === instanceId);
  const path = 'base.buildings.' + instanceId;
  if (input.type !== 'build' && !old) return { error: 'unknown', path };
  if (input.type === 'collect') {
    const recipe = recipes.get(instanceId);
    if (!recipe) return { error: 'unknown', path };
    const source = world.production[instanceId];
    if (!source.ready) return { state: save, effects: [] };
    const resourceId = recipe.resource_id;
    const amount = source.ready;
    // Bereits reserviert, verschiebt nur die Zuordnung im selben Lager.
    const resources = {
      ...world.resources,
      [resourceId]: (world.resources[resourceId] ?? 0) + amount,
    };
    const production = { ...world.production, [instanceId]: { ...source, ready: 0 } };
    return success(
      save,
      { ...world, resources, production },
      { type: 'collected', instanceId, resourceId, amount },
    );
  }
  if (input.type === 'move_building') {
    const moved = buildings.map((b) => (b.id === input.id ? { ...b, x: input.x, y: input.y } : b));
    return (
      layout(moved, rules) ??
      success(
        save,
        { ...world, base: { buildings: moved } },
        { type: 'building_moved', instanceId },
      )
    );
  }

  let target: BuildingInstance;
  if (input.type === 'build') {
    if (old || input.buildingId === rules.base?.hq.building_id) return { error: 'limit', path };
    target = { id: instanceId, buildingId: input.buildingId, x: input.x, y: input.y, level: 1 };
  } else {
    if (!old || !natural(old.level + 1)) return { error: 'invalid', path };
    target = { ...old, level: old.level + 1 };
  }
  const rule = rules.buildings[target.buildingId];
  if (!rule?.levels) return { error: 'unknown', path };
  const level = rule.levels[target.level - 1];
  if (!level) return { error: 'limit', path };
  if (
    (rule.blueprint_id && !world.blueprints.includes(rule.blueprint_id)) ||
    (level.requires && !meets(world, rules, level.requires))
  )
    return { error: 'requirement', path };

  const updated = old ? buildings.map((b) => (b === old ? target : b)) : [...buildings, target];
  const error = layout(updated, rules);
  if (error) return error;
  const paid = pay(settled, level.costs, 'funds', path);
  if ('error' in paid) return paid;
  const next = changeRecipes(
    settled,
    { ...world, resources: paid.resources, base: { buildings: updated } },
    rules,
    nowMs,
  );
  if ('error' in next) return next;
  return success(save, next.world, {
    type: old ? 'building_upgraded' : 'building_constructed',
    instanceId,
  });
}

/** Ein geflicktes Ding gibt es einmal. Ein zweiter Zug, etwa aus einem anderen Tab, kostet nichts. */
export function repairItem(
  save: WorldSave,
  itemId: string,
  nowMs: number,
  rules: WorldRules,
  settled: Settlement,
): Reduction {
  const { world } = settled;
  const path = 'items.' + itemId;
  const rule = rules.items && Object.hasOwn(rules.items, itemId) ? rules.items[itemId] : undefined;
  if (!rule) return { error: 'unknown', path };
  if (ownsItem(world, itemId)) return { error: 'already_owned', path };
  const paid = pay(settled, rule.costs, 'not_enough', path);
  if ('error' in paid) return paid;
  const items = { ...world.items, [itemId]: 1 };
  const next = changeRecipes(
    settled,
    { ...world, resources: paid.resources, items },
    rules,
    nowMs,
  );
  if ('error' in next) return next;
  return success(save, next.world, { type: 'item_repaired', itemId });
}
