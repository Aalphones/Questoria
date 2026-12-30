import type { Material } from '../../models/economy.types';
import { aggregate, natural } from '../material.rules';

export type Balances = Readonly<Record<string, number>>;
export type DebitResult =
  | { ok: true; resources: Balances }
  | { ok: false; error: 'invalid' }
  | { ok: false; error: 'unknown' | 'insufficient'; id: string };

/** Eine atomare Kostenbuchung. Gleiche Rohstoff-ID wird zusammengefasst, der alte Stand bleibt unverändert. */
export function debit(balance: Balances, rows: readonly Material[], known: (id: string) => boolean): DebitResult {
  const costs = aggregate(rows);
  if (!costs) return { ok: false, error: 'invalid' };
  const resources = { ...balance };
  for (const [id, amount] of costs) {
    if (!known(id)) return { ok: false, error: 'unknown', id };
    const have = Object.hasOwn(resources, id) ? resources[id] : 0;
    if (!natural(have)) return { ok: false, error: 'invalid' };
    if (have < amount) return { ok: false, error: 'insufficient', id };
    Object.defineProperty(resources, id, { value: have - amount, enumerable: true, configurable: true, writable: true });
  }
  return { ok: true, resources };
}
