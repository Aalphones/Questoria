import type { CityArea, CityRule, DistrictRule, ExpansionRule, Material, Requirement } from '../models/economy.types';
import type { Neighbour, WorldRules } from '../models/world-actions.types';
import type { CityEffectArea, CityShare, WorldProgress } from '../models/world-progress.types';

/** Bauland: Kaufviertel und wiederholbare Randstücke jenseits des Rasters (ADR-059). Rein und ohne Speicher. */

/** Obergrenze gekaufter Stücke im Spielstand, auch in `SavegameValidator.php`. */
export const MAX_PARCELS = 256;

/** Ein Randstück beschreibt sich selbst: Platz, Größe, Vorlage. So bleibt Gekauftes, wo es war. */
const LOT_PATTERN = /^land:(\d{1,6}):(\d{1,6}):(\d{1,3}):(\d{1,3}):(\d{1,3})$/;

/** Auf dem Land einer anderen Welt liegen Felder auch links oder über dem eigenen Ursprung. */
const CELL_PATTERN = /^(0|-?[1-9]\d{0,5}),(0|-?[1-9]\d{0,5})$/;

export interface Cell {
  readonly x: number;
  readonly y: number;
}

export interface District extends DistrictRule {
  readonly isOpen: boolean;
  /** Kaufpreis, solange das Stück nicht gekauft ist. */
  readonly price?: readonly Material[];
  /** Name eines Randstücks. Viertel heißen in den Inhalten. */
  readonly name?: string;
}

interface Lot extends CityArea {
  readonly id: string;
  readonly template: number;
}

