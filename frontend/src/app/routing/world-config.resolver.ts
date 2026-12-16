import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { Observable, catchError, of, tap } from 'rxjs';

import { WorldContext } from '../models/content.types';
import { ContentService } from '../services/content.service';
import { GameStateService } from '../services/game-state.service';
import { SavegameService } from '../services/savegame.service';

export const worldConfigResolver: ResolveFn<WorldContext | null> = (
  route,
): Observable<WorldContext | null> => {
  const content = inject(ContentService);
  const gameState = inject(GameStateService);
  const savegame = inject(SavegameService);
  const themeId = route.paramMap.get('themeId');

  if (themeId === null) {
    return of(null);
  }

  const activeProfileId = gameState.activeProfileId();
  const atMap = route.data['checkRelease'] === true;
  const hasUnfinishedRun = savegame.stateFor(themeId).run !== null;

  return content
    .openWorld(
      themeId,
      activeProfileId,
      atMap,
      hasUnfinishedRun,
      savegame.stateFor(themeId).worldProgress.releaseId,
    )
    .pipe(
      tap((world) => {
        if (world === null) {
          return;
        }

        if (atMap || route.paramMap.has('episodeId')) {
          savegame.visit(themeId, world.release_id, {
            episodeId: route.paramMap.get('episodeId'),
            nodeId: atMap
              ? route.paramMap.get('mapId')
              : (savegame.positionFor(themeId)?.nodeId ?? null),
          });
        }
      }),
      catchError(() => of(null)),
    );
};
