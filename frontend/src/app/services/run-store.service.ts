import { Service, inject } from '@angular/core';

import { StoredRun } from '../models/game-state.types';
import { DispatchResult, RunToken } from '../models/world-actions.types';
import { GameStateService } from './game-state.service';
import { SavegameService } from './savegame.service';
import { deriveRunSeed } from './variation';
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

  /** Der gespeicherte Lauf dieser Welt, egal zu welcher Episode er gehört. */
  currentToken(themeId: string): RunToken | null {
    return tokenOf(this.savegame.stateFor(themeId).run);
  }

  /** `expected` ist der Schritt, den dieser Lauf fortschreibt oder ersetzt. */
  save(run: Omit<StoredRun, 'step'>, expected: RunToken | null): Promise<DispatchResult> {
    const { themeId, ...progress } = run;

    return this.actions.dispatch(themeId, { type: 'run_saved', run: progress, expected });
  }

  /**
   * Zählt den Versuch dieser Episode hoch, persistiert ihn und liefert daraus
   * den Startwert für den neuen Lauf (Plan Phase 1, AK 3). Der Zähler lebt im
   * Spielstand, nicht im angefangenen Lauf — er muss auch überleben, wenn
   * dieser Lauf durchgespielt und danach gelöscht wird.
   */
  async startSeedFor(episodeId: string): Promise<number> {
    const themeId = this.gameState.activeThemeId();
    const profileId = this.gameState.playerKey();

    if (themeId === null || profileId === null) {
      // Kann nur passieren, wenn eine Episode außerhalb der Profil-/Weltwahl
      // zu spielen anfängt — kein Absturz, aber auch keine Reproduzierbarkeit
      // über Sitzungen hinweg.
      console.warn('Startwert ohne aktives Profil oder aktive Welt gezogen.');
      return deriveRunSeed(0, episodeId, 0);
    }

    const next = (this.savegame.stateFor(themeId).attempts[episodeId] ?? 0) + 1;
    const result = await this.actions.dispatch(themeId, { type: 'attempt_started', episodeId });
    // Ohne Ablage bleibt die Mission spielbar, der Versuch zählt dann nur in diesem Tab.
    const attempt = result.ok ? (result.save.state.attempts[episodeId] ?? next) : next;

    return deriveRunSeed(profileId, episodeId, attempt);
  }

  async clear(): Promise<void> {
    const run = this.load();

    if (run !== null) {
      const { themeId, runId, step } = run;
      await this.actions.dispatch(themeId, { type: 'run_cleared', expected: { runId, step } });
    }
  }
}
