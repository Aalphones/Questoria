import {motionId} from '../../../services/motion/motion';
import { RewardConfig } from '../../../models/content.types';

const FIELDS = ['card_id', 'reward_id', 'choice'];

function isId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isIdList(value: unknown): boolean {
  return value === undefined || (Array.isArray(value) && value.length > 0 && value.every(isId));
}

/** Ohne Verweis bleibt das Ereignis eine reine Anzeige. Höchstens eine Vergabeart ist gesetzt. */
export function isRewardConfig(config: unknown): config is RewardConfig {
  if (typeof config !== 'object' || config === null || Array.isArray(config)) {
    return false;
  }

  const { card_id: cardId, reward_id: rewardId, choice, presentation } = config as Record<string, unknown>;
  if (FIELDS.filter((field: string) => (config as Record<string, unknown>)[field] !== undefined).length > 1) {
    return false;
  }
  if ((config as Record<string,unknown>)['motion_id'] !== undefined && !motionId((config as Record<string,unknown>)['motion_id'])) return false;
  if (presentation !== undefined && presentation !== 'chest' && presentation !== 'booster' && presentation !== 'spotlight') return false;
  if (cardId !== undefined && !isId(cardId)) return false;
  if (rewardId !== undefined && !isId(rewardId)) return false;
  if (choice === undefined) return true;
  if (typeof choice !== 'object' || choice === null || Array.isArray(choice)) return false;

  const { card_ids: cards, reward_ids: rewards, pick, exclude_owned: exclude } = choice as Record<string, unknown>;
  return (
    isIdList(cards) &&
    isIdList(rewards) &&
    (cards !== undefined || rewards !== undefined) &&
    (pick === undefined || pick === 'random' || pick === 'listed') &&
    (exclude === undefined || typeof exclude === 'boolean')
  );
}
