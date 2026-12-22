import { Service, computed, inject } from '@angular/core';

import { ProgressStore } from '../models/game-state.types';
import { DispatchResult, RunToken } from '../models/world-actions.types';
import type { WorldProgressV2 } from '../models/world-progress.types';
import { ResetOutcome, SaveSync } from './save-sync.service';
import { SavegameService } from './savegame.service';
import { WorldActions } from './world-actions';

/**
 * Der Fortschritt aller Welten. Seit Meilenstein 4 kommt er aus dem Spielstand
 * des aktiven Profils statt aus dem Browser-Speicher (ADR-009 löst ADR-006 ab)
 * — die öffentliche Form ist dieselbe geblieben, `progress.rules.ts` und die
 * Screens haben den Umzug nicht bemerkt.
 */
@Service()
export class ProgressService {
  private readonly savegame = inject(SavegameService);
  private readonly actions = inject(WorldActions);
  private readonly sync = inject(SaveSync);

  /**
   * Welten mit mindestens einer geschafften Episode. Ein Spielstand ohne
   * Fortschritt bleibt draußen: die Planetenkarte liest diese Schlüssel als
   * „hier wurde schon etwas geschafft", und eine bloß gewählte Lernstufe
   * gehört nicht dazu.
   */
  readonly store = computed<ProgressStore>(() => {
    const store: ProgressStore = {};

    for (const [themeId, state] of Object.entries(this.savegame.statesByTheme())) {
      if (Object.keys(state.progress).length > 0) {
        store[themeId] = state.progress;
      }
    }

    return store;
  });

  isEpisodeCompleted(themeId: string, episodeId: string): boolean {
    return this.store()[themeId]?.[episodeId] !== undefined;
  }

  /** Basis, Bestände und dauerhaft erreichte Zugänge des aktiven Profils. */
  worldProgressOf(themeId: string): WorldProgressV2 {
    return this.savegame.stateFor(themeId).worldProgress;
  }

  starsFor(themeId: string, episodeId: string): number | null {
    return this.store()[themeId]?.[episodeId]?.stars ?? null;
  }

  /** Sterne und Quittung folgen aus dem gespeicherten Lauf. Erfolg heißt: auf dem Gerät abgelegt. */
  completeEpisode(themeId: string, episodeId: string, run: RunToken): Promise<DispatchResult> {
    return this.actions.dispatch(themeId, { type: 'mission_completed', episodeId, run });
  }

  /**
   * Setzt die Welt auf Anfang, inklusive Basis, Vorräten, Quittungen und freigeschalteter Kacheln.
   * Blieben Quittungen oder Vorräte stehen, gäbe es Belohnungen doppelt oder nie wieder.
   */
  resetTheme(themeId: string): Promise<ResetOutcome> {
    return this.sync.reset(themeId);
  }

  /** Die schon aufgedeckten Kacheln eines Karten-Geltungsbereichs (ADR-020). */
  revealedTileIds(themeId: string, scope: string): readonly string[] {
    return this.savegame.stateFor(themeId).revealedTiles[scope] ?? [];
  }

  /**
   * Vereinigt `tileIds` mit dem bisherigen Stand — die Hochwassermarke wird nie
   * ersetzt und nie kleiner (ADR-020). Bringt der Aufruf nichts Neues, wird
   * auch nicht geschrieben: sonst schickte jeder Kartenaufruf einen Spielstand
   * an den Server.
   */
  syncRevealedTiles(themeId: string, scope: string, tileIds: readonly string[]): void {
    const existing = new Set(this.revealedTileIds(themeId, scope));
    if (tileIds.every((tileId: string) => existing.has(tileId))) return;

    void this.actions.dispatch(themeId, { type: 'tiles_revealed', scope, tileIds });
  }
}
