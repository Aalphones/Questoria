import type { BaseCommand, BuildingRule, ItemPower, Material } from '../models/economy.types';
import type { WorldSave } from '../models/savegame.types';
import type {
  Reduction,
  Rejection,
  RejectReason,
  WorldEffect,
  WorldRules,
} from '../models/world-actions.types';
import type { BuildingInstance, WorldProgress } from '../models/world-progress.types';
import { canPlace, finishedLandmarks, landmarkOf, staffReason } from './city.rules';
import { aggregate, natural } from './material.rules';
import { changeRecipes, settle, type Settlement } from './production.rules';
import { meets, ownsItem } from './requirement.rules';

/** Kräfte der geflickten Dinge, jede einmal und in fester Reihenfolge. */
export function ownedPowers(world: WorldProgress, rules: WorldRules): readonly ItemPower[] {
  const powers = Object.entries(rules.items ?? {}).flatMap(([id, { power }]) =>
    power !== undefined && ownsItem(world, id) ? [power] : [],
  );
  return [...new Set(powers)].sort();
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

/** Nur eine leere Basis erhält das kostenlose Startgebäude. Fertige Wahrzeichen kommen mit ihrem Viertel dazu. */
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
  let next: WorldProgress =
    buildings === world.base.buildings
      ? world
      : {
          ...world,
          base: { buildings },
          resources: { ...rules.base.startingResources, ...world.resources },
          blueprints: [...new Set([...world.blueprints, ...(rules.base.startingBlueprints ?? [])])],
        };
  for (const landmark of finishedLandmarks(next, rules)) {
    const joined = [...next.base.buildings, landmark];
    // Steht der Spieler auf dem Platz, wartet das Wahrzeichen, bis das Feld frei ist.
    if (layout(joined, rules) === null) next = { ...next, base: { buildings: joined } };
  }
  return previous ? changeRecipes(previous, next, rules, nowMs) : settle(next, rules, nowMs);
}

export function success(
  save: WorldSave,
  worldProgress: WorldProgress,
  ...effects: readonly WorldEffect[]
): Reduction {
  return { state: { ...save, state: { ...save.state, worldProgress } }, effects };
}

/** Der Plan der ersten Stufe gilt für jeden Ausbau mit, jeder weitere nur für seine Stufe. */
export function missingPlan(
  world: WorldProgress,
  { plans }: BuildingRule,
  level: number,
): string | undefined {
  return [plans?.[1], plans?.[level]].find(
    (id) => id !== undefined && !world.blueprints.includes(id),
  );
}

/** Räumt Produktion und fertigen Auftrag ab. Was nicht ins Lager passt, wartet im Auftrag weiter. */
function collect(
  save: WorldSave,
  instanceId: string,
  nowMs: number,
  rules: WorldRules,
  { world, free, recipes }: Settlement,
): Reduction {
  const building = world.base.buildings.find((b) => b.id === instanceId);
  const level = building && rules.buildings[building.buildingId]?.levels[building.level - 1];
  const recipe = recipes.get(instanceId);
  const order = Object.hasOwn(world.orders, instanceId) ? world.orders[instanceId] : undefined;
  if (!recipe && !order && !level?.recipes?.length) {
    return { error: 'unknown', path: 'base.buildings.' + instanceId };
  }
  const resources = { ...world.resources };
  const effects: WorldEffect[] = [];
  const store = (resourceId: string, amount: number): void => {
    resources[resourceId] = (resources[resourceId] ?? 0) + amount;
    effects.push({ type: 'collected', instanceId, resourceId, amount });
  };

  let { production, orders } = world;
  const source = recipe ? production[instanceId] : undefined;
  if (recipe && source?.ready) {
    // Bereits reserviert, verschiebt nur die Zuordnung im selben Lager.
    store(recipe.resource_id, source.ready);
    production = { ...production, [instanceId]: { ...source, ready: 0 } };
  }
  if (order && order.readyAtMs <= nowMs) {
    const amount = Math.min(order.units, free.get(order.resourceId) ?? 0);
    if (amount > 0) store(order.resourceId, amount);
    else if (effects.length === 0) return { error: 'storage_full', path: 'orders.' + instanceId };
    const rest = { ...world.orders };
    if (amount === order.units) delete rest[instanceId];
    else rest[instanceId] = { ...order, units: order.units - amount };
    orders = rest;
  }
  return effects.length === 0
    ? { state: save, effects }
    : success(save, { ...world, resources, production, orders }, ...effects);
}

/** Zieht Kosten ab. `lack` ist die Ablehnung, wenn das Lager nicht reicht. */
export function pay(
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
  const { world } = settled;
  const { buildings } = world.base;
  const instanceId = input.type === 'build' ? actionId : input.id;
  const old = buildings.find((b) => b.id === instanceId);
  const path = 'base.buildings.' + instanceId;
  if (input.type !== 'build' && !old) return { error: 'unknown', path };
  if (input.type === 'collect') return collect(save, input.id, nowMs, rules, settled);
  if (input.type === 'move_building') {
    const moved = buildings.map((b) => (b.id === input.id ? { ...b, x: input.x, y: input.y } : b));
    const target = moved.find((b) => b.id === input.id);
    return (
      (target ? canPlace(world, rules, target) : null) ??
      layout(moved, rules) ??
      success(
        save,
        { ...world, base: { buildings: moved } },
        { type: 'building_moved', instanceId },
      )
    );
  }

  // Eine Basis ohne Stadt behält ihre bisherigen Gründe.
  const hasCity = rules.base?.city !== undefined;
  const locked: RejectReason = hasCity ? 'not_unlocked' : 'requirement';
  let target: BuildingInstance;
  if (input.type === 'build') {
    if (old || input.buildingId === rules.base?.hq.building_id) return { error: 'limit', path };
    if (landmarkOf(rules, input.buildingId)) return { error: locked, path };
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
    missingPlan(world, rule, target.level) !== undefined ||
    (level.requires && !meets(world, rules, level.requires))
  )
    return { error: locked, path };

  const updated = old ? buildings.map((b) => (b === old ? target : b)) : [...buildings, target];
  // Ausgebaut wird auch, wo ein neues Release heute keinen Neubau mehr erlauben würde.
  const error =
    (old ? null : canPlace(world, rules, target)) ??
    layout(updated, rules) ??
    staffReason(world, rules, old ? rule.levels[old.level - 1] : undefined, level, path);
  if (error) return error;
  const paid = pay(settled, level.costs, hasCity ? 'not_enough' : 'funds', path);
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
