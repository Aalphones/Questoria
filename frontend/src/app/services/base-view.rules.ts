import type { MapEntry, MapNode, WorldConfig } from '../models/content.types';
import type { ItemPower, Material } from '../models/economy.types';
import type {
  ClimbRule,
  DispatchError,
  Gate,
  Label,
  WorldEffect,
  WorldRules,
} from '../models/world-actions.types';
import type { BuildingInstance, WorldProgress } from '../models/world-progress.types';
import { canPlace, cutOffBuildings, landmarkOf } from './city.rules';
import { layout, missingPlan, openBase } from './economy.rules';
import { firstUnmet, missingText, missionBlocker, type Missing } from './progression.rules';
import type { Settlement } from './production.rules';
import { ownsItem } from './requirement.rules';

/**
 * Was die Basisansicht anzeigt und prüft, rein und ohne Speicher. Beträge, Grenzen und Zeitrechnung
 * kommen aus denselben Funktionen wie beim Ausführen des Zuges (`economy.rules`, `production.rules`).
 * Die Ansicht zeigt nur eine Projektion und schreibt nie.
 */

const MAX_SOURCES = 3;

export interface ResourceView {
  readonly id: string;
  readonly name: string;
  readonly image: string | undefined;
  readonly stock: number;
  /** Fertig produziert und noch nicht eingesammelt. Die Menge liegt bereits im Lager. */
  readonly ready: number;
  readonly limit: number;
}

export type MaterialSource =
  | {
      readonly kind: 'mission';
      readonly episodeId: string;
      readonly name: string;
      readonly isRepeatable: boolean;
      readonly isReachable: boolean;
    }
  | { readonly kind: 'production'; readonly buildingId: string; readonly name: string };

export interface Shortfall {
  readonly resourceId: string;
  readonly name: string;
  readonly missing: number;
  readonly sources: readonly MaterialSource[];
}

export interface CostView {
  readonly resourceId: string;
  readonly name: string;
  readonly amount: number;
  readonly have: number;
}

/** Warum etwas nicht geht, in einem Satz. `null`: es geht. */
export interface Blocker {
  readonly text: string;
  readonly shortfalls: readonly Shortfall[];
}

export interface BuildOption {
  readonly buildingId: string;
  readonly name: string;
  readonly image: string | undefined;
  readonly width: number;
  readonly height: number;
  readonly costs: readonly CostView[];
  readonly yieldText: string | null;
  readonly blocker: Blocker | null;
}

export interface PlacedView {
  readonly instance: BuildingInstance;
  readonly name: string;
  readonly image: string | undefined;
  readonly width: number;
  readonly height: number;
  readonly maxLevel: number;
  readonly isHq: boolean;
  readonly readyResourceId: string | null;
  readonly ready: number;
  readonly yieldText: string | null;
}

export interface UpgradeView {
  readonly costs: readonly CostView[];
  readonly nextYieldText: string | null;
  readonly blocker: Blocker | null;
}

export interface BaseSnapshot {
  readonly world: WorldProgress;
  readonly settlement: Settlement;
  readonly resources: readonly ResourceView[];
  readonly placed: readonly PlacedView[];
}

export type NextGoal =
  | { readonly kind: 'mission'; readonly episodeId: string; readonly name: string }
  | {
      readonly kind: 'blocked';
      readonly episodeId: string;
      readonly name: string;
      readonly blocker: Blocker;
    }
  | { readonly kind: 'done' };

export interface CollectionEntry {
  readonly id: string;
  readonly name: string;
  readonly image: string | undefined;
  readonly detail: string | null;
}

export interface Collection {
  readonly medals: readonly CollectionEntry[];
  readonly items: readonly CollectionEntry[];
  readonly blueprints: readonly CollectionEntry[];
  readonly cards: readonly CollectionEntry[];
}

function entryOf<T>(record: Readonly<Record<string, T>> | undefined, key: string): T | undefined {
  return record !== undefined && Object.hasOwn(record, key) ? record[key] : undefined;
}

function labelOf(rules: WorldRules, group: string, id: string): Label {
  const label = entryOf(entryOf(rules.labels, group), id);
  return label ?? { name: id };
}

