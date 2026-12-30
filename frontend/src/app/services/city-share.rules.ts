import type { CityArea } from '../models/economy.types';
import type { WorldSave } from '../models/savegame.types';
import type { Neighbour, WorldRules } from '../models/world-actions.types';
import type {
  BuildingInstance,
  CityEffectArea,
  CityShare,
  WorldProgress,
} from '../models/world-progress.types';
import {
  cellKey,
  cellsOf,
  contains,
  intersection,
  movedShare,
  neighboursOf,
  overlaps,
  parseCell,
  parseLot,
  translate,
  without,
  type Cell,
  type District,
} from './city-land.rules';
import { workforce } from './city-work.rules';
import {
  MAX_ROADS,
  cityLayout,
  cityOf,
  footprint,
  isRival,
  joy,
  landmarkOf,
  residents,
  shownLandmarks,
  workers,
} from './city.rules';

/**
 * Der Platz einer Welt in der gemeinsamen Stadt (ADR-065). Jede Welt schreibt nur ihren eigenen
 * Spielstand und legt darin ab, was die anderen von ihr wissen müssen.
 */

/** Eigenes Land und eigene verschlossene Viertel, ohne Kaufangebote. */
function ownDistricts(world: WorldProgress, rules: WorldRules): readonly District[] {
  if (rules.base === undefined) return [];
  return cityLayout(cityOf(rules.base), world, rules).districts.filter(
    ({ id, isOpen }: District) => isOpen || parseLot(id) === null,
  );
}

function areaOf({ x, y, columns, rows }: CityArea): CityArea {
  return { x, y, columns, rows };
}

function shareOf(world: WorldProgress, rules: WorldRules): CityShare | null {
  if (rules.base === undefined) return null;
  const alone: WorldRules = { ...rules, neighbourhood: [] };
  const city = cityOf(rules.base);
  const layout = cityLayout(city, world, alone);
  const districts = ownDistricts(world, alone);
  const occupied = [
    ...world.base.buildings.map((building: BuildingInstance) => footprint(rules, building.buildingId, building)),
    ...shownLandmarks(city, world, rules)
      .filter(({ building_id }) => !world.base.buildings.some(({ buildingId }) => buildingId === building_id))
      .map((landmark) => footprint(rules, landmark.building_id, landmark)),
  ];
  const rocks = layout.rocks.flatMap((area) => districts.flatMap((district) => intersection(area, district) ?? []));
  const share: CityShare = {
    land: districts.filter(({ isOpen }: District) => isOpen).map(areaOf),
    closed: districts.filter(({ isOpen }: District) => !isOpen).map(areaOf),
    water: layout.water.flatMap((area: CityArea) =>
      districts.flatMap((district: District) => intersection(area, district) ?? []),
    ),
    ...(rocks.length === 0 ? {} : { rocks }),
    roads: [...layout.ownRoads]
      .filter((road: string) => {
        const cell = parseCell(road);
        return cell !== null && districts.some((district: District) => contains(district, cell));
      })
      .slice(0, MAX_ROADS),
    occupied: occupied.filter(({ columns, rows }: CityArea) => columns > 0 && rows > 0),
    residents: residents(world, rules),
    jobs: workers(world, rules),
    joy: joy(world, rules),
    // Mit den Nachbarn gerechnet: Sie entscheiden, ob hier jemand arbeiten kann.
    areas: workforce(world, rules).own,
  };
  return movedShare(share, parseCell(world.city?.origin ?? '') ?? { x: 0, y: 0 });
}

/** Vergleicht Werte statt Text: Die Datenbank ordnet Schlüssel um. */
function shareKey({ land, closed, water, rocks, roads, occupied, areas, ...sums }: CityShare): string {
  const keys = (list: readonly CityArea[]): number[][] =>
    list.map(({ x, y, columns, rows }: CityArea) => [x, y, columns, rows]);
  return JSON.stringify([
    keys(land),
    keys(closed),
    keys(water),
    keys(rocks ?? []),
    roads,
    keys(occupied),
    [sums.residents, sums.jobs, sums.joy],
    areas.map(({ rect, radius, percent }: CityEffectArea) => [keys([rect]), radius, percent]),
  ]);
}

/** Zieht die Zusammenfassung für die anderen Welten nach. Ohne Änderung bleibt die Referenz dieselbe. */
export function withShare(world: WorldProgress, rules: WorldRules): WorldProgress {
  if (world.city === undefined) return world;
  const share = shareOf(world, rules);
  if (share === null || shareKey(share) === shareKey(world.city.share)) return world;
  return { ...world, city: { ...world.city, share } };
}

