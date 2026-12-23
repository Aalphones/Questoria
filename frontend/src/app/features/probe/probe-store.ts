import { TUNING_NAMES, TuningName } from '../events/platformer/physics';

/**
 * Stand des Probestücks, nur in diesem Browser. Bewusste Ausnahme von Critical Rule 4:
 * nichts davon geht in echte Spielstände über.
 */
const STORAGE_KEY = 'questoria.probe.v1';

const DEFAULT_TUNING: TuningName = 'flott';

export function loadTuning(): TuningName {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');

    if (typeof saved === 'object' && saved !== null && 'tuning' in saved) {
      return TUNING_NAMES.find((name: TuningName) => name === saved.tuning) ?? DEFAULT_TUNING;
    }
  } catch {
    // Gesperrter oder beschädigter Speicher: das Spiel startet trotzdem.
  }

  return DEFAULT_TUNING;
}

export function saveTuning(tuning: TuningName): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ tuning }));
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
  }
}
