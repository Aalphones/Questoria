import type { MissionData } from '../../../models/dynamic-data.types';
import { formatDataValue, resolveBindings } from '../../../services/data-context';

/** Eine Ebene des Bildstapels. Position und Breite in Prozent der gemeinsamen Bezugsfläche. */
export interface Layer {
  image: string;
  x: number;
  y: number;
  width: number;
  opacity: number;
  label?: string;
}

/** Medienrollen, aus denen ein Bildstapel besteht. Sprachaufnahmen und Erfolgssymbole gehören nicht dazu. */
const LAYER_ROLES: readonly string[] = ['sprite', 'illustration', 'prop', 'answer', 'background'];
const MAX_LAYERS = 12;
const DEFAULT_ASPECT_RATIO = 16 / 9;

export interface Face {
  items: { text: string; simple?: string; image?: string; hidden?: boolean }[];
  /** Nur bei `layered_image`, bereits nach `z_index` und Listenreihenfolge geordnet: die letzte liegt oben. */
  layers?: Layer[];
  /** Seitenverhältnis (Breite durch Höhe) der Bezugsfläche eines Bildstapels. */
  aspect_ratio?: number;
  layout?: 'single' | 'row' | 'grid' | 'cards' | 'layered_image';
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

function bounded(value: unknown, min: number, max: number, fallback: number, isInteger = false): number {
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max ||
      (isInteger && !Number.isInteger(value))) {
    throw new Error('Wert der Bildebene prüfen');
  }
  return value;
}

function layerImage(value: unknown): string {
  const ref = (value as { $asset?: { role: string; id: string } } | undefined)?.$asset;
  if (!ref || !LAYER_ROLES.includes(ref.role) || !ref.id || ['.', '..'].includes(ref.id)) {
    throw new Error('Unpassender Medienverweis');
  }
  return ref.id;
}

/**
 * Alle Ebenen teilen eine Bezugsfläche. Position und Breite bleiben Prozentwerte, deshalb ergeben dieselben
 * Eingaben auf jeder Bildschirmgröße dieselbe Anordnung. Bei gleichem `z_index` liegt der spätere Eintrag oben.
 */
function stack(source: unknown): Layer[] {
  if (!Array.isArray(source) || !source.length || source.length > MAX_LAYERS) {
    throw new Error('Anzahl der Bildebenen prüfen');
  }
  return source
    .map((entry: Record<string, unknown>, index: number) => ({
      index,
      z: bounded(entry['z_index'], -100, 100, 0, true),
      layer: {
        image: layerImage(entry['image']),
        x: bounded(entry['x'], 0, 100, 50),
        y: bounded(entry['y'], 0, 100, 50),
        width: bounded(entry['scale'], 0.05, 4, 1) * 100,
        opacity: bounded(entry['opacity'], 0, 1, 1),
        ...(typeof entry['label'] === 'string' ? { label: entry['label'] } : {}),
      },
    }))
    .sort((a, b) => a.z - b.z || a.index - b.index)
    .map(({ layer }) => layer);
}

function face(source: unknown): Face {
  const value = source as Face & { layers?: unknown };
  const isStacked = value.layout === 'layered_image';
  if (isStacked !== (value.layers !== undefined)) throw new Error('Bildebenen nur mit layered_image');
  const items = value.items ?? [];
  if (isStacked && items.length) throw new Error('Bildebenen und Felder schließen sich aus');
  if ((!isStacked && !items.length) || (value.layout === 'single' && items.length !== 1))
    throw new Error('Anzahl der Felder prüfen');
  return {
    ...value,
    ...(isStacked
      ? { layers: stack(value.layers), aspect_ratio: bounded(value.aspect_ratio, 0.5, 3, DEFAULT_ASPECT_RATIO) }
      : {}),
    background: asset(value.background, 'background'),
    sound: items.some(item => item.hidden) ? undefined : asset(value.sound, 'voice'),
    items: items.map(item => ({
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
