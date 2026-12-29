import type { BuildingLevel, Material } from '../models/economy.types';
import type { Rejection, WorldRules } from '../models/world-actions.types';
import type { BuildingInstance, OrderState, ProductionState, WorldProgress } from '../models/world-progress.types';
import { orderUnits, workforce, type Workforce } from './city-work.rules';
import { aggregate, natural } from './material.rules';
import { storageCapacity } from './world-bonus.rules';

const DEFAULT_STORAGE_CYCLES = 10;
/** Kennung der festen Produktion. Rezeptkennungen aus dem Content beginnen nie mit „@“. */
export const FIXED_SOURCE = '@fixed';

/** Eine Art, in der ein Gebäude herstellt: seine feste Produktion oder eines seiner Rezepte. */
export interface ProductionSource {
  /** Bei der festen Produktion `FIXED_SOURCE`. */
  readonly recipeId: string;
  readonly resourceId: string;
  /** Stück je Durchgang ohne Freude-Aufschlag. */
  readonly units: number;
  readonly periodMs: number;
}

/** Ein Gebäude, das herstellt, mit den heutigen Regeln. */
export interface ProductionSite {
  readonly sources: readonly ProductionSource[];
  /** Fehlt, solange bei mehreren Rezepten keines gewählt ist. */
  readonly active?: ProductionSource;
  /** Stück je Durchgang samt Aufschlag, 0 ohne aktive Art. */
  readonly units: number;
  /** So viele Stück fasst das Lager des Gebäudes. */
  readonly capacity: number;
}

export interface Settlement {
  readonly world: WorldProgress;
  /** Freier Platz im Zentrallager. Was in Gebäuden liegt, belegt ihn nicht. */
  readonly free: ReadonlyMap<string, number>;
  readonly sites: ReadonlyMap<string, ProductionSite>;
}

export function sourcesOf({ effects, recipes }: BuildingLevel): readonly ProductionSource[] {
  const fixed = effects.production;
  return [
    ...(fixed
      ? [{ recipeId: FIXED_SOURCE, resourceId: fixed.resource_id, units: fixed.units, periodMs: fixed.period_ms }]
      : []),
    ...(recipes ?? []).map(({ id, resource_id, units, duration_ms }) => ({
      recipeId: id,
      resourceId: resource_id,
      units,
      periodMs: duration_ms,
    })),
  ];
}

function activeSource(
  sources: readonly ProductionSource[],
  chosen: string | undefined,
): ProductionSource | undefined {
  if (sources.length === 1) return sources[0];
  return (
    sources.find(({ recipeId }) => recipeId === chosen) ??
    sources.find(({ recipeId }) => recipeId === FIXED_SOURCE)
  );
}

function siteOf(
  work: Workforce,
  rules: WorldRules,
  building: BuildingInstance,
  level: BuildingLevel,
  chosen: string | undefined,
  free: ReadonlyMap<string, number>,
): ProductionSite | null {
  const sources = sourcesOf(level);
  const cycles = level.storage_cycles ?? DEFAULT_STORAGE_CYCLES;
  const isValid = sources.every(
    ({ resourceId, units, periodMs }) =>
      natural(units) && units > 0 && natural(periodMs) && periodMs > 0 && free.has(resourceId),
  );
  if (!isValid || !natural(cycles) || cycles === 0) return null;
  const active = activeSource(sources, chosen);
  // Freude und Bereiche wirken nur auf Rezepte, nicht auf die feste Produktion.
  let units = active?.units ?? 0;
  if (active && active.recipeId !== FIXED_SOURCE) units = orderUnits(work, rules, units, building);
  const capacity = cycles * units;
  if (!natural(capacity)) return null;
  return { sources, units, capacity, ...(active ? { active } : {}) };
}

/** Baut den Stand in fester Feldfolge. Der Rohstoff steht nur bei Ware im Lager. */
function stateOf(
  lastSettledAtMs: number,
  remainderMs: number,
  ready: number,
  resourceId: string | undefined,
  recipeId: string | undefined,
): ProductionState {
  return {
    lastSettledAtMs,
    remainderMs,
    ready,
    ...(ready > 0 && resourceId !== undefined ? { resourceId } : {}),
    ...(recipeId !== undefined ? { recipeId } : {}),
  };
}

