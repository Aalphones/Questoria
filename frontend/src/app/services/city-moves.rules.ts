import {credit} from './strategy-core/ledger';
import type { BuildingSpot, CityCommand } from '../models/economy.types';
import type { WorldSave } from '../models/savegame.types';
import type { Reduction, WorldRules } from '../models/world-actions.types';
import type { BuildingInstance } from '../models/world-progress.types';
import { homelessBuildings, joinCity } from './city-share.rules';
import {
  MAX_CELLS_PER_MOVE,
  MAX_ROADS,
  MAX_STORED,
  canBuyParcel,
  canLayRoad,
  canPlace,
  canRemove,
  canRemoveRoad,
  canRestore,
  canStore,
  cityLayout,
  cityOf,
  contentRoads,
  contentsOf,
  freeResidents,
  groundProblem,
  isNeeded,
  landmarkInstance,
  landmarkOf,
  parseCell,
  refundOf,
  siteOf,
  staffReason,
  type Cell,
} from './city.rules';
import { layout, pay, success } from './economy.rules';
import { aggregate } from './material.rules';
import { changeRecipes, settle, type ProductionSource, type Settlement } from './production.rules';
import { storageCapacity } from './world-bonus.rules';
import { meets } from './requirement.rules';

/**
 * Züge der Stadt (ADR-052, ADR-065). Ein zweiter gleicher Zug, etwa aus einem anderen Tab, ändert nichts:
 * Er findet das Ergebnis vor und wird abgewiesen oder bleibt ohne Wirkung.
 */
export function applyCityCommand(
  save: WorldSave,
  input: Exclude<CityCommand,{type:'city_paint'}>,
  worldId: string,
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
      return chooseProduction(save, input.id, input.recipeId, nowMs, settled);
    case 'buy_idea':
      return buyIdea(save, input.blueprintId, rules, settled);
    case 'buy_parcel':
      return buyParcel(save, input.parcelId, rules, settled);
    case 'join_city':
      return join(save, worldId, nowMs, rules, settled);
    case 'tidy_city':
      return tidy(save, worldId, nowMs, rules, settled);
    case 'store_building':
      return store(save, input.id, nowMs, rules, settled);
    case 'place_stored':
      return placeStored(save, input, nowMs, rules, settled);
    case 'rearrange':
      return rearrange(save, input, nowMs, rules, settled);
  }
}

function store(
  save: WorldSave,
  instanceId: string,
  nowMs: number,
  rules: WorldRules,
  settled: Settlement,
): Reduction {
  const { world, free } = settled;
  const path = 'base.buildings.' + instanceId;
  const building = world.base.buildings.find(({ id }) => id === instanceId);
  if (!building) return { error: 'unknown', path };
  const denial = canStore(world, rules, building, free, nowMs);
  if (denial) return denial;
  const next = storeBuilding(settled, building, nowMs, rules);
  return next === null
    ? { error: 'limit', path: 'stored' }
    : success(save, next.world, { type: 'building_stored', instanceId });
}

/** Aufstellen kostet nichts, das Gebäude ist schon bezahlt. */
function placeStored(
  save: WorldSave,
  { id, x, y }: BuildingSpot,
  nowMs: number,
  rules: WorldRules,
  settled: Settlement,
): Reduction {
  const { world } = settled;
  const path = 'stored.' + id;
  const entry = world.stored?.find((building) => building.id === id);
  if (!entry) return { error: 'unknown', path };
  const building = { ...entry, x, y };
  const buildings = [...world.base.buildings, building];
  const stored = (world.stored ?? []).filter((other) => other !== entry);
  const level = rules.buildings[entry.buildingId]?.levels[entry.level - 1];
  const denial =
    canPlace(world, rules, building) ??
    layout(buildings, rules, { city: world.city, stored }) ??
    staffReason(world, rules, undefined, level, path);
  if (denial) return denial;
  const next = changeRecipes(settled, { ...world, base: { buildings }, stored }, rules, nowMs);
  return 'error' in next ? next : success(save, next.world, { type: 'building_placed', instanceId: id });
}

