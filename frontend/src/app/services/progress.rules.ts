import { ProgressState } from '../models/game-state.types';
import { MapEntry, WorldConfig } from '../models/content.types';

/**
 * Reine Rechnerei ohne Zugriff auf Speicher oder Signale — bleibt
 * unverändert, wenn Meilenstein 4 `ProgressService` gegen die Savegame-
 * Schnittstelle tauscht (ADR-006).
 */

/** Freiwillige Missionen halten nichts auf, weder den nächsten Ort noch die nächste Etappe. */
export function isOptionalMission(world: WorldConfig, episodeId: string): boolean {
  return world.economy?.mission[episodeId]?.optional === true;
}

/** Missionen einer Karte in Spielreihenfolge. Hinweisorte ohne Episode zählen nicht. */
export function missionsOf(map: MapEntry): readonly string[] {
  return map.nodes.flatMap(({ episode_ref }) => (episode_ref === undefined ? [] : [episode_ref]));
}

/** Alle Missionen der Welt, erst die Hauptmissionen in Spielreihenfolge, danach die freiwilligen. */
export function missionsByPriority(
  world: WorldConfig,
): readonly { readonly id: string; readonly name: string }[] {
  const missions = world.arc_overview.stages.flatMap(({ map_id }) =>
    (world.maps.find(({ id }: MapEntry) => id === map_id)?.nodes ?? []).flatMap(
      ({ episode_ref, name }) => (episode_ref === undefined ? [] : [{ id: episode_ref, name }]),
    ),
  );

  return [
    ...missions.filter(({ id }) => !isOptionalMission(world, id)),
    ...missions.filter(({ id }) => isOptionalMission(world, id)),
  ];
}

/** Sind alle Hauptmissionen einer Karte geschafft? Ohne Missionen gibt es nichts zu tun, sie gilt als geschafft. */
export function isAreaCompleted(
  world: WorldConfig,
  map: MapEntry,
  isCompleted: (episodeId: string) => boolean,
): boolean {
  return missionsOf(map).every((id: string) => isOptionalMission(world, id) || isCompleted(id));
}

/** Zustand jeder Etappe, Schlüssel = `map_id`. */
export function stageStates(
  world: WorldConfig,
  isCompleted: (episodeId: string) => boolean,
): Map<string, ProgressState> {
  const states = new Map<string, ProgressState>();
  let previousStagesDone = true;

  for (const stage of world.arc_overview.stages) {
    const map = world.maps.find((entry: MapEntry) => entry.id === stage.map_id);

    // Verweist eine Etappe auf eine Karte, die es nicht gibt, gilt sie als
    // gesperrt — kein Absturz wegen eines Content-Tippfehlers.
    if (map === undefined) {
      states.set(stage.map_id, 'locked');
      previousStagesDone = false;
      continue;
    }

    if (!previousStagesDone) {
      states.set(stage.map_id, 'locked');
    } else if (isAreaCompleted(world, map, isCompleted)) {
      states.set(stage.map_id, 'done');
    } else {
      states.set(stage.map_id, 'current');
      previousStagesDone = false;
    }
  }

  return states;
}

/** Zustand jedes Orts einer Karte, Schlüssel = `node.id`. */
export function nodeStates(
  world: WorldConfig,
  map: MapEntry,
  isCompleted: (episodeId: string) => boolean,
  stage: ProgressState,
): Map<string, ProgressState> {
  const states = new Map<string, ProgressState>();

  if (stage === 'locked') {
    for (const node of map.nodes) {
      states.set(node.id, 'locked');
    }
    return states;
  }

  let currentAssigned = false;

  for (const node of map.nodes) {
    if (node.episode_ref === undefined) {
      // Hinweis-Knoten: immer erreichbar, blockiert nie die Reihenfolge dahinter.
      states.set(node.id, 'done');
      continue;
    }

    if (isCompleted(node.episode_ref)) {
      states.set(node.id, 'done');
      continue;
    }

    // Erster nicht geschaffter Ort — nur wenn die Etappe nicht gesperrt ist.
    if (!currentAssigned) {
      states.set(node.id, 'current');
      currentAssigned = !isOptionalMission(world, node.episode_ref);
    } else {
      states.set(node.id, 'locked');
    }
  }

  return states;
}

/**
 * Welche Kachel-Ids laut aktuellem Fortschritt freigeschaltet sein SOLLTEN —
 * die erste immer, jede weitere erst, wenn alle Punkte der vorherigen fertig
 * sind. `pointsByTile` gruppiert die schon bekannten Punkt-Zustände nach
 * Kachel; der Aufrufer baut sie, diese Funktion kennt kein Content-Schema.
 *
 * Eine Kachel ohne Punkte (reine Landschaft) gilt als durchgespielt und hält
 * die nächste nicht auf.
 */
export function derivedUnlockedTileIds(
  orderedTileIds: readonly string[],
  pointsByTile: ReadonlyMap<string, readonly ProgressState[]>,
): readonly string[] {
  const unlocked: string[] = [];

  for (const tileId of orderedTileIds) {
    unlocked.push(tileId);

    const states = pointsByTile.get(tileId) ?? [];
    const tileDone = states.every((state: ProgressState) => state === 'done');

    if (!tileDone) {
      break;
    }
  }

  return unlocked;
}

/** Bei nur einer Stufe führt der Einstieg direkt zur Karte. */
export function offersLevelChoice(world: WorldConfig): boolean {
  return world.difficulty_levels.length > 1;
}
