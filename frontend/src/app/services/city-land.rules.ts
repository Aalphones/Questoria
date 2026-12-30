import type { CityArea, CityRule, DistrictRule, ExpansionRule, Material, Requirement } from '../models/economy.types';
import type { Neighbour, WorldRules } from '../models/world-actions.types';
import type { CityEffectArea, CityShare, WorldProgress } from '../models/world-progress.types';

/** Bauland: Kaufviertel und wiederholbare Randstücke jenseits des Rasters (ADR-059). Rein und ohne Speicher. */

/** Obergrenze gekaufter Stücke im Spielstand, auch in `SavegameValidator.php`. */
export const MAX_PARCELS = 256;

/** Ein Randstück beschreibt sich selbst: Platz, Größe, Vorlage. So bleibt Gekauftes, wo es war. */
const LOT_PATTERN = /^land:(0|-?[1-9]\d{0,5}):(0|-?[1-9]\d{0,5}):(\d{1,3}):(\d{1,3}):(\d{1,3})$/;
/** Freies Restland hat keine Wasservorlage. Normale Vorlagen sind auf 16 Stück begrenzt. */
const CONNECTION_TEMPLATE = 999;
/** Die früher freigehaltenen Spalten und Zeilen können als kleine Grundstücke erschlossen werden. */
const CONNECTION_GAP = 2;
const CONNECTION_LENGTH = 8;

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

