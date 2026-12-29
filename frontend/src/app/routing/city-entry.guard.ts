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
export const cityEntryGuard: CanActivateFn = async (): Promise<UrlTree> => {
  const content = inject(ContentService);
  const saves = inject(SavegameService);
  const router = inject(Router);

  const { installed_themes } = await firstValueFrom(content.getInstalledThemes());
  const last = saves.latest();
  const worlds = [...installed_themes].sort(
    (one: InstalledTheme, other: InstalledTheme) => Number(other.world_id === last) - Number(one.world_id === last),
  );

  for (const { world_id, release_id } of worlds) {
    // Eine Welt, die sich nicht laden lässt, hält die anderen nicht auf.
    const rules = await content.loadRules(world_id, release_id).catch(() => null);
    if (rules?.base !== undefined) return router.createUrlTree(['/stadt', world_id]);
  }

  return router.createUrlTree(['/']);
};
