import { hillTracks, type HillTrackConfig } from '../features/single-game/hill-single.types';
import { isSingleGameConfig } from '../features/single-game/single-game.types';
import type { City, Condition, Economy, MapEntry, WorldConfig } from '../models/content.types';
import type {
  BuildingLevel,
  BuildingRule,
  CityRule,
  IdeaRule,
  ItemRule,
  Material,
  Requirement,
} from '../models/economy.types';
import type {
  Gate,
  Label,
  Labels,
  ProgressionRule,
  RewardPackage,
  WorldRules,
} from '../models/world-actions.types';
import { isHeroRpgConfig, keepsHeroRoster, rosterUnlockMission } from '../features/hero-rpg/hero-rpg.types';
import type { WorldProgress } from '../models/world-progress.types';
import { isConnectionLot, parseLot } from './city-land.rules';
import { isOptionalMission } from './progress.rules';
import { meets, ownsItem } from './requirement.rules';

function requirement(condition: Condition): Requirement {
  if ('mission_completed' in condition)
    return { type: 'mission_completed', episode_id: condition.mission_completed };
  if ('base_level_at_least' in condition)
    return { type: 'base_level_at_least', level: condition.base_level_at_least };
  if ('building_level_at_least' in condition)
    return { type: 'building_level_at_least', ...condition.building_level_at_least };
  if ('blueprint_owned' in condition)
    return { type: 'blueprint_owned', blueprint_id: condition.blueprint_owned };
  if ('item_owned' in condition) return { type: 'item_owned', item_id: condition.item_owned };
  if ('all' in condition) return { type: 'all', conditions: condition.all.map(requirement) };
  return { type: 'any', conditions: condition.any.map(requirement) };
}

function gate(condition: true | Condition): Gate {
  return condition === true ? true : requirement(condition);
}

/** Kette über alle Etappen wie `StoryCanon::order`: Jede Mission folgt der vorigen Hauptmission. */
function progressionOf(
  config: WorldConfig,
  row: Economy['progression'][string],
): ProgressionRule {
  const missionAreas: Record<string, string> = {};
  const predecessors: Record<string, string> = {};
  let previous: string | null = null;
  for (const stage of config.arc_overview.stages) {
    const map = config.maps.find((entry: MapEntry) => entry.id === stage.map_id);
    for (const node of map?.nodes ?? []) {
      const episodeId = node.episode_ref;
      if (episodeId === undefined) continue;
      missionAreas[episodeId] = stage.map_id;
      if (previous !== null) predecessors[episodeId] = previous;
      if (!isOptionalMission(config, episodeId)) previous = episodeId;
    }
  }
  return {
    areas: Object.fromEntries(row.areas.map(({ area_id, requires }) => [area_id, gate(requires)])),
    missions: Object.fromEntries(
      row.missions.map(({ episode_id, requires }) => [episode_id, gate(requires)]),
    ),
    missionAreas,
    predecessors,
    transitions: (row.transitions ?? []).map(({ episode_id, reward_ids }) => ({
      episodeId: episode_id,
      rewardIds: reward_ids,
    })),
  };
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
    buildings: named(Object.values(data.building)),
  };
}

function levelRule(level: Economy['building'][string]['levels'][number]): BuildingLevel {
  const { costs, requires, storage_bonus, production, residents, workers, joy, recipes, perks } =
    level;
  const { storage_cycles, area, world_bonus } = level;
  return {
    costs,
    ...(storage_cycles === undefined ? {} : { storage_cycles }),
    ...(area === undefined ? {} : { area }),
    ...(world_bonus === undefined ? {} : { world_bonus }),
    ...(requires ? { requires: requirement(requires) } : {}),
    ...(residents ? { residents } : {}),
    ...(workers ? { workers } : {}),
    ...(joy ? { joy } : {}),
    ...(recipes ? { recipes } : {}),
    ...(perks ? { perks } : {}),
    effects: {
      version: 1,
      storage: storage_bonus ?? [],
      ...(production ? { production } : {}),
    },
  };
}

function cityRule({ districts, water, roads, rocks, landmarks, expansion }: City): CityRule {
  return {
    districts: districts.map(({ id, x, y, columns, rows, requires, costs, ground }) => ({
      id,
      x,
      y,
      columns,
      rows,
      requires: gate(requires),
      ...(costs ? { costs } : {}),
      ...(ground === undefined ? {} : { ground }),
    })),
    water: water ?? [],
    ...(rocks === undefined ? {} : { rocks }),
    roads: roads ?? [],
    landmarks: (landmarks ?? []).map(({ building_id, x, y, costs, requires }) => ({
      building_id,
      x,
      y,
      ...(costs ? { costs } : {}),
      ...(requires ? { requires: requirement(requires) } : {}),
    })),
    ...(expansion ? { expansion } : {}),
  };
}

