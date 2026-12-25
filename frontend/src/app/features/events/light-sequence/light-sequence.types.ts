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
    !Array.isArray(signals) || signals.length < 2 || signals.length > SHAPES.length ||
    !signals.every(isLightSignal) ||
    !Array.isArray(sequence) || sequence.length < 3 || sequence.length > 10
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
  return start_length === undefined && isCount(hidden, 3) && sequence.length - hidden >= 3;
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
    shape: SHAPES[index % SHAPES.length] ?? 'circle',
    toneStep: index,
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
