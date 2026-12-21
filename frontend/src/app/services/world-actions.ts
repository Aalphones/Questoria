import { Service, inject, untracked } from '@angular/core';

import {
  ConfirmedSave,
  JournalEntry,
  RejectedMove,
  SaveConflict,
} from '../models/save-journal.types';
import { SavegameRun, WorldSave } from '../models/savegame.types';
import {
  DispatchResult,
  Reduction,
  Rejection,
  RejectReason,
  RulesFor,
  RunToken,
  WorldAction,
  WorldActionInput,
  WorldActionType,
  WorldEffect,
  WorldRules,
} from '../models/world-actions.types';
import { SaveJournal } from './save-journal';
import { SaveSizeError, sealState } from './savegame-codec';
import { starsForRun } from './star.rules';

/** Wie viele zuletzt benutzte Fassungs-IDs je Aufgabe gemieden werden. */
const RECENT_LIMIT = 3;

/** Setzen absolute Werte oder vereinigen Mengen. Sie dürfen auch ohne Historie erneut laufen. */
const REPEATABLE: ReadonlySet<WorldActionType> = new Set(['visited', 'level_chosen', 'tiles_revealed']);

/** Nur ihr Verlust ist einen Hinweis wert, der Rest merkt sich Komfort wie Ort oder Fassung. */
const SUBSTANTIVE: ReadonlySet<WorldActionType> = new Set([
  'run_saved',
  'mission_completed',
  'building_constructed',
  'legacy_state',
]);

/** Bis der Autorenkatalog Regeln liefert, kennt kein Release Gebäude. */
export const rulesFor: RulesFor = (): WorldRules => ({ buildings: {} });

export function tokenOf(run: SavegameRun | null): RunToken | null {
  return run === null ? null : { runId: run.runId, step: run.step };
}

/** Rein und ohne Uhr: Zeit und Kennungen stehen in der Aktion, Beträge in den Regeln. */
export function reduce(save: WorldSave, action: WorldAction, rules: WorldRules | null): Reduction {
  const { input } = action;
  const { state } = save;
  const { worldProgress } = state;

  switch (input.type) {
    case 'visited': {
      const { releaseId, episodeId, nodeId } = input;
      const bound = worldProgress.releaseId;
      const isSame = bound === releaseId;
      if (!isSame && bound !== action.releaseId) return reject('release', 'worldProgress.releaseId');
      // Laufende Missionen halten ihr Release.
      if (!isSame && bound !== null && state.run) return reject('run', 'run');
      return done({
        state: { ...state, worldProgress: { ...worldProgress, releaseId } },
        episodeId,
        nodeId,
      });
    }
    case 'level_chosen': {
      const { difficultyLevel } = input;
      if (state.settings.difficultyLevel === difficultyLevel) return done(save);
      return done({ ...save, state: { ...state, settings: { difficultyLevel } } });
    }
    case 'attempt_started': {
      const attempt = (state.attempts[input.episodeId] ?? 0) + 1;
      const attempts = { ...state.attempts, [input.episodeId]: attempt };
      return done({ ...save, state: { ...state, attempts } });
    }
    case 'variant_used': {
      const { eventId, poolItemId } = input;
      const existing = state.recentVariants[eventId] ?? [];
      if (existing.at(-1) === poolItemId) return done(save);
      const updated = [...existing.filter((used: string) => used !== poolItemId), poolItemId];
      const recentVariants = { ...state.recentVariants, [eventId]: updated.slice(-RECENT_LIMIT) };
      return done({ ...save, state: { ...state, recentVariants } });
    }
    case 'tiles_revealed': {
      const existing = state.revealedTiles[input.scope] ?? [];
      const merged = [...new Set([...existing, ...input.tileIds])];
      if (merged.length === existing.length) return done(save);
      const revealedTiles = { ...state.revealedTiles, [input.scope]: merged };
      return done({ ...save, state: { ...state, revealedTiles } });
    }
    case 'run_saved': {
      const { run, expected } = input;
      const bound = worldProgress.releaseId;
      if (bound === null || bound !== action.releaseId) {
        return reject('release', 'worldProgress.releaseId');
      }
      if (!isSameStep(state.run, expected)) return reject('run', 'run');
      const step = expected?.runId === run.runId ? expected.step + 1 : 1;
      return done({
        ...save,
        state: { ...state, run: { ...run, step } },
        episodeId: run.episodeId,
      });
    }
    case 'run_cleared':
      if (!isSameStep(state.run, input.expected)) return reject('run', 'run');
      return done({ ...save, state: { ...state, run: null } });
    case 'mission_completed':
      return completeMission(save, action, input.episodeId, input.run);
    case 'building_constructed': {
      if (rules === null) return reject('release', 'worldProgress.releaseId');
      const { instanceId, buildingId, x, y } = input;
      const { buildings } = worldProgress.base;
      const rule = rules.buildings[buildingId];
      if (rule === undefined) return reject('unknown', `buildings.${buildingId}`);
      if (buildings.some((built) => built.id === instanceId || (built.x === x && built.y === y))) {
        return reject('occupied', `base.buildings.${x},${y}`);
      }
      const resources = { ...worldProgress.resources };
      for (const [resourceId, amount] of Object.entries(rule.cost)) {
        const remaining = (resources[resourceId] ?? 0) - amount;
        if (remaining < 0) return reject('funds', `resources.${resourceId}`);
        resources[resourceId] = remaining;
      }
      const built = { id: instanceId, buildingId, level: 1, x, y };
      return done(
        {
          ...save,
          state: {
            ...state,
            worldProgress: {
              ...worldProgress,
              resources,
              base: { buildings: [...buildings, built] },
            },
          },
        },
        [{ type: 'building_constructed', instanceId }],
      );
    }
    case 'legacy_state':
      if (input.save === null) return reject('unreadable', 'state');
      // Die Paketbelege gehören immer zum Serverstand, nie zum alten Puffer.
      return done({ ...input.save, state: { ...input.save.state, sync: state.sync } });
  }
}

