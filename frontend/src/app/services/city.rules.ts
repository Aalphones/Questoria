import { populationPool } from './strategy-core/housing';
import {investmentRefund} from './strategy-core/ledger';
import {buildingDimensions} from './strategy-core/structure-geometry';
import type {
  BaseRule,
  BuildingLevel,
  CityArea,
  CityRule,
  LandmarkRule,
  Material,
} from '../models/economy.types';
import type { CityReason, Neighbour, Rejection, WorldRules } from '../models/world-actions.types';
import type { BuildingInstance, WorldProgress } from '../models/world-progress.types';
import {
  MAX_PARCELS,
  cellKey,
  cellsOf,
  cityParcels,
  contains,
  intersection,
  movedCity,
  neighboursOf,
  overlaps,
  parseCell,
  parseLot,
  touches,
  type Cell,
  type District,
} from './city-land.rules';
import { borderCells, footprintAt, placementProblem } from './strategy-core/grid';
import { meets } from './requirement.rules';
import { storageCapacity } from './world-bonus.rules';

export { cellKey, cellsOf, contains, parseCell, type Cell, type District } from './city-land.rules';

/**
 * Regeln der Stadt, rein und ohne Speicher (ADR-052). Anzeige und Zug fragen dieselben Funktionen.
 * Eine Basis ohne `city` kennt weder Viertel noch Straßen, dort ist jedes Gebäude angeschlossen.
 */

/** Felder je Zug. Eine Handbewegung mit dem Straßenpinsel ist ein Zug. */
export const MAX_CELLS_PER_MOVE = 64;
/** Obergrenzen im Spielstand, auch in `SavegameValidator.php`. */
export const MAX_ROADS = 4096;
export const MAX_ORDERS = 512;
/** Eingelagerte Gebäude. */
export const MAX_STORED = 512;

/** Gebäude einer anderen Welt stehen als `other:<n>` in der Karte. */
const FOREIGN_PREFIX = 'other:';

/** `dependent`: Der Weg durch die Welt setzt das Gebäude voraus. */
export interface CityRejection extends Rejection {
  readonly error: CityReason | 'dependent' | 'already_owned' | 'limit' | 'unknown';
}

export interface CityLayout {
  /** So weit reichen Raster und Randstücke. */
  readonly columns: number;
  readonly rows: number;
  readonly districts: readonly District[];
  /** Land und verschlossene Viertel der anderen Welten. */
  readonly foreign: readonly District[];
  readonly water: readonly CityArea[];
  readonly ownWater: readonly CityArea[];
  readonly rocks: readonly CityArea[];
  readonly ownRocks: readonly CityArea[];
  /** Alle Straßenfelder. Unter einem Gebäude oder einer Ruine liegt keine Straße. */
  readonly roads: ReadonlySet<string>;
  /** Die davon, die zu dieser Welt gehören. Nur sie lassen sich entfernen. */
  readonly ownRoads: ReadonlySet<string>;
  /** Straßen aus dem Content, die der Spieler nicht entfernt hat. */
  readonly fixedRoads: ReadonlySet<string>;
  /** Feld → Instanz, die darauf steht. */
  readonly buildings: ReadonlyMap<string, string>;
  /** Feld → Wahrzeichen, das hier noch Ruine ist oder in einem geschlossenen Viertel wartet. */
  readonly ruins: ReadonlyMap<string, string>;
}

export function footprint(rules: WorldRules, buildingId: string, { x, y }: Cell): CityArea {
  const rule = rules.buildings[buildingId];
  const dimensions=buildingDimensions({width:rule?.width??0,height:rule?.height??0});
  return footprintAt({ x, y }, dimensions.width, dimensions.height);
}

function levelOf(rules: WorldRules, { buildingId, level }: BuildingInstance): BuildingLevel | undefined {
  return rules.buildings[buildingId]?.levels[level - 1];
}

/** Eine Basis ohne `city` ist ein einziges offenes Viertel ohne Straßen. */
export function cityOf({ city, width, height }: BaseRule): CityRule {
  return (
    city ?? {
      districts: [{ id: 'base', x: 0, y: 0, columns: width, rows: height, requires: true }],
      water: [],
      roads: [],
      landmarks: [],
    }
  );
}

