/** Dauer und Fertigzeit von Aufträgen in Worten, nach der Uhr des Geräts. */

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const EVENING_HOUR = 17;
const MORNING_HOUR = 11;

function counted(count: number, one: string, many: string): string {
  return count === 1 ? `in ${one}` : `in ${count} ${many}`;
}

/** Ganze Kalendertage von `fromMs` bis `toMs`. */
function daysBetween(fromMs: number, toMs: number): number {
  const startOfDay = (ms: number): number => new Date(ms).setHours(0, 0, 0, 0);

  return Math.round((startOfDay(toMs) - startOfDay(fromMs)) / (24 * HOUR_MS));
}

/** So lange dauert es: „in 5 Minuten“, „bis heute Abend“, „bis morgen früh“. */
export function orderTimeText(nowMs: number, durationMs: number): string {
  if (durationMs < MINUTE_MS) {
    return counted(Math.max(1, Math.round(durationMs / 1000)), 'einer Sekunde', 'Sekunden');
  }
  if (durationMs < HOUR_MS) {
    return counted(Math.round(durationMs / MINUTE_MS), 'einer Minute', 'Minuten');
  }
  const readyAtMs = nowMs + durationMs;
  const days = daysBetween(nowMs, readyAtMs);
  const hour = new Date(readyAtMs).getHours();
  if (days === 0 && hour >= EVENING_HOUR) return 'bis heute Abend';
  if (days === 1) return hour < MORNING_HOUR ? 'bis morgen früh' : 'bis morgen';

  return counted(Math.round(durationMs / HOUR_MS), 'einer Stunde', 'Stunden');
}

/** Wann ein laufender Auftrag fertig ist, mit Uhrzeit. */
export function readyText(nowMs: number, readyAtMs: number): string {
  const ready = new Date(readyAtMs);
  const time = ready.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const days = daysBetween(nowMs, readyAtMs);
  if (days === 0) return `Fertig um ${time} Uhr.`;
  if (days === 1) return `Fertig morgen um ${time} Uhr.`;

  return `Fertig am ${ready.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })} um ${time} Uhr.`;
}
