import type { CityArea, CityRule, DistrictRule, ExpansionRule, Material, Requirement } from '../models/economy.types';

/** Bauland: Kaufviertel und wiederholbare Randstücke jenseits des Rasters (ADR-059). Rein und ohne Speicher. */

/** Obergrenze gekaufter Stücke im Spielstand, auch in `SavegameValidator.php`. */
export const MAX_PARCELS = 256;

/** Ein Randstück beschreibt sich selbst: Platz, Größe, Vorlage. So bleibt Gekauftes, wo es war. */
const LOT_PATTERN = /^land:(\d{1,6}):(\d{1,6}):(\d{1,3}):(\d{1,3}):(\d{1,3})$/;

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

/** Freie Randstücke, die an offenes Land grenzen. */
function offers(expansion: ExpansionRule, grid: Grid, open: readonly CityArea[], owned: readonly Lot[]): Lot[] {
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
        if (!owned.some((other) => overlaps(other, lot))) found.set(lot.id, lot);
      }
    }
  }
  return [...found.values()];
}

/** Alle Viertel samt Randstücken, dazu alles Wasser. Offene Randstücke stehen zuletzt und übermalen Graues. */
export function cityParcels(
  city: CityRule,
  grid: Grid,
  parcels: readonly string[],
  isMet: (requires: Requirement) => boolean,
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
  const offered = parcels.length < MAX_PARCELS ? offers(expansion, grid, open, owned) : [];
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
