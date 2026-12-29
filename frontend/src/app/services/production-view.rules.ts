import type { WorldConfig } from '../models/content.types';
import type { OrderRecipe } from '../models/economy.types';
import type { WorldRules } from '../models/world-actions.types';
import type { WorldProgress } from '../models/world-progress.types';
import { entryOf, labelOf, periodText, type BaseSnapshot, type PlacedView } from './base-view.rules';
import { orderUnits, workforce } from './city-work.rules';
import { FIXED_SOURCE, type ProductionSite, type ProductionSource } from './production.rules';
import { readyText } from './time-text';

/** Was ein Gebäude herstellt und in seinem Lager hat, rein und ohne Speicher. */

export interface ProductionChoice {
  readonly recipeId: string;
  readonly name: string;
  readonly image: string | undefined;
  /** Mit Freude und Bereich gerechnet, so viel kommt wirklich. */
  readonly rateText: string;
  readonly isActive: boolean;
}

export interface ProductionView {
  readonly image: string | undefined;
  /** „Im Haus: 3 von 10 Knopf“. `null`, solange nichts gewählt ist. */
  readonly stored: string | null;
  /** `null`, wenn der Zettel den Grund schon an anderer Stelle nennt. */
  readonly status: string | null;
  readonly isFull: boolean;
  readonly canCollect: boolean;
  /** Leer, wenn es nichts zu wählen gibt. */
  readonly choices: readonly ProductionChoice[];
}

/** Wann der angefangene Durchgang eines Gebäudes fertig ist. `null`, wenn gerade keiner läuft. */
export function nextReadyAtMs(
  world: WorldProgress,
  site: ProductionSite | undefined,
  instanceId: string,
): number | null {
  const order = entryOf(world.orders, instanceId);
  if (order !== undefined) return order.readyAtMs;
  const state = entryOf(world.production, instanceId);
  const active = site?.active;
  if (state === undefined || site === undefined || active === undefined) return null;
  const isOtherStored = state.ready > 0 && state.resourceId !== active.resourceId;
  if (isOtherStored || state.ready >= site.capacity) return null;

  return state.lastSettledAtMs + active.periodMs - state.remainderMs;
}

function choicesOf(
  config: WorldConfig,
  rules: WorldRules,
  world: WorldProgress,
  { instance }: PlacedView,
  site: ProductionSite,
): ProductionChoice[] {
  if (site.sources.length < 2) return [];
  const names = entryOf(config.economy?.building, instance.buildingId)?.levels[instance.level - 1]?.recipes;
  const work = workforce(world, rules);

  return site.sources.map(({ recipeId, resourceId, units, periodMs }: ProductionSource) => {
    const resource = labelOf(rules, 'resources', resourceId);
    const made = recipeId === FIXED_SOURCE ? units : orderUnits(work, rules, units, instance);

    return {
      recipeId,
      name: names?.find((recipe: OrderRecipe) => recipe.id === recipeId)?.name ?? resource.name,
      image: resource.image,
      rateText: `${made} ${resource.name} alle ${periodText(periodMs)}`,
      isActive: site.active?.recipeId === recipeId,
    };
  });
}

/** `null`, wenn das Haus nichts herstellt und auch nichts mehr in ihm liegt. */
export function productionOf(
  config: WorldConfig,
  rules: WorldRules,
  { world, nowMs, settlement }: BaseSnapshot,
  placed: PlacedView,
): ProductionView | null {
  const { instance, isCutOff } = placed;
  const site = settlement.sites.get(instance.id);
  const state = entryOf(world.production, instance.id);
  const order = entryOf(world.orders, instance.id);
  const ready = state?.ready ?? 0;
  if (site === undefined && ready === 0 && order === undefined) return null;

  const active = site?.active;
  const nameOf = (resourceId: string): string => labelOf(rules, 'resources', resourceId).name;
  const shownId = state?.resourceId ?? active?.resourceId ?? order?.resourceId;
  const isMatching = active !== undefined && shownId === active.resourceId;
  const isFull = isMatching && site !== undefined && ready >= site.capacity;
  let stored: string | null = null;
  if (shownId !== undefined) {
    const amount = isMatching ? `${ready} von ${site?.capacity}` : `${ready}`;
    stored = `Im Haus: ${amount} ${nameOf(shownId)}`;
  }

  let status: string | null = null;
  if (order !== undefined && order.readyAtMs > nowMs) {
    status = `${order.units} ${nameOf(order.resourceId)} werden noch fertig. ${readyText(nowMs, order.readyAtMs)}`;
  } else if (order !== undefined) {
    status = `${order.units} ${nameOf(order.resourceId)} sind fertig und warten aufs Abholen.`;
  } else if (site === undefined) {
    status = 'Hier wird nichts mehr hergestellt. Hol ab, was noch da ist.';
  } else if (active === undefined) {
    status = 'Wähle, was hier entstehen soll.';
  } else if (ready > 0 && state?.resourceId !== active.resourceId) {
    status = `Erst abholen, dann beginnt ${nameOf(active.resourceId)}.`;
  } else if (isFull) {
    status = 'Lager voll. Hol ab, dann geht es weiter.';
  } else if (!isCutOff && placed.missingResidents === 0) {
    const readyAtMs = nextReadyAtMs(world, site, instance.id);
    const amount = Math.min(site.units, site.capacity - ready);
    if (readyAtMs !== null) {
      status = `In Arbeit: ${amount} ${nameOf(active.resourceId)}. ${readyText(nowMs, readyAtMs)}`;
    }
  }

  return {
    image: shownId === undefined ? undefined : labelOf(rules, 'resources', shownId).image,
    stored,
    status,
    isFull,
    canCollect: ready > 0 || (order !== undefined && order.readyAtMs <= nowMs),
    choices: site === undefined ? [] : choicesOf(config, rules, world, placed, site),
  };
}