interface Grid {
  readonly width: number;
  readonly height: number;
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

export function translate<Item extends Cell>(item: Item, by: Cell): Item {
  return { ...item, x: item.x + by.x, y: item.y + by.y };
}

export function intersection(one: CityArea, other: CityArea): CityArea | null {
  const x = Math.max(one.x, other.x);
  const y = Math.max(one.y, other.y);
  const columns = Math.min(one.x + one.columns, other.x + other.columns) - x;
  const rows = Math.min(one.y + one.rows, other.y + other.rows) - y;
  return columns > 0 && rows > 0 ? { x, y, columns, rows } : null;
}

/** Zerlegt `area` in Rechtecke, die `hole` frei lassen. */
export function without(area: CityArea, hole: CityArea): CityArea[] {
  const cut = intersection(area, hole);
  if (cut === null) return [area];
  const right = cut.x + cut.columns;
  const bottom = cut.y + cut.rows;
  return [
    { x: area.x, y: area.y, columns: area.columns, rows: cut.y - area.y },
    { x: area.x, y: bottom, columns: area.columns, rows: area.y + area.rows - bottom },
    { x: area.x, y: cut.y, columns: cut.x - area.x, rows: cut.rows },
    { x: right, y: cut.y, columns: area.x + area.columns - right, rows: cut.rows },
  ].filter(({ columns, rows }: CityArea) => columns > 0 && rows > 0);
}

/** Setzt verlegte Viertel an ihren Platz, samt Wasser, Straßen und Wahrzeichen darin. */
export function movedCity(city: CityRule, shifts: Readonly<Record<string, string>> = {}): CityRule {
  const moves = city.districts.flatMap((district: DistrictRule) => {
    const by = Object.hasOwn(shifts, district.id) ? parseCell(shifts[district.id]) : null;
    return by === null ? [] : [{ district, by }];
  });
  if (moves.length === 0) return city;
  const split = (area: CityArea): CityArea[] => {
    let resting = [area];
    const moved: CityArea[] = [];
    for (const { district, by } of moves) {
      for (const part of resting) {
        const cut = intersection(part, district);
        if (cut !== null) moved.push(translate(cut, by));
      }
      resting = resting.flatMap((part: CityArea) => without(part, district));
    }
    return [...resting, ...moved];
  };
  const placed = <Item extends Cell>(item: Item, isMoved: (district: DistrictRule) => boolean): Item => {
    const move = moves.find(({ district }) => isMoved(district));
    return move === undefined ? item : translate(item, move.by);
  };
  return {
    ...city,
    districts: city.districts.map((entry) => placed(entry, ({ id }: DistrictRule) => id === entry.id)),
    water: city.water.flatMap(split),
    ...(city.rocks === undefined ? {} : { rocks: city.rocks.flatMap(split) }),
    roads: city.roads.flatMap(split),
    landmarks: city.landmarks.map((landmark) =>
      placed(landmark, (district: DistrictRule) => contains(district, landmark)),
    ),
  };
}

export function movedShare(share: CityShare, by: Cell): CityShare {
  const all = (areas: readonly CityArea[]): CityArea[] =>
    areas.map((area: CityArea) => translate(area, by));
  return {
    ...share,
    land: all(share.land),
    closed: all(share.closed),
    water: all(share.water),
    ...(share.rocks === undefined ? {} : { rocks: all(share.rocks) }),
    roads: share.roads.flatMap((road: string) => {
      const cell = parseCell(road);
      return cell === null ? [] : [cellKey(cell.x + by.x, cell.y + by.y)];
    }),
    occupied: all(share.occupied),
    areas: share.areas.map((area: CityEffectArea) => ({ ...area, rect: translate(area.rect, by) })),
  };
}

/** Die anderen Welten in Feldern der eigenen. Leer, solange die Welt keinen Platz in der Stadt hat. */
export function neighboursOf(
  { city }: WorldProgress,
  { neighbourhood = [] }: WorldRules,
): readonly Neighbour[] {
  const origin = city === undefined ? null : parseCell(city.origin);
  if (origin === null) return [];
  const by = { x: 0 - origin.x, y: 0 - origin.y };
  return neighbourhood.map(({ worldId, share }: Neighbour) => ({ worldId, share: movedShare(share, by) }));
}

export function parseLot(id: string): Lot | null {
  const match = LOT_PATTERN.exec(id);
  if (match === null) return null;
  const [x, y, columns, rows, template] = match.slice(1).map(Number);
  return { id, x: x ?? 0, y: y ?? 0, columns: columns ?? 0, rows: rows ?? 0, template: template ?? 0 };
}

export function overlaps(one: CityArea, other: CityArea): boolean {
  return (
    one.x < other.x + other.columns &&
    other.x < one.x + one.columns &&
    one.y < other.y + other.rows &&
    other.y < one.y + one.rows
  );
}

/** Gemeinsame Kante, eine Ecke genügt nicht. */
export function touches(one: CityArea, other: CityArea): boolean {
  const sharesColumns = one.x < other.x + other.columns && other.x < one.x + one.columns;
  const sharesRows = one.y < other.y + other.rows && other.y < one.y + one.rows;
  return (
    (sharesColumns && (one.y + one.rows === other.y || other.y + other.rows === one.y)) ||
    (sharesRows && (one.x + one.columns === other.x || other.x + other.columns === one.x))
  );
}

/** Der Preis steigt mit jedem gekauften Randstück, aber nur bis `max_steps`: So bleibt Land bezahlbar. */
function lotPrice({ costs, cost_step, max_steps }: ExpansionRule, bought: number): Material[] {
  const amounts = new Map<string, number>();
  const steps = Math.min(bought, max_steps ?? 0);
  for (const { resource_id, amount } of costs) amounts.set(resource_id, (amounts.get(resource_id) ?? 0) + amount);
  for (const { resource_id, amount } of cost_step ?? []) {
    amounts.set(resource_id, (amounts.get(resource_id) ?? 0) + amount * steps);
  }
  return [...amounts].map(([resource_id, amount]) => ({ resource_id, amount }));
}

/** Freie Randstücke, die an offenes Land grenzen und nichts aus `taken` überdecken. */
function offers(expansion: ExpansionRule, grid: Grid, open: readonly CityArea[], taken: readonly CityArea[]): Lot[] {
  const { columns, rows, lands } = expansion;
  const found = new Map<string, Lot>();
  for (const area of open) {
    for (let column = Math.max(0, Math.floor(area.x / columns) - 1); column * columns <= area.x + area.columns; column++) {
      for (let row = Math.max(0, Math.floor(area.y / rows) - 1); row * rows <= area.y + area.rows; row++) {
        const x = column * columns;
        const y = row * rows;
        const template = (column + row) % lands.length;
        const lot = { id: `land:${x}:${y}:${columns}:${rows}:${template}`, x, y, columns, rows, template };
        if ((x < grid.width && y < grid.height) || !touches(area, lot)) continue;
        if (!taken.some((other) => overlaps(other, lot))) found.set(lot.id, lot);
      }
    }
  }
  return [...found.values()];
}

/**
 * Alle Viertel samt Randstücken, dazu alles Wasser. Offene Randstücke stehen zuletzt und übermalen Graues.
 * Auf `reserved`, dem Land anderer Welten, gibt es keine Randstücke zu kaufen.
 */
export function cityParcels(
  city: CityRule,
  grid: Grid,
  parcels: readonly string[],
  isMet: (requires: Requirement) => boolean,
  reserved: readonly CityArea[] = [],
): { readonly districts: readonly District[]; readonly water: readonly CityArea[] } {
  const configured = city.districts.map((district): District => {
    if (district.costs === undefined) {
      return { ...district, isOpen: district.requires === true || isMet(district.requires) };
    }
    const isBought = parcels.includes(district.id);
    return { ...district, isOpen: isBought, ...(isBought ? {} : { price: district.costs }) };
  });
  const { expansion } = city;
  if (expansion === undefined || expansion.lands.length === 0) return { districts: configured, water: city.water };

  const owned = parcels.flatMap((id) => parseLot(id) ?? []);
  const open = [...configured.filter((district) => district.isOpen), ...owned];
  // Ein verlegtes Viertel kann jenseits des Rasters liegen, wo es sonst Randstücke gäbe.
  const taken = [...configured, ...owned, ...reserved];
  const offered = parcels.length < MAX_PARCELS ? offers(expansion, grid, open, taken) : [];
  const price = lotPrice(expansion, owned.length);
  const landOf = (lot: Lot) => expansion.lands[lot.template % expansion.lands.length];
  const districtOf = (lot: Lot, isOpen: boolean): District => {
    const { id, x, y, columns, rows } = lot;
    const area = { id, x, y, columns, rows, requires: true as const, isOpen, name: landOf(lot)?.name ?? '' };
    return isOpen ? area : { ...area, price };
  };

  return {
    districts: [
      ...configured,
      ...offered.map((lot) => districtOf(lot, false)),
      ...owned.map((lot) => districtOf(lot, true)),
    ],
    water: [
      ...city.water,
      ...[...owned, ...offered].flatMap((lot) =>
        (landOf(lot)?.water ?? []).map((area) => ({ ...area, x: lot.x + area.x, y: lot.y + area.y })),
      ),
    ],
  };
}