/**
 * Beurteilt nur den Endstand, deshalb dürfen auch zwei Gebäude die Plätze tauschen. Gilt ganz oder gar
 * nicht.
 */
function rearrange(
  save: WorldSave,
  { moves, store: departing, place }: Extract<CityCommand, { type: 'rearrange' }>,
  nowMs: number,
  rules: WorldRules,
  settled: Settlement,
): Reduction {
  const { world, free } = settled;
  const ids = [...moves.map(({ id }) => id), ...departing, ...place.map(({ id }) => id)];
  if (ids.length === 0) return { state: save, effects: [] };
  const onMap = new Map(world.base.buildings.map((building) => [building.id, building]));
  const inStock = new Map((world.stored ?? []).map((building) => [building.id, building]));
  if (new Set(ids).size !== ids.length) return { error: 'invalid', path: 'rearrange' };

  const changed: BuildingInstance[] = [];
  for (const { id, x, y } of moves) {
    const building = onMap.get(id);
    if (!building) return { error: 'unknown', path: 'base.buildings.' + id };
    onMap.set(id, { ...building, x, y });
    changed.push({ ...building, x, y });
  }
  const leaving: BuildingInstance[] = [];
  for (const id of departing) {
    const building = onMap.get(id);
    if (!building) return { error: 'unknown', path: 'base.buildings.' + id };
    onMap.delete(id);
    leaving.push(building);
  }
  const arriving: BuildingInstance[] = [];
  for (const { id, x, y } of place) {
    const building = inStock.get(id);
    if (!building) return { error: 'unknown', path: 'stored.' + id };
    inStock.delete(id);
    onMap.set(id, { ...building, x, y });
    arriving.push({ ...building, x, y });
  }

  const buildings = [...onMap.values()];
  const stored = [...inStock.values(), ...leaving];
  if (stored.length > MAX_STORED) return { error: 'limit', path: 'stored' };
  const production = { ...world.production };
  const orders = { ...world.orders };
  const resources = { ...world.resources };
  const needed = new Map<string, number>();
  const need = (resourceId: string, amount: number): void => {
    needed.set(resourceId, (needed.get(resourceId) ?? 0) + amount);
  };
  for (const building of leaving) {
    const { id, buildingId } = building;
    const path = 'base.buildings.' + id;
    const remaining = buildings.filter((entry) => entry.buildingId === buildingId).length;
    if (isNeeded(rules, buildingId, remaining)) return { error: 'dependent', path };
    const order = Object.hasOwn(orders, id) ? orders[id] : undefined;
    if (order && order.readyAtMs > nowMs) return { error: 'occupied', path: 'orders.' + id };
    const contents = aggregate(contentsOf(world, id));
    if (!contents) return { error: 'invalid', path };
    for (const [resourceId, amount] of contents) {
      resources[resourceId] = (resources[resourceId] ?? 0) + amount;
      need(resourceId, amount);
    }
    delete production[id];
    delete orders[id];
  }
  // Was das Zentrallager durch die neue Aufstellung an Platz verliert oder gewinnt.
  const after = storageCapacity(rules, buildings);
  for (const [resourceId, capacity] of storageCapacity(rules, world.base.buildings)) {
    need(resourceId, capacity - (after.get(resourceId) ?? 0));
  }
  for (const [resourceId, amount] of needed) {
    if (amount > 0 && amount > (free.get(resourceId) ?? 0)) {
      return { error: 'storage_full', path: 'resources.' + resourceId };
    }
  }

  const rearranged = { ...world, base: { buildings }, stored, production, orders, resources };
  // Wie beim einzelnen Zug: Was die Lage nicht verschlechtert, geht auch mit fehlenden Bewohnern.
  if (freeResidents(rearranged, rules) < Math.min(0, freeResidents(world, rules))) {
    return { error: 'needs_residents', path: 'base.buildings' };
  }
  const denial =
    groundProblem(rearranged, rules, [...changed, ...arriving]) ??
    layout(buildings, rules, { city: world.city, stored });
  if (denial) return denial;
  const next = changeRecipes(settled, rearranged, rules, nowMs);
  if ('error' in next) return next;
  return success(save, next.world, {
    type: 'city_rearranged',
    moved: moves.map(({ id }) => id),
    stored: departing,
    placed: place.map(({ id }) => id),
  });
}

