import type { CityCommand } from '../models/economy.types';
import type { WorldSave } from '../models/savegame.types';
import type { Reduction, WorldRules } from '../models/world-actions.types';
import {
  MAX_CELLS_PER_MOVE,
  MAX_ORDERS,
  MAX_ROADS,
  canLayRoad,
  canRemove,
  canRemoveRoad,
  canRestore,
  cityLayout,
  cutOffBuildings,
  landmarkInstance,
  landmarkOf,
  orderUnits,
  parseCell,
  refundOf,
  type Cell,
} from './city.rules';
import { layout, pay, success } from './economy.rules';
import { aggregate, natural } from './material.rules';
import { changeRecipes, settle, type Settlement } from './production.rules';
import { meets } from './requirement.rules';

/**
 * Züge der Stadt (ADR-052). Ein zweiter gleicher Zug, etwa aus einem anderen Tab, ändert nichts:
 * Er findet das Ergebnis vor und wird abgewiesen oder bleibt ohne Wirkung.
 */
export function applyCityCommand(
  save: WorldSave,
  input: CityCommand,
  nowMs: number,
  rules: WorldRules,
  settled: Settlement,
): Reduction {
  switch (input.type) {
    case 'lay_roads':
    case 'remove_roads':
      return changeRoads(save, input.type, input.cells, nowMs, rules, settled);
    case 'remove_building':
      return removeBuilding(save, input.id, nowMs, rules, settled);
    case 'restore_landmark':
      return restoreLandmark(save, input.buildingId, nowMs, rules, settled);
    case 'start_order':
      return startOrder(save, input.id, input.recipeId, nowMs, rules, settled);
    case 'buy_idea':
      return buyIdea(save, input.blueprintId, rules, settled);
  }
}

function changeRoads(
  save: WorldSave,
  type: 'lay_roads' | 'remove_roads',
  keys: readonly string[],
  nowMs: number,
  rules: WorldRules,
  settled: Settlement,
): Reduction {
  const { world } = settled;
  const city = rules.base?.city;
  if (!city) return { error: 'unknown', path: 'base.city' };
  if (keys.length === 0) return { error: 'invalid', path: 'cells' };
  if (keys.length > MAX_CELLS_PER_MOVE) return { error: 'limit', path: 'cells' };
  const cells: Cell[] = [];
  for (const key of keys) {
    const cell = parseCell(key);
    if (cell === null) return { error: 'invalid', path: 'cells.' + key };
    cells.push(cell);
  }

  const isLaying = type === 'lay_roads';
  const denial = isLaying ? canLayRoad(world, rules, cells) : canRemoveRoad(world, rules, cells);
  if (denial) return denial;
  const present = cityLayout(city, world, rules).roads;
  const changed = [...new Set(keys)].filter((key) => present.has(key) !== isLaying);
  if (changed.length === 0) return { state: save, effects: [] };
  const roads = isLaying
    ? [...world.roads, ...changed]
    : world.roads.filter((key) => !changed.includes(key));
  if (roads.length > MAX_ROADS) return { error: 'limit', path: 'roads' };
  // Ein neu angeschlossenes Gebäude zählt ab jetzt, die stille Zeit davor ist schon abgerechnet.
  const next = settle({ ...world, roads }, rules, nowMs);
  if ('error' in next) return next;
  return success(save, next.world, {
    type: isLaying ? 'roads_laid' : 'roads_removed',
    cells: changed,
  });
}

