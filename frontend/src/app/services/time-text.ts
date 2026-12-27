/** Fertigzeiten in Worten, nach der Uhr des Geräts. */

const HOUR_MS = 3_600_000;

/** Ganze Kalendertage von `fromMs` bis `toMs`. */
function daysBetween(fromMs: number, toMs: number): number {
  const startOfDay = (ms: number): number => new Date(ms).setHours(0, 0, 0, 0);

  return Math.round((startOfDay(toMs) - startOfDay(fromMs)) / (24 * HOUR_MS));
}

/** Wann etwas fertig ist, mit Uhrzeit. */
export function readyText(nowMs: number, readyAtMs: number): string {
  const ready = new Date(readyAtMs);
  const time = ready.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const days = daysBetween(nowMs, readyAtMs);
  if (days === 0) return `Fertig um ${time} Uhr.`;
  if (days === 1) return `Fertig morgen um ${time} Uhr.`;

  return `Fertig am ${ready.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })} um ${time} Uhr.`;
}
