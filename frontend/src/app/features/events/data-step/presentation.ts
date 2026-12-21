import type { MissionData } from '../../../models/dynamic-data.types';
import { formatDataValue, resolveBindings } from '../../../services/data-context';

export interface Face {
  items: { text: string; simple?: string; image?: string; hidden?: boolean }[];
  layout?: 'single' | 'row' | 'grid' | 'cards';
  font?: 'body' | 'heading';
  size?: 'normal' | 'large';
  palette?: 'paper' | 'moss' | 'alternate';
  gap?: 'compact' | 'wide';
  frame?: boolean;
  background?: string;
  sound?: string;
  button?: string;
}

export interface Presentation {
  visible: Face;
  covered?: Face;
  trigger: 'automatic' | 'confirmation' | 'successful_interaction' | 'delay';
  animation?: 'none' | 'fade' | 'flip' | 'spin' | 'pop';
  step?: number;
  delay_ms?: number;
}

export interface DisplayData {
  presentation: Presentation;
  draw?: MissionData;
}

function asset(value: unknown, role: string): string | undefined {
  if (value === undefined) return undefined;
  const ref = (value as { $asset?: { role: string; id: string } }).$asset;
  if (!ref || ref.role !== role || !ref.id || ['.', '..'].includes(ref.id)) {
    throw new Error('Unpassender Medienverweis');
  }
  return ref.id;
}

function face(source: unknown): Face {
  const value = source as Face;
  if (!value.items?.length || (value.layout === 'single' && value.items.length !== 1))
    throw new Error('Anzahl der Felder prüfen');
  return {
    ...value,
    background: asset(value.background, 'background'),
    sound: value.items.some(item => item.hidden) ? undefined : asset(value.sound, 'voice'),
    items: value.items.map(item => ({
      ...item, text: formatDataValue(item.text, 'text'), image: asset(item.image, 'answer'),
    })),
  };
}

export function presentation(raw: unknown, data: MissionData, generated = false): DisplayData {
  const config = resolveBindings(raw, data.context) as Presentation;
  if (!['automatic', 'confirmation', 'successful_interaction', 'delay'].includes(config.trigger) ||
      (config.trigger === 'delay' && (!Number.isSafeInteger(config.delay_ms) ||
        Number(config.delay_ms) < 1 || Number(config.delay_ms) > 2147483647)) ||
      (config.trigger === 'successful_interaction' && !Number.isSafeInteger(config.step))) {
    throw new Error('Auslöser prüfen');
  }
  return {
    presentation: {
      ...config, visible: face(config.visible),
      covered: config.covered ? face(config.covered) : undefined,
    },
    ...(generated ? { draw: data } : {}),
  };
}
