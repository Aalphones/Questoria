/** Population is shared, independent of the building's visual style or originating world. */
export function populationPool(residents: Iterable<number>, jobs: Iterable<number>) {
  let total = 0,
    assigned = 0;
  for (const n of residents) total += n;
  for (const n of jobs) assigned += n;
  const balance = total - assigned;
  return { total, assigned, free: Math.max(0, balance), shortage: Math.max(0, -balance), balance };
}
export interface HousingArchetype {
  width: number;
  height: number;
  road: boolean;
  water: boolean;
  tiers: readonly { residents: number; workers: number; joy: number }[];
}
export function housingArchetypeKey(h: HousingArchetype): string {
  return JSON.stringify([
    h.width,
    h.height,
    h.road,
    h.water,
    h.tiers.map((t) => [t.residents, t.workers, t.joy]),
  ]);
}
