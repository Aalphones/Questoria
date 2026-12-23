import { STEP_SECONDS } from './physics';

/** Mehr Zeit wird je Bild nicht nachgeholt: nach einem Aussetzer läuft das Spiel weiter, statt zu springen. */
const MAX_FRAME_SECONDS = 0.1;

/** Fängt Rundungsreste auf, damit 60 Bilder je Sekunde genau einen Schritt je Bild ergeben. */
const ROUNDING_SECONDS = 1e-6;

/** Zerlegt beliebig lange Bilder in gleiche Rechenschritte. */
export class FixedStepClock {
  private pendingSeconds = 0;

  /**
   * Ruft `runStep` für jeden fälligen Schritt auf und liefert, wie weit das Bild
   * zwischen dem vorletzten und dem letzten Schritt liegt (0 bis 1).
   */
  advance(frameSeconds: number, runStep: () => void): number {
    this.pendingSeconds += Math.min(Math.max(frameSeconds, 0), MAX_FRAME_SECONDS);

    while (this.pendingSeconds >= STEP_SECONDS - ROUNDING_SECONDS) {
      this.pendingSeconds = Math.max(this.pendingSeconds - STEP_SECONDS, 0);
      runStep();
    }

    return this.pendingSeconds / STEP_SECONDS;
  }

  reset(): void {
    this.pendingSeconds = 0;
  }
}
