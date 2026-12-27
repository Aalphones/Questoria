import { HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, forkJoin, map, of, switchMap, throwError } from 'rxjs';

import { eventRefOf } from '../features/episode/resolve-event-config';
import type { Episode, WorldRelease } from '../models/content.types';
import type { ContentService } from '../services/content.service';

/**
 * Darf ein angefangener Lauf ins Ziel-Release mitgehen? Nur wenn seine Mission dort dieselbe ist:
 * Ablauf, Vergaben, ausgelagerte Events und Datenpools. Eine dort fehlende Datei gilt als geändert,
 * jeder andere Ladefehler geht an den Aufrufer.
 */
export function isSameMission(
  content: ContentService,
  bound: WorldRelease,
  target: WorldRelease,
  episodeId: string,
): Observable<boolean> {
  return forkJoin([
    missionContent(content, bound, episodeId),
    missionContent(content, target, episodeId).pipe(
      catchError((error: unknown) =>
        error instanceof HttpErrorResponse && error.status === 404 ? of(null) : throwError(() => error),
      ),
    ),
  ]).pipe(map(([before, after]) => before === after));
}

function missionContent(content: ContentService, release: WorldRelease, episodeId: string): Observable<string> {
  return content.getEpisode(release, episodeId).pipe(
    switchMap((episode: Episode) => {
      const files = [
        ...episode.events.flatMap(({ config }) => {
          const ref = eventRefOf(config);

          return ref === null ? [] : [content.getEvent(release, ref)];
        }),
        ...(episode.data_pool_ids ?? []).map((id) => content.getDataPool(release, id)),
      ];
      const rules = content.rulesFor(release.world_id, release.release_id)?.missions?.[episodeId];
      const loaded: Observable<unknown[]> = files.length === 0 ? of([]) : forkJoin<unknown[]>(files);

      return loaded.pipe(map((entries) => JSON.stringify([episode, rules ?? null, entries])));
    }),
  );
}
