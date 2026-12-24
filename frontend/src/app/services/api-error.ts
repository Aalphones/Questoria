import { HttpErrorResponse } from '@angular/common/http';

export function errorStatus(error: unknown): number | null {
  if (error instanceof HttpErrorResponse) return error.status;
  return null;
}

/** Text für den Menschen: Bei 409, 413 und 422 sagt der Server selbst, woran es liegt. */
export function apiError(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;
  if (error.status === 0) return 'Keine Verbindung. Prüfe dein Netz und versuche es noch einmal.';
  if (error.status === 409 || error.status === 413 || error.status === 422) {
    const body: { error?: { message?: unknown } } | null = error.error;
    if (typeof body?.error?.message === 'string') return body.error.message;
  }
  return fallback;
}
