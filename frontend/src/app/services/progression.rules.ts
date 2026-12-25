import type { MapEntry, MapNode, WorldConfig } from '../models/content.types';
import type { Requirement } from '../models/economy.types';
import type { ProgressState } from '../models/game-state.types';
import type {
  Gate,
  Rejection,
  RewardPackage,
  WorldEffect,
  WorldRules,
} from '../models/world-actions.types';
import type { WorldProgress } from '../models/world-progress.types';
import { settle, type Settlement } from './production.rules';
import { meets } from './requirement.rules';
import { credit } from './reward.rules';

/**
 * Zugänge einer Basiswelt (ADR-041). Rein und ohne Speicher: Spiel, Karte und Resolver werten mit
 * denselben Funktionen aus. Erreichte Gebiete und Missionen stehen dauerhaft in
 * `unlockedAreas`/`unlockedMissions` und bleiben offen, auch wenn eine Bedingung später nicht mehr hält.
 */

/** Die erste Voraussetzung, die fehlt. `unlisted`: Der Katalog nennt das Ziel nicht. */
export type Missing =
  | Exclude<Requirement, { readonly type: 'all' | 'any' }>
  | { readonly type: 'unlisted' };

function entryOf<T>(record: Readonly<Record<string, T>> | undefined, key: string): T | undefined {
  return record !== undefined && Object.hasOwn(record, key) ? record[key] : undefined;
}

export function evaluateRequirement(world: WorldProgress, rules: WorldRules, gate: Gate): boolean {
  return gate === true || meets(world, rules, gate);
}

/** Wie `unmet` im Validator: bei `all` die erste offene Teilbedingung, bei `any` die erste Alternative. */
export function firstUnmet(world: WorldProgress, rules: WorldRules, gate: Gate): Missing | null {
  if (gate === true || meets(world, rules, gate)) return null;
  if ('conditions' in gate) {
    for (const child of gate.conditions) {
      const found = firstUnmet(world, rules, child);
      if (found !== null) return found;
    }
    return { type: 'unlisted' };
  }
  return gate;
}

export function areaBlocker(
  world: WorldProgress,
  rules: WorldRules,
  areaId: string,
): Missing | null {
  if (world.unlockedAreas.includes(areaId)) return null;
  const gate = entryOf(rules.progression?.areas, areaId);
  return gate === undefined ? { type: 'unlisted' } : firstUnmet(world, rules, gate);
}

/** Gebiet, Kartenvorgänger und eigene Bedingung in dieser Reihenfolge, wie der Validator sperrt. */
export function missionBlocker(
  world: WorldProgress,
  rules: WorldRules,
  episodeId: string,
): Missing | null {
  if (world.unlockedMissions.includes(episodeId) || world.completedMissions.includes(episodeId)) {
    return null;
  }
  const progression = rules.progression;
  const area = entryOf(progression?.missionAreas, episodeId);
  const gate = entryOf(progression?.missions, episodeId);
  if (progression === undefined || area === undefined || gate === undefined) {
    return { type: 'unlisted' };
  }
  const areaMissing = areaBlocker(world, rules, area);
  if (areaMissing !== null) return areaMissing;
  const previous = entryOf(progression.predecessors, episodeId);
  if (previous !== undefined && !world.completedMissions.includes(previous)) {
    return { type: 'mission_completed', episode_id: previous };
  }
  return firstUnmet(world, rules, gate);
}

/** Alle neu erfüllten Zugänge. Ohne Neues kommt dasselbe Objekt zurück, dann entsteht kein Zug. */
export function deriveUnlocks(world: WorldProgress, rules: WorldRules): WorldProgress {
  const progression = rules.progression;
  if (progression === undefined) return world;
  const areas = Object.keys(progression.areas).filter(
    (id: string) => !world.unlockedAreas.includes(id) && areaBlocker(world, rules, id) === null,
  );
  const withAreas =
    areas.length > 0 ? { ...world, unlockedAreas: [...world.unlockedAreas, ...areas] } : world;
  const missions = Object.keys(progression.missions).filter(
    (id: string) =>
      !withAreas.unlockedMissions.includes(id) && missionBlocker(withAreas, rules, id) === null,
  );
  return missions.length > 0
    ? { ...withAreas, unlockedMissions: [...withAreas.unlockedMissions, ...missions] }
    : withAreas;
}

function transitionReceipt(worldId: string, episodeId: string): string {
  return JSON.stringify([worldId, episodeId, 'transition']);
}

/**
 * Ersatzausstattung für Missionen, die ein Profil vor der Basis abgeschlossen hat (`progress` ohne
 * Eintrag in `completedMissions`). Jeder Übergang zählt genau einmal, belegt durch seine Quittung.
 * `null`: nichts fällig.
 */
