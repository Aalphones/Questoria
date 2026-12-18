import { AuthService } from '../services/auth.service';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { EMPTY, catchError, forkJoin, map, of, switchMap } from 'rxjs';

import { AchievementService } from '../services/achievement.service';
import { DraftPreviewService, PREVIEW_PROFILE_ID } from '../services/draft-preview.service';
import { GameStateService } from '../services/game-state.service';
import { ProfileService } from '../services/profile.service';
import { SavegameService } from '../services/savegame.service';
import { StatisticsService } from '../services/statistics.service';

export const profileChosenGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const profileService = inject(ProfileService);
  const savegameService = inject(SavegameService);
  const achievementService = inject(AchievementService);
  const statisticsService = inject(StatisticsService);
  const gameState = inject(GameStateService);
  const preview = inject(DraftPreviewService);
  const router = inject(Router);

  const session = preview.session();
  if (session !== null) {
    // Entwurfsvorschau: kein Profil, kein Spielstand vom Server; nur die eine Welt des Links.
    const world = route.paramMap.get('themeId');
    const start = router.createUrlTree(['theme', session.world_id, 'timeline']);

    if (world !== session.world_id) return start;

    return auth.restoreSession().pipe(
      switchMap((user) => (user ? savegameService.ensureLoaded(PREVIEW_PROFILE_ID) : EMPTY)),
      map(() => {
        savegameService.restore(world);
        if (!gameState.activeDifficultyLevel() && !route.routeConfig?.path?.endsWith('/level'))
          return router.createUrlTree(['theme', world, 'level']);
        return true;
      }),
    );
  }

  return auth.restoreSession().pipe(
    switchMap((user) => (user ? profileService.ensureLoaded() : EMPTY)),
    switchMap(() => {
      const profileId = gameState.activeProfileId();

      if (profileId === null) {
        return of(router.createUrlTree(['/profiles']));
      }

      return forkJoin([
        savegameService.ensureLoaded(profileId),
        achievementService.ensureLoaded(profileId).pipe(catchError(() => of(null))),
        statisticsService.ensureLoaded(profileId).pipe(catchError(() => of(null))),
      ]).pipe(
        map(() => {
          if (profileId !== gameState.activeProfileId()) return false;
          const world = route.paramMap.get('themeId');
          const selected = world ?? savegameService.latest();
          if (selected) savegameService.restore(selected);
          if (
            world &&
            !gameState.activeDifficultyLevel() &&
            !route.routeConfig?.path?.endsWith('/level')
          )
            return router.createUrlTree(['theme', world, 'level']);
          return true;
        }),
        catchError(() => of(router.createUrlTree(['/profiles']))),
      );
    }),
  );
};