/** Ohne vollständige Nachbarschaft könnte ein Platz schon vergeben oder ein Haus zu Unrecht heimatlos sein. */
function isNeighbourhoodKnown({ neighbourhood, hasUnknownNeighbours }: WorldRules): boolean {
  return neighbourhood !== undefined && hasUnknownNeighbours !== true;
}

function join(
  save: WorldSave,
  worldId: string,
  nowMs: number,
  rules: WorldRules,
  { world }: Settlement,
): Reduction {
  if (!isNeighbourhoodKnown(rules)) return { error: 'unknown', path: 'neighbourhood' };
  const joined = joinCity(world, rules, worldId);
  if (joined === world) return { state: save, effects: [] };
  // Fremde Straßen können ab jetzt Gebäude anschließen, die Zeit davor ist schon abgerechnet.
  const next = settle(joined, rules, nowMs);
  return 'error' in next ? next : success(save, next.world);
}

/** Lagert Gebäude ohne Platz einzeln ein. Was sich nicht einlagern lässt, bleibt stehen. */
function tidy(
  save: WorldSave,
  worldId: string,
  nowMs: number,
  rules: WorldRules,
  settled: Settlement,
): Reduction {
  if (!isNeighbourhoodKnown(rules)) return { error: 'unknown', path: 'neighbourhood' };
  let current = settled;
  const instanceIds: string[] = [];
  for (const building of homelessBuildings(settled.world, rules, worldId)) {
    const next = storeBuilding(current, building, nowMs, rules);
    if (next === null) continue;
    current = next;
    instanceIds.push(building.id);
  }
  return instanceIds.length === 0
    ? { state: save, effects: [] }
    : success(save, current.world, { type: 'buildings_stored', instanceIds });
}

/**
 * Nimmt ein Gebäude von der Karte ins Lager der Stadt, mit Stufe und Kennung. Sein Vorrat kommt ins
 * Zentrallager. `null`, wenn dort kein Platz ist oder noch ein alter Auftrag läuft.
 */
function storeBuilding(
  { world }: Settlement,
  building: BuildingInstance,
  nowMs: number,
  rules: WorldRules,
): Settlement | null {
  const { id: instanceId } = building;
  const stored = world.stored ?? [];
  const order = Object.hasOwn(world.orders, instanceId) ? world.orders[instanceId] : undefined;
  if (stored.length >= MAX_STORED || (order !== undefined && order.readyAtMs > nowMs)) return null;
  const contents = aggregate(contentsOf(world, instanceId));
  if (!contents) return null;
  const resources = { ...world.resources };
  for (const [id, amount] of contents) resources[id] = (resources[id] ?? 0) + amount;
  const production = { ...world.production };
  delete production[instanceId];
  const orders = { ...world.orders };
  delete orders[instanceId];
  const buildings = world.base.buildings.filter(({ id }: BuildingInstance) => id !== instanceId);
  const next = settle(
    { ...world, base: { buildings }, resources, production, orders, stored: [...stored, building] },
    rules,
    nowMs,
  );
  return 'error' in next ? null : next;
}

