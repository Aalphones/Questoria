import type { CityArea } from '../models/economy.types';
import type { Neighbour, WorldRules } from '../models/world-actions.types';
import type { BuildingInstance, CityEffectArea, WorldProgress } from '../models/world-progress.types';
import { neighboursOf, overlaps } from './city-land.rules';
import { cutOffBuildings, footprint, joy, residents, workers } from './city.rules';
import { worldBonus } from './world-bonus.rules';

/**
 * Freude, Arbeitskräfte und Einflussbereiche der ganzen Stadt, rein und ohne Speicher (ADR-066).
 * Anzeige, Zug und Zusammenfassung für die anderen Welten fragen dieselben Funktionen.
 */

/** Ertrag der Rezepte in Prozent je Stufe: unterversorgt, zufrieden, begeistert. */
export const LOW_PERCENT = 85;
export const CONTENT_PERCENT = 100;
export const HAPPY_PERCENT = 120;
/** Ab dem 1,25-Fachen der Bewohner sind alle begeistert, ganzzahlig gerechnet. */
const HAPPY_JOY_PER_FOUR_RESIDENTS = 5;

export interface CityTotals {
  readonly residents: number;
  readonly jobs: number;
  readonly joy: number;
}

/** Summen aller Welten. Ohne Platz in der Stadt zählt nur die eigene. */
export function cityTotals(world: WorldProgress, rules: WorldRules): CityTotals {
  const others = world.city === undefined ? [] : (rules.neighbourhood ?? []);

  return others.reduce(
    (sum: CityTotals, { share }: Neighbour): CityTotals => ({
      residents: sum.residents + share.residents,
      jobs: sum.jobs + share.jobs,
      joy: sum.joy + share.joy,
    }),
    { residents: residents(world, rules), jobs: workers(world, rules), joy: joy(world, rules) },
  );
}

export function joyPercent({ joy: joyful, residents: people }: Pick<CityTotals, 'joy' | 'residents'>): number {
  if (people === 0) return CONTENT_PERCENT;
  if (joyful < people) return LOW_PERCENT;

  return joyful * 4 >= people * HAPPY_JOY_PER_FOUR_RESIDENTS ? HAPPY_PERCENT : CONTENT_PERCENT;
}

/** So viel Freude braucht die höchste Stufe. */
export function happyJoy(people: number): number {
  return Math.ceil((people * HAPPY_JOY_PER_FOUR_RESIDENTS) / 4);
}

/**
 * Gebäude dieser Welt, die ohne Bewohner dastehen, mit der Zahl der fehlenden. Pausiert wird nach
 * Weltkennung und darin nach Gebäudekennung, bis die Lücke gedeckt ist.
 */
function missingResidents(world: WorldProgress, rules: WorldRules): ReadonlyMap<string, number> {
  const missing = new Map<string, number>();
  // Wer die anderen Welten nicht angesehen hat, weiß nicht, wer bei ihm arbeiten könnte.
  if (world.city !== undefined && rules.neighbourhood === undefined) return missing;
  const { residents: people, jobs } = cityTotals(world, rules);
  const ownId = rules.cityWorldId;
  const earlierJobs = (world.city === undefined ? [] : (rules.neighbourhood ?? []))
    .filter(({ worldId }: Neighbour) => ownId !== undefined && worldId < ownId)
    .reduce((sum: number, { share }: Neighbour) => sum + share.jobs, 0);
  let lack = jobs - people - earlierJobs;
  const sorted = [...world.base.buildings].sort((one: BuildingInstance, other: BuildingInstance) =>
    one.id < other.id ? -1 : 1,
  );
  for (const { id, buildingId, level } of sorted) {
    if (lack <= 0) break;
    const needed = rules.buildings[buildingId]?.levels[level - 1]?.workers ?? 0;
    if (needed === 0) continue;
    missing.set(id, Math.min(needed, lack));
    lack -= needed;
  }

  return missing;
}

/** Die Grundfläche samt Umkreis. */
export function reachOf({ rect, radius }: CityEffectArea): CityArea {
  return {
    x: rect.x - radius,
    y: rect.y - radius,
    columns: rect.columns + 2 * radius,
    rows: rect.rows + 2 * radius,
  };
}

/** Mehrere Bereiche addieren sich nicht, es gilt der höchste. */
export function areaPercent(ground: CityArea, areas: readonly CityEffectArea[]): number {
  return areas.reduce(
    (best: number, area: CityEffectArea) => (overlaps(reachOf(area), ground) ? Math.max(best, area.percent) : best),
    0,
  );
}

/** Ein Bereich wirkt nur, solange sein Gebäude Arbeitskräfte und, wenn verlangt, einen Weg hat. */
function ownAreas(
  world: WorldProgress,
  rules: WorldRules,
  isStill: (id: string) => boolean,
): CityEffectArea[] {
  return world.base.buildings.flatMap((building: BuildingInstance): CityEffectArea[] => {
    const area = rules.buildings[building.buildingId]?.levels[building.level - 1]?.area;
    if (area === undefined || isStill(building.id)) return [];
    const rect = footprint(rules, building.buildingId, building);

    return [{ rect, radius: area.radius, percent: area.production_percent }];
  });
}

/** Was in einer Welt gerade gilt. Einmal berechnet, dann für jedes Gebäude gefragt. */
export interface Workforce {
  /** Freudestufe der Stadt in Prozent. */
  readonly percent: number;
  readonly cutOff: ReadonlySet<string>;
  readonly missing: ReadonlyMap<string, number>;
  /** Ertragsbonus des legendären Gebäudes in Prozent, für alle Werkstätten dieser Welt. */
  readonly world: number;
  /** Die wirkenden Bereiche dieser Welt, in ihren Feldern. */
  readonly own: readonly CityEffectArea[];
  /** Dazu die der anderen Welten. */
  readonly areas: readonly CityEffectArea[];
}

export function workforce(world: WorldProgress, rules: WorldRules): Workforce {
  const cutOff = cutOffBuildings(world, rules);
  const missing = missingResidents(world, rules);
  const isStill = (id: string): boolean => cutOff.has(id) || missing.has(id);
  const own = ownAreas(world, rules, isStill);
  const foreign = neighboursOf(world, rules).flatMap(({ share }: Neighbour) => share.areas);

  return {
    percent: joyPercent(cityTotals(world, rules)),
    cutOff,
    missing,
    world: worldBonus(rules, world.base.buildings, isStill).production_percent,
    own,
    areas: [...own, ...foreign],
  };
}

export function areaBonus(work: Workforce, rules: WorldRules, building: BuildingInstance): number {
  return areaPercent(footprint(rules, building.buildingId, building), work.areas);
}

/**
 * Menge eines Rezeptdurchgangs, abgerundet, aber nie weniger als ein Stück: Sonst stünde eine Werkstatt
 * mit kleinen Mengen bei unterversorgter Stadt ganz still. Ohne `building` zählt kein Bereich.
 */
export function orderUnits(
  work: Workforce,
  rules: WorldRules,
  units: number,
  building?: BuildingInstance,
): number {
  const bonus = building === undefined ? 0 : areaBonus(work, rules, building);

  return Math.max(Math.min(units, 1), Math.floor((units * work.percent * (100 + work.world + bonus)) / 10000));
}
