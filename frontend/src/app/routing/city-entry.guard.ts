import { inject } from '@angular/core';
import { CanActivateFn, Router, type UrlTree } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import type { InstalledTheme } from '../models/content.types';
import { ContentService } from '../services/content.service';
import { SavegameService } from '../services/savegame.service';

/**
 * `/stadt` ohne Welt: Es führt in die zuletzt gespielte, sonst in die erste Welt mit Stadt.
 * Die Spielstände sind hier schon geladen, weil die Elternroute darauf wartet.
 */
export const cityEntryGuard: CanActivateFn = async (route): Promise<UrlTree> => {
  const content = inject(ContentService);
  const saves = inject(SavegameService);
  const router = inject(Router);

  const { installed_themes } = await firstValueFrom(content.getCityThemes()).catch(() => ({ installed_themes: [] }));
  const last = saves.latest();
  const wanted = route.queryParamMap.get('welt') ?? last;
  const worlds = [...installed_themes].sort(
    (one: InstalledTheme, other: InstalledTheme) => Number(other.world_id === wanted) - Number(one.world_id === wanted) ||
      Number(other.world_id === last) - Number(one.world_id === last),
  );

  for (const { world_id, release_id, has_base } of worlds) {
    if (has_base === false) continue;
    // Eine Welt, die sich nicht laden lässt, hält die anderen nicht auf.
    const saved = saves.stateFor(world_id).worldProgress.releaseId;
    const rules = await content.loadRules(world_id, saved ?? release_id).catch(() => null);
    if (rules?.base !== undefined) return router.createUrlTree(['/stadt', world_id], { queryParams: route.queryParams });
  }

  return router.createUrlTree(['/']);
};
