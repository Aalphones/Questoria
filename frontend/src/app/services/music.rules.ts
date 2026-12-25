import { ActivatedRouteSnapshot } from '@angular/router';

import { Episode, WorldContext } from '../models/content.types';

/** Die geladene Mission samt Release, aus dem sie kommt. */
export interface PlayingMission {
  readonly releaseId: string;
  readonly episode: Episode;
}

/**
 * Welches Stück auf dieser Route läuft, die engste Angabe gilt: Mission oder Stadt vor Gebiet vor Welt.
 *
 * @returns Asset-ID, `null` für Stille oder `undefined`, solange die Mission noch lädt — dann läuft
 *   das bisherige Stück weiter.
 */
export function trackOf(
  world: WorldContext,
  route: Pick<ActivatedRouteSnapshot, 'data' | 'params'>,
  mission: PlayingMission | null,
): string | null | undefined {
  const episodeId = route.params['episodeId'] as string | undefined;
  if (episodeId !== undefined) {
    if (mission?.episode.episode_id !== episodeId || mission.releaseId !== world.release_id) {
      return undefined;
    }
    return (
      mission.episode.music_asset_id ?? areaTrack(world, mission.episode.active_map_id)
    );
  }

  if (route.data['isBase'] === true) {
    const base = world.base_id === undefined ? undefined : world.economy?.base[world.base_id];
    return base?.city?.music_asset_id ?? world.music_asset_id ?? null;
  }

  return areaTrack(world, route.params['mapId'] as string | undefined);
}

function areaTrack(world: WorldContext, mapId: string | undefined): string | null {
  return world.maps.find(({ id }) => id === mapId)?.music_asset_id ?? world.music_asset_id ?? null;
}