function isSameState(left: ProductionState, right: ProductionState): boolean {
  return (
    left.lastSettledAtMs === right.lastSettledAtMs &&
    left.remainderMs === right.remainderMs &&
    left.ready === right.ready &&
    left.resourceId === right.resourceId &&
    left.recipeId === right.recipeId
  );
}

interface Building {
  readonly production: ProductionState | undefined;
  readonly order: OrderState | undefined;
}

/**
 * Ein alter Einzelauftrag ist der erste Durchgang: Vor seiner Fertigzeit stellt das Gebäude nichts
 * her, danach liegt seine Menge im Gebäudelager, notfalls über dessen Grenze. Passt der Rohstoff nicht
 * zum Lagerinhalt, bleibt er Auftrag und wird dort abgeholt.
 */
function adoptOrder(
  { production, order }: Building,
  site: ProductionSite,
  nowMs: number,
): Building {
  if (!order || order.readyAtMs > nowMs) return { production, order };
  if (production?.ready && production.resourceId !== order.resourceId) return { production, order };
  const isChoice =
    site.sources.length > 1 && site.sources.some(({ recipeId }) => recipeId === order.recipeId);
  return {
    production: stateOf(
      Math.max(production?.lastSettledAtMs ?? 0, order.readyAtMs),
      0,
      (production?.ready ?? 0) + order.units,
      order.resourceId,
      production?.recipeId ?? (isChoice ? order.recipeId : undefined),
    ),
    order: undefined,
  };
}

/** Rechnet ein Gebäude bis `nowMs` ab. Ist das Lager voll, verfällt der angefangene Durchgang. */
function produce(
  old: ProductionState,
  site: ProductionSite,
  isStill: boolean,
  nowMs: number,
): ProductionState {
  const { active, units, capacity } = site;
  const lastSettledAtMs = Math.max(old.lastSettledAtMs, nowMs);
  const recipeId = site.sources.some((source) => source.recipeId === old.recipeId)
    ? old.recipeId
    : undefined;
  const chosen = site.sources.length > 1 ? recipeId : undefined;
  if (!active || (old.ready > 0 && old.resourceId !== active.resourceId)) {
    return stateOf(lastSettledAtMs, 0, old.ready, old.resourceId, chosen);
  }
  // Ohne Straße oder Bewohner läuft der Zeitanker mit, sonst käme die stille Zeit später zurück.
  const passed = isStill ? 0 :lastSettledAtMs - old.lastSettledAtMs;
  const elapsed = BigInt(passed) + BigInt(Math.min(old.remainderMs, active.periodMs - 1));
  const made = (elapsed / BigInt(active.periodMs)) * BigInt(units);
  const room = BigInt(Math.max(0, capacity - old.ready));
  const ready = old.ready + Number(made < room ? made : room);
  const remainderMs = ready >= capacity ? 0 : Number(elapsed % BigInt(active.periodMs));
  return stateOf(lastSettledAtMs, remainderMs, ready, active.resourceId, chosen);
}

