import type { ArcStage, MapEntry, WorldConfig } from '../models/content.types';
import type { Requirement } from '../models/economy.types';
import type { WorldRules } from '../models/world-actions.types';
import type { BuildingInstance, WorldProgress } from '../models/world-progress.types';
import {
  addedBenefitsOf,
  benefitsOf,
  buildingImage,
  buildingName,
  costViews,
  levelBlocker,
  type Benefit,
  type Blocker,
  type CostView,
} from './base-view.rules';
import { missionsOf } from './progress.rules';
import { meets } from './requirement.rules';
import { legendaryId } from './world-bonus.rules';

export interface LegendaryStep {
  readonly level: number;
  readonly name: string;
  readonly image: string | undefined;
  readonly state: 'done' | 'next' | 'later';
  readonly benefits: readonly Benefit[];
}

export interface LegendaryChapter {
  readonly name: string;
  readonly isDone: boolean;
}

export interface LegendaryNext {
  readonly name: string;
  readonly costs: readonly CostView[];
  /** `null`: Die Stufe verlangt kein Kapitel, den Grund nennt `blocker`. */
  readonly chapter: LegendaryChapter | null;
  readonly gains: readonly Benefit[];
  readonly blocker: Blocker | null;
}

export interface LegendaryView {
  readonly buildingId: string;
  /** `null`, solange der Stand den Grundbau noch nicht bekommen hat. */
  readonly instanceId: string | null;
  readonly name: string;
  readonly image: string | undefined;
  readonly level: number;
  readonly bonuses: readonly Benefit[];
  readonly steps: readonly LegendaryStep[];
  /** `null`: Alle Stufen stehen. */
  readonly next: LegendaryNext | null;
}

function stepName(level: number): string {
  return level === 1 ? 'Grundbau' : `Stufe ${level}`;
}

function completedMissionOf(requires: Requirement | undefined): string | undefined {
  if (requires?.type === 'mission_completed') return requires.episode_id;
  if (requires?.type !== 'all') return undefined;

  return requires.conditions
    .map((child: Requirement) => completedMissionOf(child))
    .find((id: string | undefined) => id !== undefined);
}

/** Das Kapitel, in dem die verlangte Mission liegt, so wie es die Kapitelauswahl nennt. */
function chapterOf(
  config: WorldConfig,
  rules: WorldRules,
  world: WorldProgress,
  requires: Requirement | undefined,
): LegendaryChapter | null {
  const episodeId = completedMissionOf(requires);
  if (episodeId === undefined || requires === undefined) return null;
  const map = config.maps.find((entry: MapEntry) => missionsOf(entry).includes(episodeId));
  const stage = config.arc_overview.stages.find(({ map_id }: ArcStage) => map_id === map?.id);

  return stage === undefined ? null : { name: stage.name, isDone: meets(world, rules, requires) };
}

/** Das legendäre Gebäude einer Welt für Stadtfenster und Kapitelauswahl. `null`: Die Welt hat keines. */
export function legendaryViewOf(config: WorldConfig, rules: WorldRules, world: WorldProgress): LegendaryView | null {
  const buildingId = legendaryId(rules);
  if (buildingId === undefined) return null;
  const levels = rules.buildings[buildingId].levels;
  const instance = [...world.base.buildings, ...(world.stored ?? [])].find(
    (building: BuildingInstance) => building.buildingId === buildingId,
  );
  const level = instance?.level ?? 1;
  const rule = levels[level];

  return {
    buildingId,
    instanceId: instance?.id ?? null,
    name: buildingName(config, buildingId),
    image: buildingImage(config, buildingId, level),
    level,
    bonuses: benefitsOf(config, rules, world, buildingId, level, instance),
    steps: levels.map((_rule: unknown, index: number): LegendaryStep => ({
      level: index + 1,
      name: stepName(index + 1),
      image: buildingImage(config, buildingId, index + 1),
      state: index < level ? 'done' : index === level ? 'next' : 'later',
      benefits: benefitsOf(config, rules, world, buildingId, index + 1),
    })),
    next:
      rule === undefined
        ? null
        : {
            name: stepName(level + 1),
            costs: costViews(rules, world, rule.costs),
            chapter: chapterOf(config, rules, world, rule.requires),
            gains: addedBenefitsOf(config, rules, world, buildingId, level, instance),
            blocker: levelBlocker(config, rules, world, buildingId, level + 1),
          },
  };
}
