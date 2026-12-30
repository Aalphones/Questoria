import { LIGHT_SEQUENCE_MODES } from '../../../models/content.types';
import type { LightSequenceConfig, LightSignal } from '../../../models/content.types';

/** Form, Farbe und Ton hängen an der Stelle des Signals in `signals`. */
const SHAPES = ['circle', 'triangle', 'square', 'diamond', 'hexagon'] as const;
export type LightShape = (typeof SHAPES)[number];

export const DEFAULT_START_LENGTH = 2;

export interface LightSignalView {
  readonly id: string;
  readonly label: string;
  readonly image: string | undefined;
  readonly shape: LightShape;
  readonly toneStep: number;
  readonly sound_asset_id?: string;
  readonly color?: string;
  readonly x?: number;
  readonly y?: number;
  readonly size?: number;
  readonly key?: string;
}

/** Ein Platz der Reihe über den Signalen. */
export interface LightPlace {
  readonly number: number;
  readonly signal: LightSignalView | null;
  readonly isNext: boolean;
}

export function isLightSequenceConfig(config: unknown): config is LightSequenceConfig {
  const candidate = config as Partial<LightSequenceConfig> | null;
  const signals = candidate?.signals;
  const sequence = candidate?.sequence;
  if (
    typeof candidate?.question !== 'string' ||
    (candidate.question_simple !== undefined && typeof candidate.question_simple !== 'string') ||
    (candidate.question_audio_path !== undefined && typeof candidate.question_audio_path !== 'string') ||
    !LIGHT_SEQUENCE_MODES.some((mode: string) => mode === candidate.mode) ||
    !Array.isArray(signals) || signals.length < (candidate.mode==='count_taps' ? 1 : 2) || signals.length > ((candidate.mode === 'repeat' || candidate.mode === 'continue') ? SHAPES.length : 24) ||
    !signals.every(isLightSignal) ||
    !Array.isArray(sequence) || sequence.length < (candidate.mode === 'free_play' ? 0 : ['repeat','continue'].includes(candidate.mode ?? '') ? 3 : 1) || sequence.length > (['repeat','continue'].includes(candidate.mode ?? '') ? 10 : 64)
  ) {
    return false;
  }

  const ids = new Set(signals.map((signal: LightSignal) => signal.id));
  if (ids.size !== signals.length || !sequence.every((id: string) => ids.has(id))) return false;

  const { mode, start_length, hidden } = candidate;
  if (mode === 'repeat') {
    return hidden === undefined &&
      (start_length === undefined || isCount(start_length, sequence.length));
  }
  if (mode === 'continue') return start_length === undefined && isCount(hidden, 3) && sequence.length - hidden >= 3;
  if (start_length !== undefined || hidden !== undefined) return false;
  if (mode === 'count_taps' && signals.length !== 1) return false;
  if (candidate.timing_ms !== undefined &&
      (!Array.isArray(candidate.timing_ms) || candidate.timing_ms.length !== sequence.length || candidate.timing_ms.some((v,i,a) => !Number.isInteger(v) || v < 0 || (i > 0 && v <= a[i-1])))) return false;
  return true;
}

function isCount(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max;
}

function isLightSignal(value: unknown): value is LightSignal {
  if (typeof value !== 'object' || value === null) return false;
  const signal = value as Partial<LightSignal>;
  return typeof signal.id === 'string' && signal.id !== '' &&
    typeof signal.label === 'string' && signal.label.trim() !== '' &&
    (signal.image === undefined || (typeof signal.image === 'string' && signal.image !== ''));
}

export function signalViews(signals: readonly LightSignal[]): readonly LightSignalView[] {
  return signals.map((signal: LightSignal, index: number) => ({
    id: signal.id,
    label: signal.label,
    image: signal.image,
    shape: signal.shape ?? SHAPES[index % SHAPES.length] ?? 'circle',
    toneStep: index % SHAPES.length,
    sound_asset_id: signal.sound_asset_id,
    color: signal.color,
    x: signal.x, y: signal.y, size: signal.size, key: signal.key,
  }));
}

/** `ids` enthält je Platz das sichtbare Signal oder `null`, der erste leere Platz ist dran. */
export function lightPlaces(
  ids: readonly (string | null)[],
  signals: readonly LightSignalView[],
): readonly LightPlace[] {
  const next = ids.indexOf(null);

  return ids.map((id: string | null, index: number) => ({
    number: index + 1,
    signal: signals.find((signal: LightSignalView) => signal.id === id) ?? null,
    isNext: index === next,
  }));
}