function isStanding(world: WorldProgress, landmark: LandmarkRule): boolean {
  return world.base.buildings.some(({ buildingId }) => buildingId === landmark.building_id);
}

export function landmarkOf(rules: WorldRules, buildingId: string): LandmarkRule | undefined {
  return rules.base?.city?.landmarks.find(({ building_id }) => building_id === buildingId);
}

/** Auf jedem Gerät dieselbe Kennung, damit spätere Züge das Bauwerk auch nach einem Abgleich finden. */
export function landmarkInstance({ building_id, x, y }: LandmarkRule): BuildingInstance {
  return { id: `landmark:${building_id}`, buildingId: building_id, level: 1, x, y };
}

/** Das Wahrzeichen dort, wo es für dieses Profil liegt. Ein eigener Ausweichplatz geht vor. */
export function siteOf(world: WorldProgress, rules: WorldRules, landmark: LandmarkRule): LandmarkRule {
  const site = world.sites && Object.hasOwn(world.sites, landmark.building_id) ? world.sites[landmark.building_id] : undefined;
  const cell = site === undefined ? null : parseCell(site);
  if (cell !== null) return { ...landmark, ...cell };
  const shifts = world.city?.shifts;
  const city = rules.base?.city;
  if (shifts === undefined || city === undefined) return landmark;
  return movedCity(city, shifts).landmarks.find(({ building_id }) => building_id === landmark.building_id) ?? landmark;
}

function isDiscovered(world: WorldProgress, rules: WorldRules, { requires }: LandmarkRule): boolean {
  return requires === undefined || meets(world, rules, requires);
}

/** Alle Wahrzeichen, die es für dieses Profil schon gibt, jedes an seinem Platz. */
export function shownLandmarks(city: CityRule, world: WorldProgress, rules: WorldRules): LandmarkRule[] {
  return city.landmarks
    .filter((landmark) => isStanding(world, landmark) || isDiscovered(world, rules, landmark))
    .map((landmark) => siteOf(world, rules, landmark));
}

/** Straßenfelder aus dem Content, auch die vom Spieler entfernten. */
export function contentRoads(city: CityRule, world: WorldProgress): ReadonlySet<string> {
  return new Set(
    movedCity(city, world.city?.shifts).roads.flatMap((area) => cellsOf(area).map(({ x, y }) => cellKey(x, y))),
  );
}

/** Liegt offenes Land beider Welten übereinander? Dann weicht eine beim nächsten `join_city` aus. */
export function isRival({ share }: Neighbour, land: readonly CityArea[]): boolean {
  return share.land.some((area) => land.some((own) => overlaps(own, area)));
}

export function cityLayout(city: CityRule, world: WorldProgress, rules: WorldRules): CityLayout {
  const all = neighboursOf(world, rules);
  const grid = { width: rules.base?.width ?? 0, height: rules.base?.height ?? 0 };
  const moved = movedCity(city, world.city?.shifts);
  const { districts, water } = cityParcels(
    moved,
    grid,
    world.parcels ?? [],
    (requires) => meets(world, rules, requires),
    all,
    rules.hasUnknownNeighbours,
  );
  const land = districts.filter((district) => district.isOpen);
  // Bis zum Ausweichen zählt die andere Welt nicht mit, sonst rückten Ruinen vor einer weg, die selbst umzieht.
  const shares = all.filter((neighbour) => !isRival(neighbour, land)).map(({ share }) => share);
  const foreignDistrict = (area: CityArea, isOpen: boolean): District => ({
    ...area,
    id: FOREIGN_PREFIX,
    requires: true,
    isOpen,
  });
  const foreign = shares.flatMap((share) => [
    ...share.land.map((area) => foreignDistrict(area, true)),
    ...share.closed.map((area) => foreignDistrict(area, false)),
  ]);

  const buildings = new Map<string, string>();
  shares
    .flatMap(({ occupied }) => occupied)
    .forEach((area, index) => {
      for (const { x, y } of cellsOf(area)) buildings.set(cellKey(x, y), FOREIGN_PREFIX + index);
    });
  for (const building of world.base.buildings) {
    for (const { x, y } of cellsOf(footprint(rules, building.buildingId, building))) {
      buildings.set(cellKey(x, y), building.id);
    }
  }
  const ruins = new Map<string, string>();
  for (const landmark of shownLandmarks(city, world, rules)) {
    if (isStanding(world, landmark)) continue;
    for (const { x, y } of cellsOf(footprint(rules, landmark.building_id, landmark))) {
      ruins.set(cellKey(x, y), landmark.building_id);
    }
  }
  const removed = new Set(world.removedRoads);
  const fixedRoads = new Set([...contentRoads(city, world)].filter((cell) => !removed.has(cell)));
  const isBare = (cell: string): boolean => !buildings.has(cell) && !ruins.has(cell);
  const ownRoads = new Set([...fixedRoads, ...world.roads].filter(isBare));
  // Content-Wasser neben den eigenen Vierteln ist nur Kulisse und sperrt kein fremdes Land.
  const ownWater = water.flatMap((area) =>
    foreign.some((other) => overlaps(other, area))
      ? districts.flatMap((district) => intersection(area, district) ?? [])
      : [area],
  );
  return {
    columns: Math.max(grid.width, ...districts.map((district) => district.x + district.columns)),
    rows: Math.max(grid.height, ...districts.map((district) => district.y + district.rows)),
    districts,
    foreign,
    water: [...ownWater, ...shares.flatMap((share) => share.water)],
    ownWater,
    rocks: [...moved.rocks ?? [], ...shares.flatMap((share) => share.rocks ?? [])],
    ownRocks: moved.rocks ?? [],
    roads: new Set([...ownRoads, ...shares.flatMap((share) => share.roads).filter(isBare)]),
    ownRoads,
    fixedRoads,
    buildings,
    ruins,
  };
}

