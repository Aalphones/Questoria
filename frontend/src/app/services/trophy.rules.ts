import type { MapEntry } from '../models/content.types';
import type { MissionRule, WorldRules } from '../models/world-actions.types';
import type { WorldProgress } from '../models/world-progress.types';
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

/** Quittung je erreichter Trophäe. Jeder Abschluss schreibt sie für alle bis zum Bestwert. */
export function trophyReceipt(worldId: string, episodeId: string, trophy: number): string {
  return JSON.stringify([worldId, episodeId, 'trophy', trophy]);
}

/** Die einmaligen Pakete dieser Trophäe. Die erste hat keine eigenen, sie ist der Abschluss selbst. */
export function trophyRewardIds(mission: MissionRule | undefined, trophy: number): readonly string[] {
  if (trophy === 2) return mission?.second_trophy_reward_ids ?? [];
  if (trophy === 3) return mission?.third_trophy_reward_ids ?? [];

  return [];
}

export function allTrophyRewardIds(mission: MissionRule | undefined): readonly string[] {
  return [...trophyRewardIds(mission, 2), ...trophyRewardIds(mission, 3)];
}

/**
 * Trophäenpakete, die hier sicher noch zu holen sind. Der Weltstand kennt keine Sterne: Ein Abschluss
 * ohne jede Trophäenquittung ist älter als sie, dort bleibt offen, was schon erreicht wurde.
 */
export function openTrophyRewardIds(
  worldId: string,
  episodeId: string,
  mission: MissionRule,
  world: WorldProgress,
): readonly string[] {
  const has = (trophy: number): boolean => world.receipts.includes(trophyReceipt(worldId, episodeId, trophy));
  if (world.completedMissions.includes(episodeId) && !has(1)) return [];

  return [2, 3].flatMap((trophy: number) => (has(trophy) ? [] : trophyRewardIds(mission, trophy)));
}
