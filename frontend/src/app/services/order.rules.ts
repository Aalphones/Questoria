import type { WorldConfig } from '../models/content.types';
import type { OrderRecipe } from '../models/economy.types';
import type { WorldRules } from '../models/world-actions.types';
import { entryOf, labelOf, type BaseSnapshot, type PlacedView } from './base-view.rules';
import { orderUnits } from './city.rules';
import { orderTimeText, readyText } from './time-text';

/** Aufträge eines Gebäudes, rein und ohne Speicher. Es gibt nichts, was das Warten abkürzt. */

export interface OrderCard {
  readonly recipeId: string;
  readonly name: string;
  readonly image: string | undefined;
  /** Mit dem Zuschlag der Freude, so viel kommt wirklich. */
  readonly yieldText: string;
  readonly timeText: string;
}

export interface OrdersView {
  /** Was gerade läuft. Dann gibt es nichts Neues zu starten. */
  readonly running: string | null;
  readonly cards: readonly OrderCard[];
}

/** `null`, wenn das Haus keine Aufträge kennt oder ohne Straße nichts beginnen kann. */
export function ordersOf(
  config: WorldConfig,
  rules: WorldRules,
  { world, nowMs }: BaseSnapshot,
  { instance, isCutOff }: PlacedView,
): OrdersView | null {
  const recipes = rules.buildings[instance.buildingId]?.levels[instance.level - 1]?.recipes ?? [];
  const order = entryOf(world.orders, instance.id);
  if (order !== undefined) {
    const amount = `${order.units} ${labelOf(rules, 'resources', order.resourceId).name}`;
    const running =
      order.readyAtMs > nowMs
        ? `${amount} in Arbeit. ${readyText(nowMs, order.readyAtMs)}`
        : `${amount} fertig. Im Lager ist dafür noch kein Platz.`;

    return { running, cards: [] };
  }
  if (recipes.length === 0 || isCutOff) return null;

  const names = entryOf(config.economy?.building, instance.buildingId)?.levels[instance.level - 1]?.recipes;
  const cards = recipes.map(({ id, resource_id, units, duration_ms }: OrderRecipe): OrderCard => {
    const resource = labelOf(rules, 'resources', resource_id);

    return {
      recipeId: id,
      name: names?.find((recipe: OrderRecipe) => recipe.id === id)?.name ?? resource.name,
      image: resource.image,
      yieldText: `${orderUnits(world, rules, units)} ${resource.name}`,
      timeText: orderTimeText(nowMs, duration_ms),
    };
  });

  return { running: null, cards };
}