export function grantTransitions(
  settled: Settlement,
  progress: Readonly<Record<string, unknown>>,
  worldId: string,
  rules: WorldRules,
  atMs: number,
): { readonly world: WorldProgress; readonly effect: WorldEffect } | Rejection | null {
  const { world } = settled;
  const due = (rules.progression?.transitions ?? []).filter(
    ({ episodeId }) =>
      Object.hasOwn(progress, episodeId) &&
      !world.completedMissions.includes(episodeId) &&
      !world.receipts.includes(transitionReceipt(worldId, episodeId)),
  );
  if (due.length === 0) return null;

  const packages: RewardPackage[] = [];
  for (const { rewardIds } of due) {
    for (const id of rewardIds) {
      const grant = entryOf(rules.rewards, id);
      if (grant === undefined) return { error: 'unknown', path: 'rewards.' + id };
      packages.push(grant);
    }
  }
  const payout = credit(world, packages, settled.free, rules.labels);
  if (payout === null) return { error: 'unknown', path: 'rewards' };
  const after = settle(payout.world, rules, atMs);
  if ('error' in after) return after;

  const episodeIds = due.map(({ episodeId }) => episodeId);
  return {
    world: {
      ...after.world,
      completedMissions: [...new Set([...after.world.completedMissions, ...episodeIds])],
      receipts: [
        ...new Set([
          ...after.world.receipts,
          ...episodeIds.map((episodeId: string) => transitionReceipt(worldId, episodeId)),
        ]),
      ],
    },
    effect: { type: 'transition_granted', episodeIds, gains: payout.gains },
  };
}

/** Etappenansicht einer Basiswelt: offen heißt erreichbar, fertig heißt alle Missionen erledigt. */
export function areaStates(
  config: WorldConfig,
  world: WorldProgress,
  rules: WorldRules,
  isCompleted: (episodeId: string) => boolean,
): Map<string, ProgressState> {
  const states = new Map<string, ProgressState>();
  for (const { map_id } of config.arc_overview.stages) {
    const map = config.maps.find((entry: MapEntry) => entry.id === map_id);
    if (map === undefined || areaBlocker(world, rules, map_id) !== null) {
      states.set(map_id, 'locked');
      continue;
    }
    const isDone = map.nodes.every(
      (node: MapNode) => node.episode_ref === undefined || isCompleted(node.episode_ref),
    );
    states.set(map_id, isDone ? 'done' : 'current');
  }
  return states;
}

/** Ortskarte einer Basiswelt. Mehrere Orte dürfen zugleich offen sein, Hinweisorte nie gesperrt. */
export function missionStates(
  map: MapEntry,
  world: WorldProgress,
  rules: WorldRules,
  isCompleted: (episodeId: string) => boolean,
): Map<string, ProgressState> {
  const states = new Map<string, ProgressState>();
  for (const node of map.nodes) {
    const episodeId = node.episode_ref;
    if (episodeId === undefined || isCompleted(episodeId)) {
      states.set(node.id, 'done');
    } else if (missionBlocker(world, rules, episodeId) === null) {
      states.set(node.id, 'current');
    } else {
      states.set(node.id, 'locked');
    }
  }
  return states;
}

function missionName(config: WorldConfig, episodeId: string): string {
  for (const map of config.maps) {
    const node = map.nodes.find((entry: MapNode) => entry.episode_ref === episodeId);
    if (node !== undefined) return node.name;
  }
  return episodeId;
}

function buildingName(config: WorldConfig, buildingId: string): string {
  const building = config.economy?.building;
  return entryOf(building, buildingId)?.name ?? buildingId;
}

/** Der Satz unter einem gesperrten Ort, der genau die fehlende Mission oder Stufe nennt. */
export function missingText(missing: Missing, config: WorldConfig): string {
  switch (missing.type) {
    case 'mission_completed':
      return `Schließe zuerst „${missionName(config, missing.episode_id)}“ ab.`;
    case 'base_level_at_least': {
      const hq = config.base_id ? entryOf(config.economy?.base, config.base_id)?.hq_building_id : undefined;
      const name = hq === undefined ? 'die Zentrale' : `„${buildingName(config, hq)}“`;
      return `Baue zuerst ${name} auf Stufe ${missing.level} aus.`;
    }
    case 'building_level_at_least': {
      const name = buildingName(config, missing.building_id);
      return missing.level <= 1
        ? `Baue zuerst „${name}“.`
        : `Baue zuerst „${name}“ auf Stufe ${missing.level} aus.`;
    }
    case 'blueprint_owned': {
      const plan = entryOf(config.economy?.blueprint, missing.blueprint_id)?.name ?? missing.blueprint_id;
      return `Dafür brauchst du den Bauplan „${plan}“.`;
    }
    case 'item_owned': {
      const item = entryOf(config.economy?.item, missing.item_id);
      const name = item?.name ?? missing.item_id;
      return item?.costs ? `Flicke zuerst „${name}“ im Atelier.` : `Dafür brauchst du „${name}“.`;
    }
    case 'unlisted':
      return 'Dieser Ort ist in dieser Weltversion noch nicht freigegeben.';
  }
}
