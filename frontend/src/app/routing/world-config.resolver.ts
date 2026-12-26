import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, RedirectCommand, ResolveFn, Router } from '@angular/router';
import { Observable, catchError, from, of, switchMap } from 'rxjs';

import { WorldContext } from '../models/content.types';
import type { DispatchResult, WorldEffect } from '../models/world-actions.types';
import { ContentService, ReleaseUnavailable } from '../services/content.service';
import { GameStateService } from '../services/game-state.service';
import { areaBlocker, missingText, missionBlocker } from '../services/progression.rules';
import { SavegameService } from '../services/savegame.service';

/** Schlüssel im Navigationszustand: Begründung, warum eine Weiterleitung stattfand. */
const ACCESS_NOTICE = 'accessNotice';

const UNAVAILABLE_NOTICE =
  'Die Weltversion deines Spielstands ist nicht mehr erreichbar. Dein Stand bleibt gesichert, bis sie wieder freigegeben ist.';
const NO_BASE_NOTICE = 'Diese Welt hat keine Basis.';
const NOT_ADOPTED_NOTICE =
  'Die neue Weltversion ließ sich nicht übernehmen. Du spielst auf der bisherigen Karte weiter.';

/** Begründung der Weiterleitung, die zur laufenden Navigation geführt hat. Nur währenddessen lesbar. */
export function arrivalNotice(router: Router): string | null {
  const notice: unknown = router.currentNavigation()?.extras.state?.[ACCESS_NOTICE];

  return typeof notice === 'string' ? notice : null;
}

interface Blocked {
  readonly commands: readonly string[];
  readonly notice: string;
}

/**
 * Lädt die Welt in der Fassung, an die der Spielstand gebunden ist oder auf die er wechseln darf,
 * prüft in Basiswelten den Zugang zu Gebiet und Mission und schreibt erst danach Position und
 * Release. Gesperrte Ziele, auch per Direktlink, führen auf die erreichbare Karte mit Begründung.
 */
export const worldConfigResolver: ResolveFn<WorldContext | null> = (
  route,
): Observable<WorldContext | null | RedirectCommand> => {
  const content = inject(ContentService);
  const gameState = inject(GameStateService);
  const savegame = inject(SavegameService);
  const router = inject(Router);
  const themeId = route.paramMap.get('themeId');

  if (themeId === null) {
    return of(null);
  }

  const activeProfileId = gameState.playerKey();
  const atMap = route.data['checkRelease'] === true;
  const state = savegame.stateFor(themeId);
  const savedRelease = state.worldProgress.releaseId;
  const notice = arrivalNotice(router);
  const redirect = (commands: readonly string[], notice: string): RedirectCommand =>
    new RedirectCommand(router.createUrlTree([...commands]), { state: { [ACCESS_NOTICE]: notice } });

  return content
    .openWorld(themeId, activeProfileId, {
      atMap,
      hasUnfinishedRun: state.run !== null,
      hasPendingActions: savegame.hasPendingActions(themeId),
      savedRelease,
      savedProgress: state.worldProgress,
    })
    .pipe(
      switchMap((world): Observable<WorldContext | null | RedirectCommand> => {
        if (world === null) {
          return of(null);
        }

        const blocked = blockedTarget(route, world, content, savegame);
        if (blocked !== null) {
          return of(redirect(blocked.commands, blocked.notice));
        }

        const [onlyMap] = world.maps;
        // Der direkte Rückweg soll auch bei nur einem Gebiet auf der Weltkarte bleiben.
        if (route.data['isOverview'] === true && route.queryParamMap.get('overview') !== 'show'
          && world.maps.length === 1 && onlyMap) {
          const rules = content.rulesFor(themeId, world.release_id);
          const progress = savegame.projectedProgress(themeId, world.release_id);
          if (!rules?.progression || areaBlocker(progress, rules, onlyMap.id) === null) {
            return of(new RedirectCommand(
              router.createUrlTree(['/theme', themeId, 'map', onlyMap.id]),
              { replaceUrl: true, state: { [ACCESS_NOTICE]: notice } },
            ));
          }
        }

        const shown = withNotice(world, notice);
        if (!atMap && !route.paramMap.has('episodeId')) {
          return of(shown);
        }

        const visit = savegame.visit(themeId, world.release_id, visitedPosition(route, themeId, savegame));
        return from(visit).pipe(
          switchMap((result) => {
            // Die neue Bindung gilt erst, wenn der Spielstand den Wechsel gesichert hat.
            if (result?.ok === false && savedRelease !== null && savedRelease !== world.release_id) {
              return content.keepRelease(themeId, activeProfileId, savedRelease, NOT_ADOPTED_NOTICE);
            }
            const granted = transitionNotice(result);
            return of(granted === null ? shown : withNotice(shown, granted));
          }),
        );
      }),
      catchError((error: unknown) =>
        of(error instanceof ReleaseUnavailable ? redirect(['/'], UNAVAILABLE_NOTICE) : null),
      ),
    );
};

