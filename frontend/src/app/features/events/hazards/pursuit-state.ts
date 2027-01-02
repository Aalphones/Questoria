import type { Vec2 } from '../../../services/physics/physics-types';

/**
 * Gemeinsamer Verfolgungszustand: Sichtkontakt → Verfolgung, Sichtverlust → letzter gesehener Ort
 * → Suche → erneuter Kontakt oder Rückzug. Land und Wasser nutzen dieselben Übergänge.
 */
export type PursuitMode = 'idle' | 'pursuit' | 'search' | 'return';

export interface PursuitConfig {
  readonly searchTicks: number;
}

export interface PursuitMemory {
  readonly mode: PursuitMode;
  readonly lastSeen: Vec2 | null;
  readonly searchLeft: number;
  readonly seenTick: number | null;
}

export interface PursuitObservation {
  readonly tick: number;
  readonly sees: boolean;
  readonly target: Vec2;
}

export function createPursuitState(): PursuitMemory {
  return { mode: 'idle', lastSeen: null, searchLeft: 0, seenTick: null };
}

export function stepPursuit(state: PursuitMemory, config: PursuitConfig, observation: PursuitObservation): PursuitMemory {
  if (observation.sees) {
    return { mode: 'pursuit', lastSeen: observation.target, searchLeft: config.searchTicks, seenTick: observation.tick };
  }
  if (state.mode === 'idle' || state.mode === 'return') {
    return state;
  }
  if (state.mode === 'pursuit') {
    return { mode: 'search', lastSeen: state.lastSeen, searchLeft: config.searchTicks, seenTick: state.seenTick };
  }
  const left = Math.max(0, state.searchLeft - 1);
  if (left === 0) return { mode: 'return', lastSeen: null, searchLeft: 0, seenTick: state.seenTick };
  return { mode: 'search', lastSeen: state.lastSeen, searchLeft: left, seenTick: state.seenTick };
}

/** Zielpunkt des Verfolgers je Zustand: verfolgen, letzter Ort, suchen, Zuhause. */
export function pursuitTarget(state: PursuitMemory, target: Vec2, home: Vec2): Vec2 {
  if (state.mode === 'pursuit') return target;
  if (state.mode === 'search') return state.lastSeen ?? home;
  if (state.mode === 'return') return home;
  return home;
}
