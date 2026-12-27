import type {
  BaseRule,
  BuildingLevel,
  CityArea,
  CityRule,
  LandmarkRule,
  Material,
} from '../models/economy.types';
import type { CityReason, Rejection, WorldRules } from '../models/world-actions.types';
import type { BuildingInstance, WorldProgress } from '../models/world-progress.types';
import { MAX_PARCELS, cityParcels, parseLot, overlaps, touches, type District } from './city-land.rules';
import { meets } from './requirement.rules';

export type { District } from './city-land.rules';

/**
 * Regeln der Stadt, rein und ohne Speicher (ADR-052). Anzeige und Zug fragen dieselben Funktionen.
 * Eine Basis ohne `city` kennt weder Viertel noch Straßen, dort ist jedes Gebäude angeschlossen.
 */

/** Felder je Zug. Eine Handbewegung mit dem Straßenpinsel ist ein Zug. */
export const MAX_CELLS_PER_MOVE = 64;
/** Obergrenzen im Spielstand, auch in `SavegameValidator.php`. */
export const MAX_ROADS = 4096;
export const MAX_ORDERS = 512;

const MAX_JOY_BONUS = 50;
const CELL_PATTERN = /^(0|[1-9]\d{0,5}),(0|[1-9]\d{0,5})$/;

/** `dependent`: Der Weg durch die Welt setzt das Gebäude voraus. */
export interface CityRejection extends Rejection {
  readonly error: CityReason | 'dependent' | 'already_owned' | 'limit' | 'unknown';
}

export interface CityLayout {
  /** So weit reichen Raster und Randstücke. */
  readonly columns: number;
  readonly rows: number;
  readonly districts: readonly District[];
  readonly water: readonly CityArea[];
  /** Alle Straßenfelder. Unter einem Gebäude oder einer Ruine liegt keine Straße. */
  readonly roads: ReadonlySet<string>;
  /** Straßen der Welt. Sie bleiben liegen. */
  readonly fixedRoads: ReadonlySet<string>;
  /** Feld → Instanz, die darauf steht. */
  readonly buildings: ReadonlyMap<string, string>;
  /** Feld → Wahrzeichen, das hier noch Ruine ist oder in einem geschlossenen Viertel wartet. */
  readonly ruins: ReadonlyMap<string, string>;
}

export interface Cell {
  readonly x: number;
  readonly y: number;
}

export function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function parseCell(cell: string): Cell | null {
  const match = CELL_PATTERN.exec(cell);
  return match === null ? null : { x: Number(match[1]), y: Number(match[2]) };
}

export function contains(area: CityArea, { x, y }: Cell): boolean {
  return x >= area.x && x < area.x + area.columns && y >= area.y && y < area.y + area.rows;
}

export function cellsOf(area: CityArea): Cell[] {
  const cells: Cell[] = [];
  for (let y = area.y; y < area.y + area.rows; y++) {
    for (let x = area.x; x < area.x + area.columns; x++) cells.push({ x, y });
  }
  return cells;
}

