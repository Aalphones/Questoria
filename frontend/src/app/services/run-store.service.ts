import type { RosterWrite } from '../features/events/squad-battle/squad.rules';
import type { TaskSetBindings } from './personal-task-sets';
import { Service, inject } from '@angular/core';

import { StoredRun } from '../models/game-state.types';
import { DispatchResult, RunToken } from '../models/world-actions.types';
import type { AssemblyProjectWrite, HillGarageWrite, WorldProgress } from '../models/world-progress.types';
import { GameStateService } from './game-state.service';
import { SavegameService } from './savegame.service';
import { WorldActions, tokenOf } from './world-actions';

/**
 * Der eine angefangene Lauf — seit Meilenstein 4 im Spielstand der aktiven
 * Welt statt im Browser-Speicher (ADR-009). Dort hängt er schon an einer Welt
 * und trägt deren Kennung nicht mit; `StoredRun` behält sie für die Aufrufer
 * in `features/episode/`, abgeleitet wird sie aus der aktiven Welt.
 */
@Service()
export class RunStoreService {
  private readonly savegame = inject(SavegameService);
  private readonly gameState = inject(GameStateService);
  private readonly actions = inject(WorldActions);

  load(): StoredRun | null {
    const themeId = this.gameState.activeThemeId();
    const run = themeId === null ? null : this.savegame.stateFor(themeId).run;

    return themeId === null || run === null ? null : { themeId, ...run };
  }

  /** Der lokal gesicherte Bestand der aktiven Welt, soweit Vergaben ihn zum Ausschließen brauchen. */
  worldProgress(): WorldProgress | null {
    const themeId = this.gameState.activeThemeId();
    return themeId === null ? null : this.savegame.stateFor(themeId).worldProgress;
  }

  /** `expected` ist der Schritt, den dieser Lauf fortschreibt oder ersetzt. */
  save(
    run: StoredRun,
    expected: RunToken | null,
    variant: { eventId: string; poolItemId: string } | null,
    assemblyProject?: AssemblyProjectWrite,
    heroRoster?: RosterWrite,
    notify = true,
    hillGarage?: HillGarageWrite,
  ): Promise<DispatchResult> {
    const { themeId, ...progress } = run;

    const save = { type: 'run_saved', run: progress, expected, ...(assemblyProject ? { assemblyProject } : {}), ...(heroRoster ? { heroRoster } : {}), ...(hillGarage ? { hillGarage } : {}) } as const;
    if (variant) return this.actions.dispatch(themeId, save, { type: 'variant_used', ...variant });
    return notify ? this.actions.dispatch(themeId, save) : this.actions.dispatchLocal(themeId, save);
  }

  notifyPending(themeId: string): void {
    this.actions.notifyPending(themeId);
  }

  attemptOrdinal(themeId:string,episodeId:string):number {
    return Math.max(0,(this.savegame.stateFor(themeId).attempts[episodeId]??1)-1);
  }

  /** Der Reducer zieht den Seed zusammen mit Lauf und Versuch in einem Journalzug. */
  async startSeedFor(
    themeId: string,
    episodeId: string,
    releaseId: string,
    eventCount: number,
    previous: StoredRun | null,
    resume: boolean,
    taskSets?: TaskSetBindings,
    adaptation?: import('./learning-adapt').Adaptation,
    gameProfile?: import('./learning-adapt').GameProfile,
  ): Promise<DispatchResult> {
    const profileId = this.gameState.playerKey();
    if (profileId === null || themeId !== this.gameState.activeThemeId()) {
      return { ok: false, error: 'closed', path: 'profile' };
    }
    const count = this.savegame.stateFor(themeId).attempts[episodeId] ?? 0;
    return this.actions.dispatch(themeId, {
      type: 'run_started',
      profileId,
      episodeId,
      releaseId,
      eventCount,
      resume,
      expected: tokenOf(previous),
      runId: resume && previous ? previous.runId : crypto.randomUUID(),
      attempt: resume ? count : count + 1,
      ...(!resume && taskSets ? { taskSets } : {}),
      ...(!resume && adaptation ? { adaptation } : {}),
      ...(!resume && gameProfile ? {gameProfile}:{}),
    });
  }
}