/** Straße an mindestens einer Kante, eine Ecke genügt nicht. */
export function touchesRoad({ roads }: CityLayout, area: CityArea): boolean {
  return borderCells(area).some(({x,y})=>roads.has(cellKey(x,y)));
}

function hasAccess(layout: CityLayout, rules: WorldRules, building: BuildingInstance): boolean {
  return (
    !rules.buildings[building.buildingId]?.needs_road ||
    touchesRoad(layout, footprint(rules, building.buildingId, building))
  );
}

/** Gebäude, denen die verlangte Straße fehlt. Sie stehen still, bis wieder eine anliegt. */
export function cutOffBuildings(world: WorldProgress, rules: WorldRules): ReadonlySet<string> {
  const city = rules.base?.city;
  if (!city || !world.base.buildings.some(({ buildingId }) => rules.buildings[buildingId]?.needs_road)) {
    return new Set();
  }
  const layout = cityLayout(city, world, rules);
  return new Set(
    world.base.buildings.flatMap((building) =>
      hasAccess(layout, rules, building) ? [] : [building.id],
    ),
  );
}

/** Warum auf diesem Feld gar nichts entstehen darf. */
function groundReason(
  layout: CityLayout,
  cell: Cell,
  land: readonly District[] = [...layout.districts, ...layout.foreign],
  allowsWater = false,
): CityReason | null {
  const districts = land.filter((area) => contains(area, cell));
  if ((!allowsWater || districts.length === 0) && layout.water.some((area) => contains(area, cell))) return 'water';
  if (layout.rocks.some((area) => contains(area, cell))) return 'rock';
  if (districts.length === 0) return 'outside';
  return districts.some((district) => district.isOpen) ? null : 'closed_district';
}

function needsWater(layout: CityLayout, rules: WorldRules, building: BuildingInstance): boolean {
  return rules.buildings[building.buildingId]?.needs_water === true &&
    !layout.water.some((water) => touches(footprint(rules, building.buildingId, building), water));
}

/** Warum das Gebäude hier nicht stehen darf. `layout` kennt es selbst noch nicht. */
function placeReason(
  layout: CityLayout,
  rules: WorldRules,
  building: BuildingInstance,
): CityReason | null {
  const problem = placementProblem(footprint(rules, building.buildingId, building), (cell) => groundReason(layout, cell), ({ x, y }) => {
    const key = cellKey(x, y);
    return layout.buildings.has(key) || layout.ruins.has(key) || layout.roads.has(key);
  });
  if (problem !== null) return problem;
  if (needsWater(layout, rules, building)) return 'needs_water';
  return rules.base?.city === undefined || hasAccess(layout, rules, building) ? null : 'needs_road';
}

