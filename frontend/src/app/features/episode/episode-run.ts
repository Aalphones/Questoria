import { DestroyRef, Service, computed, inject, signal } from '@angular/core';

import type { DataOutput } from '../../models/dynamic-data.types';
import { EventOutcome } from '../../models/event-runtime.types';
import { interactionData } from './resolve-data';
import { StoredRun } from '../../models/game-state.types';
import type { DispatchResult, RunToken } from '../../models/world-actions.types';
import { recordOutcome } from '../../services/mission-result';
import { RunStoreService } from '../../services/run-store.service';
import { deriveEventSeed } from '../../services/variation';
import { tokenOf } from '../../services/world-actions';

/** Nur für die Statistik gilt die bisherige Obergrenze je Abstand. */
const MAX_GAP_MS = 5 * 60 * 1000;

@Service()
export class EpisodeRun {
  private readonly runStore = inject(RunStoreService);
  private readonly current = signal<StoredRun | null>(null);
  private generation = 0;
  private saving = false;
  private startedAt = 0;
  private lastEventAt: number | null = null;
  private statisticsSent = false;
  private retry: (() => Promise<DispatchResult>) | null = null;
  private variant: { eventId: string; poolItemId: string } | null = null;

  readonly data = computed(() => this.current()?.data);
  readonly dataError = signal(false);
  readonly isDisplaced = signal(false);
  readonly saveFailed = signal(false);
  readonly scoredTotal = signal(0);
  readonly eventIndex = computed(() => this.current()?.eventIndex ?? 0);
  readonly scoredCount = computed(() => this.current()?.scoredCount ?? 0);
  readonly correctFirstTryCount = computed(() => this.current()?.correctFirstTryCount ?? 0);
  readonly playtimeMs = computed(() => this.current()?.playtimeMs ?? 0);
  readonly eventSeed = computed(() => {
    const run = this.current();
    return run?.seed === undefined ? null : deriveEventSeed(run.seed, run.eventIndex);
  });

  get runId(): string {
    return this.current()?.runId ?? '';
  }

  configure(): void {
    this.generation++;
    this.current.set(null);
    this.dataError.set(false);
    this.lastEventAt = null;
    this.statisticsSent = false;
    this.saving = false;
    this.retry = null;
    this.variant = null;
    this.saveFailed.set(false);
    this.isDisplaced.set(false);
  }

  startAt(
    themeId: string,
    episodeId: string,
    releaseId: string,
    eventCount: number,
    previous: StoredRun | null,
    resume: boolean,
  ): void {
    this.configure();
    this.write(themeId, () =>
      this.runStore.startSeedFor(themeId, episodeId, releaseId, eventCount, previous, resume),
    );
  }

  rememberVariant(eventId: string, poolItemId: string): void {
    this.variant = { eventId, poolItemId };
  }

  /** Jede eingesetzte Komponente behält genau ihren Schritt, auch in verzögerten Rückrufen. */
  bindFinish(output?: () => DataOutput | undefined): (outcome: EventOutcome) => void {
    const step = this.current();
    const component = inject(DestroyRef);
    return (outcome) => {
      if (!component.destroyed) this.finish(outcome, step, output?.());
    };
  }

  finish(outcome: EventOutcome, step: StoredRun | null, output?: DataOutput): void {
    if (
      !step ||
      step !== this.current() ||
      this.saving ||
      this.retry ||
      this.isDisplaced() ||
      step.eventIndex >= (step.eventCount ?? 0)
    )
      return;
    const updated = recordOutcome(step, outcome);
    if (updated === step) return;
    let data;
    try {
      data = interactionData(outcome, output, step.data);
    } catch {
      this.dataError.set(true);
      return;
    }
    const now = performance.now();
    const gap = this.lastEventAt === null ? 0 : Math.min(now - this.lastEventAt, MAX_GAP_MS);
    this.lastEventAt = now;
    const next = {
      ...updated,
      ...(data ? { data } : {}),
      themeId: step.themeId,
      playtimeMs: (step.playtimeMs ?? 0) + Math.round(gap),
      ...(step.elapsedMs === undefined
        ? {}
        : { elapsedMs: step.elapsedMs + Math.round(now - this.startedAt) }),
    };
    const variant = this.variant;
    this.write(step.themeId, () => this.runStore.save(next, tokenOf(step), variant));
  }

  secure(): RunToken | null {
    return tokenOf(this.current());
  }

  retrySave(themeId: string): void {
    if (this.retry) this.write(themeId, this.retry);
  }

  markStatisticsSent(): boolean {
    if (this.statisticsSent) return false;
    this.statisticsSent = true;
    return true;
  }

  /** Die Bühne sieht ausschließlich lokal gesicherte Schritte. */
  private write(themeId: string, operation: () => Promise<DispatchResult>): void {
    if (this.saving) return;
    const generation = this.generation;
    this.saving = true;
    this.saveFailed.set(false);
    void operation().then((result) => {
      if (generation !== this.generation) return;
      this.saving = false;
      if (!result.ok || !result.save.state.run) {
        if (!result.ok && (result.error === 'run' || result.error === 'release')) {
          this.isDisplaced.set(true);
        } else {
          this.retry = operation;
          this.saveFailed.set(true);
        }
        return;
      }
      this.retry = null;
      this.variant = null;
      this.startedAt = performance.now();
      this.current.set({ themeId, ...result.save.state.run });
    });
  }
}