/** Die anderen Welten eines Profils, die schon einen Platz in der Stadt haben, in fester Reihenfolge. */
export function neighbourhoodFor(
  worldId: string,
  saves: readonly { readonly world: string; readonly local: Pick<WorldSave, 'state'> }[],
): readonly Neighbour[] {
  return saves
    .flatMap(({ world, local }): Neighbour[] => {
      const { city } = local.state.worldProgress;
      return world === worldId || city === undefined ? [] : [{ worldId: world, share: city.share }];
    })
    .sort((one: Neighbour, other: Neighbour) => (one.worldId < other.worldId ? -1 : 1));
}

function landOf({ share }: Neighbour): readonly CityArea[] {
  return [...share.land, ...share.closed];
}

/** Rechts neben allem, was bekannt ist. Die erste Welt bekommt den Nullpunkt. */
function freeOrigin(neighbourhood: readonly Neighbour[], own: readonly District[]): string {
  const taken = neighbourhood.flatMap(landOf);
  if (taken.length === 0 || own.length === 0) return cellKey(0, 0);
  const right = Math.max(...taken.map(({ x, columns }: CityArea) => x + columns));
  const left = Math.min(...own.map(({ x }: District) => x));
  // Die rechte Kante eines Nachbarn und die linke eines eigenen Viertels berühren sich, auch
  // wenn ein gewachsenes Randstück weiter nördlich oder südlich als das ursprüngliche Raster liegt.
  const hosts = taken.filter(({ x, columns }) => x + columns === right);
  const openHosts = neighbourhood.flatMap(({ share }) => share.land).filter(({ x, columns }) => x + columns === right);
  const host = [...(openHosts.length > 0 ? openHosts : hosts)].sort((one, other) => one.y - other.y)[0];
  const edges = own.filter(({ x }) => x === left);
  const edge = [...edges].sort((one, other) => Number(other.isOpen) - Number(one.isOpen) || one.y - other.y)[0];
  return cellKey(right - left, (host?.y ?? 0) - (edge?.y ?? 0));
}

/** Alle Plätze, an denen `area` Kante an Kante neben `host` liegt. */
function placesBeside(area: CityArea, host: CityArea): Cell[] {
  const places: Cell[] = [];
  for (let y = host.y - area.rows + 1; y < host.y + host.rows; y++) {
    places.push({ x: host.x - area.columns, y }, { x: host.x + host.columns, y });
  }
  for (let x = host.x - area.columns + 1; x < host.x + host.columns; x++) {
    places.push({ x, y: host.y - area.rows }, { x, y: host.y + host.rows });
  }
  return places;
}

/** Der nächste freie Platz für ein Viertel, möglichst am offenen eigenen Land. */
function freePlace(world: WorldProgress, rules: WorldRules, district: District): Cell {
  const others = ownDistricts(world, rules).filter(({ id }: District) => id !== district.id);
  const water =
    rules.base === undefined ? [] : cityLayout(cityOf(rules.base), world, { ...rules, neighbourhood: [] }).water;
  const taken: readonly CityArea[] = [
    ...others,
    ...water.flatMap((area: CityArea) => without(area, district)),
    ...neighboursOf(world, rules).flatMap(landOf),
  ];
  for (const hosts of [others.filter(({ isOpen }: District) => isOpen), others]) {
    let best: Cell | null = null;
    let bestDistance = Infinity;
    for (const place of hosts.flatMap((host: District) => placesBeside(district, host))) {
      const distance = Math.hypot(place.x - district.x, place.y - district.y);
      if (distance >= bestDistance) continue;
      if (taken.some((area: CityArea) => overlaps(area, { ...areaOf(district), ...place }))) continue;
      best = place;
      bestDistance = distance;
    }
    if (best !== null) return best;
  }
  return { x: Math.max(...taken.map(({ x, columns }: CityArea) => x + columns)), y: district.y };
}

