// Prüfstadt für probe.cjs im Format, das der Server ausliefert. Raster 20 × 12:
// Altstadt (Spalten 0 bis 7, offen), Hafen (8 bis 15, erst nach Mission m1), Wasser (16 und 17), Umland (18 und 19).
// Eine Straße der Welt läuft in Zeile 5 durch die Altstadt.
const HOUR = 3600000;

const material = (costs) => Object.entries(costs).map(([resource_id, amount]) => ({ resource_id, amount }));
const named = (rows) => Object.fromEntries(rows.map((row) => [row.id, { name: row.id, icon_asset_id: 'symbol.png', ...row }]));
const level = (number, costs, more = {}) => ({ level: number, costs: material(costs), sprite_asset_id: 'haus.png', ...more });
const building = (id, size, levels, more = {}) => ({ id, width: size, height: size, max_count: 20, levels, ...more });

const bread = (units) => ({ id: 'brot', name: 'Brot backen', resource_id: 'brot', units, duration_ms: 8 * HOUR });
const flour = { resource_id: 'mehl', units: 1, period_ms: 60000 };

const buildings = [
  building('rathaus', 2, [level(1, {}), level(2, { holz: 5 })], { max_count: 1 }),
  building('haus', 2, [level(1, { holz: 4 }, { residents: 4 }), level(2, { holz: 6 }, { residents: 6 })], { needs_road: true }),
  building(
    'baeckerei',
    2,
    [level(1, { holz: 3 }, { workers: 3, recipes: [bread(4)] }), level(2, { holz: 5 }, { workers: 5, recipes: [bread(8)] })],
    { needs_road: true },
  ),
  building('muehle', 1, [level(1, { holz: 2 }, { production: flour })], { needs_road: true }),
  building('schuppen', 1, [level(1, { holz: 1 }, { storage_bonus: material({ holz: 50 }) })]),
  building('laterne', 1, [level(1, { holz: 1 }, { joy: 1 })]),
  building('park', 1, [level(1, { holz: 1 }, { joy: 40 })]),
  building('garten', 1, [level(1, { holz: 1 }, { area: { radius: 2, production_percent: 50 } })]),
  building('theater', 3, [level(1, {}, { joy: 5, workers: 2 }), level(2, { holz: 5 }, { joy: 9, workers: 2 })], { max_count: 1 }),
  building('leuchtturm', 1, [level(1, {}, { joy: 2 })], { max_count: 1 }),
];

const blueprints = [
  { id: 'hausplan', building_id: 'haus' },
  { id: 'grosser_ofen', building_id: 'baeckerei', level: 2, costs: material({ brot: 2 }), requires: { mission_completed: 'm1' } },
  { id: 'parkplan', building_id: 'park', costs: material({ holz: 3 }) },
];

const city = {
  districts: [
    { id: 'altstadt', name: 'Altstadt', x: 0, y: 0, columns: 8, rows: 12, requires: true },
    { id: 'hafen', name: 'Hafen', x: 8, y: 0, columns: 8, rows: 12, requires: { mission_completed: 'm1' } },
  ],
  water: [{ x: 16, y: 0, columns: 2, rows: 12 }],
  roads: [{ x: 0, y: 5, columns: 8, rows: 1 }],
  landmarks: [
    {
      building_id: 'theater',
      x: 10,
      y: 6,
      ruin_sprite_asset_id: 'ruine.png',
      ruin_text: 'Hier hat die Stadt gelacht.',
      costs: material({ zahnrad: 5 }),
    },
    { building_id: 'leuchtturm', x: 15, y: 0 },
  ],
};

/** Weltkonfiguration. Ohne `city` ist es dieselbe Welt als gewöhnliche Basis. */
function townConfig({ city: town = city, requiredBuildings = { haus: 1 } } = {}) {
  return {
    title: 'Prüfstadt',
    base_id: 'stadt',
    progression_id: 'stadt',
    arc_overview: { stages: [{ map_id: 'karte' }] },
    maps: [{ id: 'karte', nodes: [{ id: 'ort', name: 'Erste Mission', episode_ref: 'm1' }] }],
    economy: {
      resource: named([
        { id: 'holz', capacity: 100 },
        { id: 'mehl', capacity: 30 },
        { id: 'brot', capacity: 10 },
        { id: 'zahnrad', capacity: 10 },
      ]),
      item: {},
      medal: {},
      reward: {},
      mission: { m1: { id: 'm1', eventCount: 1, awards: {}, climbs: {} } },
      blueprint: named(blueprints),
      building: named(buildings),
      base: {
        stadt: {
          id: 'stadt',
          columns: 20,
          rows: 12,
          hq_building_id: 'rathaus',
          hq_x: 0,
          hq_y: 0,
          starting_resources: material({ holz: 60 }),
          starting_blueprint_ids: ['hausplan'],
          ...(town ? { city: town } : {}),
        },
      },
      progression: {
        stadt: {
          id: 'stadt',
          areas: [{ area_id: 'karte', requires: true }],
          missions: [{ episode_id: 'm1', requires: true }],
          transitions: [],
          required_buildings: requiredBuildings,
        },
      },
    },
  };
}

module.exports = { townConfig, city, HOUR };
