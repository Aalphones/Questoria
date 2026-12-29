import type { BuildingSpot } from '../models/economy.types';
import type { BuildingInstance, WorldProgress } from '../models/world-progress.types';
import type { Cell } from './city.rules';

/** Ein laufender Umbau: nur was angefasst wurde. `null` heißt: liegt im Inventar. Gebucht ist noch nichts. */
export type CityDraft = ReadonlyMap<string, Cell | null>;

export interface DraftMoves {
  readonly moves: readonly BuildingSpot[];
  readonly store: readonly string[];
  readonly place: readonly BuildingSpot[];
}

/** Die Welt, wie sie nach dem Umbau aussähe. Grundlage der Anzeige und der Platzprüfung. */
export function draftedWorld(world: WorldProgress, draft: CityDraft): WorldProgress {
  if (draft.size === 0) return world;
  const buildings: BuildingInstance[] = [];
  const stored: BuildingInstance[] = [];
  const sort = (building: BuildingInstance, isOnMap: boolean): void => {
    const spot = draft.get(building.id);
    if (spot === null) stored.push(building);
    else if (spot !== undefined) buildings.push({ ...building, ...spot });
    else (isOnMap ? buildings : stored).push(building);
  };
  for (const building of world.base.buildings) sort(building, true);
  for (const building of world.stored ?? []) sort(building, false);
  // Ein eingelagertes Gebäude stellt nichts mehr her.
  const production = { ...world.production };
  const orders = { ...world.orders };
  for (const { id } of stored) {
    delete production[id];
    delete orders[id];
  }

  return { ...world, base: { buildings }, stored, production, orders };
}

/** Was der Zug `rearrange` schreiben muss. Leer, wenn alles wieder an seinem Platz steht. */
export function draftMoves(world: WorldProgress, draft: CityDraft): DraftMoves {
  const onMap = new Map(world.base.buildings.map((building) => [building.id, building]));
  const moves: BuildingSpot[] = [];
  const store: string[] = [];
  const place: BuildingSpot[] = [];
  for (const [id, spot] of draft) {
    const before = onMap.get(id);
    if (spot === null) {
      if (before) store.push(id);
    } else if (!before) place.push({ id, x: spot.x, y: spot.y });
    else if (before.x !== spot.x || before.y !== spot.y) moves.push({ id, x: spot.x, y: spot.y });
  }

  return { moves, store, place };
}