/** Verlegt ein Viertel mit allem, was der Spielstand darin schon kennt. */
function shiftDistrict(world: WorldProgress, rules: WorldRules, district: District): WorldProgress {
  const source = rules.base?.city?.districts.find(({ id }) => id === district.id);
  if (world.city === undefined || source === undefined) return world;
  const place = freePlace(world, rules, district);
  const by = { x: place.x - district.x, y: place.y - district.y };
  const follow = (key: string): string => {
    const cell = parseCell(key);
    return cell !== null && contains(district, cell) ? cellKey(cell.x + by.x, cell.y + by.y) : key;
  };
  const { sites, removedRoads } = world;
  return {
    ...world,
    base: {
      buildings: world.base.buildings.map((building: BuildingInstance) =>
        contains(district, building) ? translate(building, by) : building,
      ),
    },
    roads: world.roads.map(follow),
    ...(removedRoads === undefined ? {} : { removedRoads: removedRoads.map(follow) }),
    ...(sites === undefined
      ? {}
      : {
          sites: Object.fromEntries(
            Object.entries(sites).map(([id, site]: [string, string]) => [id, follow(site)]),
          ),
        }),
    city: {
      ...world.city,
      shifts: { ...world.city.shifts, [district.id]: cellKey(place.x - source.x, place.y - source.y) },
    },
  };
}

/** Das eigene Viertel, wenn es verschlossen ist und einer anderen Welt Platz machen muss. */
function blockedDistrict(
  world: WorldProgress,
  rules: WorldRules,
  worldId: string,
  districtId: string,
): District | undefined {
  const own = ownDistricts(world, rules);
  const land = own.filter(({ isOpen }: District) => isOpen);
  // Eine Welt mit größerer Kennung rückt selbst ab, wenn ihr offenes Land auf unserem liegt.
  const neighbours = neighboursOf(world, rules).filter((neighbour: Neighbour) => !isRival(neighbour, land));
  return own.find(
    (district: District) =>
      district.id === districtId &&
      !district.isOpen &&
      neighbours.some(
        ({ worldId: otherId, share }: Neighbour) =>
          share.land.some((area: CityArea) => overlaps(area, district)) ||
          (otherId < worldId && share.closed.some((area: CityArea) => overlaps(area, district))),
      ),
  );
}

/**
 * Gibt der Welt ihren Ursprung und löst Überschneidungen auf, die zwei Geräte gleichzeitig erzeugt
 * haben. Die Welt mit der größeren Kennung weicht. Ohne Überschneidung bleibt die Referenz dieselbe.
 */
export function joinCity(world: WorldProgress, rules: WorldRules, worldId: string): WorldProgress {
  const { neighbourhood = [] } = rules;
  const own = ownDistricts(world, { ...rules, neighbourhood: [] });
  const land = own.filter(({ isOpen }: District) => isOpen);
  const mustMove = neighboursOf(world, rules).some(
    (neighbour: Neighbour) => neighbour.worldId < worldId && isRival(neighbour, land),
  );
  let next = world;
  if (world.city === undefined || mustMove) {
    const origin = freeOrigin(neighbourhood, own);
    const share = shareOf(world, rules);
    if (share === null) return world;
    next = { ...world, city: { share, ...world.city, origin } };
  }
  // Ein Durchgang genügt: Der neue Platz eines Viertels ist frei und nimmt keinem anderen seinen.
  for (const { id } of own) {
    const district = blockedDistrict(next, rules, worldId, id);
    if (district !== undefined) next = shiftDistrict(next, rules, district);
  }
  return withShare(next, rules);
}

/** Gebäude, die auf keinem Land mehr stehen oder einer Welt mit kleinerer Kennung im Weg sind. */
export function homelessBuildings(
  world: WorldProgress,
  rules: WorldRules,
  worldId: string,
): readonly BuildingInstance[] {
  const { base } = rules;
  if (base === undefined) return [];
  const own = ownDistricts(world, rules);
  const neighbours = neighboursOf(world, rules);
  const land: readonly CityArea[] = [
    // Was früher im Raster stehen durfte, bleibt stehen, auch wenn dort heute kein Viertel liegt.
    { x: 0, y: 0, columns: base.width, rows: base.height },
    ...own,
    ...neighbours.flatMap(({ share }: Neighbour) => share.land),
  ];
  const ownLand = own.filter(({ isOpen }: District) => isOpen);
  const stronger = neighbours
    .filter((neighbour: Neighbour) => neighbour.worldId < worldId && !isRival(neighbour, ownLand))
    .flatMap(({ share }: Neighbour) => share.occupied);

  return world.base.buildings.filter((building: BuildingInstance) => {
    const { buildingId } = building;
    if (buildingId === base.hq.building_id || landmarkOf(rules, buildingId) !== undefined) return false;
    const area = footprint(rules, buildingId, building);
    return (
      cellsOf(area).some((cell: Cell) => !land.some((district: CityArea) => contains(district, cell))) ||
      stronger.some((other: CityArea) => overlaps(other, area))
    );
  });
}