/** Der gültige Platz, der `near` am nächsten liegt. `null`, wenn das Gebäude nirgends mehr passt. */
export function nearestPlace(
  world: WorldProgress,
  rules: WorldRules,
  building: BuildingInstance,
  near: Cell,
): Cell | null {
  const { base } = rules;
  if (!base) return null;
  const buildings = world.base.buildings.filter(({ id }) => id !== building.id);
  const layout = cityLayout(cityOf(base), { ...world, base: { buildings } }, rules);
  let best: Cell | null = null;
  let bestDistance = Infinity;
  for (const cell of [...layout.districts, ...layout.foreign].filter((district) => district.isOpen).flatMap(cellsOf)) {
    const distance = Math.hypot(cell.x - near.x, cell.y - near.y);
    if (distance >= bestDistance || placeReason(layout, rules, { ...building, ...cell }) !== null) continue;
    best = cell;
    bestDistance = distance;
  }
  return best;
}

/** Prüft den Platz eines neuen oder versetzten Gebäudes. Der übrige Bestand wird nicht beurteilt. */
export function canPlace(
  world: WorldProgress,
  rules: WorldRules,
  building: BuildingInstance,
): CityRejection | null {
  const { base } = rules;
  // Auf der gemeinsamen Karte hat auch eine Basis ohne Viertel Nachbarn.
  if (!base || (!base.city && !world.city)) return null;
  const buildings = world.base.buildings.filter(({ id }) => id !== building.id);
  const layout = cityLayout(cityOf(base), { ...world, base: { buildings } }, rules);
  const error = placeReason(layout, rules, building);
  return error === null ? null : { error, path: 'base.buildings.' + building.id };
}

/**
 * Prüft nur Land, Wasser, Ruinen und eigene Wege unter den neu gesetzten Gebäuden eines Umbaus. Was andere
 * Welten inzwischen belegt haben, prüft allein der Entwurf: Ein Umbau soll nicht an einem fremden Haus
 * scheitern, `tidy_city` räumt das später auf.
 */
export function groundProblem(
  world: WorldProgress,
  rules: WorldRules,
  buildings: readonly BuildingInstance[],
): CityRejection | null {
  const { base } = rules;
  if (!base || (!base.city && !world.city)) return null;
  const layout = cityLayout(cityOf(base), world, rules);
  for (const building of buildings) {
    if (needsWater(layout, rules, building)) return { error: 'needs_water', path: 'base.buildings.' + building.id };
    for (const cell of cellsOf(footprint(rules, building.buildingId, building))) {
      const key = cellKey(cell.x, cell.y);
      const error =
        groundReason(layout, cell) ??
        (layout.ruins.has(key) || layout.ownRoads.has(key) ? ('occupied' as const) : null);
      if (error) return { error, path: 'base.buildings.' + building.id };
    }
  }
  return null;
}

/** Fertige Wahrzeichen, deren Viertel offen ist und die noch nicht im Spielstand stehen. */
export function finishedLandmarks(world: WorldProgress, rules: WorldRules): BuildingInstance[] {
  const city = rules.base?.city;
  const waiting = (city ? shownLandmarks(city, world, rules) : []).filter(
    (landmark) => landmark.costs === undefined && !isStanding(world, landmark),
  );
  if (!city || waiting.length === 0) return [];
  const layout = cityLayout(city, world, rules);
  return waiting
    .filter((landmark) =>
      cellsOf(footprint(rules, landmark.building_id, landmark)).every(
        (cell) => groundReason(layout, cell, layout.districts) === null,
      ) && !needsWater(layout, rules, landmarkInstance(landmark)),
    )
    .map(landmarkInstance);
}

