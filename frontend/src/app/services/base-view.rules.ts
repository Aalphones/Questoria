import type { BuildingCategory, MapEntry, MapNode, SpriteBase, WorldConfig } from '../models/content.types';
import type { ItemPower, Material, Perk, WorldBonus } from '../models/economy.types';
import type {
  ClimbRule,
  DispatchError,
  Gate,
  Label,
  WorldEffect,
  WorldRules,
} from '../models/world-actions.types';
import type { BuildingInstance, WorldProgress } from '../models/world-progress.types';
import {
  canPlace,
  cellsOf,
  cityLayout,
  contains,
  landmarkOf,
  staffReason,
} from './city.rules';
import { areaBonus, orderUnits, workforce, type Workforce } from './city-work.rules';
import { layout, missingPlan, openBase } from './economy.rules';
import { missionsByPriority } from './progress.rules';
import { firstUnmet, missingText, missionBlocker, type Missing } from './progression.rules';
import type { Settlement } from './production.rules';
import { ownsItem } from './requirement.rules';
import { openTrophyRewardIds } from './trophy.rules';

/**
 * Was die Basisansicht anzeigt und prüft, rein und ohne Speicher. Beträge, Grenzen und Zeitrechnung
 * kommen aus denselben Funktionen wie beim Ausführen des Zuges (`economy.rules`, `production.rules`).
 * Die Ansicht zeigt nur eine Projektion und schreibt nie.
 */

const MAX_SOURCES = 3;

/** Unter diesen Überschriften stehen Gebäude im Regal und ihre Ideen. */
export type BuildingGroup = 'home' | 'workshop' | 'culture' | 'decor' | 'other';

export const BUILDING_GROUPS: readonly { readonly id: BuildingGroup; readonly label: string }[] = [
  { id: 'home', label: 'Wohnen' },
  { id: 'workshop', label: 'Werkstatt' },
  { id: 'culture', label: 'Kultur' },
  { id: 'decor', label: 'Schmuck' },
  { id: 'other', label: 'Gebäude' },
];

export function groupOf(category: BuildingCategory | null): BuildingGroup {
  return category === null || category === 'landmark' ? 'other' : category;
}

export interface ResourceView {
  readonly id: string;
  readonly name: string;
  readonly image: string | undefined;
  readonly stock: number;
  /** Liegt in den Lagern der Gebäude und belegt das Zentrallager noch nicht. */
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
  readonly image: string | undefined;
  readonly amount: number;
  readonly have: number;
}

/** Warum etwas nicht geht, in einem Satz. `null`: es geht. */
export interface Blocker {
  readonly text: string;
  /** Der Grund in zwei Wörtern, wenn nicht nur Material fehlt. */
  readonly label?: string;
  readonly shortfalls: readonly Shortfall[];
  /** Die Idee, die hier fehlt. */
  readonly planId?: string;
}

export interface BuildOption {
  readonly buildingId: string;
  readonly category: BuildingCategory | null;
  readonly name: string;
  readonly image: string | undefined;
  readonly width: number;
  readonly height: number;
  readonly costs: readonly CostView[];
  readonly benefits: readonly Benefit[];
  readonly blocker: Blocker | null;
}

export interface PlacedView {
  readonly instance: BuildingInstance;
  readonly name: string;
  readonly image: string | undefined;
  readonly width: number;
  readonly height: number;
  readonly maxLevel: number;
  /** Was auf dem Dach wartet: der Inhalt des Gebäudelagers. */
  readonly readyResourceId: string | null;
  readonly ready: number;
  /** Das Gebäudelager ist voll, die Herstellung wartet aufs Abholen. */
  readonly isFull: boolean;
  readonly benefits: readonly Benefit[];
  readonly isCutOff: boolean;
  /** So viele Bewohner fehlen, solange pausiert das Gebäude. Sonst 0. */
  readonly missingResidents: number;
  /** Mengenbonus aus den Bereichen, in deren Umkreis das Gebäude steht. */
  readonly areaPercent: number;
  readonly isWorkshop: boolean;
  /** Der eigene Bereich, solange er wirkt. */
  readonly area: { readonly radius: number; readonly percent: number } | null;
}