/** Zahlen und Freischalten sind ein Stand: Ein zweiter gleicher Zug findet das Land gekauft vor. */
function buyParcel(save: WorldSave, parcelId: string, rules: WorldRules, settled: Settlement): Reduction {
  const { world } = settled;
  const path = 'parcels.' + parcelId;
  const denial = canBuyParcel(world, rules, parcelId);
  if (denial) return denial;
  const { base } = rules;
  const price = base && cityLayout(cityOf(base), world, rules).districts.find(({ id }) => id === parcelId)?.price;
  if (!price) return { error: 'unknown', path };
  const paid = pay(settled, price, 'not_enough', path);
  if ('error' in paid) return paid;
  return success(
    save,
    { ...world, resources: paid.resources, parcels: [...(world.parcels ?? []), parcelId] },
    { type: 'parcel_bought', parcelId },
  );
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
  const { base } = rules;
  if (!base || (base.city === undefined && world.city === undefined)) return { error: 'unknown', path: 'base.city' };
  const city = cityOf(base);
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
  const present = cityLayout(city, world, rules).ownRoads;
  const changed = [...new Set(keys)].filter((key) => present.has(key) !== isLaying);
  if (changed.length === 0) return { state: save, effects: [] };
  const configured = contentRoads(city, world);
  const { removedRoads: earlier = [], ...rest } = world;
  // Eine Straße der Welt kommt zurück, indem ihr Eintrag entfällt. Nur eigene stehen in `roads`.
  const roads = isLaying
    ? [...world.roads, ...changed.filter((key) => !configured.has(key))]
    : world.roads.filter((key) => !changed.includes(key));
  const removedRoads = isLaying
    ? earlier.filter((key) => !changed.includes(key))
    : [...earlier, ...changed.filter((key) => configured.has(key))];
  const total = isLaying ? present.size + changed.length : 0;
  if (Math.max(total, roads.length, removedRoads.length) > MAX_ROADS) return { error: 'limit', path: 'roads' };
  // Anschluss gilt ab jetzt, die Zeit davor ist schon abgerechnet.
  const next = settle({ ...rest, roads, ...(removedRoads.length === 0 ? {} : { removedRoads }) }, rules, nowMs);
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
  { world, free }: Settlement,
): Reduction {
  const path = 'base.buildings.' + instanceId;
  const building = world.base.buildings.find(({ id }) => id === instanceId);
  if (!building) return { error: 'unknown', path };
  const denial = canRemove(world, rules, building, free, nowMs);
  if (denial) return denial;

  const production = { ...world.production };
  delete production[instanceId];
  const orders = { ...world.orders };
  delete orders[instanceId];
  const returned = aggregate([...refundOf(rules, building), ...contentsOf(world, instanceId)]);
  if (!returned) return { error: 'invalid', path };
  const credited=credit(world.resources,[...returned].map(([resource_id,amount])=>({resource_id,amount})),id=>free.has(id));
  if(!credited.ok)return {error:'invalid',path};
  const resources=credited.resources;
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
  const instance = landmarkInstance(siteOf(world, rules, landmark));
  const buildings = [...world.base.buildings, instance];
  const error = layout(buildings, rules, world);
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

/**
 * Wählt, was ein Gebäude mit mehreren Rezepten fortlaufend herstellt. Liegt noch anderer Rohstoff im
 * Lager, beginnt die neue Art erst nach dem Abholen. Der Zugtyp heißt wie im Journal älterer Stände.
 */
function chooseProduction(
  save: WorldSave,
  instanceId: string,
  recipeId: string,
  nowMs: number,
  { world, sites }: Settlement,
): Reduction {
  const path = 'production.' + instanceId;
  const site = sites.get(instanceId);
  const source = site?.sources.find((entry: ProductionSource) => entry.recipeId === recipeId);
  if (!site || !source) return { error: 'unknown', path };
  if (site.active === source) return { state: save, effects: [] };
  const old = Object.hasOwn(world.production, instanceId)
    ? world.production[instanceId]
    : { lastSettledAtMs: nowMs, ready: 0 };
  const chosen = { ...old, remainderMs: 0, recipeId };
  return success(
    save,
    { ...world, production: { ...world.production, [instanceId]: chosen } },
    { type: 'production_chosen', instanceId, resourceId: source.resourceId },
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
