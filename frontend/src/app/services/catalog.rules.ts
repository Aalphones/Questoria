import type { Condition, Economy, WorldConfig } from '../models/content.types';
import type { BuildingRule, Material, Requirement } from '../models/economy.types';
import type { Label, Labels, RewardPackage, WorldRules } from '../models/world-actions.types';

function requirement(condition: Condition): Requirement {
  if ('mission_completed' in condition)
    return { type: 'mission_completed', episode_id: condition.mission_completed };
  if ('base_level_at_least' in condition)
    return { type: 'base_level_at_least', level: condition.base_level_at_least };
  if ('building_level_at_least' in condition)
    return { type: 'building_level_at_least', ...condition.building_level_at_least };
  if ('blueprint_owned' in condition)
    return { type: 'blueprint_owned', blueprint_id: condition.blueprint_owned };
  if ('all' in condition) return { type: 'all', conditions: condition.all.map(requirement) };
  return { type: 'any', conditions: condition.any.map(requirement) };
}

function amounts(rows: Material[]): Record<string, number> {
  return Object.fromEntries(rows.map(({ resource_id, amount }) => [resource_id, amount]));
}

/** Namen und Bilder für die Anzeige von Vergaben. Spielregeln lesen sie nie. */
function labelsOf(config: WorldConfig, data: Economy): Labels {
  const named = (
    rows: readonly { id?: string; name?: string; icon_asset_id?: string; asset?: string; image_asset_id?: string }[],
  ): Record<string, Label> =>
    Object.fromEntries(
      rows.flatMap((row) =>
        row.id && row.name
          ? [[row.id, { name: row.name, image: row.icon_asset_id ?? row.asset ?? row.image_asset_id }]]
          : [],
      ),
    );
  return {
    resources: named(Object.values(data.resource)),
    items: named(Object.values(data.item)),
    blueprints: named(Object.values(data.blueprint)),
    medals: named(Object.values(data.medal)),
    cards: named(config.cards?.cards ?? []),
    rewards: named(Object.entries(data.reward).map(([id, row]) => ({ ...row, id }))),
  };
}

/** Medien und Texte bleiben im Katalog. Für Replay genügen die Regeln des gebundenen Releases. */
export function catalogRules(config: WorldConfig): WorldRules {
  const data = config.economy;
  if (!data) return { buildings: {} };
  const rewards = Object.fromEntries(
    Object.entries(data.reward).map(([id, row]): [string, RewardPackage] => [
      id,
      {
        resources: amounts(row.resources ?? []),
        items: Object.fromEntries(
          (row.items ?? []).map(({ item_id, amount }) => [item_id, amount]),
        ),
        blueprints: row.blueprint_ids ?? [],
        medals: row.medal_ids ?? [],
        cards: row.card_ids ?? [],
      },
    ]),
  );
  const plans = new Map(Object.values(data.blueprint).map((plan) => [plan.building_id, plan.id]));
  const buildings = Object.fromEntries(
    Object.values(data.building).map((row): [string, BuildingRule] => {
      const blueprint_id = plans.get(row.id);
      return [
        row.id,
        {
          width: row.width,
          height: row.height,
          max_count: row.max_count,
          ...(blueprint_id ? { blueprint_id } : {}),
          levels: row.levels.map(({ costs, requires, storage_bonus, production }) => ({
            costs,
            ...(requires ? { requires: requirement(requires) } : {}),
            effects: {
              version: 1,
              storage: storage_bonus ?? [],
              ...(production ? { production } : {}),
            },
          })),
        },
      ];
    }),
  );
  const cards = new Set((config.cards?.cards ?? []).map(({ id }) => id));
  const rules = { buildings, rewards, cards, missions: data.mission, labels: labelsOf(config, data) };
  if (!config.base_id) return rules;
  const base = data.base[config.base_id];
  if (!base || !config.progression_id || !data.progression[config.progression_id])
    throw new Error('Basis oder Spielfortschritt fehlt.');
  return {
    ...rules,
    base: {
      width: base.columns,
      height: base.rows,
      hq: { building_id: base.hq_building_id, x: base.hq_x, y: base.hq_y },
      capacity: Object.fromEntries(
        Object.values(data.resource).map(({ id, capacity }) => [id, capacity]),
      ),
      startingResources: amounts(base.starting_resources),
      startingBlueprints: base.starting_blueprint_ids,
    },
  };
}
