import type { Requirement } from '../models/economy.types';
import type { WorldRules } from '../models/world-actions.types';
import type { WorldProgress } from '../models/world-progress.types';
import { natural } from './material.rules';

export function baseLevel(world: WorldProgress, rules: WorldRules): number {
  return world.base.buildings.find((b) => b.buildingId === rules.base?.hq.building_id)?.level ?? 0;
}

export function ownsItem(world: WorldProgress, itemId: string): boolean {
  return Object.hasOwn(world.items, itemId) && world.items[itemId] > 0;
}

export function meets(world: WorldProgress, rules: WorldRules, condition: Requirement): boolean {
  switch (condition.type) {
    case 'all':
      return condition.conditions.every((child) => meets(world, rules, child));
    case 'any':
      return condition.conditions.some((child) => meets(world, rules, child));
    case 'blueprint_owned':
      return world.blueprints.includes(condition.blueprint_id);
    case 'item_owned':
      return ownsItem(world, condition.item_id);
    case 'mission_completed':
      return world.completedMissions.includes(condition.episode_id);
    case 'base_level_at_least':
      return natural(condition.level) && baseLevel(world, rules) >= condition.level;
    case 'building_level_at_least':
      return (
        natural(condition.level) &&
        world.base.buildings.some(
          (b) => b.buildingId === condition.building_id && b.level >= condition.level,
        )
      );
    default:
      return false;
  }
}
