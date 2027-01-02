/**
 * Gemeinsames Warnfenster für angekündigte Gefahren (Land und Boot): Ankündigung → Aktivität →
 * optional Kontakt → Ende. Die Darstellung entscheidet nur, wie es aussieht; hier stehen die Zeiten.
 */
export type WarningPhase = 'idle' | 'announced' | 'active' | 'contact' | 'ended';

export interface WarningWindowConfig {
  readonly warnTicks: number;
  readonly activeTicks: number;
  readonly contactTicks?: number;
}

export interface WarningWindowState {
  readonly phase: WarningPhase;
  readonly startedTick: number | null;
  readonly phaseTick: number;
}

export function createWarningWindow(): WarningWindowState {
  return { phase: 'idle', startedTick: null, phaseTick: 0 };
}

/** Ein einmaliger Auslöser startet das Fenster; danach läuft es deterministisch ab. */
export function advanceWarning(state: WarningWindowState, tick: number, config: WarningWindowConfig, triggered: boolean): WarningWindowState {
  if (state.phase === 'ended') return state;
  if (state.phase === 'idle') {
    if (!triggered) return state;
    return { phase: 'announced', startedTick: tick, phaseTick: 0 };
  }
  const started = state.startedTick ?? tick;
  const elapsed = Math.max(0, tick - started);
  if (elapsed < config.warnTicks) return { phase: 'announced', startedTick: started, phaseTick: elapsed };
  if (elapsed < config.warnTicks + config.activeTicks) {
    return { phase: 'active', startedTick: started, phaseTick: elapsed - config.warnTicks };
  }
  const contact = config.contactTicks ?? 0;
  if (elapsed < config.warnTicks + config.activeTicks + contact) {
    return { phase: 'contact', startedTick: started, phaseTick: elapsed - config.warnTicks - config.activeTicks };
  }
  return { phase: 'ended', startedTick: started, phaseTick: elapsed };
}

/** Gefahr ist sichtbar und wirksam, sobald die Ankündigung abgelaufen ist. */
export function isWarningActive(state: WarningWindowState): boolean {
  return state.phase === 'active' || state.phase === 'contact';
}

/** Verbleibende Ticks der Ankündigung; 0 außerhalb der Ankündigung. */
export function warningLead(state: WarningWindowState, config: WarningWindowConfig): number {
  if (state.phase !== 'announced') return 0;
  return Math.max(0, config.warnTicks - state.phaseTick);
}