function completeMission(
  save: WorldSave,
  action: WorldAction,
  episodeId: string,
  token: RunToken,
): Reduction {
  const { state } = save;
  const { run, worldProgress } = state;
  if (run === null || run.episodeId !== episodeId || !isSameStep(run, token)) {
    return reject('run', 'run');
  }
  if (worldProgress.releaseId !== action.releaseId) {
    return reject('release', 'worldProgress.releaseId');
  }

  const previous = state.progress[episodeId];
  const stars = starsForRun(run.scoredCount, run.correctFirstTryCount);
  const receipt = JSON.stringify([action.worldId, episodeId, 'completion']);
  const isFirst = !worldProgress.receipts.includes(receipt);

  return done(
    {
      ...save,
      episodeId: null,
      state: {
        ...state,
        run: null,
        progress: {
          ...state.progress,
          [episodeId]: {
            stars: Math.max(previous?.stars ?? 0, stars),
            completedAt: previous?.completedAt ?? new Date(action.atMs).toISOString(),
          },
        },
        worldProgress: {
          ...worldProgress,
          completedMissions: [...new Set([...worldProgress.completedMissions, episodeId])],
          receipts: isFirst ? [...worldProgress.receipts, receipt] : worldProgress.receipts,
        },
      },
    },
    [{ type: 'mission_completed', episodeId, stars, isFirst }],
  );
}

function isSameStep(run: SavegameRun | null, expected: RunToken | null): boolean {
  return run?.runId === expected?.runId && run?.step === expected?.step;
}

function done(state: WorldSave, effects: readonly WorldEffect[] = []): Reduction {
  return { state, effects };
}

function reject(error: RejectReason, path: string): Rejection {
  return { error, path };
}

/** Woran spätere Züge hängen. Scheitert der erste, dürfen sie nicht allein gelten. */
function subjectOf(input: WorldActionInput): string | null {
  switch (input.type) {
    case 'run_saved':
      return `run:${input.run.runId}`;
    case 'run_cleared':
      return `run:${input.expected.runId}`;
    case 'mission_completed':
      return `run:${input.run.runId}`;
    case 'building_constructed':
      return `building:${input.instanceId}`;
    default:
      return null;
  }
}

export interface Replay {
  readonly local: WorldSave;
  readonly accepted: readonly WorldAction[];
  readonly rejected: readonly RejectedMove[];
}

/**
 * Wertet offene Züge der Reihe nach gegen einen bestätigten Stand aus. Ohne lückenlose Historie
 * (`isProven`) laufen nur Züge, die sich gefahrlos wiederholen lassen.
 */
export function replay(
  base: ConfirmedSave,
  actions: readonly WorldAction[],
  rules: RulesFor,
  isProven = true,
): Replay {
  let local: WorldSave = { state: base.state, episodeId: base.episodeId, nodeId: base.nodeId };
  const accepted: WorldAction[] = [];
  const rejected: RejectedMove[] = [];
  const failed = new Set<string>();

  for (const action of actions) {
    const { input } = action;
    const subject = subjectOf(input);
    let outcome: Reduction;

    if (action.generation !== base.state.sync.generation) {
      outcome = reject('generation', 'sync.generation');
    } else if (!isProven && !REPEATABLE.has(input.type)) {
      outcome = reject('history', 'sync.packages');
    } else if (subject !== null && failed.has(subject)) {
      outcome = reject('dependent', subject);
    } else if (input.type === 'legacy_state' && input.save && input.revision !== base.revision) {
      outcome = reject('legacy', 'revision');
    } else {
      outcome = reduce(local, action, rules(local.state.worldProgress.releaseId));
    }

    if ('error' in outcome) {
      rejected.push({ action, reason: outcome.error, path: outcome.path });
      if (subject !== null) failed.add(subject);
    } else {
      local = outcome.state;
      accepted.push(action);
    }
  }

  return { local, accepted, rejected };
}

