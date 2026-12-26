import type { WorldContext } from '../models/content.types';
import type { StockItem } from '../ui/stock-bar/stock-bar';

/** Vorrat je Material der Welt, so wie ihn die Kopfleisten zeigen. */
export function stockItems(
  world: WorldContext,
  resources: Readonly<Record<string, number>>,
  assetUrl: (assetId: string) => string,
): readonly StockItem[] {
  return Object.entries(world.economy?.resource ?? {}).map(([id, resource]) => ({
    id,
    name: resource.name,
    amount: resources[id] ?? 0,
    imageUrl: resource.icon_asset_id ? assetUrl(resource.icon_asset_id) : null,
  }));
}
