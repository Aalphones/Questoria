import { Service, inject } from '@angular/core';

import { GameStateService } from './game-state.service';
import { SavegameService } from './savegame.service';

/**
 * Die letzten benutzten Pool-Fassungen je Aufgabe — überlebt das Beenden der
 * App, anders als der angefangene Lauf. Schlüssel ist `event_id`, nicht die
 * Episode: dieselbe ausgelagerte Aufgabe kann in mehreren Episoden auftauchen
 * und teilt sich dort die Meidungsliste (Schema Abschnitt 4).
 */
@Service()
export class VariantHistoryService {
  private readonly savegame = inject(SavegameService);
  private readonly gameState = inject(GameStateService);

  recentIdsFor(eventId: string): readonly string[] {
    const themeId = this.gameState.activeThemeId();

    if (themeId === null) {
      return [];
    }

    return this.savegame.stateFor(themeId).recentVariants[eventId] ?? [];
  }
}
