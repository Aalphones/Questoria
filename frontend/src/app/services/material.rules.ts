import type { Material } from '../models/economy.types';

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