/** Viertel, Zustand und Platz einer Ruine. Den Preis prüft der Zug beim Bezahlen. */
export function canRestore(
  world: WorldProgress,
  rules: WorldRules,
  landmark: LandmarkRule,
): CityRejection | null {
  const city = rules.base?.city;
  if (!city) return null;
  const path = 'base.city.landmarks.' + landmark.building_id;
  if (isStanding(world, landmark)) return { error: 'already_restored', path };
  if (!isDiscovered(world, rules, landmark)) return { error: 'not_unlocked', path };
  const layout = cityLayout(city, world, rules);
  const cells = cellsOf(footprint(rules, landmark.building_id, siteOf(world, rules, landmark)));
  for (const cell of cells) {
    const error = groundReason(layout, cell, layout.districts);
    if (error) return { error, path };
  }
  // Ein neues Release kann das Wahrzeichen dorthin gestellt haben, wo der Spieler schon gebaut hat.
  if (cells.some(({ x, y }) => layout.buildings.has(cellKey(x, y)))) return { error: 'occupied', path };
  if (needsWater(layout, rules, landmarkInstance(siteOf(world, rules, landmark)))) return { error: 'needs_water', path };
  return staffReason(world, rules, undefined, rules.buildings[landmark.building_id]?.levels[0], path);
}

/** Der freie Platz, der der Vorgabe am nächsten liegt: erst offenes Land, dann noch geschlossene Viertel. */
function freeSite(layout: CityLayout, rules: WorldRules, world: WorldProgress, landmark: LandmarkRule): Cell | null {
  const open = layout.districts.filter((district) => district.isOpen);
  const closed = layout.districts.filter((district) => !district.isOpen && parseLot(district.id) === null);
  const paved = new Set([...world.roads, ...layout.fixedRoads]);
  for (const areas of [open, [...open, ...closed]]) {
    const isFree = (cell: Cell): boolean => {
      const key = cellKey(cell.x, cell.y);
      return (
        areas.some((area) => contains(area, cell)) &&
        !layout.water.some((area) => contains(area, cell)) &&
        !layout.rocks.some((area) => contains(area, cell)) &&
        !layout.buildings.has(key) &&
        !paved.has(key) &&
        (layout.ruins.get(key) ?? landmark.building_id) === landmark.building_id
      );
    };
    let best: Cell | null = null;
    let bestDistance = Infinity;
    for (const cell of areas.flatMap(cellsOf)) {
      const distance = Math.hypot(cell.x - landmark.x, cell.y - landmark.y);
      const instance = landmarkInstance({ ...landmark, ...cell });
      if (distance >= bestDistance || needsWater(layout, rules, instance) ||
        !cellsOf(footprint(rules, landmark.building_id, cell)).every(isFree)) continue;
      best = cell;
      bestDistance = distance;
    }
    if (best !== null) return best;
  }
  return null;
}

/**
 * Ein neues Release kann eine Ruine dorthin stellen, wo schon gebaut oder gepflastert ist. Dann
 * bekommt sie einen freien Platz und behält ihn. Nichts Gebautes rückt dafür weg.
 */
export function relocateLandmarks(world: WorldProgress, rules: WorldRules): WorldProgress {
  const city = rules.base?.city;
  if (!city) return world;
  let next = world;
  for (const { building_id } of city.landmarks) {
    const landmark = shownLandmarks(city, next, rules).find((entry) => entry.building_id === building_id);
    if (landmark === undefined || isStanding(next, landmark)) continue;
    const layout = cityLayout(city, next, rules);
    const isTaken = cellsOf(footprint(rules, building_id, landmark)).some((cell) => {
      const key = cellKey(cell.x, cell.y);
      const isOwnLand = layout.districts.some((district) => district.isOpen && contains(district, cell));
      // Ein verschlossenes Viertel auf fremdem Land verlegt `join_city` samt Ruine, sie weicht nicht allein aus.
      const isForeign = layout.buildings.get(key)?.startsWith(FOREIGN_PREFIX) === true;
      return next.roads.includes(key) || (layout.buildings.has(key) && (!isForeign || isOwnLand));
    });
    const site = isTaken ? freeSite(layout, rules, next, landmark) : null;
    if (site !== null) next = { ...next, sites: { ...next.sites, [building_id]: cellKey(site.x, site.y) } };
  }
  return next;
}