/** Auch für die Anzeige. Eine Projektion verändert weder den Spielstand noch die Zeitanker. */
export function settle(
  world: WorldProgress,
  rules: WorldRules,
  nowMs: number,
): Settlement | Rejection {
  if (!rules.base || !natural(nowMs)) return { error: 'invalid', path: 'base.time' };
  for (const [id, value] of Object.entries(rules.base.capacity)) {
    if (!id || !natural(value)) return { error: 'invalid', path: 'capacity.' + id };
  }
  const levels = new Map<string, BuildingLevel>();
  const bonuses: Material[] = [];
  for (const { id, buildingId, level } of world.base.buildings) {
    const rule = rules.buildings[buildingId]?.levels?.[level - 1];
    const effects = rule?.effects;
    if (
      !rule ||
      !effects ||
      effects.version !== 1 ||
      !natural(level) ||
      !level ||
      Object.keys(effects).some((key) => !['version', 'storage', 'production'].includes(key))
    ) {
      return { error: 'invalid', path: 'base.buildings.' + id };
    }
    for (const bonus of effects.storage ?? []) bonuses.push(bonus);
    levels.set(id, rule);
  }
  const extra = aggregate(bonuses);
  if (!extra) return { error: 'invalid', path: 'storage' };
  const unknown = [...extra.keys()].find((id: string) => !Object.hasOwn(rules.base?.capacity ?? {}, id));
  if (unknown !== undefined) return { error: 'invalid', path: 'capacity.' + unknown };
  const free = new Map(storageCapacity(rules, world.base.buildings));
  for (const [id, capacity] of free) {
    if (!natural(capacity)) return { error: 'invalid', path: 'capacity.' + id };
  }
  for (const [id, amount] of Object.entries(world.resources)) {
    const available = free.get(id);
    if (available === undefined || !natural(amount) || amount > available) {
      return { error: 'invalid', path: 'resources.' + id };
    }
    free.set(id, available - amount);
  }

  // Stände vor dem Gebäudelager nennen keinen Rohstoff, er ist der der festen Produktion.
  const stored: Record<string, ProductionState> = Object.create(null);
  for (const [id, state] of Object.entries(world.production)) {
    const level = levels.get(id);
    const resourceId = state.resourceId ?? level?.effects.production?.resource_id;
    if (
      !level ||
      !natural(state.lastSettledAtMs) ||
      !natural(state.remainderMs) ||
      !natural(state.ready) ||
      (state.ready > 0 && (resourceId === undefined || !free.has(resourceId)))
    ) {
      return { error: 'invalid', path: 'production.' + id };
    }
    stored[id] = stateOf(
      state.lastSettledAtMs,
      state.remainderMs,
      state.ready,
      resourceId,
      state.recipeId,
    );
  }

  const work = workforce(world, rules);
  const instances = new Map(world.base.buildings.map((building) => [building.id, building]));
  const sites = new Map<string, ProductionSite>();
  const production: Record<string, ProductionState> = Object.create(null);
  let orders = world.orders;
  for (const id of [...levels.keys()].sort()) {
    const level = levels.get(id);
    const building = instances.get(id);
    if (!level || !building) continue;
    const order = Object.hasOwn(world.orders, id) ? world.orders[id] : undefined;
    const chosen = stored[id]?.recipeId ?? order?.recipeId;
    const site = siteOf(work, rules, building, level, chosen, free);
    if (!site) return { error: 'invalid', path: 'production.' + id };
    if (site.sources.length === 0) {
      // Ware aus einem früheren Release bleibt abholbar.
      if (stored[id]?.ready) production[id] = stored[id];
      continue;
    }
    sites.set(id, site);
    const adopted = adoptOrder({ production: stored[id], order }, site, nowMs);
    if (order && !adopted.order) {
      const rest = { ...orders };
      delete rest[id];
      orders = rest;
    }
    const old = adopted.production;
    if (adopted.order) {
      if (old) production[id] = { ...old, lastSettledAtMs: Math.max(old.lastSettledAtMs, nowMs) };
      continue;
    }
    const start = old ?? stateOf(nowMs, 0, 0, undefined, undefined);
    production[id] = produce(start, site, work.cutOff.has(id) || work.missing.has(id), nowMs);
  }

  const ids = Object.keys(production);
  const isChanged =
    orders !== world.orders ||
    ids.length !== Object.keys(world.production).length ||
    ids.some(
      (id: string) =>
        !Object.hasOwn(world.production, id) || !isSameState(world.production[id], production[id]),
    );
  return { world: isChanged ? { ...world, production, orders } : world, free, sites };
}

/** Vorher mit den alten Regeln abrechnen. Ein neues Rezept übernimmt keinen alten Bruchteil. */
export function changeRecipes(
  before: Settlement,
  world: WorldProgress,
  rules: WorldRules,
  nowMs: number,
): Settlement | Rejection {
  const production = { ...world.production };
  for (const { id, buildingId, level } of world.base.buildings) {
    const old = before.sites.get(id)?.active;
    const state = production[id];
    if (!old || !state) continue;
    const rule = rules.buildings[buildingId]?.levels?.[level - 1];
    const next = rule && activeSource(sourcesOf(rule), state.recipeId);
    const isSame =
      next?.resourceId === old.resourceId &&
      next.units === old.units &&
      next.periodMs === old.periodMs;
    if (!isSame) production[id] = { ...state, remainderMs: 0 };
  }
  return settle({ ...world, production }, rules, nowMs);
}