/** Medien und Texte bleiben im Katalog. Für Replay genügen die Regeln des gebundenen Releases. */
export function catalogRules(config: WorldConfig): WorldRules {
  const data = config.economy;
  const singleGame = config.single_game;
  const direct = config.world_type === 'single_game' && isSingleGameConfig(singleGame) ? { singleGame } : {};
  if (!data) return { buildings: {}, ...direct };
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
  const plans = new Map<string, Record<number, string>>();
  for (const { id, building_id, level = 1 } of Object.values(data.blueprint)) {
    plans.set(building_id, { ...plans.get(building_id), [level]: id });
  }
  const buildings = Object.fromEntries(
    Object.values(data.building).map((row): [string, BuildingRule] => {
      const buildingPlans = plans.get(row.id);
      return [
        row.id,
        {
          width: row.width,
          height: row.height,
          max_count: row.max_count,
          ...(buildingPlans ? { plans: buildingPlans } : {}),
          ...(row.needs_road ? { needs_road: true } : {}),
          ...(row.needs_water ? { needs_water: true } : {}),
          ...(row.style === undefined ? {} : { style: row.style }),
          ...(row.tall ? { tall: true } : {}),
          ...(row.legendary ? { legendary: true } : {}),
          levels: row.levels.map(levelRule),
        },
      ];
    }),
  );
  const ideas = Object.fromEntries(
    Object.values(data.blueprint).flatMap(({ id, costs, requires }): [string, IdeaRule][] =>
      costs ? [[id, { costs, ...(requires ? { requires: requirement(requires) } : {}) }]] : [],
    ),
  );
  const items = Object.fromEntries(
    Object.values(data.item).flatMap(({ id, costs, power }): [string, ItemRule][] =>
      costs ? [[id, { costs, ...(power ? { power } : {}) }]] : [],
    ),
  );
  const cards = new Set((config.cards?.cards ?? []).map(({ id }) => id));
  const heroRpgBase = config.world_type === 'hero_rpg' && isHeroRpgConfig(config.hero_rpg) ? config.hero_rpg : undefined;
  const heroRpg = heroRpgBase && { ...heroRpgBase, rosterUnlocked: rosterUnlockMission(config, heroRpgBase) };
  const rules = { ...direct, buildings, items, ideas, rewards, cards, missions: data.mission, labels: labelsOf(config, data), ...(heroRpg?{heroRpg}:{}) };
  if (!config.base_id) return rules;
  const base = data.base[config.base_id];
  const progression = config.progression_id ? data.progression[config.progression_id] : undefined;
  if (!base || !progression) throw new Error('Basis oder Spielfortschritt fehlt.');
  return {
    ...rules,
    progression: progressionOf(config, progression),
    base: {
      width: base.columns,
      height: base.rows,
      hq: { building_id: base.hq_building_id, x: base.hq_x, y: base.hq_y },
      capacity: Object.fromEntries(
        Object.values(data.resource).map(({ id, capacity }) => [id, capacity]),
      ),
      startingResources: amounts(base.starting_resources),
      startingBlueprints: base.starting_blueprint_ids,
      ...(base.city ? { city: cityRule(base.city) } : {}),
      ...(progression.required_buildings
        ? { requiredBuildings: progression.required_buildings }
        : {}),
    },
  };
}

function totals(rows: readonly Material[] | undefined): Map<string, number> {
  const sums = new Map<string, number>();
  for (const { resource_id, amount } of rows ?? []) {
    sums.set(resource_id, (sums.get(resource_id) ?? 0) + amount);
  }
  return sums;
}

function covers(
  ids: readonly string[],
  next: Readonly<Record<string, unknown>> | undefined,
): boolean {
  return ids.every((id: string) => next !== undefined && Object.hasOwn(next, id));
}

/**
 * Gebaute Stufen behalten Fläche, Plan, Lager und Rohstoff. Die gebaute Zahl muss erlaubt bleiben.
 * Preise dürfen sich ändern: Bezahlt ist bezahlt, und Abreißen erstattet den heutigen Preis.
 */
function keepsBuilding(
  previous: BuildingRule,
  next: BuildingRule | undefined,
  count: number,
  builtLevel: number,
): boolean {
  if (
    next === undefined ||
    next.width !== previous.width ||
    next.height !== previous.height ||
    (next.max_count !== null && next.max_count < count) ||
    next.levels.length < builtLevel ||
    // Am Lagerbonus hängt, wie viel schon im Zentrallager liegen darf.
    (previous.legendary === true && next.legendary !== true)
  ) {
    return false;
  }
  return previous.levels.slice(0, builtLevel).every((level, index: number) => {
    if (next.plans?.[index + 1] !== previous.plans?.[index + 1]) return false;
    const replacement = next.levels[index];
    const storage = totals(replacement.effects.storage);
    const recipe = level.effects.production;
    return (
      [...totals(level.effects.storage)].every(
        ([id, amount]: [string, number]) => (storage.get(id) ?? 0) >= amount,
      ) &&
      (recipe === undefined || replacement.effects.production?.resource_id === recipe.resource_id) &&
      (replacement.world_bonus?.storage_percent ?? 0) >= (level.world_bonus?.storage_percent ?? 0)
    );
  });
}