/** Nachbarschaft, Voraussetzung und Obergrenze eines Kaufs. Den Preis prüft der Zug beim Bezahlen. */
export function canBuyParcel(world: WorldProgress, rules: WorldRules, parcelId: string): CityRejection | null {
  const { base } = rules;
  const path = 'parcels.' + parcelId;
  if (!base || (!base.city && !world.city)) return { error: 'unknown', path };
  const city = cityOf(base);
  const owned = world.parcels ?? [];
  if (owned.includes(parcelId)) return { error: 'already_owned', path };
  const { districts } = cityLayout(city, world, rules);
  const parcel = districts.find((district) => district.id === parcelId);
  if (parcel?.price === undefined) {
    const lot = parseLot(parcelId);
    const isBought = lot !== null && owned.some((id) => {
      const other = parseLot(id);
      return other !== null && overlaps(other, lot);
    });
    return { error: isBought ? 'already_owned' : 'unknown', path };
  }
  if (owned.length >= MAX_PARCELS) return { error: 'limit', path };
  if (parcel.requires !== true && !meets(world, rules, parcel.requires)) return { error: 'not_unlocked', path };
  const isAdjacent = districts.some((district) => district.isOpen && touches(district, parcel));
  return isAdjacent ? null : { error: 'not_adjacent', path };
}

/** Alle Felder oder keines. Vorhandene Straße zählt als erledigt, so darf der Zug doppelt kommen. */
export function canLayRoad(
  world: WorldProgress,
  rules: WorldRules,
  cells: readonly Cell[],
): CityRejection | null {
  const { base } = rules;
  if (!base) return null;
  const layout = cityLayout(cityOf(base), world, rules);
  for (const cell of cells) {
    const key = cellKey(cell.x, cell.y);
    if (layout.ownRoads.has(key)) continue;
    // Straßen gehören der Welt, auf deren Land sie liegen.
    const ground = groundReason(layout, cell, layout.districts, true);
    if (ground) return { error: ground, path: 'roads.' + key };
    if (layout.buildings.has(key) || layout.ruins.has(key)) {
      return { error: 'occupied', path: 'roads.' + key };
    }
  }
  return null;
}

/** Jede eigene Straße darf weg. Ein Gebäude ohne Anschluss steht danach still (ADR-065). */
export function canRemoveRoad(
  world: WorldProgress,
  rules: WorldRules,
  cells: readonly Cell[],
): CityRejection | null {
  const { base } = rules;
  if (!base) return null;
  const { roads, ownRoads } = cityLayout(cityOf(base), world, rules);
  const foreign = cells
    .map(({ x, y }) => cellKey(x, y))
    .find((key) => roads.has(key) && !ownRoads.has(key));
  return foreign === undefined ? null : { error: 'outside', path: 'roads.' + foreign };
}

function sumLevels(
  world: WorldProgress,
  rules: WorldRules,
  field: 'residents' | 'workers' | 'joy',
): number {
  return world.base.buildings.reduce(
    (sum, building) => sum + (levelOf(rules, building)?.[field] ?? 0),
    0,
  );
}

/** Zählt alle stehenden Gebäude. Ein fehlender Anschluss macht niemanden obdachlos. */
export function residents(world: WorldProgress, rules: WorldRules): number {
  return sumLevels(world, rules, 'residents');
}

export function workers(world: WorldProgress, rules: WorldRules): number {
  return sumLevels(world, rules, 'workers');
}

export function joy(world: WorldProgress, rules: WorldRules): number {
  return sumLevels(world, rules, 'joy');
}

/** Bewohner ohne Arbeit in der ganzen Stadt. Unter null fehlen welche. */
export function freeResidents(world: WorldProgress, rules: WorldRules): number {
  const others = world.city === undefined ? [] : (rules.neighbourhood ?? []);
  return populationPool([residents(world,rules),...others.map(n=>n.share.residents)],
    [workers(world,rules),...others.map(n=>n.share.jobs)]).balance;
}

/**
 * Reichen die Bewohner, wenn eine Stufe `before` durch `after` ersetzt wird? Was die Lage nicht
 * verschlechtert, geht immer, sonst käme ein Bestand nach einem Releasewechsel nie aus dem Minus.
 */
export function staffReason(
  world: WorldProgress,
  rules: WorldRules,
  before: BuildingLevel | undefined,
  after: BuildingLevel | undefined,
  path: string,
): CityRejection | null {
  const spare = (level: BuildingLevel | undefined): number =>
    (level?.residents ?? 0) - (level?.workers ?? 0);
  const change = spare(after) - spare(before);
  const isEnough = change >= 0 || freeResidents(world, rules) + change >= 0;
  return isEnough ? null : { error: 'needs_residents', path };
}

