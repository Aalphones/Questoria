import type { Material, Recipe } from '../models/economy.types';
import type { Rejection, WorldRules } from '../models/world-actions.types';
import type { ProductionState, WorldProgressV2 } from '../models/world-progress.types';

export interface Settlement {
  readonly world: WorldProgressV2;
  readonly free: ReadonlyMap<string, number>;
  readonly recipes: ReadonlyMap<string, Recipe>;
}

export function natural(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

/** Kosten und Lagerboni können dieselbe Ressource mehrfach nennen. */
export function aggregate(entries: readonly Material[]): Map<string, number> | null {
  const sums = new Map<string, number>();
  for (const { resource_id, amount } of entries) {
    const total = (sums.get(resource_id) ?? 0) + amount;
    if (!resource_id || !natural(amount) || !natural(total)) return null;
    sums.set(resource_id, total);
  }
  return sums;
}

function reserve(free: Map<string, number>, id: string, count: number): boolean {
  const available = free.get(id);
  if (available === undefined || !natural(count) || count > available) return false;
  free.set(id, available - count);
  return true;
}

/** Auch für die Anzeige. Eine Projektion verändert weder den Spielstand noch die Zeitanker. */
export function settle(
  world: WorldProgressV2,
  rules: WorldRules,
  nowMs: number,
): Settlement | Rejection {
  if (!rules.base || !natural(nowMs)) return { error: 'invalid', path: 'base.time' };
  const free = new Map(Object.entries(rules.base.capacity));
  for (const [id, value] of free) {
    if (!id || !natural(value)) return { error: 'invalid', path: 'capacity.' + id };
  }
  const recipes = new Map<string, Recipe>();
  const bonuses: Material[] = [];
  for (const { id, buildingId, level } of world.base.buildings) {
    const effects = rules.buildings[buildingId]?.levels?.[level - 1]?.effects;
    if (
      !effects ||
      effects.version !== 1 ||
      !natural(level) ||
      !level ||
      Object.keys(effects).some((key) => !['version', 'storage', 'production'].includes(key))
    ) {
      return { error: 'invalid', path: 'base.buildings.' + id };
    }
    for (const bonus of effects.storage ?? []) bonuses.push(bonus);
    const recipe = effects.production;
    if (!recipe) continue;
    if (
      !natural(recipe.units) ||
      !recipe.units ||
      !natural(recipe.period_ms) ||
      !recipe.period_ms ||
      !free.has(recipe.resource_id)
    ) {
      return { error: 'invalid', path: 'production.' + id };
    }
    recipes.set(id, recipe);
  }
  const extra = aggregate(bonuses);
  if (!extra) return { error: 'invalid', path: 'storage' };
  for (const [id, bonus] of extra) {
    const capacity = (free.get(id) ?? NaN) + bonus;
    if (!natural(capacity)) return { error: 'invalid', path: 'capacity.' + id };
    free.set(id, capacity);
  }
  for (const [id, amount] of Object.entries(world.resources)) {
    if (!reserve(free, id, amount)) return { error: 'invalid', path: 'resources.' + id };
  }
  // Erst alle alten Reservierungen sichern, auch die der letzten Quelle.
  for (const [id, previous] of Object.entries(world.production)) {
    const recipe = recipes.get(id);
    if (
      !recipe ||
      !natural(previous.lastSettledAtMs) ||
      !natural(previous.remainderMs) ||
      previous.remainderMs >= recipe.period_ms ||
      !reserve(free, recipe.resource_id, previous.ready)
    ) {
      return { error: 'invalid', path: 'production.' + id };
    }
  }

  const production: Record<string, ProductionState> = Object.create(null);
  for (const id of [...recipes.keys()].sort()) {
    const recipe = recipes.get(id);
    if (!recipe) continue;
    const { resource_id, units, period_ms } = recipe;
    const old = Object.hasOwn(world.production, id)
      ? world.production[id]
      : { lastSettledAtMs: nowMs, ready: 0, remainderMs: 0 };
    const lastSettledAtMs = Math.max(old.lastSettledAtMs, nowMs);
    const elapsed = BigInt(lastSettledAtMs - old.lastSettledAtMs) + BigInt(old.remainderMs);
    const periods = elapsed / BigInt(period_ms);
    const room = BigInt(free.get(resource_id) ?? 0);
    const added = periods > room / BigInt(units) ? room : periods * BigInt(units);
    free.set(resource_id, Number(room - added));
    production[id] = {
      lastSettledAtMs,
      ready: old.ready + Number(added),
      remainderMs: Number(elapsed % BigInt(period_ms)),
    };
  }
  // Eine spätere Quelle oder eine Missionsvergütung kann auch die erste Quelle stoppen.
  let changed = false;
  for (const [id, recipe] of recipes) {
    const next = production[id];
    if (!free.get(recipe.resource_id) && next.remainderMs)
      production[id] = { ...next, remainderMs: 0 };
    const old = world.production[id];
    changed ||=
      !old ||
      old.lastSettledAtMs !== next.lastSettledAtMs ||
      old.ready !== next.ready ||
      old.remainderMs !== production[id].remainderMs;
  }
  return { world: changed ? { ...world, production } : world, free, recipes };
}

/** Vorher mit den alten Regeln abrechnen. Ein neues Rezept übernimmt keinen alten Bruchteil. */
export function changeRecipes(
  before: Settlement,
  world: WorldProgressV2,
  rules: WorldRules,
  nowMs: number,
): Settlement | Rejection {
  const resources = { ...world.resources };
  const production = { ...world.production };
  for (const building of world.base.buildings) {
    const { id, buildingId, level } = building;
    const old = before.recipes.get(id);
    if (!old) continue;
    const next = rules.buildings[buildingId]?.levels?.[level - 1]?.effects.production;
    if (
      next &&
      old.resource_id === next.resource_id &&
      old.units === next.units &&
      old.period_ms === next.period_ms
    )
      continue;
    const { ready, lastSettledAtMs } = production[id];
    const total = (resources[old.resource_id] ?? 0) + ready;
    if (!natural(total)) return { error: 'invalid', path: 'resources.' + old.resource_id };
    resources[old.resource_id] = total;
    if (next) production[id] = { lastSettledAtMs, ready: 0, remainderMs: 0 };
    else delete production[id];
  }
  return settle({ ...world, resources, production }, rules, nowMs);
}
