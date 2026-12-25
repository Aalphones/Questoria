import type { EventOutcome } from '../models/event-runtime.types';
import type { PendingReward, StepResult } from '../models/game-state.types';
import type { SavegameRun } from '../models/savegame.types';
import type { Objective } from '../models/world-actions.types';

export interface MissionResult {
  readonly episodeId: string;
  readonly runId: string;
  readonly releaseId: string;
  readonly completed: boolean;
  readonly retries: number;
  readonly elapsedMs: number | null;
  readonly collected: Readonly<Record<string, number>>;
  readonly results: readonly StepResult[];
}

/** Nur erledigte Schritte vormerken. Weitere Runden desselben Schritts behalten den Index. */
export function recordOutcome(
  run: SavegameRun,
  outcome: EventOutcome,
  advance = true,
): SavegameRun {
  const step = run.eventIndex;
  const round = outcome.round ?? 0;
  const results = run.results ?? [];
  if (results.some((r) => r.step === step && r.round === round)) return run;

  const scored = outcome.kind === 'scored';
  const correct = scored ? outcome.correctFirstTry : null;
  const retries = scored ? (outcome.retries ?? (correct ? 0 : 1)) : 0;
  const collected = outcome.collected ?? {};
  const pendingRewards: PendingReward[] = [...(run.pendingRewards ?? [])];
  if (outcome.kind === 'story' && outcome.cardId) {
    pendingRewards.push({ step, round, kind: 'card', id: outcome.cardId });
  }
  for (const id of new Set(outcome.rewardIds)) {
    pendingRewards.push({ step, round, kind: 'package', id });
  }

  return {
    ...run,
    eventIndex: step + Number(advance),
    scoredCount: run.scoredCount + Number(scored),
    correctFirstTryCount: run.correctFirstTryCount + Number(correct),
    results: [
      ...results,
      {
        step, round, retries, correct, collected,
        ...(outcome.found ? { found: outcome.found } : {}),
        ...(outcome.allThreads === undefined ? {} : { allThreads: outcome.allThreads }),
      },
    ],
    pendingRewards,
  };
}

export function missionResult(run: SavegameRun, eventCount: number): MissionResult {
  const results = run.results ?? [];
  const collected = new Map<string, number>();
  let retries = 0;
  for (const result of results) {
    retries += result.retries;
    for (const [id, amount] of Object.entries(result.collected)) {
      collected.set(id, (collected.get(id) ?? 0) + amount);
    }
  }
  return {
    episodeId: run.episodeId,
    runId: run.runId,
    releaseId: run.releaseId ?? '',
    completed: run.eventIndex === eventCount && run.eventCount === eventCount,
    retries,
    elapsedMs: run.elapsedMs ?? null,
    collected: Object.fromEntries(collected),
    results,
  };
}

/** Erster unerfüllter Pflichtpunkt. Fehlende Messwerte zählen auch bei einer Grenze von null nicht. */
export function missedGoal(result: MissionResult, goals: readonly Objective[]): string | null {
  for (const goal of goals) {
    switch (goal?.type) {
      case 'completed':
        if (!result.completed) return 'Spiele die Mission bis zum Ende.';
        break;
      case 'correct':
        if (
          !result.results.some(
            (r) => r.step === goal.step && r.round === (goal.round ?? 0) && r.correct === true,
          )
        )
          return 'Löse die geforderte Aufgabe beim ersten Versuch richtig.';
        break;
      case 'collected_at_least': {
        const value = result.collected[goal.id];
        if (
          !goal.id ||
          !Number.isSafeInteger(value) ||
          !Number.isSafeInteger(goal.amount) ||
          goal.amount < 0 ||
          !(value >= goal.amount)
        ) {
          return 'Du hast noch nicht genug gesammelt.';
        }
        break;
      }
      case 'elapsed_ms_at_most':
        if (
          result.elapsedMs === null ||
          !Number.isSafeInteger(result.elapsedMs) ||
          !Number.isSafeInteger(goal.ms) ||
          result.elapsedMs > goal.ms
        ) {
          return 'Du hast das Zeitziel nicht erreicht.';
        }
        break;
      default:
        return 'Dieses Missionsziel ist unbekannt.';
    }
  }
  return null;
}
