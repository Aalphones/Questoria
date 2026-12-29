// Fälle der gemeinsamen Stadt (ADR-065) für probe.cjs: entfernte Straßen, zwei Welten auf einer Karte, Ausweichen, Lager.
const { city, townConfig } = require('./town.cjs');

const MINUTE = 60000;
const MAX_BYTES = 262144;
const join = { type: 'join_city' };
const tidy = { type: 'tidy_city' };
const settle = { type: 'settle' };
const build = (buildingId, x, y) => ({ type: 'build', buildingId, x, y });
const lay = (...cells) => ({ type: 'lay_roads', cells });
const unlay = (...cells) => ({ type: 'remove_roads', cells });

/** Dieselbe Stadt mit käuflichen Randstücken. Der Hafen reicht bis zum Rand des Rasters. */
const [oldTown, harbour] = city.districts;
const growing = townConfig({
  city: { ...city, districts: [oldTown, { ...harbour, columns: 12 }], water: [],expansion: { columns: 4, rows: 4, costs: [{ resource_id: 'holz', amount: 1 }], lands: [{ name: 'Wiese' }] } },
});

const overlaps = (one, other) =>
  one.x < other.x + other.columns && other.x < one.x + one.columns && one.y < other.y + other.rows && other.y < one.y + one.rows;

/** Dreht die Reihenfolge der Schlüssel um, wie eine Datenbank sie umordnen darf. */
function reordered(value) {
  if (Array.isArray(value)) return value.map(reordered);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).reverse().map(([key, entry]) => [key, reordered(entry)]));
}