function footprint(rules: WorldRules, buildingId: string, { x, y }: Cell): CityArea {
  const rule = rules.buildings[buildingId];
  return { x, y, columns: rule?.width ?? 0, rows: rule?.height ?? 0 };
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

/** Das Wahrzeichen dort, wo es für dieses Profil liegt. */
export function siteOf(world: WorldProgress, landmark: LandmarkRule): LandmarkRule {
  const site = world.sites && Object.hasOwn(world.sites, landmark.building_id) ? world.sites[landmark.building_id] : undefined;
  const cell = site === undefined ? null : parseCell(site);
  return cell === null ? landmark : { ...landmark, ...cell };
}

function isDiscovered(world: WorldProgress, rules: WorldRules, { requires }: LandmarkRule): boolean {
  return requires === undefined || meets(world, rules, requires);
}

/** Alle Wahrzeichen, die es für dieses Profil schon gibt, jedes an seinem Platz. */
export function shownLandmarks(city: CityRule, world: WorldProgress, rules: WorldRules): LandmarkRule[] {
  return city.landmarks
    .filter((landmark) => isStanding(world, landmark) || isDiscovered(world, rules, landmark))
    .map((landmark) => siteOf(world, landmark));
}

export function cityLayout(city: CityRule, world: WorldProgress, rules: WorldRules): CityLayout {
  const buildings = new Map<string, string>();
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
  const fixedRoads = new Set(
    city.roads.flatMap((area) => cellsOf(area).map(({ x, y }) => cellKey(x, y))),
  );
  const roads = new Set(
    [...fixedRoads, ...world.roads].filter((cell) => !buildings.has(cell) && !ruins.has(cell)),
  );
  const grid = { width: rules.base?.width ?? 0, height: rules.base?.height ?? 0 };
  const { districts, water } = cityParcels(city, grid, world.parcels ?? [], (requires) => meets(world, rules, requires));
  return {
    columns: Math.max(grid.width, ...districts.map((district) => district.x + district.columns)),
    rows: Math.max(grid.height, ...districts.map((district) => district.y + district.rows)),
    districts,
    water,
    roads,
    fixedRoads,
    buildings,
    ruins,
  };
}

/** Straße an mindestens einer Kante, eine Ecke genügt nicht. */
export function touchesRoad({ roads }: CityLayout, { x, y, columns, rows }: CityArea): boolean {
  for (let column = x; column < x + columns; column++) {
    if (roads.has(cellKey(column, y - 1)) || roads.has(cellKey(column, y + rows))) return true;
  }
  for (let row = y; row < y + rows; row++) {
    if (roads.has(cellKey(x - 1, row)) || roads.has(cellKey(x + columns, row))) return true;
  }
  return false;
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
function groundReason(layout: CityLayout, cell: Cell): CityReason | null {
  if (cell.x < 0 || cell.y < 0) return 'outside';
  if (layout.water.some((area) => contains(area, cell))) return 'water';
  const districts = layout.districts.filter((area) => contains(area, cell));
  if (districts.length === 0) return 'outside';
  return districts.some((district) => district.isOpen) ? null : 'closed_district';
}

/** Warum das Gebäude hier nicht stehen darf. `layout` kennt es selbst noch nicht. */
function placeReason(
  layout: CityLayout,
  rules: WorldRules,
  building: BuildingInstance,
): CityReason | null {
  const cells = cellsOf(footprint(rules, building.buildingId, building));
  for (const cell of cells) {
    const error = groundReason(layout, cell);
    if (error) return error;
  }
  const isTaken = cells.some(({ x, y }) => {
    const key = cellKey(x, y);
    return layout.buildings.has(key) || layout.ruins.has(key) || layout.roads.has(key);
  });
  if (isTaken) return 'occupied';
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
  for (const cell of layout.districts.filter((district) => district.isOpen).flatMap(cellsOf)) {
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
  const city = rules.base?.city;
  if (!city) return null;
  const buildings = world.base.buildings.filter(({ id }) => id !== building.id);
  const layout = cityLayout(city, { ...world, base: { buildings } }, rules);
  const error = placeReason(layout, rules, building);
  return error === null ? null : { error, path: 'base.buildings.' + building.id };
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
        (cell) => groundReason(layout, cell) === null,
      ),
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
  const cells = cellsOf(footprint(rules, landmark.building_id, siteOf(world, landmark)));
  for (const cell of cells) {
    const error = groundReason(layout, cell);
    if (error) return { error, path };
  }
  // Ein neues Release kann das Wahrzeichen dorthin gestellt haben, wo der Spieler schon gebaut hat.
  if (cells.some(({ x, y }) => layout.buildings.has(cellKey(x, y)))) return { error: 'occupied', path };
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
        !layout.buildings.has(key) &&
        !paved.has(key) &&
        (layout.ruins.get(key) ?? landmark.building_id) === landmark.building_id
      );
    };
    let best: Cell | null = null;
    let bestDistance = Infinity;
    for (const cell of areas.flatMap(cellsOf)) {
      const distance = Math.hypot(cell.x - landmark.x, cell.y - landmark.y);
      if (distance >= bestDistance || !cellsOf(footprint(rules, landmark.building_id, cell)).every(isFree)) continue;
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
    const isTaken = cellsOf(footprint(rules, building_id, landmark)).some(
      ({ x, y }) => layout.buildings.has(cellKey(x, y)) || next.roads.includes(cellKey(x, y)),
    );
    const site = isTaken ? freeSite(layout, rules, next, landmark) : null;
    if (site !== null) next = { ...next, sites: { ...next.sites, [building_id]: cellKey(site.x, site.y) } };
  }
  return next;
}

