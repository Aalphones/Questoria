import { isScenePresentation, type ScenePresentation } from './scene-presets';

export type SceneSessionPhase = 'idle' | 'prepare' | 'text' | 'lock' | 'handoff' | 'mechanic' | 'result' | 'disposed';

export interface SceneSessionSnapshot {
  readonly sessionId: string;
  readonly stageRef?: string;
  readonly phase: SceneSessionPhase;
  readonly stepKey: string | null;
  readonly confirmed: Readonly<Record<string, unknown>>;
}

const NEXT_PHASE: Readonly<Record<SceneSessionPhase, readonly SceneSessionPhase[]>> = {
  idle: ['prepare'],
  prepare: ['text', 'lock'],
  text: ['lock'],
  lock: ['handoff'],
  handoff: ['mechanic'],
  mechanic: ['result', 'handoff'],
  result: ['prepare'],
  disposed: [],
};

/**
 * Trägt eine Sitzung über benachbarte Schritte eines Laufs:
 * Vorbereiten → Text und Stimme beenden → gehaltene Eingaben sperren →
 * Kamera und Fokus übergeben → Mechanik aktivieren → auf bestätigtes Ergebnis reagieren.
 * Bestätigte Ausgaben werden genau einmal gebucht; ein Fehlschlag wiederholt ohne doppelte Marke.
 */
export class SceneSession {
  private phase: SceneSessionPhase = 'idle';
  private stepKey: string | null = null;
  private readonly confirmedOutputs = new Map<string, unknown>();
  private generation = 0;

  constructor(readonly sessionId: string, readonly stageRef?: string) {}

  get currentPhase(): SceneSessionPhase {
    return this.phase;
  }

  get currentStep(): string | null {
    return this.stepKey;
  }

  get isDisposed(): boolean {
    return this.phase === 'disposed';
  }

  get epoch(): number {
    return this.generation;
  }

  prepare(stepKey: string): boolean {
    if (this.phase === 'disposed') return false;
    if (this.stepKey !== null && this.stepKey !== stepKey && !NEXT_PHASE[this.phase].includes('prepare') && this.phase !== 'result') {
      return false;
    }
    if (this.phase === 'prepare' && this.stepKey === stepKey) return true;
    this.stepKey = stepKey;
    this.phase = 'prepare';
    this.generation += 1;
    return true;
  }

  advance(to: SceneSessionPhase, stepKey?: string): boolean {
    if (this.phase === 'disposed') return false;
    if (stepKey !== undefined && this.stepKey !== stepKey) return false;
    if (!NEXT_PHASE[this.phase].includes(to)) return false;
    this.phase = to;
    return true;
  }

  /** Text und Stimme beenden die Vorbereitung; danach sind gehaltene Eingaben gesperrt. */
  finishText(stepKey?: string): boolean {
    return this.advance('text', stepKey) && this.advance('lock');
  }

  handoff(stepKey?: string): boolean {
    return this.advance('handoff', stepKey);
  }

  activate(stepKey?: string): boolean {
    return this.advance('mechanic', stepKey);
  }

  /** Ein bestätigtes Ergebnis wird je Ausgabe-ID genau einmal gebucht. */
  confirm(stepKey: string, outputId: string, payload: unknown): boolean {
    if (this.phase === 'disposed' || this.stepKey !== stepKey) return false;
    if (this.phase !== 'mechanic' && this.phase !== 'handoff' && this.phase !== 'lock' && this.phase !== 'text' && this.phase !== 'prepare') return false;
    if (this.confirmedOutputs.has(outputId)) return false;
    this.confirmedOutputs.set(outputId, payload);
    this.phase = 'result';
    return true;
  }

  confirmed(outputId: string): { readonly found: boolean; readonly payload?: unknown } {
    if (!this.confirmedOutputs.has(outputId)) return { found: false };
    return { found: true, payload: this.confirmedOutputs.get(outputId) };
  }

  /** Fehlschlag: zurück in die Mechanik, ohne bestätigte Marken zu wiederholen. */
  retry(stepKey?: string): boolean {
    if (this.phase !== 'result' || (stepKey !== undefined && this.stepKey !== stepKey)) return false;
    this.phase = 'mechanic';
    return true;
  }

  /** Wechsel oder Ende: Handler, Audio und alte Rückrufe werden über die Generation freigegeben. */
  dispose(): void {
    this.phase = 'disposed';
    this.generation += 1;
  }

  snapshot(): SceneSessionSnapshot {
    const snapshot: { sessionId: string; stageRef?: string; phase: SceneSessionPhase; stepKey: string | null; confirmed: Record<string, unknown> } = {
      sessionId: this.sessionId,
      phase: this.phase,
      stepKey: this.stepKey,
      confirmed: Object.fromEntries(this.confirmedOutputs),
    };
    if (this.stageRef !== undefined) snapshot.stageRef = this.stageRef;
    return snapshot;
  }

  /** Reload rekonstruiert aus Sitzung, aktuellem Schritt und bestätigten Ausgaben. */
  static restore(snapshot: SceneSessionSnapshot): SceneSession {
    const session = new SceneSession(snapshot.sessionId, snapshot.stageRef);
    for (const [outputId, payload] of Object.entries(snapshot.confirmed)) session.confirmedOutputs.set(outputId, payload);
    session.phase = snapshot.phase === 'disposed' ? 'idle' : snapshot.phase;
    session.stepKey = snapshot.stepKey;
    if (snapshot.stepKey !== null && session.phase === 'idle') session.phase = 'prepare';
    return session;
  }
}

export interface SessionObservation {
  readonly transition: 'none' | 'same' | 'new' | 'ended';
  readonly session: SceneSession | null;
}

/** Hält eine Sitzung im Episodenlauf über benachbarte Schritte gleicher Sitzung. */
export class SceneSessionKeeper {
  private active: SceneSession | null = null;
  private activeKey: string | null = null;
  private lastIndex: number | null = null;
  private lastRun: string | null = null;

  observe(runId: string, eventIndex: number, presentation: ScenePresentation | undefined): SessionObservation {
    if (!presentation || !isScenePresentation(presentation)) {
      const had = this.active !== null;
      this.disposeActive();
      this.lastIndex = eventIndex;
      this.lastRun = runId;
      return had ? { transition: 'ended', session: null } : { transition: 'none', session: null };
    }
    const sessionId = presentation.session_id ?? presentation.stage_ref ?? presentation.preset;
    const key = `${runId}:${sessionId}`;
    const adjacent = this.lastRun === runId && this.lastIndex !== null && eventIndex === this.lastIndex + 1;
    this.lastRun = runId;
    this.lastIndex = eventIndex;
    if (this.active && this.activeKey === key && adjacent && !this.active.isDisposed) {
      this.active.prepare(`step:${eventIndex}`);
      return { transition: 'same', session: this.active };
    }
    this.disposeActive();
    const session = new SceneSession(sessionId, presentation.stage_ref);
    session.prepare(`step:${eventIndex}`);
    this.active = session;
    this.activeKey = key;
    return { transition: 'new', session };
  }

  get session(): SceneSession | null {
    return this.active;
  }

  dispose(): void {
    this.disposeActive();
    this.lastIndex = null;
    this.lastRun = null;
  }

  private disposeActive(): void {
    this.active?.dispose();
    this.active = null;
    this.activeKey = null;
  }
}
