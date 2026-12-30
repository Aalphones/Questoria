import type { WorldType } from '../models/content.types';

/** Drei eigenständige Welttypen, bestehende Welten sind Abenteuerspiele. */
export function entryStep(type: WorldType | undefined, difficultyChosen = true): string {
  if (type === 'single_game') return 'game';
  if (type === 'hero_rpg') return 'rpg';
  return difficultyChosen ? 'timeline' : 'level';
}

export function worldTypeLabel(type: WorldType | undefined): string {
  if (type === 'single_game') return 'Single-Game';
  if (type === 'hero_rpg') return 'Helden-RPG';
  return 'Abenteuer';
}