/** Fasst abgewiesene Züge zusammen. Reiner Komfort verfällt ohne Hinweis. */
export function conflictFrom(moves: readonly RejectedMove[]): readonly SaveConflict[] {
  return moves.some(({ action }: RejectedMove) => SUBSTANTIVE.has(action.input.type))
    ? [{ id: crypto.randomUUID(), atMs: Date.now(), moves }]
    : [];
}

export function isSubstantive(action: WorldAction): boolean {
  return SUBSTANTIVE.has(action.input.type);
}

/** Hängt alle Züge gemeinsam an oder keinen. Ein Zug ohne Wirkung hinterlässt keine Spur. */
export function append(
  entry: JournalEntry,
  inputs: readonly WorldActionInput[],
  rules: RulesFor,
): { readonly entry: JournalEntry; readonly result: DispatchResult } {
  let local = entry.local;
  const actions: WorldAction[] = [];
  const effects: WorldEffect[] = [];

  for (const input of inputs) {
    const action = envelope(entry, local, input);
    const outcome = reduce(local, action, rules(action.releaseId));
    if ('error' in outcome) return { entry, result: { ok: false, ...outcome } };
    if (outcome.state === local) continue;
    local = outcome.state;
    actions.push(action);
    effects.push(...outcome.effects);
  }

  const result: DispatchResult = { ok: true, save: local, effects };
  if (actions.length === 0) return { entry, result };

  if (local.state.run === null || local.state.worldProgress.releaseId !== null) {
    // Was hier nicht passt, könnte später nie gesendet werden.
    sealState(local.state, entry.base.revision, crypto.randomUUID());
  }

  return {
    entry: {
      ...entry,
      actions: [...entry.actions, ...actions],
      local,
      touchedAt: new Date().toISOString(),
    },
    result,
  };
}

function envelope(entry: JournalEntry, local: WorldSave, input: WorldActionInput): WorldAction {
  return {
    id: crypto.randomUUID(),
    worldId: entry.world,
    releaseId: local.state.worldProgress.releaseId,
    generation: entry.base.state.sync.generation,
    baseRevision: entry.base.revision,
    atMs: Date.now(),
    input,
  };
}

/**
 * Übernimmt einen alten Komplettstand als ersten Zug, solange der Server noch auf derselben
 * Revision steht. Sonst bleibt er als Konflikt liegen. `id` macht den Umzug wiederholbar.
 */
export function adoptLegacy(
  entry: JournalEntry,
  id: string,
  input: Extract<WorldActionInput, { type: 'legacy_state' }>,
): JournalEntry {
  const isKnown =
    entry.actions.some((action: WorldAction) => action.id === id) ||
    entry.conflicts.some((conflict: SaveConflict) => conflict.id === id);
  if (isKnown) return entry;

  const action: WorldAction = { ...envelope(entry, entry.base, input), id };
  const { local, rejected } = replay(entry.base, [action], rulesFor);
  const [move] = rejected;

  if (move === undefined && entry.actions.length === 0) {
    return { ...entry, actions: [action], local, touchedAt: new Date().toISOString() };
  }

  const conflict: SaveConflict = {
    id,
    atMs: action.atMs,
    moves: [move ?? { action, reason: 'legacy', path: 'actions' }],
  };
  return { ...entry, conflicts: [...entry.conflicts, conflict] };
}

/** Der einzige Weg, einen Spielstand zu ändern. */
@Service()
export class WorldActions {
  private readonly journal = inject(SaveJournal);

  /** Erfolg heißt: dauerhaft auf diesem Gerät abgelegt. Der Versand folgt getrennt. */
  dispatch(world: string, ...inputs: readonly WorldActionInput[]): Promise<DispatchResult> {
    // Aufrufer sind auch Effekte. Der Bereich darf dort keine Abhängigkeit werden.
    return untracked(() => this.write(world, inputs));
  }

  private async write(
    world: string,
    inputs: readonly WorldActionInput[],
  ): Promise<DispatchResult> {
    const scope = this.journal.scope();
    if (scope === null || !this.journal.isOpen() || this.journal.blockOf(world) !== null) {
      return { ok: false, error: 'closed', path: world };
    }

    let result: DispatchResult = { ok: false, error: 'storage', path: world };
    let hasChanged = false;
    try {
      await this.journal.update(scope, world, (entry: JournalEntry) => {
        const appended = append(entry, inputs, rulesFor);
        result = appended.result;
        hasChanged = appended.entry !== entry;
        return appended.entry;
      });
    } catch (error) {
      const failure = error instanceof SaveSizeError ? 'size' : 'storage';
      this.journal.failure.set(failure);
      return { ok: false, error: failure, path: world };
    }

    if (hasChanged) {
      this.journal.failure.set(null);
      this.journal.queued$.next(world);
    }
    return result;
  }
}
