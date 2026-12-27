import type { WorldConfig } from '../models/content.types';
import type { WorldRules } from '../models/world-actions.types';
import {
  BUILDING_GROUPS,
  buildingImage,
  costViews,
  entryOf,
  groupOf,
  missionName,
  openMissionFor,
  shortfallText,
  shortfallsOf,
  type BaseSnapshot,
  type BuildingGroup,
  type CostView,
} from './base-view.rules';
import { sourceText } from './city-view.rules';
import { firstUnmet, missingText, missionBlocker } from './progression.rules';
import { openTrophyRewardIds } from './trophy.rules';

/** Die Ideen-Ansicht, rein und ohne Speicher: je Bauplan eine Karte, geordnet wie das Regal. */

export interface IdeaMission {
  readonly episodeId: string;
  readonly name: string;
}

/** Was der Knopf einer Karte tut: kaufen, im Regal bauen oder das Haus zeigen. */
export type IdeaAction =
  | { readonly kind: 'buy'; readonly blueprintId: string; readonly label: string; readonly isReady: boolean }
  | { readonly kind: 'shelf'; readonly buildingId: string; readonly label: string; readonly isReady: boolean }
  | { readonly kind: 'building'; readonly instanceId: string; readonly label: string; readonly isReady: boolean };

export interface IdeaCard {
  readonly id: string;
  readonly name: string;
  readonly image: string | undefined;
  readonly state: 'owned' | 'open' | 'locked';
  /** Leer, wenn es die Idee schon gibt oder sie keinen Preis hat. */
  readonly costs: readonly CostView[];
  /** Warum es sie noch nicht gibt. */
  readonly reason: string | null;
  readonly mission: IdeaMission | null;
  readonly action: IdeaAction | null;
}

export interface IdeaRow {
  readonly id: BuildingGroup;
  readonly label: string;
  readonly cards: readonly IdeaCard[];
}

interface Plan {
  readonly id: string;
  readonly name: string;
  readonly buildingId: string;
  readonly level: number;
}

/** Ideen gibt es nur in Welten, die mindestens eine verkaufen. */
export function hasIdeas(rules: WorldRules): boolean {
  return Object.keys(rules.ideas ?? {}).length > 0;
}

/** Die erste Mission, die diese Idee als Belohnung hergibt. */
function rewardMission(
  config: WorldConfig,
  rules: WorldRules,
  { world }: BaseSnapshot,
  blueprintId: string,
): { readonly mission: IdeaMission; readonly isReachable: boolean } | null {
  const gives = (rewardId: string): boolean =>
    entryOf(rules.rewards, rewardId)?.blueprints?.includes(blueprintId) === true;
  for (const [episodeId, mission] of Object.entries(rules.missions ?? {})) {
    const isFirst = !world.completedMissions.includes(episodeId);
    const rewards = [
      ...(mission.repeat_reward_ids ?? []),
      ...(isFirst ? (mission.first_clear_reward_ids ?? []) : []),
      ...openTrophyRewardIds(config.theme_id,episodeId, mission, world),
    ];
    if (!rewards.some(gives)) continue;

    return {
      mission: { episodeId, name: missionName(config, episodeId) },
      isReachable: missionBlocker(world, rules, episodeId) === null,
    };
  }

  return null;
}

/** Eine gekaufte Idee führt dorthin, wo sie gebraucht wird. */
function ownedAction(rules: WorldRules, { world }: BaseSnapshot, plan: Plan): IdeaAction | null {
  const houses = world.base.buildings.filter(({ buildingId }) => buildingId === plan.buildingId);
  const rule = rules.buildings[plan.buildingId];
  const maxCount = rule === undefined ? 0 : (rule.max_count ?? Infinity);
  const canBuild = plan.level === 1 && plan.buildingId !== rules.base?.hq.building_id && houses.length < maxCount;
  if (canBuild) return { kind: 'shelf', buildingId: plan.buildingId, label: 'Bauen', isReady: true };

  const next = houses.find(({ level }) => level === plan.level - 1);
  const house = next ?? houses[0];
  if (house === undefined) return null;

  return { kind: 'building', instanceId: house.id, label: next ? 'Ausbauen' : 'Ansehen', isReady: true };
}

function cardOf(config: WorldConfig, rules: WorldRules, snapshot: BaseSnapshot, plan: Plan): IdeaCard {
  const { world } = snapshot;
  const card = {
    id: plan.id,
    name: plan.name,
    image: buildingImage(config, plan.buildingId, plan.level),
    costs: [],
    reason: null,
    mission: null,
    action: null,
  };
  if (world.blueprints.includes(plan.id)) {
    return { ...card, state: 'owned', action: ownedAction(rules, snapshot, plan) };
  }

  const idea = entryOf(rules.ideas, plan.id);
  if (idea === undefined) {
    const found = rewardMission(config, rules, snapshot, plan.id);
    const mission = found?.isReachable ? found.mission : null;
    const reason = found
      ? `Gibt es als Belohnung in „${found.mission.name}“.`
      : 'Gibt es später als Belohnung.';

    return { ...card, state: 'locked', reason, mission };
  }

  const costs = costViews(rules, world, idea.costs);
  const unmet = idea.requires ? firstUnmet(world, rules, idea.requires) : null;
  if (unmet !== null) {
    const isPlayable = unmet.type === 'mission_completed' && missionBlocker(world, rules, unmet.episode_id) === null;
    const mission = isPlayable
      ? { episodeId: unmet.episode_id, name: missionName(config, unmet.episode_id) }
      : null;

    return { ...card, state: 'locked', costs, reason: missingText(unmet, config), mission };
  }

  const shortfalls = shortfallsOf(config, rules, world, idea.costs);
  const isReady = shortfalls.length === 0;
  const action: IdeaAction = { kind: 'buy', blueprintId: plan.id, label: 'Kaufen', isReady };
  if (isReady) return { ...card, state: 'open', costs, action };

  return {
    ...card,
    state: 'open',
    costs,
    action,
    reason: [shortfallText(shortfalls), sourceText(shortfalls)].filter((part) => part !== null).join(' '),
    mission: openMissionFor(shortfalls) ?? null,
  };
}

/** Reine Startausstattung ohne Preis ist keine Idee und bleibt außen vor. */
export function ideaRows(config: WorldConfig, rules: WorldRules, snapshot: BaseSnapshot): IdeaRow[] {
  const starting = new Set(rules.base?.startingBlueprints ?? []);
  const plans = Object.values(config.economy?.blueprint ?? {}).flatMap(
    ({ id, name, building_id, level = 1 }): Plan[] => {
      const isIdea = entryOf(rules.ideas, id) !== undefined || !starting.has(id);

      return isIdea && entryOf(rules.buildings, building_id) ? [{ id, name, buildingId: building_id, level }] : [];
    },
  );

  return BUILDING_GROUPS.map(({ id, label }): IdeaRow => ({
    id,
    label,
    cards: plans
      .filter(({ buildingId }: Plan) => groupOf(entryOf(config.economy?.building, buildingId)?.category ?? null) === id)
      .map((plan: Plan) => cardOf(config, rules, snapshot, plan)),
  })).filter(({ cards }: IdeaRow) => cards.length > 0);
}