/** Alles, was das Gebäude gekostet hat und was fertig darin liegt, kommt ins Lager. */
function removeBuilding(
  save: WorldSave,
  instanceId: string,
  nowMs: number,
  rules: WorldRules,
  { world, free, recipes }: Settlement,
): Reduction {
  const path = 'base.buildings.' + instanceId;
  const building = world.base.buildings.find(({ id }) => id === instanceId);
  if (!building) return { error: 'unknown', path };
  const denial = canRemove(world, rules, building, free, nowMs);
  if (denial) return denial;

  const { [instanceId]: source, ...production } = world.production;
  const { [instanceId]: order, ...orders } = world.orders;
  const recipe = recipes.get(instanceId);
  const returned = aggregate([
    ...refundOf(rules, building),
    ...(recipe && source ? [{ resource_id: recipe.resource_id, amount: source.ready }] : []),
    ...(order ? [{ resource_id: order.resourceId, amount: order.units }] : []),
  ]);
  if (!returned) return { error: 'invalid', path };
  const resources = { ...world.resources };
  for (const [id, amount] of returned) resources[id] = (resources[id] ?? 0) + amount;
  const buildings = world.base.buildings.filter((entry) => entry !== building);
  const next = settle({ ...world, base: { buildings }, resources, production, orders }, rules, nowMs);
  if ('error' in next) return next;
  return success(save, next.world, { type: 'building_removed', instanceId });
}

function restoreLandmark(
  save: WorldSave,
  buildingId: string,
  nowMs: number,
  rules: WorldRules,
  settled: Settlement,
): Reduction {
  const { world } = settled;
  const path = 'base.city.landmarks.' + buildingId;
  const landmark = landmarkOf(rules, buildingId);
  if (!landmark?.costs) return { error: 'unknown', path };
  const denial = canRestore(world, rules, landmark);
  if (denial) return denial;
  const instance = landmarkInstance(landmark);
  const buildings = [...world.base.buildings, instance];
  const error = layout(buildings, rules);
  if (error) return error;
  const paid = pay(settled, landmark.costs, 'not_enough', path);
  if ('error' in paid) return paid;
  const next = changeRecipes(
    settled,
    { ...world, resources: paid.resources, base: { buildings } },
    rules,
    nowMs,
  );
  if ('error' in next) return next;
  return success(save, next.world, { type: 'landmark_restored', instanceId: instance.id });
}

/** Menge und Fertigzeit stehen mit dem Start fest. Spätere Umbauten ändern sie nicht mehr. */
function startOrder(
  save: WorldSave,
  instanceId: string,
  recipeId: string,
  nowMs: number,
  rules: WorldRules,
  { world, free }: Settlement,
): Reduction {
  const path = 'orders.' + instanceId;
  const building = world.base.buildings.find(({ id }) => id === instanceId);
  if (!building) return { error: 'unknown', path };
  const level = rules.buildings[building.buildingId]?.levels[building.level - 1];
  const recipe = level?.recipes?.find(({ id }) => id === recipeId);
  if (!recipe || !free.has(recipe.resource_id)) return { error: 'unknown', path };
  if (Object.hasOwn(world.orders, instanceId)) return { error: 'occupied', path };
  if (cutOffBuildings(world, rules).has(instanceId)) return { error: 'needs_road', path };
  if (Object.keys(world.orders).length >= MAX_ORDERS) return { error: 'limit', path };
  const units = orderUnits(world, rules, recipe.units);
  const readyAtMs = nowMs + recipe.duration_ms;
  if (!natural(units) || units === 0 || !natural(readyAtMs)) return { error: 'invalid', path };
  const resourceId = recipe.resource_id;
  return success(
    save,
    { ...world, orders: { ...world.orders, [instanceId]: { recipeId, resourceId, units, readyAtMs } } },
    { type: 'order_started', instanceId, resourceId, units, readyAtMs },
  );
}

function buyIdea(
  save: WorldSave,
  blueprintId: string,
  rules: WorldRules,
  settled: Settlement,
): Reduction {
  const { world } = settled;
  const path = 'blueprints.' + blueprintId;
  const { ideas } = rules;
  const idea = ideas && Object.hasOwn(ideas, blueprintId) ? ideas[blueprintId] : undefined;
  if (!idea) return { error: 'unknown', path };
  if (world.blueprints.includes(blueprintId)) return { error: 'already_owned', path };
  if (idea.requires && !meets(world, rules, idea.requires)) return { error: 'not_unlocked', path };
  const paid = pay(settled, idea.costs, 'not_enough', path);
  if ('error' in paid) return paid;
  return success(
    save,
    { ...world, resources: paid.resources, blueprints: [...world.blueprints, blueprintId] },
    { type: 'idea_bought', blueprintId },
  );
}