function playShared({ rules, releases, Player, confirmed, same, report }) {
  const placeOf = (player) => player.world.city;
  const freeOf = (player) => rules.freeResidents(player.world, player.rulesFor(player.world.releaseId));
  /** Speichern und neu laden. */
  const reload = (player) => {
    const state = rules.decodeState(reordered(rules.encodeState(player.entry.local.state)));
    return new Player({ ...player.entry.base, state }, player.now, player.entry.world).beside(...player.peers);
  };
  const pair = () => {
    const first = new Player(confirmed(), undefined, 'a');
    const second = new Player(confirmed(), undefined, 'b').beside(first);
    return [first.beside(second), second];
  };
  const joined = () => {
    const [first, second] = pair();
    return [first.do(join), second.do(join)];
  };
  /** Setzt einen Stand, wie ihn ein anderes Gerät hinterlassen haben könnte. */
  const placed = (player, change) => {
    const { state } = player.entry.local;
    const worldProgress = { ...player.world, ...change };
    return new Player({ ...player.entry.base, state: { ...state, worldProgress } }, player.now, player.entry.world).beside(...player.peers);
  };
  const isQuiet = (player, input, text) => {
    const { entry } = player;
    player.do(input);
    report(player.entry === entry, text);
  };

  console.log('— Jede Straße lässt sich entfernen');
  {
    const player = new Player();
    const mill = player.build('muehle', 4, 4);
    player.wait(5 * MINUTE).do(unlay('4,5')).wait(60 * MINUTE);
    same([player.world.removedRoads, player.view().world.production[mill].ready], [['4,5'], 5], 'Straße der Welt entfernt: fünf Minuten abgerechnet, dann ruht die Mühle');
    const loaded = reload(player);
    loaded.deny(build('muehle', 4, 6), 'needs_road', 'Nach dem Neuladen liegt dort weiterhin keine Straße');
    loaded.do(lay('4,5')).wait(3 * MINUTE);
    same([loaded.world.removedRoads, loaded.world.roads, loaded.view().world.production[mill].ready], [undefined, [], 8], 'Wieder gelegt ist es die Straße der Welt, die Mühle mahlt weiter');
    player.build('laterne', 4, 5);
    same(player.world.base.buildings.at(-1).buildingId, 'laterne', 'Das frei gewordene Feld ist bebaubar');
    player.deny(lay('4,5'), 'occupied', 'Straße unter die Laterne');
  }

  console.log('— Platz in der Stadt');
  {
    const alone = new Player();
    alone.deny(join, 'unknown', 'Beitritt ohne bekannte Nachbarschaft');
    alone.deny(tidy, 'unknown', 'Aufräumen ohne bekannte Nachbarschaft');
    const [first, second] = joined();
    same([placeOf(first).origin, placeOf(second).origin], ['0,0', '18,0'], 'Erste Welt am Nullpunkt, zweite zwei Felder rechts von Land und Hafen');
    same([placeOf(second).share.land, placeOf(second).share.closed], [[{ x: 18, y: 0, columns: 8, rows: 12 }], [{ x: 26, y: 0, columns: 8, rows: 12 }]], 'Die Zusammenfassung steht in Stadtfeldern');
    for (const player of [first, second]) {
      isQuiet(player, join, 'Zweiter Beitritt ändert nichts');
      isQuiet(player, tidy, 'Aufräumen ohne Anlass ändert nichts');
    }
    isQuiet(reload(second), join, 'Auch nicht nach dem Neuladen mit anderer Schlüsselreihenfolge');
    const third = new Player(confirmed(), undefined, 'c').beside(first, second).do(join);
    same(placeOf(third).origin, '36,0', 'Dritte Welt rechts neben beiden');
  }

  console.log('— Bauen auf dem Land der anderen Welt');
  {
    const [first, second] = joined();
    const away = second.build('haus', -14, 3);
    same(second.world.base.buildings.at(-1).x, -14, 'Haus der zweiten Welt an der Straße der ersten, links vom eigenen Ursprung');
    same(reload(second).world.base.buildings, second.world.base.buildings, 'Negative Koordinaten überstehen das Neuladen');
    first.deny(build('laterne', 4, 3), 'occupied', 'Erste Welt baut auf das fremde Haus');
    first.build('haus', 20, 3);
    second.deny(build('laterne', -18, 0), 'occupied', 'Auf dem Rathaus der ersten Welt');
    second.deny(build('laterne', -12, 5), 'occupied', 'Auf ihrer Straße');
    second.deny(build('laterne', -9, 0), 'closed_district', 'In ihrem verschlossenen Hafen');
    second.deny(build('laterne', -30, 0), 'outside', 'Links neben allem Land');
    second.deny(lay('-15,7'), 'outside', 'Eigene Straße auf fremdem Land');
    second.deny(unlay('-12,5'), 'outside', 'Fremde Straße entfernen');
    same([freeOf(first), freeOf(second)], [8, 8], 'Beide Häuser zählen für die ganze Stadt');
    first.build('baeckerei', 0, 3);
    second.build('baeckerei', 4, 3);
    same(freeOf(second), 2, 'Zwei Bäckereien beschäftigen sechs der acht Bewohner');
    second.deny(build('baeckerei', 6, 3), 'needs_residents', 'Dritte Bäckerei ohne freie Bewohner');

    const mill = second.build('muehle', -11, 4);
    second.wait(5 * MINUTE).do(settle);
    first.do(unlay('7,5'));
    second.do(settle).wait(60 * MINUTE);
    same(second.view().world.production[mill].ready, 5, 'Entfernt die erste Welt ihre Straße, ruht dort die Mühle der zweiten');

    // Fehlt der Stand der Nachbarin, darf das eigene Haus dort den Spielstand nicht sperren.
    second.beside().do(settle).build('laterne', 0, 7);
    report(second.world.base.buildings.some(({ id }) => id === away), 'Ohne die Nachbarwelt bleibt das Haus gespeichert und die Welt spielbar');
  }

  console.log('— Zwei Geräte vergeben denselben Platz');
  {
    const [first, second] = pair();
    first.beside().do(join).beside(second);
    second.beside().do(join);
    second.build('haus', 3, 3);
    second.beside(first);
    first.build('laterne', 3, 3);
    isQuiet(first, join, 'Die kleinere Kennung bleibt');
    second.do(join).do(tidy);
    same([placeOf(second).origin, second.world.stored, second.world.base.buildings.length], ['18,0', undefined, 2], 'Die größere rückt ab und nimmt ihr Haus mit');
    isQuiet(second, join, 'Danach bleibt auch sie');
  }

  console.log('— Verschlossenes Viertel weicht');
  {
    const [first, second] = joined();
    // Bei Ursprung -12 liegt der Hafen der zweiten Welt auf der Altstadt der ersten.
    const moved = placed(second, { city: { ...placeOf(second), origin: '-12,0' } }).do(join);
    const { origin, shifts, share } = placeOf(moved);
    const taken = [...placeOf(first).share.land, ...placeOf(first).share.closed];
    const isFree = !share.closed.some((area) => taken.some((other) => overlaps(area, other)));
    report(origin === '-12,0' && shifts?.hafen !== undefined && isFree, `Hafen verlegt um ${shifts?.hafen}, der Ursprung bleibt`);
    isQuiet(moved, join, 'Ein zweites Mal rückt er nicht');
    const [dx, dy] = (shifts?.hafen ?? '0,0').split(',').map(Number);
    const opened = placed(moved, { completedMissions: ['m1'] }).do(settle);
    const tower = opened.world.base.buildings.find(({ buildingId }) => buildingId === 'leuchtturm');
    same([tower?.x, tower?.y], [15 + dx, dy], 'Der Leuchtturm steht im verlegten Hafen');
  }

  console.log('— Randstücke');
  {
    const lots = (player) =>
      rules
        .cityLayout(releases.anbau.base.city, player.world, player.rulesFor('anbau'))
        .districts.filter(({ id, price }) => price !== undefined && id.startsWith('land:'));
    const first = new Player(confirmed({ completedMissions: ['m1'] }, 'anbau'), undefined, 'a');
    const second = new Player(confirmed({}, 'anbau'), undefined, 'b').beside(first);
    first.beside(second).do(join);
    const before = lots(first).length;
    second.do(join);
    const after = lots(first);
    const foreign = [...placeOf(second).share.land, ...placeOf(second).share.closed];
    const hits = after.filter((lot) => foreign.some((area) => overlaps(lot, area)));
    report(before > after.length && after.length > 0 && hits.length === 0, `Von ${before} Angeboten bleiben neben der zweiten Welt ${after.length}, keines liegt auf ihrem Land`);
  }

  console.log('— Lager der Stadt');
  {
    const [first, second] = joined();
    const mill = second.build('muehle', -14, 4);
    second.build('laterne', 0, 7);
    second.wait(5 * MINUTE).do(settle);
    // Die erste Welt ist weitergezogen, unter der Mühle liegt kein Land mehr.
    const share = { ...placeOf(first).share, land: [{ x: 100, y: 0, columns: 8, rows: 12 }], closed: [], roads: [], occupied: [] };
    second.beside(placed(first, { city: { origin: '100,0', share } })).do(tidy);
    same(
      [second.world.stored?.map(({ id }) => id), second.stock('mehl'), Object.keys(second.world.production), second.world.base.buildings.length],
      [[mill], 5, [], 2],
      'Mühle ohne Land liegt im Lager, ihr Mehl im Zentrallager, die Laterne steht',
    );
    same(reload(second).world.stored, second.world.stored, 'Das Lager übersteht das Neuladen');
    isQuiet(second, tidy, 'Zweites Aufräumen ändert nichts');
  }

  console.log('— Freude, Bereiche und Bewohner über Welten');
  {
    const [first, second] = joined();
    const home = first.build('haus', 0, 3);
    const bakery = first.build('baeckerei', 3, 3);
    const ready = () => first.view().world.production[bakery].ready;
    first.wait(8 * 60 * MINUTE).do(settle);
    const before = ready();
    second.now = first.now;
    // Wie im Spiel rechnet ein Stadtzug zuerst alle Welten ab.
    second.do(settle).do({ type: 'buy_idea', blueprintId: 'parkplan' }).build('park', -14, 7);
    same([before, ready()], [3, 3], 'Ein Park in Welt B ändert den Lagerstand in Welt A nicht');
    first.wait(8 * 60 * MINUTE).do(settle);
    same(ready(), 7, 'Danach bringt ein Durchgang dort 4 Brot');
    second.now = first.now;
    second.do(settle).build('garten', -13, 3);
    first.wait(8 * 60 * MINUTE).do(settle);
    same(ready(), 14, 'Ein Bereich aus Welt B wirkt in Welt A: 7 Brot je Durchgang bei 120 %');
    second.build('garten', -13, 4);
    first.wait(8 * 60 * MINUTE).do(settle);
    same(ready(), 21, 'Zwei Bereiche addieren sich nicht');
    const lonely = placed(first, { base: { ...first.world.base, buildings: first.world.base.buildings.filter(({ id }) => id !== home) } });
    lonely.wait(16 * 60 * MINUTE).do(settle);
    const shop = lonely.view().placed.find(({ instance }) => instance.id === bakery);
    same([shop.missingResidents, lonely.view().world.production[bakery].ready], [3, 21], 'Ohne Bewohner pausiert die Werkstatt und behält ihr Brot');
  }

  console.log('— Fassung 4 wird Fassung 5');
  {
    const player = new Player(confirmed({ resources: { holz: 60, zahnrad: 3 } }));
    player.build('haus', 0, 3);
    player.build('muehle', 2, 4);
    player.do(lay('3,6')).wait(3 * MINUTE).do(settle);
    const now = rules.encodeState(player.entry.local.state);
    const worldProgress = { ...now.worldProgress, version: 3, parcels: ['hafen'], sites: { theater: '9,3' } };
    same(rules.decodeState({ ...now, version: 4, worldProgress }), { ...now, worldProgress: { ...worldProgress, version: 4 } }, 'Alles außer den Versionsnummern ist unverändert');
    const refused = (state, text) => {
      let isRefused = false;
      try {
        rules.decodeState(state);
      } catch {
        isRefused = true;
      }
      report(isRefused, text);
    };
    refused({ ...now, version: 4, worldProgress: { ...worldProgress, removedRoads: [] } }, 'Neue Felder in Fassung 4 werden abgelehnt');
    refused({ ...now, worldProgress: { ...now.worldProgress, city: { origin: '0,0' } } }, 'Platz ohne Zusammenfassung wird abgelehnt');
  }

  console.log('— Größe mit Zusammenfassung');
  {
    const buildings = Array.from({ length: 200 }, (_, index) => ({ id: crypto.randomUUID(), buildingId: 'laterne', level: 1, x: 2 * (index % 90), y: 40 + 2 * Math.floor(index / 90) }));
    const production = Object.fromEntries(buildings.map(({ id }) => [id, { lastSettledAtMs: Date.now(), remainderMs: 123456, ready: 99, resourceId: 'zahnrad_gross', recipeId: 'rezept_12' }]));
    const area = { x: 1000, y: 0, columns: 2, rows: 2 };
    for (const count of [600, rules.MAX_ROADS]) {
      const roads = Array.from({ length: count }, (_, index) => `${100 + (index % 64)},${100 + Math.floor(index / 64)}`);
      const { state } = confirmed({ base: { buildings }, production, roads });
      const share = { land: [area], closed: [area], water: [area], roads, occupied: buildings.map(({ x, y }) => ({ x, y, columns: 1, rows: 1 })), residents: 900, jobs: 700, joy: 300, areas: [] };
      const sizeOf = (world) => Buffer.byteLength(JSON.stringify(rules.encodeState({ ...state, worldProgress: { ...state.worldProgress, ...world } })));
      const after = sizeOf({ city: { origin: '0,0', share } });
      report(after < MAX_BYTES, `200 Gebäude, ${count} Straßenfelder: ${sizeOf({})} Byte ohne, ${after} Byte mit Platz in der Stadt`);
    }
  }
}

module.exports = { growing, playShared };