/** Bau- und Ausbaukosten bis zur jetzigen Stufe. */
export function refundOf(rules: WorldRules, building: BuildingInstance): Material[] {
  const levels = rules.buildings[building.buildingId]?.levels.slice(0, building.level) ?? [];
  return investmentRefund(levels.flatMap(({ costs }) => [...costs]),100)??[];
}

/** Was im Gebäude liegt: sein Lager und ein alter Einzelauftrag. */
export function contentsOf(world: WorldProgress, instanceId: string): Material[] {
  const stored = Object.hasOwn(world.production, instanceId)
    ? world.production[instanceId]
    : undefined;
  const order = Object.hasOwn(world.orders, instanceId) ? world.orders[instanceId] : undefined;
  return [
    ...(stored?.ready && stored.resourceId !== undefined
      ? [{ resource_id: stored.resourceId, amount: stored.ready }]
      : []),
    ...(order ? [{ resource_id: order.resourceId, amount: order.units }] : []),
  ];
}

/**
 * Darf das Gebäude abgerissen werden? `free` ist der freie Lagerplatz aus der Abrechnung zur Zeit `nowMs`. Er
 * muss Erstattung und Gebäudeinhalt fassen, auch ohne den Lagerbonus des Gebäudes.
 */
export function canRemove(
  world: WorldProgress,
  rules: WorldRules,
  building: BuildingInstance,
  free: ReadonlyMap<string, number>,
  nowMs: number,
): CityRejection | null {
  // Ein legendäres Gebäude gibt es nur einmal. Es geht ins Inventar, aber nie verloren.
  if (rules.buildings[building.buildingId]?.legendary === true) {
    return { error: 'dependent', path: 'base.buildings.' + building.id };
  }
  return canLeave(world, rules, building, free, nowMs, refundOf(rules, building));
}

/** Darf das Gebäude ins Inventar? Wie beim Abreißen, nur ohne Erstattung. */
export function canStore(
  world: WorldProgress,
  rules: WorldRules,
  building: BuildingInstance,
  free: ReadonlyMap<string, number>,
  nowMs: number,
): CityRejection | null {
  return canLeave(world, rules, building, free, nowMs, []);
}

/** Zentrale, Wahrzeichen und was der Weg durch die Welt verlangt, verlassen die Karte nicht. */
export function isNeeded(rules: WorldRules, buildingId: string, remaining: number): boolean {
  const required = rules.base?.requiredBuildings;
  const minimum = required && Object.hasOwn(required, buildingId) ? required[buildingId] : 0;
  return (
    buildingId === rules.base?.hq.building_id ||
    landmarkOf(rules, buildingId) !== undefined ||
    remaining < minimum
  );
}

function canLeave(
  world: WorldProgress,
  rules: WorldRules,
  building: BuildingInstance,
  free: ReadonlyMap<string, number>,
  nowMs: number,
  returned: readonly Material[],
): CityRejection | null {
  const path = 'base.buildings.' + building.id;
  const count = world.base.buildings.filter((entry) => entry.buildingId === building.buildingId).length;
  if (isNeeded(rules, building.buildingId, count - 1)) return { error: 'dependent', path };
  const order = Object.hasOwn(world.orders, building.id) ? world.orders[building.id] : undefined;
  if (order && order.readyAtMs > nowMs) return { error: 'occupied', path: 'orders.' + building.id };
  const level = levelOf(rules, building);
  const staff = staffReason(world, rules, level, undefined, path);
  if (staff) return staff;
  const needed = new Map<string, number>();
  for (const { resource_id, amount } of [...returned, ...contentsOf(world, building.id)]) {
    needed.set(resource_id, (needed.get(resource_id) ?? 0) + amount);
  }
  // Mit dem Gebäude kann das Zentrallager kleiner werden.
  const left = world.base.buildings.filter(({ id }: BuildingInstance) => id !== building.id);
  const after = storageCapacity(rules, left);
  for (const [id, capacity] of storageCapacity(rules, world.base.buildings)) {
    const lost = capacity - (after.get(id) ?? 0);
    if (lost > 0) needed.set(id, (needed.get(id) ?? 0) + lost);
  }
  for (const [id, amount] of needed) {
    if (amount > (free.get(id) ?? 0)) return { error: 'storage_full', path: 'resources.' + id };
  }
  return null;
}
