import type { InstructionAudioConfig } from './instruction.types';

/** A single continuous stroke, in the unit square of the drawing surface. */
export type GesturePoint = readonly [number, number];

export interface GestureShape {
  readonly path: readonly GesturePoint[];
  readonly additional_paths?: readonly (readonly GesturePoint[])[];
  readonly guide?: 'trace' | 'memory' | 'faint';
  readonly anchored?: boolean;
  readonly coverage?: number;
  readonly max_size?: number;
  readonly tolerance?: number;
  readonly min_size?: number;
  readonly ordered?: boolean;
  readonly direction?: boolean;
  readonly alternative?: boolean;
}

export type SceneMagicEffect =
  | { readonly kind: 'light'; readonly x?: number; readonly y?: number }
  | { readonly kind: 'reveal'; readonly sprite: string; readonly x?: number; readonly y?: number };

export type PlatformerMagicEffect =
  | { readonly kind: 'light' }
  | { readonly kind: 'bridge'; readonly cells: readonly { readonly column: number; readonly row: number }[] };

export interface GestureSpell<Effect = SceneMagicEffect | PlatformerMagicEffect> extends GestureShape {
  readonly id: string;
  readonly label: string;
  readonly effect: Effect;
  /** Existing world sound, without new audio assets. */
  readonly sound?: 'collect' | 'gate_right' | 'mission_done';
}

export type GestureConfig = GestureSpell<SceneMagicEffect> & InstructionAudioConfig;
export type PlatformerSpell = GestureSpell<PlatformerMagicEffect> & { readonly at: number };
