import { Achievement, AchievementCondition, MapEntry, WorldConfig } from '../models/content.types';
import { ThemeProgress } from '../models/game-state.types';
import type { BuildingInstance, WorldProgress } from '../models/world-progress.types';
import { buttonsOf, touchedButtons } from './climb.rules';

/**
 * Reine Rechnerei ohne Zugriff auf Speicher oder Signale — Vorbild
 * `progress.rules.ts`. Das Backend kennt keinen dieser Bedingungstypen
 * (Plan Phase 7, AK 6) — die Auswertung passiert ausschließlich hier.
 */

function totalStars(progress: ThemeProgress): number {
  return Object.values(progress).reduce((sum: number, entry) => sum + entry.stars, 0);
}

function isStageCompleted(world: WorldConfig, stageId: string, progress: ThemeProgress): boolean {
  const stage = world.arc_overview.stages.find((entry) => entry.map_id === stageId);
  const map = stage === undefined ? undefined : world.maps.find((entry: MapEntry) => entry.id === stage.map_id);

  // Ein Bedingungstipp, der auf keine Etappe/Map trifft (Content-Tippfehler),
  // gilt als nicht erfüllt statt die Auswertung abstürzen zu lassen.
  if (map === undefined) {
    return false;
  }

  // Ein Hinweis-Knoten ohne episode_ref (z. B. eine verschlossene Arena) hat
  // nichts zu schaffen und zählt für die Etappe immer als erledigt.
  return map.nodes.every((node) => node.episode_ref === undefined || progress[node.episode_ref] !== undefined);
}

/** Verschiedene Gebäudearten, die der Spieler errichtet hat. Zentrale und geschenkte Wahrzeichen stehen von selbst. */
function builtKinds(world: WorldConfig, worldProgress: WorldProgress): number {
  const base = world.economy?.base[world.base_id ?? ''];
  const given = new Set([
    base?.hq_building_id,
    ...(base?.city?.landmarks ?? [])
      .filter(({ costs }) => costs === undefined)
      .map(({ building_id }) => building_id),
  ]);
  const kinds = worldProgress.base.buildings.map(({ buildingId }: BuildingInstance) => buildingId);

  return new Set(kinds.filter((id: string) => !given.has(id))).size;
}

function hasAllButtons(
  world: WorldConfig,
  episodeId: string,
  worldProgress: WorldProgress,
): boolean {
  const mission = world.economy?.mission[episodeId];
  const buttons = buttonsOf(mission);

  // Ohne bekannte Knöpfe ist die Mission unbekannt, das zählt nicht als erfüllt.
  return (
    buttons.length > 0 && touchedButtons(worldProgress, episodeId, mission).length === buttons.length
  );
}

function isConditionMet(
  condition: AchievementCondition,
  world: WorldConfig,
  progress: ThemeProgress,
  worldProgress: WorldProgress,
): boolean {
  switch (condition.type) {
    case 'mission_completed':
      return progress[condition.episode_id] !== undefined;
    case 'threads_complete':
      return worldProgress.fullThreadMissions?.includes(condition.episode_id) ?? false;
    case 'buttons_complete':
      return condition.episode_ids.every((id: string) => hasAllButtons(world, id, worldProgress));
    case 'buildings_built':
      return builtKinds(world, worldProgress) >= condition.count;
    case 'cards_complete':
      return condition.card_ids.every((id: string) => worldProgress.cards.includes(id));
    case 'episodes_completed':
      return Object.keys(progress).length >= condition.count;
    case 'stars_total':
      return totalStars(progress) >= condition.count;
    case 'episode_perfect':
      return (progress[condition.episode_id]?.stars ?? 0) >= 3;
    case 'stage_completed':
      return isStageCompleted(world, condition.stage_id, progress);
  }
}

/** Schlüssel aller Erfolge, deren Bedingung der aktuelle Fortschritt erfüllt. */
export function evaluate(
  achievements: readonly Achievement[],
  world: WorldConfig,
  progress: ThemeProgress,
  worldProgress: WorldProgress,
): string[] {
  return achievements
    .filter((achievement: Achievement) =>
      isConditionMet(achievement.condition, world, progress, worldProgress),
    )
    .map((achievement: Achievement) => achievement.key);
}

function episodeName(world: WorldConfig, episodeId: string): string | null {
  for (const map of world.maps) {
    const node = map.nodes.find((entry) => entry.episode_ref === episodeId);

    if (node !== undefined) {
      return node.name;
    }
  }

  return null;
}

function placeText(world: WorldConfig, episodeId: string): string {
  const name = episodeName(world, episodeId);

  return name === null ? 'dieser Mission' : `„${name}“`;
}

function stageName(world: WorldConfig, stageId: string): string | null {
  return world.arc_overview.stages.find((stage) => stage.map_id === stageId)?.name ?? null;
}

/**
 * Ein kindgerechter Hinweis, was zu einem noch offenen Erfolg fehlt (Plan
 * Phase 7, AK 5) — kein Rätselraten, sondern eine klare Ansage.
 */
export function conditionHint(condition: AchievementCondition, world: WorldConfig): string {
  switch (condition.type) {
    case 'episodes_completed':
      return condition.count === 1
        ? 'Schaffe einen Ort.'
        : `Schaffe ${condition.count} Orte.`;
    case 'stars_total':
      return `Sammle ${condition.count} Trophäen.`;
    case 'episode_perfect': {
      const name = episodeName(world, condition.episode_id);

      return name === null
        ? 'Schaffe diesen Ort mit drei Trophäen.'
        : `Schaffe „${name}“ mit drei Trophäen.`;
    }
    case 'stage_completed': {
      const name = stageName(world, condition.stage_id);

      return name === null
        ? 'Schaffe diese Etappe vollständig.'
        : `Schaffe die Etappe „${name}“ vollständig.`;
    }
    case 'mission_completed':
      return `Schaffe ${placeText(world, condition.episode_id)}.`;
    case 'threads_complete':
      return `Finde in ${placeText(world, condition.episode_id)} alle Fäden in einem Lauf.`;
    case 'buttons_complete':
      return condition.episode_ids.length === 1
        ? `Finde alle Knöpfe in ${placeText(world, condition.episode_ids[0] ?? '')}.`
        : `Finde alle Knöpfe an ${condition.episode_ids.length} Orten. Du darfst mehrmals suchen.`;
    case 'buildings_built':
      return condition.count === 1
        ? 'Baue ein Gebäude.'
        : `Baue ${condition.count} verschiedene Gebäude.`;
    case 'cards_complete':
      return condition.card_ids.length === 1
        ? 'Finde die Sammelkarte dazu.'
        : `Sammle alle ${condition.card_ids.length} Karten.`;
  }
}