/**
 * Darf der Stand `world` von den Regeln `previous` auf `next` wechseln? Was das Profil besitzt,
 * gebaut oder abgeschlossen hat, behält seine Bedeutung. Basisraster, Zentrale und Lager dürfen nur
 * wachsen. Raten dürfen sich ändern, sie gelten ab dem Wechsel. Ohne Basis vorher gibt es nichts zu
 * bewahren, ohne Basis danach ginge sie verloren.
 */
export function keepsEconomy(
  previous: WorldRules,
  next: WorldRules,
  world: WorldProgress,
): boolean {
  if (!keepsHeroRoster(previous.heroRpg,next.heroRpg,previous.heroRpg?world.heroRosters?.[previous.heroRpg.roster_id]:undefined))return false;
  if (previous.singleGame && (!next.singleGame || previous.singleGame.kind!==next.singleGame.kind || (world.singleGame?.equipped && !next.singleGame.cosmetics?.some(c=>c.id===world.singleGame?.equipped)))) return false;
  if(previous.singleGame?.kind==='hill_climb'&&next.singleGame?.kind==='hill_climb'&&world.singleGame?.hillGarage&&(previous.singleGame.config.garage_id!==next.singleGame.config.garage_id||Object.keys(world.singleGame.bestDistanceByTrack??{}).some(id=>!hillTracks(next.singleGame as HillTrackConfig).some(t=>t.id===id))))return false;
  const before = previous.base;
  const after = next.base;
  if (before === undefined) return true;
  if (
    after === undefined ||
    after.hq.building_id !== before.hq.building_id ||
    after.hq.x !== before.hq.x ||
    after.hq.y !== before.hq.y ||
    after.width < before.width ||
    after.height < before.height ||
    Object.entries(before.capacity).some(
      ([id, capacity]: [string, number]) =>
        !Object.hasOwn(after.capacity, id) || after.capacity[id] < capacity,
    )
  ) {
    return false;
  }
  const built = new Map<string, { count: number; level: number }>();
  for (const { buildingId, level } of [...world.base.buildings, ...(world.stored ?? [])]) {
    const known = built.get(buildingId) ?? { count: 0, level: 0 };
    built.set(buildingId, { count: known.count + 1, level: Math.max(known.level, level) });
  }
  // Gekauftes Land bleibt Land, und offenes Land wird nicht nachträglich zur Kaufware.
  const landKept =
    (world.parcels ?? []).every((id: string) =>
      parseLot(id) === null
        ? after.city?.districts.some((district) => district.id === id) === true
        : isConnectionLot(id) || after.city?.expansion !== undefined,
    ) &&
    (before.city?.districts ?? []).every(
      (district) =>
        district.costs !== undefined ||
        (district.requires !== true && !meets(world, previous, district.requires)) ||
        after.city?.districts.find((entry) => entry.id === district.id)?.costs === undefined,
    );
  const buildingsKept = [...built].every(([id, { count, level }]) => {
    const rule = Object.hasOwn(previous.buildings, id) ? previous.buildings[id] : undefined;
    const replacement = Object.hasOwn(next.buildings, id) ? next.buildings[id] : undefined;
    return rule !== undefined && keepsBuilding(rule, replacement, count, level);
  });
  const missionsKept = world.completedMissions.every((id: string) => {
    const mission = previous.missions?.[id];
    const replacement = next.missions?.[id];
    // Missionen, die nur noch über die Karte bekannt sind, prüft der Kartenabgleich.
    return (
      mission === undefined ||
      (replacement !== undefined &&
        JSON.stringify(replacement.objectives ?? []) === JSON.stringify(mission.objectives ?? []))
    );
  });
  // Eine geflickte Kraft bleibt dieselbe Kraft. Ihr Preis darf sich ändern, er ist schon bezahlt.
  const powersKept = Object.entries(previous.items ?? {}).every(
    ([id, { power }]) =>
      power === undefined || !ownsItem(world, id) || next.items?.[id]?.power === power,
  );
  return (
    buildingsKept &&
    landKept &&
    missionsKept &&
    powersKept &&
    covers(Object.keys(world.resources), after.capacity) &&
    covers(
      Object.values(world.orders).map(({ resourceId }) => resourceId),
      after.capacity,
    ) &&
    covers(Object.keys(world.items), next.labels?.['items']) &&
    covers(world.medals, next.labels?.['medals']) &&
    covers(world.blueprints, next.labels?.['blueprints'])
  );
}
