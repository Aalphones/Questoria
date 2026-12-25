import type { PictureSequence, WorldConfig } from '../models/content.types';
import type { CelebrationKind } from '../models/world-actions.types';
import { isAreaCompleted, isOptionalMission, missionsOf } from './progress.rules';

export interface MissionOutcome {
  readonly episodeId: string;
  readonly isFirst: boolean;
  readonly stars: number;
  readonly previousStars: number;
}

/**
 * Ein Abschluss bekommt genau eine Feier, und zwar die bedeutendste: geschafftes Gebiet, erster
 * Abschluss, neuer Bestwert, Wiederholung. `isCompleted` kennt diesen Abschluss schon.
 */
export function celebrationFor(
  world: WorldConfig,
  outcome: MissionOutcome,
  isCompleted: (episodeId: string) => boolean,
): PictureSequence | null {
  const sequences = world.economy?.mission[outcome.episodeId]?.celebration;
  if (sequences === undefined) return null;

  const id = candidates(world, outcome, isCompleted)
    .map((kind: CelebrationKind) => sequences[kind])
    .find((entry: string | undefined): entry is string => entry !== undefined);

  return id === undefined ? null : (world.economy?.animation?.[id] ?? null);
}

/** Die passende Variante zuerst, danach ihr Rückfall. */
function candidates(
  world: WorldConfig,
  { episodeId, isFirst, stars, previousStars }: MissionOutcome,
  isCompleted: (episodeId: string) => boolean,
): readonly CelebrationKind[] {
  if (isFirst) {
    const map = world.maps.find((entry) => missionsOf(entry).includes(episodeId));
    const closesArea =
      map !== undefined &&
      !isOptionalMission(world, episodeId) &&
      isAreaCompleted(world, map, isCompleted);

    return closesArea ? ['area', 'first', 'base'] : ['first', 'base'];
  }

  return stars > previousStars ? ['record', 'base'] : ['repeat', 'base'];
}