/**
 * Die Basis ändert die Position des Profils nicht: Wer von einer Mission aus hineinschaut, setzt
 * sie danach fort. Alle anderen Ansichten merken sich ihr Ziel.
 */
function visitedPosition(
  route: ActivatedRouteSnapshot,
  themeId: string,
  savegame: SavegameService,
): { episodeId: string | null; nodeId: string | null } {
  if (route.data['isBase'] === true) {
    const position = savegame.positionFor(themeId);

    return { episodeId: position?.episodeId ?? null, nodeId: position?.nodeId ?? null };
  }
  const atMap = route.data['checkRelease'] === true;

  return {
    episodeId: route.paramMap.get('episodeId'),
    nodeId: atMap ? route.paramMap.get('mapId') : (savegame.positionFor(themeId)?.nodeId ?? null),
  };
}

/** Die Ersatzausstattung für Missionen aus der Zeit vor der Basis, die dieser Besuch gutgeschrieben hat. */
function transitionNotice(result: DispatchResult | null): string | null {
  if (result?.ok !== true) {
    return null;
  }
  const granted = result.effects.find(
    (effect: WorldEffect): effect is Extract<WorldEffect, { type: 'transition_granted' }> =>
      effect.type === 'transition_granted',
  );

  return granted === undefined || granted.gains.length === 0
    ? null
    : `Für deine früheren Missionen hast du erhalten: ${granted.gains.join(' · ')}.`;
}

function withNotice(world: WorldContext, notice: string | null): WorldContext {
  if (notice === null) {
    return world;
  }
  const releaseNotice = world.releaseNotice ? `${notice} ${world.releaseNotice}` : notice;

  return { ...world, releaseNotice };
}

/**
 * V1 behält ihre Kachelregeln, ohne Sperre im Resolver. In Basiswelten zählen Bedingung,
 * Kartenvorgänger und dauerhaft erreichte Zugänge. Erledigte und angefangene Missionen bleiben
 * immer spielbar.
 */
function blockedTarget(
  route: ActivatedRouteSnapshot,
  world: WorldContext,
  content: ContentService,
  savegame: SavegameService,
): Blocked | null {
  const rules = content.rulesFor(world.world_id, world.release_id);
  if (route.data['isBase'] === true) {
    // Ohne Basisvertrag, auch per Direktlink, gibt es nichts zu zeigen: zurück zur Etappenkarte.
    return rules?.base === undefined
      ? { commands: ['/theme', world.world_id, 'timeline'], notice: NO_BASE_NOTICE }
      : null;
  }
  const progression = rules?.progression;
  if (rules === undefined || progression === undefined) {
    return null;
  }

  const root = ['/theme', world.world_id];
  const timeline = [...root, 'timeline'];
  const progress = savegame.projectedProgress(world.world_id, world.release_id);
  const episodeId = route.paramMap.get('episodeId');
  const mapId = route.paramMap.get('mapId');

  if (episodeId !== null) {
    const state = savegame.stateFor(world.world_id);
    if (state.run?.episodeId === episodeId || Object.hasOwn(state.progress, episodeId)) {
      return null;
    }
    const missing = missionBlocker(progress, rules, episodeId);
    if (missing === null) {
      return null;
    }
    const area = Object.hasOwn(progression.missionAreas, episodeId)
      ? progression.missionAreas[episodeId]
      : undefined;
    const notice = `Noch verschlossen. ${missingText(missing, world)}`;
    if (area !== undefined && areaBlocker(progress, rules, area) === null) {
      return { commands: [...root, 'map', area], notice };
    }

    return { commands: timeline, notice };
  }

  if (mapId !== null) {
    const missing = areaBlocker(progress, rules, mapId);

    return missing === null
      ? null
      : { commands: timeline, notice: `Noch verschlossen. ${missingText(missing, world)}` };
  }

  return null;
}
