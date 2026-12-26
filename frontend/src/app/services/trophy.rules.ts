import type { MapEntry } from '../models/content.types';
import type { WorldRules } from '../models/world-actions.types';
import { missionsOf } from './progress.rules';
import { MAX_STARS } from './star.rules';

/** Trophäen sind die Sterne einer Mission (ADR-057): je bewerteter Mission gibt es drei. */
export interface TrophyTally {
  readonly earned: number;
  readonly total: number;
}

export function trophyTally(
  maps: readonly MapEntry[],
  rules: WorldRules | undefined,
  starsOf: (episodeId: string) => number,
): TrophyTally {
  const rated = maps.flatMap(missionsOf).filter((id: string) => rules?.missions?.[id]?.isRated === true);

  return {
    earned: rated.reduce((sum: number, id: string) => sum + starsOf(id), 0),
    total: rated.length * MAX_STARS,
  };
}