/** Eine Verbindung bleibt gekauft, auch wenn ein späteres Release keine gewöhnliche Expansion kennt. */
export function isConnectionLot(id: string): boolean {
  return parseLot(id)?.template === CONNECTION_TEMPLATE;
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

interface Territory extends CityArea {
  readonly owner: string | null;
  readonly isOpen: boolean;
}

interface Connection extends CityArea {
  readonly owner: string | null;
}

function lotOf(area: CityArea, template: number): Lot {
  const { x, y, columns, rows } = area;
  return { id: `land:${x}:${y}:${columns}:${rows}:${template}`, x, y, columns, rows, template };
}

function compareAreas(one: CityArea, other: CityArea): number {
  return one.x - other.x || one.y - other.y || one.columns - other.columns || one.rows - other.rows;
}

function remaining(area: CityArea, taken: readonly CityArea[]): CityArea[] {
  // Schnittfolge unabhängig von der aktuellen Welt, sonst könnten gleiche Restflächen unterschiedlich
  // zerlegt werden. Flächen, die dieses Stück gar nicht berühren, kommen nicht in die Schleife.
  return taken.filter((other) => overlaps(area, other)).sort(compareAreas)
    .reduce((parts, other) => parts.flatMap((part) => without(part, other)), [area]);
}

/**
 * Zwischen bereits liegenden Vierteln erkennen alle Welten dieselben schmalen Verbindungen.
 * Das offene westliche bzw. nördliche Viertel hat Vorrang, sonst das offene gegenüberliegende.
 * Unregelmäßige Reste werden in getrennte Rechtecke geschnitten, ohne vorhandenes Land anzutasten.
 */
function connections(own: readonly District[], neighbours: readonly Neighbour[]): Connection[] {
  if (neighbours.length === 0) return [];
  const land: Territory[] = [
    ...own.map((area) => ({ ...area, owner: null })),
    ...neighbours.flatMap(({ worldId, share }) => [
      ...share.land.map((area) => ({ ...area, owner: worldId, isOpen: true })),
      ...share.closed.map((area) => ({ ...area, owner: worldId, isOpen: false })),
    ]),
  ];
  const leftEdges = new Map<number, Territory[]>();
  const topEdges = new Map<number, Territory[]>();
  const add = (index: Map<number, Territory[]>, edge: number, entry: Territory): void => {
    const list = index.get(edge);
    if (list === undefined) index.set(edge, [entry]);
    else list.push(entry);
  };
  for (const entry of land) {
    add(leftEdges, entry.x, entry);
    add(topEdges, entry.y, entry);
  }
  const offered: { area: CityArea; near: Territory; far: Territory; isHorizontal: boolean }[] = [];
  for (const near of land) {
    // Nur je zwei benachbarte Kanten ansehen, nicht alle Viertel paarweise.
    const right = near.x + near.columns;
    const bottom = near.y + near.rows;
    for (let gap = 1; gap <= CONNECTION_GAP; gap++) {
      for (const far of leftEdges.get(right + gap) ?? []) {
        if (near.owner === far.owner || (!near.isOpen && !far.isOpen)) continue;
        const y = Math.max(near.y, far.y);
        const rows = Math.min(bottom, far.y + far.rows) - y;
        if (rows > 0) offered.push({ area: { x: right, y, columns: gap, rows }, near, far, isHorizontal: true });
      }
      for (const far of topEdges.get(bottom + gap) ?? []) {
        if (near.owner === far.owner || (!near.isOpen && !far.isOpen)) continue;
        const x = Math.max(near.x, far.x);
        const columns = Math.min(right, far.x + far.columns) - x;
        if (columns > 0) offered.push({ area: { x, y: bottom, columns, rows: gap }, near, far, isHorizontal: false });
      }
    }
  }
  // Dieselbe Reihenfolge in Stadtfeldern und relativen Weltfeldern; so gehört jedes Feld nur einem
  // Angebot, auch wenn sich zwei Verbindungskorridore kreuzen.
  offered.sort((one, other) => Number(other.isHorizontal) - Number(one.isHorizontal) ||
    compareAreas(one.area, other.area) || compareAreas(one.near, other.near) || compareAreas(one.far, other.far));
  const found: Connection[] = [];
  for (const { area, near, far, isHorizontal } of offered) {
    for (const piece of remaining(area, [...land, ...found])) {
      const owner = [near, far].find((entry) => entry.isOpen && touches(entry, piece));
      if (owner === undefined) continue;
      // Eine zwei Felder breite, lange Gasse bleibt in handlichen und bezahlbaren Abschnitten.
      const length = isHorizontal ? piece.rows : piece.columns;
      for (let step = 0; step < length; step += CONNECTION_LENGTH) {
        const size = Math.min(CONNECTION_LENGTH, length - step);
        const part = isHorizontal ? { ...piece, y: piece.y + step, rows: size } :
          { ...piece, x: piece.x + step, columns: size };
        if (touches(owner, part)) found.push({ ...part, owner: owner.owner });
      }
    }
  }
  return found;
}

/** Freie Randstücke, die an offenes Land grenzen und nichts aus `taken` überdecken.
 * In der gemeinsamen Stadt werden angebrochene Rasterstücke passend zugeschnitten statt verworfen.
 */
function offers(
  expansion: ExpansionRule,
  grid: Grid,
  open: readonly CityArea[],
  taken: readonly CityArea[],
  mayTrim: boolean,
): Lot[] {
  const { columns, rows, lands } = expansion;
  const found = new Map<string, Lot>();
  for (const area of open) {
    for (let column = Math.max(0, Math.floor(area.x / columns) - 1); column * columns <= area.x + area.columns; column++) {
      for (let row = Math.max(0, Math.floor(area.y / rows) - 1); row * rows <= area.y + area.rows; row++) {
        const x = column * columns;
        const y = row * rows;
        if (x < grid.width && y < grid.height) continue;
        const full = lotOf({ x, y, columns, rows }, (column + row) % lands.length);
        // Ein neuer Anschluss an ein zugeschnittenes Stück kann auch im selben Rasterfeld liegen.
        if (!touches(area, full) && !(mayTrim && overlaps(area, full))) continue;
        if (!taken.some((other) => overlaps(other, full))) {
          found.set(full.id, full);
        } else if (mayTrim) {
          for (const part of remaining(full, taken)) {
            if (!touches(area, part)) continue;
            const lot = lotOf(part, CONNECTION_TEMPLATE);
            found.set(lot.id, lot);
          }
        }
      }
    }
  }
  return [...found.values()];
}

/**
 * Alle Viertel samt Randstücken, dazu alles Wasser. Offene Randstücke stehen zuletzt und übermalen Graues.
 * Auf dem Land anderer Welten gibt es keine Randstücke zu kaufen. Zwischen ihnen darf Anschlussland liegen.
 */
export function cityParcels(
  city: CityRule,
  grid: Grid,
  parcels: readonly string[],
  isMet: (requires: Requirement) => boolean,
  neighbours: readonly Neighbour[] = [],
  hasUnknownNeighbours = false,
): { readonly districts: readonly District[]; readonly water: readonly CityArea[] } {
  const configured = city.districts.map((district): District => {
    if (district.costs === undefined) {
      return { ...district, isOpen: district.requires === true || isMet(district.requires) };
    }
    const isBought = parcels.includes(district.id);
    return { ...district, isOpen: isBought, ...(isBought ? {} : { price: district.costs }) };
  });
  const expansion = city.expansion?.lands.length ? city.expansion : undefined;
  const owned = parcels.flatMap((id) => {
    const lot = parseLot(id);
    // Eine Welt ohne Expansion kann zumindest ihr einmaliges Verbindungsgelände behalten.
    return lot === null || (expansion === undefined && lot.template !== CONNECTION_TEMPLATE) ? [] : [lot];
  });
  const open = [...configured.filter((district) => district.isOpen), ...owned];
  // Ein verlegtes Viertel kann jenseits des Rasters liegen, wo es sonst Randstücke gäbe.
  const reserved = neighbours.flatMap(({ share }) => [...share.land, ...share.closed]);
  const bridges = connections([
    ...configured,
    ...owned.map((lot): District => ({ ...lot, requires: true, isOpen: true })),
  ], neighbours);
  const taken = [...configured, ...owned, ...reserved, ...bridges];
  const canOffer = parcels.length < MAX_PARCELS;
  const mayTrim = neighbours.length > 0 && !hasUnknownNeighbours;
  const offered = canOffer ? [
    ...(expansion === undefined ? [] : offers(expansion, grid, open, taken, mayTrim)),
    ...(hasUnknownNeighbours ? [] : bridges.filter(({ owner }) => owner === null).map((area) => lotOf(area, CONNECTION_TEMPLATE))),
  ] : [];
  const price = expansion === undefined ? [] : lotPrice(expansion, owned.length);
  const landOf = (lot: Lot) => expansion === undefined || lot.template === CONNECTION_TEMPLATE ? undefined :
    expansion.lands[lot.template % expansion.lands.length];
  const districtOf = (lot: Lot, isOpen: boolean): District => {
    const { id, x, y, columns, rows } = lot;
    const isConnection = lot.template === CONNECTION_TEMPLATE;
    const area = { id, x, y, columns, rows, requires: true as const, isOpen,
      name: isConnection ? 'Verbindungsland' : landOf(lot)?.name ?? '' };
    // Ein schmaler Streifen kostet entsprechend seiner Fläche, mindestens eine Einheit je Rohstoff.
    const part = isConnection && expansion !== undefined ?
      Math.min(1, columns * rows / (expansion.columns * expansion.rows)) : 1;
    return isOpen ? area : { ...area, price: price.map((material) => ({ ...material, amount: Math.ceil(material.amount * part) })) };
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
