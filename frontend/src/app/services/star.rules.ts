export const MAX_STARS = 3;

/**
 * Reine Rechnerei ohne Zugriff auf Speicher oder Signale (Plan Meilenstein 3,
 * „Entschieden vor dem Bauen" 2): Anteil der beim ersten Versuch richtig
 * gelösten bewerteten Events. Alle richtig → 3, mindestens die Hälfte → 2,
 * darunter → 1. Reine Bestätigungen schließen die Story ohne Sterne ab.
 */
export function starsForRun(scoredCount: number, correctFirstTryCount: number): number {
  if (scoredCount === 0) {
    return 0;
  }

  const ratio = correctFirstTryCount / scoredCount;

  if (ratio >= 1) {
    return MAX_STARS;
  }

  if (ratio >= 0.5) {
    return 2;
  }

  return 1;
}

/** Fundmodus: ein Stern für den Abschluss und je einer für jeden Knopf, den ein geschaffter Lauf berührt hat. */
export function starsForFinds(touchedButtons: number): number {
  return Math.min(MAX_STARS, 1 + touchedButtons);
}
