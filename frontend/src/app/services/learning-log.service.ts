import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { finalize, takeUntil } from 'rxjs';

import type { LearningReport } from '../models/learning.types';
import { AuthService } from './auth.service';
import { DraftPreviewService } from './draft-preview.service';
import { GameStateService } from './game-state.service';

const STORAGE_KEY = 'questoria.learning.v1';
const MAX_OPEN_RESULTS = 200;
/** Meldungen ohne Ergebnis zählen nicht als Ergebnis und brauchen eine eigene Grenze. */
const MAX_OPEN_REPORTS = 250;

interface QueuedReport {
  readonly id: string;
  readonly report: LearningReport;
}

/** Offene Meldungen je Profil, älteste zuerst. */
type Queues = Readonly<Record<string, readonly QueuedReport[]>>;

/**
 * Meldet Ergebnisse je Aufgabe an den Server. Jede Meldung liegt zuerst im Browser-Speicher und
 * verlässt ihn erst mit der Bestätigung. Der Server nimmt Wiederholungen wirkungslos an. Die
 * Warteschlange wird bei jedem Zugriff frisch gelesen, damit ein zweiter Tab nichts überschreibt.
 */
@Service()
export class LearningLogService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly gameState = inject(GameStateService);
  private readonly preview = inject(DraftPreviewService);
  private readonly localStorage = inject(DOCUMENT).defaultView?.localStorage;

  private readonly inFlight = new Set<string>();

  add(report: LearningReport): void {
    const profileId = this.gameState.activeProfileId();

    if (profileId === null || this.preview.active()) return;

    const queued: QueuedReport = { id: crypto.randomUUID(), report };
    this.write(profileId, trimmed([...this.queueOf(profileId), queued]));
    this.flush();
  }

  /** Schickt alles Offene des aktiven Profils, auch was früher nicht ankam. */
  flush(): void {
    const profileId = this.gameState.activeProfileId();

    if (profileId === null || this.preview.active()) return;

    for (const queued of this.queueOf(profileId)) {
      this.send(profileId, queued);
    }
  }

  private send(profileId: number, { id, report }: QueuedReport): void {
    if (this.inFlight.has(id)) return;

    this.inFlight.add(id);
    this.http
      .post<{ ok: boolean }>(`/api/profiles/${profileId}/learning-results`, report)
      .pipe(
        takeUntil(this.auth.sessionChanged$),
        finalize(() => this.inFlight.delete(id)),
      )
      .subscribe({
        next: () => this.drop(profileId, id),
        error: (error: unknown) => {
          if (error instanceof HttpErrorResponse && error.status === 422) {
            console.warn('Der Server nimmt ein Lernergebnis nicht an, verwerfe es.');
            this.drop(profileId, id);
          }
        },
      });
  }

  private drop(profileId: number, id: string): void {
    this.write(
      profileId,
      this.queueOf(profileId).filter((queued: QueuedReport) => queued.id !== id),
    );
  }

  private queueOf(profileId: number): readonly QueuedReport[] {
    return this.read()[profileId] ?? [];
  }

  private read(): Queues {
    try {
      const value: unknown = JSON.parse(this.localStorage?.getItem(STORAGE_KEY) ?? '{}');

      return isQueues(value) ? value : {};
    } catch {
      console.warn('Offene Lernergebnisse im Browser-Speicher sind beschädigt, verwerfe sie.');

      return {};
    }
  }

  private write(profileId: number, queue: readonly QueuedReport[]): void {
    try {
      this.localStorage?.setItem(STORAGE_KEY, JSON.stringify({ ...this.read(), [profileId]: queue }));
    } catch {
      // Ein voller Speicher darf das Spiel nicht stören.
      console.warn('Lernergebnis ließ sich nicht vormerken.');
    }
  }
}

/** Die ältesten Ergebnisse weichen zuerst. */
function trimmed(queue: readonly QueuedReport[]): readonly QueuedReport[] {
  const kept = queue.slice(-MAX_OPEN_REPORTS);
  let resultCount = kept.reduce(
    (sum: number, queued: QueuedReport) => sum + queued.report.results.length,
    0,
  );

  return kept.filter((queued: QueuedReport) => {
    const size = queued.report.results.length;
    if (size === 0 || resultCount <= MAX_OPEN_RESULTS) return true;
    resultCount -= size;

    return false;
  });
}

/** Prüft nur die Form, die der Dienst selbst anfasst. Den Inhalt prüft der Server. */
function isQueues(value: unknown): value is Queues {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.values(value).every(
      (queue: unknown) =>
        Array.isArray(queue) &&
        queue.every(
          (queued: Partial<QueuedReport> | null) =>
            typeof queued?.id === 'string' && Array.isArray(queued.report?.results),
        ),
    )
  );
}
