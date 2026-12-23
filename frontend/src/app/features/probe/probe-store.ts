/**
 * Stand des Probestücks, nur in diesem Browser. Bewusste Ausnahme von Critical Rule 4:
 * nichts davon geht in echte Spielstände über.
 */
const STORAGE_KEY = 'questoria.probe.v1';

/** Musik ist an, bis jemand sie ausschaltet. */
export function loadIsMusicOn(): boolean {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');

    if (typeof saved === 'object' && saved !== null && 'isMusicOn' in saved) {
      return saved.isMusicOn !== false;
    }
  } catch {
    // Gesperrter oder beschädigter Speicher: das Spiel startet trotzdem.
  }

  return true;
}

export function saveIsMusicOn(isMusicOn: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ isMusicOn }));
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
  }
}
