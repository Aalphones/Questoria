import { Service, inject, untracked } from '@angular/core';

import type { Episode, EventType, WorldRelease } from '../../models/content.types';
import type { DataPool, MissionData } from '../../models/dynamic-data.types';
import type { LearningReport, LearningResult, LearningRunKey } from '../../models/learning.types';
import { LearningLogService } from '../../services/learning-log.service';
import { personalOrigins, type TaskSetBindings } from '../../services/personal-task-sets';
import { originsOf } from '../../services/learning-origin';
import { recordsOf, type LearningRecord } from '../../services/learning-record';
import { EpisodeRun, type StepOutcome } from './episode-run';

/** Die Aufgabe, wie sie auf der Bühne stand. */
export interface LearningTask {
  readonly type: EventType;
  /** Fertig aufgelöst, so sah sie die Komponente. */
  readonly config: unknown;
  /** Dieselbe Konfiguration mit ihren `$bind`-Feldern. */
  readonly raw: unknown;
  readonly data: MissionData | undefined;
  readonly episode: Episode;
  readonly pools: readonly DataPool[];
  readonly taskSets?: TaskSetBindings;
}

/** Ordnet jedem Ergebnis des Laufs seine Aufgabe zu und gibt beides an das Lernprotokoll. */
@Service()
export class LearningTracker {
  private readonly run = inject(EpisodeRun);
  private readonly log = inject(LearningLogService);

  /** Je Schritt, weil beim Melden schon der nächste an der Reihe ist. */
  private readonly tasks = new Map<string, LearningTask>();

  remember(task: LearningTask): void {
    this.tasks.set(untracked(this.run.slot), task);
  }

  report(
    key: LearningRunKey,
    status: LearningReport['status'],
    results: LearningReport['results'] = [],
  ): void {
    this.log.add({ ...key, status, results });
  }

  reportOutcome(world: WorldRelease, episodeId: string, finished: StepOutcome): void {
    const task = this.tasks.get(finished.slot);

    if (task === undefined) return;

    const results = recordsOf(task.type, task.config, finished.outcome).map(
      (record: LearningRecord): LearningResult => ({
        ...record,
        step: finished.step,
        round: finished.round,
        event_type: task.type,
        ...personalOrigins(originsOf(
          { config: configOfItem(task.raw, record.item) },
          task.episode,
          task.data,
          task.pools,
        ),task.taskSets),
        duration_ms: finished.durationMs,
        mode: finished.mode,
        audio_failed: finished.audioFailed,
        occurred_at: finished.occurredAt,
      }),
    );

    if (results.length === 0) return;

    const key: LearningRunKey = {
      run_id: finished.runId,
      world_id: world.world_id,
      release_id: world.release_id,
      episode_id: episodeId,
    };
    this.report(key, 'open', results);
  }
}

/**
 * Beim Klettern gehört jedes Tor zu eigenen Einträgen. Bindet der Content alle Tore auf einmal,
 * zeigt die Referenz auf den Platz dieses Tors.
 */
function configOfItem(raw: unknown, item: number): unknown {
  const gates = (raw as { readonly gates?: unknown } | null)?.gates;

  if (Array.isArray(gates)) return gates[item];

  const template = (gates as { readonly $bind?: unknown } | undefined)?.$bind;

  if (typeof template !== 'string') return raw;

  return { $bind: template.replace(/\}$/, `.${item}}`) };
}
