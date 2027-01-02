/**
 * Pure Zeit- und Kamera-Helfer der gemeinsamen Szene. Keine DOM-Abhängigkeit,
 * damit Autorvorschau, Storybook, Dialog und Interaktion dieselbe Uhr teilen.
 */
export interface ClockCue {
  readonly at_ms: number;
  readonly id: string;
}

export interface CrossedCue extends ClockCue {
  readonly index: number;
}

/** Eine Marke wird nur beim Vorwärtsschritt über ihr Intervall ausgelöst. */
export function crossesCue(previous: number, next: number, cue: number): boolean {
  return previous < cue && next >= cue && next > previous;
}

/** Sichtbare Marken des Intervalls (vorherige Position, neue Position], stabil sortiert. */
export function cuesInInterval(cues: readonly ClockCue[], previous: number, next: number): readonly CrossedCue[] {
  if (next <= previous) return [];
  return cues
    .map((cue, index) => ({ at_ms: cue.at_ms, id: cue.id, index }))
    .filter((cue) => crossesCue(previous, next, cue.at_ms))
    .sort((left, right) => left.at_ms - right.at_ms || left.index - right.index);
}

/** Normalisierter Kameraausschwenk aus dem tatsächlich enthaltenen Bildausschnitt. */
export function parallaxPan(
  width: number,
  height: number,
  initial: { x: number; y: number; width: number; height: number },
  current: { x: number; y: number; width: number; height: number },
): { x: number; y: number } {
  return {
    x: (width / 2 - current.x) / Math.max(1, current.width) - (width / 2 - initial.x) / Math.max(1, initial.width),
    y: (height / 2 - current.y) / Math.max(1, current.height) - (height / 2 - initial.y) / Math.max(1, initial.height),
  };
}

/**
 * Eine Szenenuhr je Bühne: Pause, Fortsetzen, Sprung und Wiederherstellung.
 * Der Markenzeiger wandert nur über tatsächlich überschrittene Positionen;
 * Wiederherstellen setzt die Pose direkt und löst keine Marke nach.
 */
export class StageClock {
  private position = 0;
  private cueFrom = -1;
  private consumed = 0;
  private pausedState = false;
  readonly durationMs: number;

  constructor(durationMs: number, private readonly cues: readonly ClockCue[] = []) {
    this.durationMs = Math.max(0, Math.min(120000, Number.isFinite(durationMs) ? durationMs : 0));
  }

  get time(): number {
    return this.position;
  }

  get paused(): boolean {
    return this.pausedState;
  }

  pause(): void {
    this.pausedState = true;
  }

  resume(): void {
    this.pausedState = false;
  }

  /** Fortschritt um eine Bilddauer; in Pause bleibt alles stehen. */
  advance(deltaMs: number): readonly CrossedCue[] {
    if (this.pausedState || !Number.isFinite(deltaMs) || deltaMs <= 0) return [];
    return this.moveTo(this.position + Math.min(100, deltaMs));
  }

  /** Vorwärtssprung auf eine absolute Position; nie rückwärts, nie über das Ende. */
  advanceTo(positionMs: number): readonly CrossedCue[] {
    if (this.pausedState || !Number.isFinite(positionMs)) return [];
    return this.moveTo(positionMs);
  }

  /** Direktes Setzen für Wiederherstellen nach Neuladen oder Skip. */
  restore(positionMs: number): void {
    const next = Number.isFinite(positionMs) ? Math.max(0, Math.min(this.durationMs, positionMs)) : 0;
    this.position = next;
    this.cueFrom = next;
    this.consumed = 0;
    for (const cue of this.cues) {
      if (cue.at_ms <= next) this.consumed += 1;
    }
  }

  /** Sprung zu einer Position ohne Markennachholer. */
  seek(positionMs: number): void {
    this.restore(positionMs);
  }

  reset(): void {
    this.position = 0;
    this.cueFrom = -1;
    this.consumed = 0;
    this.pausedState = false;
  }

  /** Anzahl der bereits überschrittenen Marken (für Diagnose und Vorschau). */
  get consumedCues(): number {
    return this.consumed;
  }

  private moveTo(targetMs: number): readonly CrossedCue[] {
    const next = Math.min(this.durationMs, Math.max(this.position, targetMs));
    if (next <= this.position && this.cueFrom >= next) return [];
    const crossed = cuesInInterval(this.cues, this.cueFrom, next);
    if (next > this.position) this.position = next;
    this.cueFrom = next;
    this.consumed += crossed.length;
    return crossed;
  }
}