function buildingEntry(config: WorldConfig, buildingId: string) {
  return entryOf(config.economy?.building, buildingId);
}

function buildingName(config: WorldConfig, buildingId: string): string {
  return buildingEntry(config, buildingId)?.name ?? buildingId;
}

/** Sprite der Stufe, sonst das Symbol des Gebäudes. */
function buildingImage(config: WorldConfig, buildingId: string, level: number): string | undefined {
  const entry = buildingEntry(config, buildingId);
  const sprite = entry?.levels[level - 1]?.sprite_asset_id;
  return sprite ?? entry?.icon_asset_id;
}

/** `30 s`, `2 min`, `1 h`: ganze Einheiten, auf die nächste ganze Zahl gerundet. */
export function periodText(periodMs: number): string {
  if (periodMs < 60_000) return `${Math.max(1, Math.round(periodMs / 1000))} s`;
  if (periodMs < 3_600_000) return `${Math.round(periodMs / 60_000)} min`;
  return `${Math.round(periodMs / 3_600_000)} h`;
}

function yieldTextOf(
  config: WorldConfig,
  rules: WorldRules,
  buildingId: string,
  level: number,
): string | null {
  const effects = rules.buildings[buildingId]?.levels[level - 1]?.effects;
  if (effects === undefined) return null;
  const parts: string[] = [];
  if (effects.production) {
    const { resource_id, units, period_ms } = effects.production;
    parts.push(`+${units} ${labelOf(rules, 'resources', resource_id).name} alle ${periodText(period_ms)}`);
  }
  for (const { resource_id, amount } of effects.storage ?? []) {
    if (amount > 0) parts.push(`+${amount} Lager ${labelOf(rules, 'resources', resource_id).name}`);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

/**
 * Stand für die Anzeige zur Zeit `nowMs`. Eine noch leere Basis erscheint mit Zentrale und
 * Startausstattung, so wie der erste Zug sie anlegt. `null`, wenn die Regeln den Stand nicht tragen.
 */
export function baseSnapshot(
  config: WorldConfig,
  rules: WorldRules,
  stored: WorldProgress,
  nowMs: number,
): BaseSnapshot | null {
  const settlement = openBase(stored, rules, nowMs);
  if ('error' in settlement) return null;
  const { world, free, recipes } = settlement;

  const readyBy = new Map<string, number>();
  for (const [instanceId, recipe] of recipes) {
    const ready = world.production[instanceId]?.ready ?? 0;
    readyBy.set(recipe.resource_id, (readyBy.get(recipe.resource_id) ?? 0) + ready);
  }
  const resources: ResourceView[] = Object.keys(rules.base?.capacity ?? {}).map((id: string) => {
    const stock = world.resources[id] ?? 0;
    const ready = readyBy.get(id) ?? 0;
    const label = labelOf(rules, 'resources', id);
    return {
      id,
      name: label.name,
      image: label.image,
      stock,
      ready,
      limit: stock + ready + (free.get(id) ?? 0),
    };
  });

  const cutOff = cutOffBuildings(world, rules);
  const placed = world.base.buildings.flatMap((instance: BuildingInstance): PlacedView[] => {
    const rule = rules.buildings[instance.buildingId];
    if (rule === undefined) return [];
    const recipe = recipes.get(instance.id);
    return [
      {
        instance,
        name: buildingName(config, instance.buildingId),
        image: buildingImage(config, instance.buildingId, instance.level),
        width: rule.width,
        height: rule.height,
        maxLevel: rule.levels.length,
        isHq: instance.buildingId === rules.base?.hq.building_id,
        readyResourceId: recipe?.resource_id ?? null,
        ready: world.production[instance.id]?.ready ?? 0,
        yieldText: cutOff.has(instance.id)
          ? 'Keine Straße am Haus. Hier wird gerade nichts hergestellt.'
          : yieldTextOf(config, rules, instance.buildingId, instance.level),
      },
    ];
  });

  return { world, settlement, resources, placed };
}

function costViews(
  rules: WorldRules,
  world: WorldProgress,
  costs: readonly Material[],
): CostView[] {
  return costs.map(({ resource_id, amount }: Material) => ({
    resourceId: resource_id,
    name: labelOf(rules, 'resources', resource_id).name,
    amount,
    have: world.resources[resource_id] ?? 0,
  }));
}

/**
 * Woher ein Material kommt: aus Paketen und Kletterleveln. Offene Missionen stehen vor
 * verschlossenen, darin wiederholbare vor einmaligen, Produktionsgebäude am Schluss.
 */
function sourcesOf(
  config: WorldConfig,
  rules: WorldRules,
  world: WorldProgress,
  resourceId: string,
): MaterialSource[] {
  const gives = (packageIds: readonly string[] | undefined): boolean =>
    (packageIds ?? []).some(
      (id: string) => (entryOf(rules.rewards, id)?.resources?.[resourceId] ?? 0) > 0,
    );
  const sources: MaterialSource[] = [];
  for (const [episodeId, mission] of Object.entries(rules.missions ?? {})) {
    const climbs = Object.values(mission.climbs ?? {});
    const findsOf = (climb: ClimbRule): string[] =>
      Object.keys(climb.finds).filter((cell: string) => climb.finds[cell] === resourceId);
    const isRepeatable =
      gives(mission.repeat_reward_ids) ||
      climbs.some((climb) => (entryOf(climb.loot, resourceId) ?? 0) > findsOf(climb).length);
    const isOpenOnce =
      (gives(mission.first_clear_reward_ids) && !world.completedMissions.includes(episodeId)) ||
      climbs.some((climb) =>
        findsOf(climb).some((cell) => !entryOf(world.foundButtons, episodeId)?.includes(cell)),
      );
    if (!isRepeatable && !isOpenOnce) continue;
    sources.push({
      kind: 'mission',
      episodeId,
      name: missionName(config, episodeId),
      isRepeatable,
      isReachable: missionBlocker(world, rules, episodeId) === null,
    });
  }
  const rank = (source: MaterialSource): number =>
    source.kind === 'mission' ? Number(source.isReachable) * 2 + Number(source.isRepeatable) : 0;
  sources.sort((a: MaterialSource, b: MaterialSource) => rank(b) - rank(a));
  for (const [buildingId, rule] of Object.entries(rules.buildings)) {
    const makesIt = rule.levels.some(
      ({ effects, recipes }) =>
        effects.production?.resource_id === resourceId ||
        recipes?.some(({ resource_id }) => resource_id === resourceId),
    );
    if (makesIt) {
      sources.push({ kind: 'production', buildingId, name: buildingName(config, buildingId) });
    }
  }
  return sources.slice(0, MAX_SOURCES);
}

function shortfallsOf(
  config: WorldConfig,
  rules: WorldRules,
  world: WorldProgress,
  costs: readonly Material[],
): Shortfall[] {
  const needed = new Map<string, number>();
  for (const { resource_id, amount } of costs) {
    needed.set(resource_id, (needed.get(resource_id) ?? 0) + amount);
  }
  const result: Shortfall[] = [];
  for (const [resourceId, amount] of needed) {
    const missing = amount - (world.resources[resourceId] ?? 0);
    if (missing > 0) {
      result.push({
        resourceId,
        name: labelOf(rules, 'resources', resourceId).name,
        missing,
        sources: sourcesOf(config, rules, world, resourceId),
      });
    }
  }
  return result;
}

function shortfallText(shortfalls: readonly Shortfall[]): string {
  return `Dir fehlt: ${shortfalls.map((entry: Shortfall) => `${entry.missing} ${entry.name}`).join(', ')}.`;
}

function missionName(config: WorldConfig, episodeId: string): string {
  for (const map of config.maps) {
    const node = map.nodes.find((entry: MapNode) => entry.episode_ref === episodeId);
    if (node !== undefined) return node.name;
  }
  return episodeId;
}

/**
 * Spiegelt die Prüfreihenfolge von `applyBaseCommand`: Plan, Voraussetzung, Material. Die Grenze
 * der Anzahl und das Raster prüft der Aufrufer, sie hängen am Ort.
 */
function levelBlocker(
  config: WorldConfig,
  rules: WorldRules,
  world: WorldProgress,
  buildingId: string,
  level: number,
): Blocker | null {
  const rule = rules.buildings[buildingId];
  const entry = rule?.levels[level - 1];
  if (rule === undefined || entry === undefined) {
    return { text: 'Diese Stufe gibt es nicht.', shortfalls: [] };
  }
  const plan = missingPlan(world, rule, level);
  if (plan !== undefined) {
    return {
      text: missingText({ type: 'blueprint_owned', blueprint_id: plan }, config),
      shortfalls: [],
    };
  }
  const unmet: Missing | null = entry.requires ? firstUnmet(world, rules, entry.requires) : null;
  if (unmet !== null) return { text: missingText(unmet, config), shortfalls: [] };
  const shortfalls = shortfallsOf(config, rules, world, entry.costs);
  return shortfalls.length > 0 ? { text: shortfallText(shortfalls), shortfalls } : null;
}

export function buildOptions(
  config: WorldConfig,
  rules: WorldRules,
  snapshot: BaseSnapshot,
): BuildOption[] {
  const { world } = snapshot;
  return Object.entries(rules.buildings)
    .filter(
      ([buildingId]: [string, unknown]) =>
        buildingId !== rules.base?.hq.building_id && !landmarkOf(rules, buildingId),
    )
    .map(([buildingId, rule]): BuildOption => {
      const count = world.base.buildings.filter((entry) => entry.buildingId === buildingId).length;
      const first = rule.levels[0];
      const blocker: Blocker | null =
        count >= rule.max_count
          ? {
              text: rule.max_count === 1 ? 'Das steht schon in deiner Basis.' : 'Mehr davon passen nicht in deine Basis.',
              shortfalls: [],
            }
          : levelBlocker(config, rules, world, buildingId, 1);
      return {
        buildingId,
        name: buildingName(config, buildingId),
        image: buildingImage(config, buildingId, 1),
        width: rule.width,
        height: rule.height,
        costs: costViews(rules, world, first?.costs ?? []),
        yieldText: yieldTextOf(config, rules, buildingId, 1),
        blocker,
      };
    });
}

/** `null` auf der höchsten Stufe. */
export function upgradeOf(
  config: WorldConfig,
  rules: WorldRules,
  snapshot: BaseSnapshot,
  instance: BuildingInstance,
): UpgradeView | null {
  const rule = rules.buildings[instance.buildingId];
  const next = rule?.levels[instance.level];
  if (rule === undefined || next === undefined) return null;
  return {
    costs: costViews(rules, snapshot.world, next.costs),
    nextYieldText: yieldTextOf(config, rules, instance.buildingId, instance.level + 1),
    blocker: levelBlocker(config, rules, snapshot.world, instance.buildingId, instance.level + 1),
  };
}

const PLACEMENT_TEXTS: Readonly<Record<string, string>> = {
  bounds: 'Das passt nicht mehr auf das Raster. Wähle ein Feld weiter innen.',
  occupied: 'Dort steht schon etwas. Wähle ein freies Feld.',
  limit: 'Mehr davon passen nicht in deine Basis.',
  outside: 'Hier kannst du nicht bauen. Wähle ein Feld in deinem Viertel.',
  closed_district: 'Dieses Viertel ist noch zu.',
  water: 'Auf Wasser kannst du nicht bauen.',
  needs_road: 'Hier fehlt eine Straße. Stelle das Haus direkt an eine Straße.',
};

/**
 * Prüft einen Platz mit der Regel, die auch der Zug anwendet. `movingId` nimmt das alte Rechteck
 * eines verschobenen Gebäudes aus der Rechnung. `null`: der Platz ist gültig.
 */
export function placementProblem(
  rules: WorldRules,
  world: WorldProgress,
  candidate: { readonly buildingId: string; readonly x: number; readonly y: number },
  movingId: string | null,
): string | null {
  const { buildings } = world.base;
  const level = movingId === null ? 1 : (buildings.find((entry) => entry.id === movingId)?.level ?? 1);
  const preview: BuildingInstance = {
    id: movingId ?? '(vorschau)',
    buildingId: candidate.buildingId,
    x: candidate.x,
    y: candidate.y,
    level,
  };
  const next =
    movingId === null
      ? [...buildings, preview]
      : buildings.map((entry: BuildingInstance) => (entry.id === movingId ? preview : entry));
  const rejection = canPlace(world, rules, preview) ?? layout(next, rules);
  if (rejection === null) return null;
  return entryOf(PLACEMENT_TEXTS, rejection.error) ?? 'Dort lässt sich nichts platzieren.';
}

/** Das Gebäude, dessen Rechteck das Feld enthält. */
export function placedAt(
  placed: readonly PlacedView[],
  x: number,
  y: number,
): PlacedView | null {
  return (
    placed.find(
      ({ instance, width, height }: PlacedView) =>
        x >= instance.x && x < instance.x + width && y >= instance.y && y < instance.y + height,
    ) ?? null
  );
}

/** Der Schritt in Basis oder Atelier, der die fehlende Bedingung erfüllen würde, samt fehlendem Material. */
function stepFor(
  config: WorldConfig,
  rules: WorldRules,
  snapshot: BaseSnapshot,
  missing: Missing,
): Blocker | null {
  const { world } = snapshot;
  if (missing.type === 'item_owned') {
    const rule = entryOf(rules.items, missing.item_id);
    const shortfalls = rule ? shortfallsOf(config, rules, world, rule.costs) : [];
    if (shortfalls.length === 0) return null;
    const name = labelOf(rules, 'items', missing.item_id).name;
    return {
      text: `Nächster Schritt: „${name}“ im Atelier flicken. ${shortfallText(shortfalls)}`,
      shortfalls,
    };
  }
  let buildingId: string | null = null;
  let level = 1;
  if (missing.type === 'base_level_at_least') {
    buildingId = rules.base?.hq.building_id ?? null;
    level = missing.level;
  } else if (missing.type === 'building_level_at_least') {
    buildingId = missing.building_id;
    level = missing.level;
  }
  if (buildingId === null) return null;

  const built = world.base.buildings.find((entry) => entry.buildingId === buildingId);
  const target = Math.min(level, (built?.level ?? 0) + 1);
  const blocker = levelBlocker(config, rules, world, buildingId, target);
  if (blocker === null) return null;
  const action = built === undefined ? 'bauen' : `auf Stufe ${target} ausbauen`;
  return {
    text: `Nächster Schritt: „${buildingName(config, buildingId)}“ ${action}. ${blocker.text}`,
    shortfalls: blocker.shortfalls,
  };
}

/** Die erste Mission in Kartenreihenfolge, die noch nicht geschafft ist. */
export function nextGoal(
  config: WorldConfig,
  rules: WorldRules,
  snapshot: BaseSnapshot,
): NextGoal {
  const { world } = snapshot;
  for (const { map_id } of config.arc_overview.stages) {
    const map = config.maps.find((entry: MapEntry) => entry.id === map_id);
    for (const node of map?.nodes ?? []) {
      const episodeId = node.episode_ref;
      if (episodeId === undefined || world.completedMissions.includes(episodeId)) continue;
      const missing = missionBlocker(world, rules, episodeId);
      if (missing === null) return { kind: 'mission', episodeId, name: node.name };
      const step = stepFor(config, rules, snapshot, missing);
      return {
        kind: 'blocked',
        episodeId,
        name: node.name,
        blocker: step ?? { text: missingText(missing, config), shortfalls: [] },
      };
    }
  }
  return { kind: 'done' };
}

/** Das nächste Ziel als Satz mit Weg dorthin, für Ergebnisansicht und Basis. */
export interface NextStep {
  readonly text: string;
  readonly link: readonly string[];
  readonly linkLabel: string;
}

export function nextWorldStep(
  config: WorldConfig & { readonly world_id: string },
  rules: WorldRules | undefined,
  progress: WorldProgress,
  now: number,
  isCompleted: (episodeId: string) => boolean,
): NextStep {
  const root = ['/theme', config.world_id];
  const missions = config.arc_overview.stages.flatMap(({ map_id }) =>
    (config.maps.find(({ id }) => id === map_id)?.nodes ?? []).flatMap((node) =>
      node.episode_ref ? [{ id: node.episode_ref, name: node.name }] : [],
    ),
  );
  const play = (id: string, name: string, text = `Als Nächstes wartet „${name}“.`): NextStep =>
    ({ text, link: [...root, 'episode', id], linkLabel: name });
  const done: NextStep = {
    text: 'Du hast alle Missionen dieser Welt geschafft.',
    link: ['/'],
    linkLabel: 'Andere Welt',
  };
  const snapshot = rules?.base ? baseSnapshot(config, rules, progress, now) : null;
  if (!rules?.progression || snapshot === null) {
    const first = missions.find(({ id }) => !isCompleted(id));
    return first ? play(first.id, first.name) : done;
  }

  const goal = nextGoal(config, rules, snapshot);
  if (goal.kind === 'done') return done;
  if (goal.kind === 'mission') return play(goal.episodeId, goal.name);

  const missing = missionBlocker(snapshot.world, rules, goal.episodeId);
  const text = `„${goal.name}“ ist noch verschlossen. ${goal.blocker.text}`;
  if (missing?.type === 'mission_completed') {
    const required = missions.find(({ id }) => id === missing.episode_id);
    if (required && missionBlocker(snapshot.world, rules, required.id) === null) {
      return play(required.id, required.name, text);
    }
  }
  const material = openMissionFor(goal.blocker.shortfalls);
  if (material) return play(material.episodeId, material.name, text);

  if (missing?.type === 'item_owned' && goal.blocker.shortfalls.length === 0 &&
    entryOf(rules.items, missing.item_id)) {
    const { name } = labelOf(rules, 'items', missing.item_id);
    return {
      text: `Du kannst jetzt „${name}“ flicken.`,
      link: [...root, 'atelier'],
      linkLabel: `${name} flicken`,
    };
  }

  const building = missing?.type === 'base_level_at_least' ? rules.base?.hq.building_id
    : missing?.type === 'building_level_at_least' ? missing.building_id : undefined;
  if (building && (missing?.type === 'base_level_at_least' || missing?.type === 'building_level_at_least')) {
    const level = snapshot.world.base.buildings.find(({ buildingId }) => buildingId === building)?.level ?? 0;
    const available = levelBlocker(config, rules, snapshot.world, building, Math.min(missing.level, level + 1)) === null;
    const action = level > 0 ? 'ausbauen' : 'bauen';
    const name = buildingName(config, building);
    return {
      text: available ? `Du kannst jetzt „${name}“ ${action}.` : text,
      link: [...root, 'base'],
      linkLabel: available ? `${name} ${action}` : 'Zur Stadt',
    };
  }
  return {
    text,
    link: [...root, 'base'],
    linkLabel: 'Zur Stadt',
  };
}

type MissionSource = Extract<MaterialSource, { readonly kind: 'mission' }>;

/** Die Mission, die fehlendes Material bringt und jetzt spielbar ist. */
export function openMissionFor(shortfalls: readonly Shortfall[]): MissionSource | undefined {
  return shortfalls
    .flatMap(({ sources }: Shortfall) => sources)
    .find((source): source is MissionSource => source.kind === 'mission' && source.isReachable);
}

/** Ein Ding im Atelier, mit Preis und dem, was noch fehlt. */
export interface AtelierItem {
  readonly id: string;
  readonly name: string;
  readonly image: string | undefined;
  readonly description: string | undefined;
  readonly audio: string | undefined;
  readonly power: ItemPower | undefined;
  readonly isOwned: boolean;
  readonly costs: readonly CostView[];
  readonly shortfalls: readonly Shortfall[];
}

export function atelierItems(
  config: WorldConfig,
  rules: WorldRules,
  world: WorldProgress,
): AtelierItem[] {
  return Object.entries(rules.items ?? {}).map(([id, { costs, power }]): AtelierItem => {
    const entry = entryOf(config.economy?.item, id);
    const isOwned = ownsItem(world, id);
    return {
      id,
      name: labelOf(rules, 'items', id).name,
      image: entry?.icon_asset_id,
      description: entry?.description,
      audio: entry?.description_audio_path,
      power,
      isOwned,
      costs: costViews(rules, world, costs),
      shortfalls: isOwned ? [] : shortfallsOf(config, rules, world, costs),
    };
  });
}

/** Das Ding, das dem nächsten Ziel fehlt. `null`, wenn dort etwas anderes oder nichts fehlt. */
export function itemForNextGoal(
  config: WorldConfig,
  rules: WorldRules,
  snapshot: BaseSnapshot,
): string | null {
  const goal = nextGoal(config, rules, snapshot);
  if (goal.kind !== 'blocked') return null;
  const missing = missionBlocker(snapshot.world, rules, goal.episodeId);
  return missing?.type === 'item_owned' && entryOf(rules.items, missing.item_id)
    ? missing.item_id
    : null;
}

function mentionsItem(gate: Gate | undefined, itemId: string): boolean {
  if (gate === undefined || gate === true) return false;
  if ('conditions' in gate) return gate.conditions.some((child) => mentionsItem(child, itemId));
  return gate.type === 'item_owned' && gate.item_id === itemId;
}

/**
 * Wohin ein geflicktes Ding führt: die erste offene, noch nicht gespielte Mission, deren eigene
 * Bedingung oder die ihres Gebiets dieses Ding nennt.
 */
export function missionOpenedBy(
  config: WorldConfig,
  rules: WorldRules,
  world: WorldProgress,
  itemId: string,
): { readonly episodeId: string; readonly name: string } | null {
  const { missions, areas } = rules.progression ?? {};
  for (const { map_id } of config.arc_overview.stages) {
    const map = config.maps.find((entry: MapEntry) => entry.id === map_id);
    for (const { episode_ref, name } of map?.nodes ?? []) {
      if (
        episode_ref !== undefined &&
        !world.completedMissions.includes(episode_ref) &&
        (mentionsItem(entryOf(missions, episode_ref), itemId) || mentionsItem(entryOf(areas, map_id), itemId)) &&
        missionBlocker(world, rules, episode_ref) === null
      ) {
        return { episodeId: episode_ref, name };
      }
    }
  }
  return null;
}

function entriesOf(
  rules: WorldRules,
  group: string,
  ids: readonly string[],
  detail: (id: string) => string | null,
): CollectionEntry[] {
  return ids.map((id: string) => {
    const label = labelOf(rules, group, id);
    return { id, name: label.name, image: label.image, detail: detail(id) };
  });
}

const RARITY_TEXTS: Readonly<Record<string, string>> = {
  haeufig: 'häufig',
  selten: 'selten',
  legendaer: 'legendär',
};

export function collectionOf(
  config: WorldConfig,
  rules: WorldRules,
  world: WorldProgress,
): Collection {
  const rarityOf = (id: string): string | null => {
    const rarity = entryOf(config.economy?.medal, id)?.rarity;
    return rarity === undefined ? null : (entryOf(RARITY_TEXTS, rarity) ?? rarity);
  };
  const buildingOf = (id: string): string | null => {
    const buildingId = entryOf(config.economy?.blueprint, id)?.building_id;
    return buildingId === undefined ? null : `Schaltet „${buildingName(config, buildingId)}“ frei`;
  };
  return {
    medals: entriesOf(rules, 'medals', world.medals, rarityOf),
    items: entriesOf(rules, 'items', Object.keys(world.items).filter((id: string) => (world.items[id] ?? 0) > 0), (id: string) => `× ${world.items[id] ?? 0}`),
    blueprints: entriesOf(rules, 'blueprints', world.blueprints, buildingOf),
    cards: entriesOf(rules, 'cards', world.cards, () => null),
  };
}

function balanceText(
  rules: WorldRules,
  resourceId: string,
  before: WorldProgress,
  after: WorldProgress,
): string {
  const name = labelOf(rules, 'resources', resourceId).name;
  return `${name}: ${before.resources[resourceId] ?? 0} → ${after.resources[resourceId] ?? 0}`;
}

/** Was ein tatsächlich ausgeführter Zug bewirkt hat, mit Saldo und Bauzustand. */
export function feedbackText(
  effect: WorldEffect,
  config: WorldConfig,
  rules: WorldRules,
  before: WorldProgress,
  after: WorldProgress,
): string | null {
  switch (effect.type) {
    case 'building_constructed':
    case 'building_upgraded': {
      const instance = after.base.buildings.find((entry) => entry.id === effect.instanceId);
      if (instance === undefined) return null;
      const spent = Object.keys(before.resources)
        .filter((id: string) => (before.resources[id] ?? 0) !== (after.resources[id] ?? 0))
        .map((id: string) => balanceText(rules, id, before, after));
      const name = buildingName(config, instance.buildingId);
      const state =
        effect.type === 'building_constructed'
          ? `„${name}“ ist gebaut, Stufe ${instance.level}.`
          : `„${name}“ ist jetzt Stufe ${instance.level}.`;
      return spent.length > 0 ? `${state} Vorrat: ${spent.join(', ')}.` : state;
    }
    case 'building_moved': {
      const instance = after.base.buildings.find((entry) => entry.id === effect.instanceId);
      if (instance === undefined) return null;
      return `„${buildingName(config, instance.buildingId)}“ steht jetzt auf Feld ${instance.x + 1}/${instance.y + 1}.`;
    }
    case 'collected':
      return `+${effect.amount} ${labelOf(rules, 'resources', effect.resourceId).name} eingesammelt. ${balanceText(rules, effect.resourceId, before, after)}.`;
    default:
      return null;
  }
}

const REJECTION_TEXTS: Readonly<Record<DispatchError, string>> = {
  generation: 'Dein Stand hat sich auf einem anderen Gerät geändert. Lade die Seite neu.',
  history: 'Dieser Zug passt nicht mehr zum gespeicherten Stand.',
  release: 'Diese Weltversion erlaubt den Zug gerade nicht.',
  run: 'Eine angefangene Mission blockiert den Zug.',
  funds: 'Dafür reicht das Material noch nicht.',
  not_enough: 'Dafür reicht das Material noch nicht.',
  already_owned: 'Das hast du schon.',
  occupied: 'Dort steht oder läuft schon etwas.',
  outside: 'Hier kannst du nicht bauen.',
  closed_district: 'Dieses Viertel ist noch zu.',
  water: 'Auf Wasser kannst du nicht bauen.',
  needs_road: 'Hier fehlt eine Straße.',
  needs_residents: 'Dafür wohnen noch zu wenige in deiner Stadt.',
  storage_full: 'Dein Lager ist zu voll. Verbrauche zuerst etwas.',
  road_in_use: 'Diese Straße wird noch gebraucht.',
  not_unlocked: 'Das ist noch nicht freigeschaltet.',
  already_restored: 'Das ist schon wieder aufgebaut.',
  bounds: 'Das passt nicht mehr auf das Raster.',
  requirement: 'Dafür fehlt noch eine Voraussetzung.',
  limit: 'Mehr davon passen nicht in deine Basis.',
  level: 'Das Gebäude hat sich zwischenzeitlich geändert. Schau es dir noch einmal an.',
  invalid: 'Der Zug ist nicht gültig.',
  unknown: 'Das gibt es in dieser Weltversion nicht.',
  dependent: 'Andere Schritte hängen davon ab.',
  legacy: 'Dieser alte Zug wird nicht mehr ausgeführt.',
  unreadable: 'Der gespeicherte Stand ist nicht lesbar.',
  storage: 'Der Zug ließ sich auf diesem Gerät nicht ablegen. Versuche es noch einmal.',
  size: 'Dein Spielstand ist zu groß geworden, um ihn weiter zu sichern.',
  closed: 'Dein Spielstand ist gerade gesperrt oder noch nicht geladen.',
};

export function rejectionText(error: DispatchError): string {
  return REJECTION_TEXTS[error];
}
