import { RewardConfig } from '../../../models/content.types';

/** Ohne Kartenverweis bleibt das Ereignis eine reine Anzeige. */
export function isRewardConfig(config: unknown): config is RewardConfig {
  if (typeof config !== 'object' || config === null) {
    return false;
  }

  const cardId = (config as Partial<RewardConfig>).card_id;

  return cardId === undefined || (typeof cardId === 'string' && cardId.trim().length > 0);
}
