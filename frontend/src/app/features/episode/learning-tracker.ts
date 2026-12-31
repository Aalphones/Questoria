import { Service, inject, untracked } from '@angular/core';

import type { Episode, EventType, WorldRelease } from '../../models/content.types';
import type { DataPool, MissionData } from '../../models/dynamic-data.types';
import type { HelpDegree, LearningReport, LearningResult, LearningRunKey } from '../../models/learning.types';
import { LearningLogService } from '../../services/learning-log.service';
import { personalOrigins, type TaskSetBindings } from '../../services/personal-task-sets';
import { targetStage } from '../../services/learning-adapt';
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

function sourceOf(task: LearningTask, item: number) {
  const entries = originsOf({ config: configOfItem(task.raw, item) }, task.episode, task.data, task.pools);
  const sources = entries.map(origin => task.pools.find(pool => pool.id === origin.pool_id)
    ?.entries.find(entry => entry.id === origin.entry_id));
  const entry = sources.find(source => source?.learning_objective) ?? sources.find(source => source?.stage);
  return { entries, entry };
}

/** Ordnet jedem Ergebnis des Laufs seine Aufgabe zu und gibt beides an das Lernprotokoll. */
@Service()
export class LearningTracker {
  private readonly run = inject(EpisodeRun);
  private readonly log = inject(LearningLogService);

  /** Je Schritt, weil beim Melden schon der nächste an der Reihe ist. */
  private readonly tasks = new Map<string, LearningTask>();
  private readonly shownHelp = new Map<string,Map<number,HelpDegree>>();

  hint(task: LearningTask, item: number) {
    const stages = this.run.adaptation()?.stages;
    if (!stages) return;
    const { entry } = sourceOf(task, item);
    if (!entry?.learning_objective || !entry.help_text) return;
    const interaction = this.run.cursor()?.interaction;
    const missed = interaction && (interaction['firstTryCorrect'] === false ||
      (Array.isArray(interaction['pickedIndexes']) && interaction['pickedIndexes'].length > 0) ||
      ['retries', 'mistakes', 'mistakeCount', 'missCount', 'multiAttempts', 'assemblyAttempts']
        .some(key => Number(interaction[key]) > 0));
    const slot=this.run.slot();
    const help:HelpDegree=entry.help_kind==='orientation'?'orientation':'shown';
    return { text: entry.help_text, audio: entry.help_audio_path, visible: targetStage(entry, stages) === 1 || !!missed,
      onShown:()=>{
        const items=this.shownHelp.get(slot)??new Map<number,HelpDegree>();
        items.set(item,help);this.shownHelp.set(slot,items);
      } };
  }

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
      (record: LearningRecord): LearningResult => {
        const { entries, entry } = sourceOf(task, record.item);
        const help=finished.mode==='assisted'?'read_aloud':this.shownHelp.get(finished.slot)?.get(record.item)??'none';
        return {
          ...record,
          help,
          stage: entry?.stage ?? 2,
          ...(this.run.gameProfile()?{game_stage:this.run.gameProfile()!.stage}:{}),
          step: finished.step,
          round: finished.round,
          event_type: task.type,
          ...personalOrigins(entries, task.taskSets),
          duration_ms: finished.durationMs,
          mode: finished.mode,
          audio_failed: finished.audioFailed,
          occurred_at: finished.occurredAt,
        };
      },
    );

    this.tasks.delete(finished.slot);
    this.shownHelp.delete(finished.slot);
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

  if (gates === undefined) return raw;
  const template = (gates as { readonly $bind?: unknown } | undefined)?.$bind;

  if (typeof template !== 'string') return raw;

  return { $bind: template.replace(/\}$/, `.${item}}`) };
}
