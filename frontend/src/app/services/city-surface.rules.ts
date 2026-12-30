import type { CitySurfaceFamily } from './city-view.rules';

export const CITY_SURFACES = ['groundImage', 'roadImage', 'waterImage', 'shoreImage'] as const;

export interface CitySurfaceSource {
  readonly worldId: string;
  readonly ground: CitySurfaceFamily;
  readonly hashes?: Readonly<Record<string, string>>;
  /** Der unveränderliche Galaxieplatz entscheidet Gleichstände, nie der Einstieg oder die Grundstückslage. */
  readonly galaxySlot: number;
  readonly hasAuthoredWater: boolean;
}

/**
 * Vollständige Materialfamilien gewinnen vor unvollständigen. Bei Gleichstand ist die von
 * mehreren Welten benutzte identische Familie vorzuziehen (gleiche Prüfsummen, nicht Dateinamen).
 * So ersetzt ein einzelner Testbezirk mit eigenen Bildern nicht die gemeinsam genutzten Beläge.
 */
export function surfaceOrder<T extends CitySurfaceSource>(sources: readonly T[]): T[] {
  const count = (source: T): number => CITY_SURFACES.filter((key) => source.ground[key] !== undefined).length;
  const signature = (source: T): string => JSON.stringify(CITY_SURFACES.map((key) => {
    const id = source.ground[key];
    return id === undefined ? null : source.hashes?.[id] ?? [source.worldId, id];
  }));
  const counts = new Map<string, number>();
  for (const source of sources) {
    const key = signature(source);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...sources].sort((one, other) =>
    count(other) - count(one)
    || (counts.get(signature(other)) ?? 0) - (counts.get(signature(one)) ?? 0)
    || Number(other.hasAuthoredWater) - Number(one.hasAuthoredWater)
    || one.galaxySlot - other.galaxySlot
    || one.worldId.localeCompare(other.worldId),
  );
}