export interface UpgradeView {
  readonly image: string | undefined;
  readonly costs: readonly CostView[];
  /** Was die nächste Stufe dazubringt. */
  readonly gains: readonly Benefit[];
  readonly blocker: Blocker | null;
}

export interface BaseSnapshot {
  readonly nowMs: number;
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

export function entryOf<T>(record: Readonly<Record<string, T>> | undefined, key: string): T | undefined {
  return record !== undefined && Object.hasOwn(record, key) ? record[key] : undefined;
}

export function labelOf(rules: WorldRules, group: string, id: string): Label {
  const label = entryOf(entryOf(rules.labels, group), id);
  return label ?? { name: id };
}

function buildingEntry(config: WorldConfig, buildingId: string) {
  return entryOf(config.economy?.building, buildingId);
}

export function buildingName(config: WorldConfig, buildingId: string): string {
  return buildingEntry(config, buildingId)?.name ?? buildingId;
}

/** Sprite der Stufe, sonst das Symbol des Gebäudes. */
export function buildingImage(config: WorldConfig, buildingId: string, level: number): string | undefined {
  const entry = buildingEntry(config, buildingId);
  const sprite = entry?.levels[level - 1]?.sprite_asset_id;
  return sprite ?? entry?.icon_asset_id;
}

/** Bodenanker zum Sprite dieser Stufe. */
export function buildingSpriteBase(config: WorldConfig, buildingId: string, level: number): SpriteBase | undefined {
  return buildingEntry(config, buildingId)?.levels[level - 1]?.sprite_base;
}

/** `30 s`, `2 min`, `1 h`: ganze Einheiten, auf die nächste ganze Zahl gerundet. */
export function periodText(periodMs: number): string {
  if (periodMs < 60_000) return `${Math.max(1, Math.round(periodMs / 1000))} s`;
  if (periodMs < 3_600_000) return `${Math.round(periodMs / 60_000)} min`;
  return `${Math.round(periodMs / 3_600_000)} h`;
}

/** Eine Wirkung einer Stufe mit Bild oder Zeichen und Zahl, getrennt von dem, was sie kostet. */
export interface Benefit {
  /** Woran sich zwei Stufen vergleichen lassen. */
  readonly key: string;
  /** Das Bild des Rohstoffs, sonst steht `sign`. */
  readonly image: string | undefined;
  readonly sign: 'people' | 'joy' | 'jump' | 'home' | 'build' | null;
  /** 0: Die Wirkung hat keine Zahl. */
  readonly amount: number;
  readonly unit: string;
  readonly label: string;
  /** `total` wächst je Stufe um die Differenz, `rate` gilt neu, `need` ist eine Bedingung. */
  readonly kind: 'total' | 'rate' | 'need';
}

/** Die Zahl neben dem Bild, leer bei Wirkungen ohne Zahl. */
export function benefitValue({ amount, unit, kind }: Benefit): string {
  if (amount === 0) return '';
  return kind === 'need' ? `${amount}` : `+${amount}${unit}`;
}

function benefitsSentence(benefits: readonly Benefit[]): string | null {
  const parts = benefits.map((benefit: Benefit) => `${benefitValue(benefit)} ${benefit.label}`.trim());
  return parts.length > 0 ? parts.join(', ') : null;
}

function perkBenefit(rules: WorldRules, perk: Perk): Benefit {
  switch (perk.type) {
    case 'power_seconds':
      return { key: perk.type, image: undefined, sign: 'jump', amount: perk.amount, unit: ' s', label: 'Kräfte halten länger', kind: 'total' };
    case 'color_radius':
      return { key: perk.type, image: undefined, sign: 'jump', amount: perk.amount, unit: '', label: 'Farbe beim Klettern weiter', kind: 'total' };
    case 'mission_bonus': {
      const { name, image } = labelOf(rules, 'resources', perk.resource_id);
      return { key: `${perk.type}:${perk.resource_id}`, image, sign: null, amount: perk.amount, unit: '', label: `${name} je Mission`, kind: 'total' };
    }
  }
}

/** Die Boni eines legendären Gebäudes. Die höhere Stufe ersetzt die niedrigere, deshalb `rate`. */
function worldBenefits(bonus: WorldBonus | undefined): Benefit[] {
  const rows = [
    ['world_production', 'build', bonus?.production_percent, 'Ertrag für alle Werkstätten dieser Welt'],
    ['world_storage', 'home', bonus?.storage_percent, 'größeres Lager in dieser Welt'],
    ['world_mission', 'jump', bonus?.mission_percent, 'Rohstoffe aus Missionen dieser Welt'],
  ] as const;

  return rows.flatMap(([key, sign, amount, label]): Benefit[] =>
    amount ? [{ key, image: undefined, sign, amount, unit: ' %', label, kind: 'rate' }] : [],
  );
}

/**
 * Alles, was ein Gebäude auf dieser Stufe bringt und an Bewohnern braucht. Rezeptmengen tragen den
 * Freudestufe des Stands, mit `at` auch den Bereich an diesem Platz, damit sie dem Gebäudelager nicht
 * widersprechen.
 */
export function benefitsOf(
  config: WorldConfig,
  rules: WorldRules,
  world: WorldProgress,
  buildingId: string,
  level: number,
  at?: BuildingInstance,
  work: Workforce = workforce(world, rules),
): Benefit[] {
  const entry = rules.buildings[buildingId]?.levels[level - 1];
  if (entry === undefined) return [];
  const plain = { image: undefined, unit: '', kind: 'total' } as const;
  const benefits: Benefit[] = [];
  if (buildingId === rules.base?.hq.building_id) {
    benefits.push({ ...plain, key: 'hq', sign: 'home', amount: 0, label: 'Dein Lager' });
  }
  if (buildingEntry(config, buildingId)?.opens === 'atelier') {
    benefits.push({ ...plain, key: 'atelier', sign: 'build', amount: 0, label: 'Öffnet das Atelier' });
  }
  if (entry.residents) {
    benefits.push({ ...plain, key: 'residents', sign: 'people', amount: entry.residents, label: 'Bewohner' });
  }
  if (entry.joy) benefits.push({ ...plain, key: 'joy', sign: 'joy', amount: entry.joy, label: 'Freude' });
  if (entry.area) {
    const { radius, production_percent } = entry.area;
    benefits.push({ key: 'area', image: undefined, sign: 'build', amount: production_percent, unit: ' %', label: `für Werkstätten bis ${radius} Felder weit`, kind: 'rate' });
  }
  const { production, storage } = entry.effects;
  if (production) {
    const { resource_id, units, period_ms } = production;
    const { name, image } = labelOf(rules, 'resources', resource_id);
    benefits.push({ key: `production:${resource_id}`, image, sign: null, amount: units, unit: '', label: `${name} alle ${periodText(period_ms)}`, kind: 'rate' });
  }
  for (const { id, resource_id, units, duration_ms } of entry.recipes ?? []) {
    const { name, image } = labelOf(rules, 'resources', resource_id);
    benefits.push({ key: `recipe:${id}`, image, sign: null, amount: orderUnits(work, rules, units, at), unit: '', label: `${name} alle ${periodText(duration_ms)}`, kind: 'rate' });
  }
  for (const { resource_id, amount } of storage ?? []) {
    if (amount <= 0) continue;
    const { name, image } = labelOf(rules, 'resources', resource_id);
    benefits.push({ key: `storage:${resource_id}`, image, sign: null, amount, unit: '', label: `Platz für ${name}`, kind: 'total' });
  }
  benefits.push(...(entry.perks ?? []).map((perk: Perk) => perkBenefit(rules, perk)));
  benefits.push(...worldBenefits(entry.world_bonus));
  if (entry.workers) {
    benefits.push({ key: 'workers', image: undefined, sign: 'people', amount: entry.workers, unit: '', label: 'Bewohner nötig', kind: 'need' });
  }
  return benefits;
}

/** Was die nächste Stufe gegenüber `level` dazubringt. Leer: nur das Aussehen ändert sich. */
export function addedBenefitsOf(
  config: WorldConfig,
  rules: WorldRules,
  world: WorldProgress,
  buildingId: string,
  level: number,
  at?: BuildingInstance,
): Benefit[] {
  const work = workforce(world, rules);
  const before = new Map(
    benefitsOf(config, rules, world, buildingId, level, at, work).map((benefit: Benefit) => [benefit.key, benefit]),
  );
  return benefitsOf(config, rules, world, buildingId, level + 1, at, work).flatMap((next: Benefit): Benefit[] => {
    const known = before.get(next.key);
    if (known === undefined) return [next];
    if (next.kind === 'rate') return next.amount === known.amount && next.label === known.label ? [] : [next];
    if (next.amount <= known.amount) return [];
    const label = next.kind === 'need' ? 'Bewohner mehr nötig' : next.label;
    return [{ ...next, amount: next.amount - known.amount, label }];
  });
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
  const { world, free, sites } = settlement;

  const readyBy = new Map<string, number>();
  for (const { resourceId, ready } of Object.values(world.production)) {
    if (resourceId !== undefined) readyBy.set(resourceId, (readyBy.get(resourceId) ?? 0) + ready);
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
      limit: stock + (free.get(id) ?? 0),
    };
  });

  const work = workforce(world, rules);
  const placed = world.base.buildings.flatMap((instance: BuildingInstance): PlacedView[] => {
    const rule = rules.buildings[instance.buildingId];
    if (rule === undefined) return [];
    const site = sites.get(instance.id);
    const stored = entryOf(world.production, instance.id);
    const made = stored?.ready ?? 0;
    const order = entryOf(world.orders, instance.id);
    const delivered = order !== undefined && order.readyAtMs <= nowMs ? order : undefined;
    const isFull =
      site?.active !== undefined && stored?.resourceId === site.active.resourceId && made >= site.capacity;
    const level = rule.levels[instance.level - 1];
    const isCutOff = work.cutOff.has(instance.id);
    const missingResidents = work.missing.get(instance.id) ?? 0;
    const area = level?.area;
    return [
      {
        instance,
        name: buildingName(config, instance.buildingId),
        image: buildingImage(config, instance.buildingId, instance.level),
        width: rule.width,
        height: rule.height,
        maxLevel: rule.levels.length,
        readyResourceId: stored?.resourceId ?? delivered?.resourceId ?? null,
        ready: made + (delivered?.units ?? 0),
        isFull,
        benefits: benefitsOf(config, rules, world, instance.buildingId, instance.level, instance, work),
        isCutOff,
        missingResidents,
        areaPercent: areaBonus(work, rules, instance),
        isWorkshop: Boolean(level?.recipes?.length),
        area:
          area === undefined || isCutOff || missingResidents > 0
            ? null
            : { radius: area.radius, percent: area.production_percent },
      },
    ];
  });

  return { nowMs, world, settlement, resources, placed };
}