/** Nachbarschaft, Voraussetzung und Obergrenze eines Kaufs. Den Preis prüft der Zug beim Bezahlen. */
export function canBuyParcel(world: WorldProgress, rules: WorldRules, parcelId: string): CityRejection | null {
  const city = rules.base?.city;
  const path = 'parcels.' + parcelId;
  if (!city) return { error: 'unknown', path };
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
  const city = rules.base?.city;
  if (!city) return null;
  const layout = cityLayout(city, world, rules);
  for (const cell of cells) {
    const key = cellKey(cell.x, cell.y);
    if (layout.roads.has(key)) continue;
    const ground = groundReason(layout, cell);
    if (ground) return { error: ground, path: 'roads.' + key };
    if (layout.buildings.has(key) || layout.ruins.has(key)) {
      return { error: 'occupied', path: 'roads.' + key };
    }
  }
  return null;
}

/** Straßen der Welt bleiben. Ein Gebäude, das heute angeschlossen ist, muss es danach noch sein. */
export function canRemoveRoad(
  world: WorldProgress,
  rules: WorldRules,
  cells: readonly Cell[],
): CityRejection | null {
  const city = rules.base?.city;
  if (!city) return null;
  const layout = cityLayout(city, world, rules);
  const removed = new Set(cells.map(({ x, y }) => cellKey(x, y)));
  for (const key of removed) {
    if (layout.fixedRoads.has(key)) return { error: 'road_in_use', path: 'roads.' + key };
  }
  const roads = new Set([...layout.roads].filter((key) => !removed.has(key)));
  for (const building of world.base.buildings) {
    if (hasAccess(layout, rules, building) && !hasAccess({ ...layout, roads }, rules, building)) {
      return { error: 'road_in_use', path: 'base.buildings.' + building.id };
    }
  }
  return null;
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

/** Aufschlag auf Rezepte in Prozent, 0 bis 50. */
export function joyBonus(world: WorldProgress, rules: WorldRules): number {
  return Math.min(MAX_JOY_BONUS, Math.floor((100 * joy(world, rules)) / Math.max(1, residents(world, rules))));
}

/** Menge eines Rezeptdurchgangs mit Aufschlag, abgerundet. */
export function orderUnits(world: WorldProgress, rules: WorldRules, units: number): number {
  return Math.floor((units * (100 + joyBonus(world, rules))) / 100);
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
  const isEnough = change >= 0 || residents(world, rules) - workers(world, rules) + change >= 0;
  return isEnough ? null : { error: 'needs_residents', path };
}

/** Bau- und Ausbaukosten bis zur jetzigen Stufe. */
export function refundOf(rules: WorldRules, building: BuildingInstance): Material[] {
  const levels = rules.buildings[building.buildingId]?.levels.slice(0, building.level) ?? [];
  return levels.flatMap(({ costs }) => [...costs]);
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
 * Darf das Gebäude weg? `free` ist der freie Lagerplatz aus der Abrechnung zur Zeit `nowMs`. Er muss
 * Erstattung und Gebäudeinhalt fassen, auch ohne den Lagerbonus des Gebäudes.
 */
export function canRemove(
  world: WorldProgress,
  rules: WorldRules,
  building: BuildingInstance,
  free: ReadonlyMap<string, number>,
  nowMs: number,
): CityRejection | null {
  const path = 'base.buildings.' + building.id;
  const { buildingId } = building;
  const base = rules.base;
  const count = world.base.buildings.filter((entry) => entry.buildingId === buildingId).length;
  const required = base?.requiredBuildings;
  const minimum = required && Object.hasOwn(required, buildingId) ? required[buildingId] : 0;
  if (buildingId === base?.hq.building_id || landmarkOf(rules, buildingId) || count <= minimum) {
    return { error: 'dependent', path };
  }
  const order = Object.hasOwn(world.orders, building.id) ? world.orders[building.id] : undefined;
  if (order && order.readyAtMs > nowMs) return { error: 'occupied', path: 'orders.' + building.id };
  const level = levelOf(rules, building);
  const staff = staffReason(world, rules, level, undefined, path);
  if (staff) return staff;
  const needed = new Map<string, number>();
  const rows = [
    ...refundOf(rules, building),
    ...(level?.effects.storage ?? []),
    ...contentsOf(world, building.id),
  ];
  for (const { resource_id, amount } of rows) {
    needed.set(resource_id, (needed.get(resource_id) ?? 0) + amount);
  }
  for (const [id, amount] of needed) {
    if (amount > (free.get(id) ?? 0)) return { error: 'storage_full', path: 'resources.' + id };
  }
  return null;
}
