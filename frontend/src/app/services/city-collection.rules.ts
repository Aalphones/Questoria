import type { WorldProgress } from '../models/world-progress.types';
import type { Material } from '../models/economy.types';
import type { BaseSnapshot } from './base-view.rules';
import { claimableStores } from './strategy-core/economic-primitives';

export function readyContents(world: WorldProgress, instanceId: string, nowMs: number): Material[] {
  const contents: Material[] = [];
  const production = world.production[instanceId],
    order = world.orders[instanceId];
  if (production?.resourceId && production.ready > 0)
    contents.push({ resource_id: production.resourceId, amount: production.ready });
  if (order && order.readyAtMs <= nowMs && order.units > 0)
    contents.push({ resource_id: order.resourceId, amount: order.units });
  return contents;
}
export function claimableCityIds(
  snapshot: BaseSnapshot,
  ids: readonly string[] = snapshot.placed.map((v) => v.instance.id),
): string[] {
  const standing = new Set(snapshot.placed.map((v) => v.instance.id));
  const settled = snapshot.settlement.world;
  return claimableStores(
    [...new Set(ids)]
      .sort()
      .filter((id) => standing.has(id))
      .map((id) => ({
        id,
        contents: readyContents(settled, id, snapshot.nowMs),
      })),
    snapshot.settlement.free,
  );
}

/** Simple persistent city profile: choose the first authored source only for a
 * never-chosen idle producer. Explicit recipes, old orders and stored goods win. */
export function idleCityProduction(
  snapshot: BaseSnapshot,
): readonly { id: string; recipeId: string }[] {
  const { world, sites } = snapshot.settlement;
  return snapshot.placed.flatMap(({ instance: { id } }) => {
    const site = sites.get(id),
      state = world.production[id];
    if (
      !site ||
      site.active ||
      site.sources.length < 2 ||
      world.orders[id] ||
      (state?.ready ?? 0) > 0 ||
      state?.recipeId !== undefined
    )
      return [];
    return [{ id, recipeId: site.sources[0].recipeId }];
  });
}