export function costViews(
  rules: WorldRules,
  world: WorldProgress,
  costs: readonly Material[],
): CostView[] {
  return costs.map(({ resource_id, amount }: Material) => ({
    resourceId: resource_id,
    name: labelOf(rules, 'resources', resource_id).name,
    image: labelOf(rules, 'resources', resource_id).image,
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
      Object.values(mission.runnerLoot ?? {}).some(runner => (entryOf(runner.loot, resourceId) ?? 0) > 0) ||
      climbs.some((climb) => (entryOf(climb.loot, resourceId) ?? 0) > findsOf(climb).length);
    const isOpenOnce =
      (gives(mission.first_clear_reward_ids) && !world.completedMissions.includes(episodeId)) ||
      gives(openTrophyRewardIds(config.theme_id,episodeId, mission, world)) ||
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

export function shortfallsOf(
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

export function shortfallText(shortfalls: readonly Shortfall[]): string {
  return `Dir fehlt: ${shortfalls.map((entry: Shortfall) => `${entry.missing} ${entry.name}`).join(', ')}.`;
}

export function missionName(config: WorldConfig, episodeId: string): string {
  for (const map of config.maps) {
    const node = map.nodes.find((entry: MapNode) => entry.episode_ref === episodeId);
    if (node !== undefined) return node.name;
  }
  return episodeId;
}

/**
 * Spiegelt die Prüfreihenfolge von `applyBaseCommand`: Plan, Voraussetzung, Bewohner, Material. Die Grenze
 * der Anzahl und das Raster prüft der Aufrufer, sie hängen am Ort.
 */
export function levelBlocker(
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
      label: 'Idee fehlt',
      shortfalls: [],
      planId: plan,
    };
  }
  const unmet: Missing | null = entry.requires ? firstUnmet(world, rules, entry.requires) : null;
  if (unmet !== null) return { text: missingText(unmet, config), label: 'Noch zu', shortfalls: [] };
  const staff = staffReason(world, rules, rule.levels[level - 2], entry, 'base.buildings');
  if (staff !== null) return { text: REJECTION_TEXTS[staff.error], label: 'Bewohner fehlen', shortfalls: [] };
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
      const owned = [...world.base.buildings, ...(world.stored ?? [])];
      const count = owned.filter((entry: BuildingInstance) => entry.buildingId === buildingId).length;
      const first = rule.levels[0];
      const blocker: Blocker | null =
        rule.max_count !== null && count >= rule.max_count
          ? {
              text: rule.max_count === 1 ? 'Das steht schon. Du kannst es ausbauen oder versetzen.' : REJECTION_TEXTS.limit,
              label: 'Steht schon',
              shortfalls: [],
            }
          : levelBlocker(config, rules, world, buildingId, 1);
      return {
        buildingId,
        category: buildingEntry(config, buildingId)?.category ?? null,
        name: buildingName(config, buildingId),
        image: buildingImage(config, buildingId, 1),
        width: rule.width,
        height: rule.height,
        costs: costViews(rules, world, first?.costs ?? []),
        benefits: benefitsOf(config, rules, world, buildingId, 1),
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
    image: buildingImage(config, instance.buildingId, instance.level + 1),
    costs: costViews(rules, snapshot.world, next.costs),
    gains: addedBenefitsOf(config, rules, snapshot.world, instance.buildingId, instance.level, instance),
    blocker: levelBlocker(config, rules, snapshot.world, instance.buildingId, instance.level + 1),
  };
}

/** Welches geschlossene Viertel die Felder berühren und was es öffnet. */
export function closedDistrictText(
  config: WorldConfig,
  rules: WorldRules,
  world: WorldProgress,
  cells: readonly { readonly x: number; readonly y: number }[],
): string | null {
  const city = rules.base?.city;
  if (city === undefined) return null;
  const closed = cityLayout(city, world, rules).districts.find(
    (district) => !district.isOpen && cells.some((cell) => contains(district, cell)),
  );
  if (closed === undefined) return null;
  if (closed.price !== undefined) {
    return 'Dieses Land gehört dir noch nicht. Tippe auf die freie graue Fläche, um es zu kaufen.';
  }
  const missing = firstUnmet(world, rules, closed.requires);
  return `Dieses Viertel ist noch zu.${missing === null ? '' : ` ${missingText(missing, config)}`}`;
}

/**
 * Warum der Platz nicht passt, als Kennung der Regel, die auch der Zug anwendet. `movingId` nimmt
 * das alte Rechteck eines verschobenen Gebäudes aus der Rechnung. `null`: der Platz ist gültig.
 */
export function placementError(
  rules: WorldRules,
  world: WorldProgress,
  candidate: { readonly buildingId: string; readonly x: number; readonly y: number },
  movingId: string | null,
): DispatchError | null {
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
  return (canPlace(world, rules, preview) ?? layout(next, rules, world))?.error ?? null;
}

/** Derselbe Befund als Satz. `null`: der Platz ist gültig. */
export function placementProblem(
  config: WorldConfig,
  rules: WorldRules,
  world: WorldProgress,
  candidate: { readonly buildingId: string; readonly x: number; readonly y: number },
  movingId: string | null,
): string | null {
  const error = placementError(rules, world, candidate, movingId);
  if (error === null) return null;
  const rule = rules.buildings[candidate.buildingId];
  const area = { x: candidate.x, y: candidate.y, columns: rule?.width ?? 0, rows: rule?.height ?? 0 };
  const closed = error === 'closed_district' ? closedDistrictText(config, rules, world, cellsOf(area)) : null;
  return closed ?? REJECTION_TEXTS[error];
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
  const next = missionsByPriority(config).find(({ id }) => !world.completedMissions.includes(id));
  if (next === undefined) return { kind: 'done' };
  const { id: episodeId, name } = next;
  const missing = missionBlocker(world, rules, episodeId);
  if (missing === null) return { kind: 'mission', episodeId, name };
  const step = stepFor(config, rules, snapshot, missing);
  return {
    kind: 'blocked',
    episodeId,
    name,
    blocker: step ?? { text: missingText(missing, config), shortfalls: [] },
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

function fieldCount(count: number): string {
  return count === 1 ? 'Ein Feld Straße' : `${count} Felder Straße`;
}

/** Was ein Zug ins Lager zurückgelegt hat, als Aufzählung. */
function gainsText(rules: WorldRules, before: WorldProgress, after: WorldProgress): string {
  return Object.keys(after.resources)
    .map((id: string) => ({ id, gain: (after.resources[id] ?? 0) - (before.resources[id] ?? 0) }))
    .filter(({ gain }) => gain > 0)
    .map(({ id, gain }) => `${gain} ${labelOf(rules, 'resources', id).name}`)
    .join(', ');
}

/** Was ein tatsächlich ausgeführter Zug bewirkt hat. Den neuen Vorrat zeigt die Leiste daneben. */
export function feedbackText(
  effect: WorldEffect,
  config: WorldConfig,
  rules: WorldRules,
  before: WorldProgress,
  after: WorldProgress,
): string | null {
  const instanceIn = (world: WorldProgress, id: string): BuildingInstance | undefined =>
    world.base.buildings.find((entry) => entry.id === id);
  switch (effect.type) {
    case 'building_constructed':
    case 'building_upgraded':
    case 'building_moved':
    case 'building_placed':
    case 'landmark_restored': {
      const instance = instanceIn(after, effect.instanceId);
      if (instance === undefined) return null;
      const name = `„${buildingName(config, instance.buildingId)}“`;
      if (effect.type === 'building_constructed') return `${name} ist gebaut.`;
      if (effect.type === 'building_upgraded') return `${name} ist jetzt Stufe ${instance.level}.`;
      if (effect.type === 'building_moved' || effect.type === 'building_placed') return `${name} steht jetzt hier.`;
      const brings = benefitsSentence(benefitsOf(config, rules, after, instance.buildingId, instance.level));
      return brings === null ? `${name} steht wieder!` : `${name} steht wieder! Das bringt: ${brings}.`;
    }
    case 'building_removed': {
      const instance = instanceIn(before, effect.instanceId);
      if (instance === undefined) return null;
      const gains = gainsText(rules, before, after);
      const state = `„${buildingName(config, instance.buildingId)}“ ist abgerissen.`;
      return gains === '' ? state : `${state} Du bekommst zurück: ${gains}.`;
    }
    case 'building_stored': {
      const instance = instanceIn(before, effect.instanceId);
      return instance === undefined
        ? null
        : `„${buildingName(config, instance.buildingId)}“ liegt jetzt im Inventar.`;
    }
    case 'city_rearranged':
      return 'Umbau gespeichert.';
    case 'roads_laid':
      return `${fieldCount(effect.cells.length)} gelegt.`;
    case 'roads_removed':
      return `${fieldCount(effect.cells.length)} entfernt.`;
    case 'production_chosen':
      return `Jetzt ist ${labelOf(rules, 'resources', effect.resourceId).name} an der Reihe.`;
    case 'parcel_bought':
      return 'Das Land gehört jetzt dir. Du kannst hier bauen und Wege ziehen.';
    case 'idea_bought':
      return `Du hast jetzt die Idee „${labelOf(rules, 'blueprints', effect.blueprintId).name}“.`;
    case 'collected':
      return `${effect.amount} ${labelOf(rules, 'resources', effect.resourceId).name} eingesammelt.`;
    default:
      return null;
  }
}

const REJECTION_TEXTS: Readonly<Record<DispatchError, string>> = {
  generation: 'Dein Stand hat sich auf einem anderen Gerät geändert. Lade die Seite neu.',
  history: 'Dieser Zug passt nicht mehr zum gespeicherten Stand. Lade die Seite neu.',
  release: 'Diese Weltversion erlaubt den Zug gerade nicht. Lade die Seite neu.',
  run: 'Du hast eine Mission angefangen. Spiele sie erst zu Ende.',
  funds: 'Dafür reicht das Material noch nicht. Sammle zuerst mehr davon.',
  not_enough: 'Dafür reicht das Material noch nicht. Sammle zuerst mehr davon.',
  already_owned: 'Das hast du schon. Such dir etwas anderes aus.',
  occupied: 'Dort steht schon etwas. Wähle ein freies Feld.',
  outside: 'Hier kannst du nicht bauen. Wähle ein Feld in deinem Viertel.',
  closed_district: 'Dieses Viertel ist noch zu. Tippe es an, dann siehst du, was es öffnet.',
  water: 'Auf Wasser kannst du nicht bauen. Wähle ein Feld an Land.',
  rock: 'Hier stehen Felsen.',
  needs_water: 'Wasser fehlt. Wähle einen Platz am Ufer.',
  needs_road: 'Hier fehlt eine Straße. Rücke das Haus an eine Straße oder ziehe eine hierher.',
  needs_residents: 'Dafür fehlen Bewohner. Baue zuerst ein Wohnhaus.',
  storage_full: 'Dein Lager ist zu voll. Gib zuerst etwas davon aus.',
  road_in_use: 'Diese Straße wird noch gebraucht. Ziehe zuerst eine andere.',
  not_unlocked: 'Das ist noch nicht freigeschaltet. Spiele die nächste Mission auf der Karte.',
  not_adjacent: 'Kaufe zuerst ein Stück Land daneben.',
  already_restored: 'Das ist schon wieder aufgebaut. Tippe es an, um es auszubauen.',
  bounds: 'Das ragt über den Rand. Wähle ein Feld weiter innen.',
  requirement: 'Dafür fehlt noch etwas. Spiele die nächste Mission auf der Karte.',
  limit: 'Mehr davon geht nicht. Baue aus, was schon steht.',
  level: 'Das Gebäude hat sich zwischenzeitlich geändert. Schau es dir noch einmal an.',
  invalid: 'Das hat nicht geklappt. Lade die Seite neu und versuche es noch einmal.',
  unknown: 'Das gibt es in dieser Weltversion nicht. Lade die Seite neu.',
  dependent: 'Das brauchst du auf deinem Weg durch die Welt. Versetze es, wenn es im Weg steht.',
  legacy: 'Dieser alte Zug wird nicht mehr ausgeführt.',
  unreadable: 'Der gespeicherte Stand ist nicht lesbar.',
  storage: 'Der Zug ließ sich auf diesem Gerät nicht ablegen. Versuche es noch einmal.',
  size: 'Dein Spielstand ist zu groß geworden, um ihn weiter zu sichern.',
  closed: 'Dein Spielstand ist gerade gesperrt oder noch nicht geladen.',
};

export function rejectionText(error: DispatchError): string {
  return REJECTION_TEXTS[error];
}
