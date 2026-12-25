import type { MemoryConfig, MemoryPair } from '../../../models/content.types';
import { formatDataValue } from '../../../services/data-context';

export interface MemoryCard {
  readonly id: number;
  readonly partnerId: number;
  readonly pairNumber: number;
  readonly text: string;
  readonly image?: string;
}

export function isMemoryConfig(config: unknown): config is MemoryConfig {
  const candidate = config as Partial<MemoryConfig> | null;
  const pairs = candidate?.pairs;
  if (
    typeof candidate?.question !== 'string' ||
    (candidate.question_simple !== undefined && typeof candidate.question_simple !== 'string') ||
    (candidate.question_audio_path !== undefined && typeof candidate.question_audio_path !== 'string') ||
    (candidate.speak_cards !== undefined && typeof candidate.speak_cards !== 'boolean') ||
    !Array.isArray(pairs) || pairs.length < 3 || pairs.length > 8 || !pairs.every(isMemoryPair)
  ) {
    return false;
  }

  const owners = new Map<string, number>();
  return memoryCards(pairs).every((card: MemoryCard) => {
    const keys = [
      ...(card.text ? ['text:' + card.text.trim().toLowerCase()] : []),
      ...(card.image === undefined ? [] : ['image:' + card.image]),
    ];
    return keys.every((key: string) => {
      const owner = owners.get(key);
      owners.set(key, card.pairNumber);
      return owner === undefined || owner === card.pairNumber;
    });
  });
}

function isMemoryPair(value: unknown): value is MemoryPair {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const pair = value as MemoryPair;
  return (pair.first !== undefined || pair.first_image !== undefined) &&
    [pair.first, pair.second].every((text: unknown) =>
      text === undefined || (typeof text === 'string' && text.trim() !== '') ||
      (typeof text === 'number' && Number.isFinite(text)),
    ) &&
    [pair.first_image, pair.second_image].every((image: unknown) =>
      image === undefined || (typeof image === 'string' && image.trim() !== ''),
    );
}

export function memoryCards(pairs: readonly MemoryPair[]): readonly MemoryCard[] {
  return pairs.flatMap((pair: MemoryPair, index: number) => {
    const id = 2 * index;
    const pairNumber = index + 1;
    const first = cardFace(pair.first, pair.first_image);
    const second = pair.second === undefined && pair.second_image === undefined
      ? first
      : cardFace(pair.second, pair.second_image);
    return [
      { id, partnerId: id + 1, pairNumber, ...first },
      { id: id + 1, partnerId: id, pairNumber, ...second },
    ];
  });
}

function cardFace(text: string | number | undefined, image?: string): Pick<MemoryCard, 'text' | 'image'> {
  return {
    text: text === undefined ? '' : formatDataValue(text, '/pairs'),
    ...(image === undefined ? {} : { image }),
  };
}

export function isMistake(first: MemoryCard, second: MemoryCard, seen: readonly number[]): boolean {
  return first.id !== second.id && first.partnerId !== second.id && seen.includes(first.partnerId);
}

export function memoryColumns(count: number, width: number, height: number, gap: number, minWidth: number): number {
  const maxColumns = Math.min(8, count, Math.max(1, Math.floor((width + gap) / (minWidth + gap))));
  if (width <= 6 * minWidth) return Math.min(4, maxColumns);

  let best = Math.min(3, maxColumns);
  let bestSize = 0;
  for (let columns = best; columns <= maxColumns; columns++) {
    const rows = Math.ceil(count / columns);
    const size = Math.min((width + gap) / columns, (height + gap) / rows);
    if (size > bestSize) {
      bestSize = size;
      best = columns;
    }
  }
  return best;
}
