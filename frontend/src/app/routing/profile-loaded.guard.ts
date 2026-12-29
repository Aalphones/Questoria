import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { EMPTY, catchError, defaultIfEmpty, forkJoin, map, of, switchMap } from 'rxjs';

import { AchievementService } from '../services/achievement.service';
import { AuthService } from '../services/auth.service';
import { DraftPreviewService, PREVIEW_PROFILE_ID } from '../services/draft-preview.service';
import { GameStateService } from '../services/game-state.service';
import { LearningLogService } from '../services/learning-log.service';
import { ProfileService } from '../services/profile.service';
import { SavegameService } from '../services/savegame.service';
import { StatisticsService } from '../services/statistics.service';

export const profileLoadedGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const profileService = inject(ProfileService);
  const savegameService = inject(SavegameService);
  const achievementService = inject(AchievementService);
  const statisticsService = inject(StatisticsService);
  const gameState = inject(GameStateService);
  const learningLog = inject(LearningLogService);
  const preview = inject(DraftPreviewService);
  const router = inject(Router);

  const session = preview.session();
  if (session !== null && !route.data['profileOnly']) {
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
    switchMap(({ id }) => {
      learningLog.flush();

      if (route.data['profileOnly']) return of(true);

      return forkJoin([
        savegameService.ensureLoaded(id),
        achievementService.ensureLoaded(id).pipe(catchError(() => of(null))),
        statisticsService.ensureLoaded(id).pipe(catchError(() => of(null))),
      ]).pipe(
        map(() => {
          if (id !== gameState.activeProfileId()) return false;
          const world = route.paramMap.get('themeId');
          const selected = world ?? savegameService.latest();
          if (selected) savegameService.restore(selected);
          if (
            world &&
            route.data['isCity'] !== true &&
            !gameState.activeDifficultyLevel() &&
            !route.routeConfig?.path?.endsWith('/level')
          )
            return router.createUrlTree(['theme', world, 'level']);
          return true;
        }),
      );
    }),
    defaultIfEmpty(false),
    catchError(() =>
      of(
        auth.currentUser() !== null
          ? router.createUrlTree(['/spielstand-fehler'], { queryParams: { retry: state.url } })
          : false,
      ),
    ),
  );
};
