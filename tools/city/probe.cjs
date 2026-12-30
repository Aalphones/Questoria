// Prüfwerkzeug für die Stadtregeln (ADR-052), kein Test-Setup. Aufruf: node tools/city/probe.cjs
// Spielt feste Fälle mit den echten Regeln des Browsers in der Prüfstadt aus town.cjs, über dasselbe Journal wie das
// Spiel, und vergleicht Stand und Absagegrund. Danach folgen die gemeinsamen Fälle, die auch der Server prüft:
// php tools/city/check-cases.php. Exit 1 bei Abweichung.
const { isDeepStrictEqual } = require('node:util');

const { playCases } = require('./cases.cjs');
const { loadRules } = require('./rules.cjs');
const { growing, playShared } = require('./shared.cjs');
const { townConfig, city, HOUR } = require('./town.cjs');

const START = Date.UTC(2026, 11, 25, 18);
const MAX_BYTES = 262144;

let failures = 0;

function report(isOk, text) {
  if (!isOk) failures++;
  console.log(`${isOk ? 'ok    ' : 'FEHLER'} ${text}`);
}

function same(actual, expected, text) {
  const isOk = isDeepStrictEqual(actual, expected);
  report(isOk, isOk ? text : `${text}: ${JSON.stringify(actual)} statt ${JSON.stringify(expected)}`);
}

async function main() {
  const rules = await loadRules();
  const config = townConfig();
  // Haus mit zwei Arten und kleinem Lager, nur für diese Proben.
  const recipe = (id, resource_id, units, hours) => ({ id, name: id, resource_id, units, duration_ms: hours * HOUR });
  config.economy.building.werkstatt = {
    id: 'werkstatt', name: 'werkstatt', width: 1, height: 1, max_count: 2,
    levels: [{
      level: 1, costs: [], sprite_asset_id: 'haus.png', storage_cycles: 3,
      recipes: [recipe('mahlen', 'mehl', 2, 1), recipe('backen', 'brot', 1, 2)],
    }],
  };
  const releases = {
    stadt: rules.catalogRules(config),
    basis: rules.catalogRules(townConfig({ city: null })),
    // Folgerelease ohne Straße der Welt.
    umbau: rules.catalogRules(townConfig({ city: { ...city, roads: [] } })),
    anbau: rules.catalogRules(growing),
  };
  const rulesFor = (releaseId) => releases[releaseId] ?? null;

  /** Bestätigter Serverstand mit freien Angaben zum Weltfortschritt. */
  const confirmed = (world = {}, releaseId = 'stadt') => {
    const empty = rules.EMPTY_SAVEGAME_STATE;
    const state = { ...empty, worldProgress: { ...empty.worldProgress, releaseId, ...world } };
    return { state, episodeId: null, nodeId: null, revision: 0, updatedAt: '' };
  };
  const journal = (base, world) => ({
    format: 1, account: 1, profile: 1, world, base, actions: [],
    local: { state: base.state, episodeId: null, nodeId: null }, packet: null, conflicts: [], touchedAt: '',
  });

  /** Ein Spieler mit eigenem Journal. Jeder Zug läuft wie im Spiel, `do` verlangt Erfolg, `deny` einen Grund. */
  class Player {
    constructor(base = confirmed(), now = START, world = 'stadt') {
      this.entry = journal(base, world);
      this.now = now;
      this.peers = [];
      this.knowsPeers = false;
      this.rulesFor = (releaseId) => {
        const found = rulesFor(releaseId);
        if (found === null || !this.knowsPeers) return found;
        return { ...found, neighbourhood: rules.neighbourhoodFor(world, this.peers.map(({ entry }) => entry)) };
      };
    }
    /** Die anderen Welten desselben Profils. Vorher kennt die Welt keine Nachbarschaft. */
    beside(...peers) {
      this.peers = peers;
      this.knowsPeers = true;
      return this;
    }
    get world() {
      return this.entry.local.state.worldProgress;
    }
    try(input) {
      const { entry, result } = rules.append(this.entry, [input], this.rulesFor, this.now);
      this.entry = entry;
      return result;
    }
    do(input) {
      const result = this.try(input);
      if (!result.ok) report(false, `${input.type} ging nicht: ${result.error} (${result.path})`);
      return this;
    }
    build(buildingId, x, y) {
      this.do({ type: 'build', buildingId, x, y });
      return this.world.base.buildings.at(-1)?.id ?? '';
    }
    deny(input, reason, text) {
      const before = JSON.stringify(this.entry);
      const result = this.try(input);
      const got = result.ok ? 'kein Grund' : result.error;
      report(got === reason, `${text}: ${reason}${got === reason ? '' : ` erwartet, ${got} bekommen`}`);
      if (!result.ok && JSON.stringify(this.entry) !== before) report(false, `${text} hat den Stand verändert`);
    }
    wait(ms) {
      this.now += ms;
      return this;
    }
    stock(id) {
      return this.world.resources[id] ?? 0;
    }
    /** Stand für die Anzeige, ohne ihn abzulegen. */
    view() {
      return rules.baseSnapshot(config, this.rulesFor(this.world.releaseId), this.world, this.now);
    }
  }

  const build = (buildingId, x, y) => ({ type: 'build', buildingId, x, y });
  const lay = (...cells) => ({ type: 'lay_roads', cells });
  const unlay = (...cells) => ({ type: 'remove_roads', cells });
  const order = (id) => ({ type: 'start_order', id, recipeId: 'brot' });
  const collect = (id) => ({ type: 'collect', id });
  const remove = (id) => ({ type: 'remove_building', id });
  const restore = { type: 'restore_landmark', buildingId: 'theater' };
  const idea = (blueprintId) => ({ type: 'buy_idea', blueprintId });
  const withHarbour = { completedMissions: ['m1'] };

  console.log('— Bauen');
  {
    const player = new Player();
    player.build('haus', 0, 3);
    same([player.stock('holz'), rules.residents(player.world, releases.stadt)], [56, 4], 'Haus an der Straße kostet 4 Holz und bringt 4 Bewohner');
    player.deny(build('haus', 1, 3), 'occupied', 'Haus auf Haus');
    player.deny(build('laterne', 3, 5), 'occupied', 'Laterne auf der Straße');
    player.deny(build('haus', 3, 8), 'needs_road', 'Haus ohne Straße');
    player.deny(build('muehle', 0, 2), 'needs_road', 'Mühle über Eck zum Haus, ohne Straße');
    player.deny(build('laterne', 9, 1), 'closed_district', 'Laterne im geschlossenen Viertel');
    player.deny(build('laterne', 16, 1), 'water', 'Laterne im Wasser');
    player.deny(build('laterne', 18, 1), 'outside', 'Laterne im Umland');
    player.deny(build('laterne', 25, 1), 'outside', 'Laterne neben dem Raster');
    player.deny(build('park', 7, 0), 'not_unlocked', 'Park ohne Bauplan');
    player.deny(build('theater', 3, 6), 'not_unlocked', 'Wahrzeichen aus dem Baumenü');
    player.deny({ type: 'move_building', id: player.world.base.buildings[1].id, x: 3, y: 8 }, 'needs_road', 'Haus von der Straße wegschieben');
    player.do({ type: 'move_building', id: player.world.base.buildings[1].id, x: 1, y: 3 });
    same(player.world.base.buildings[1].x, 1, 'Haus entlang der Straße verschieben, auch auf eigene Felder');
    const poor = new Player(confirmed({ base: { buildings: [{ id: 'hq', buildingId: 'rathaus', level: 1, x: 0, y: 0 }] }, blueprints: ['hausplan'], resources: { holz: 3 } }));
    poor.deny(build('haus', 0, 3), 'not_enough', 'Haus mit 3 Holz');
  }

  console.log('— Straßen');
  {
    const player = new Player();
    player.do(lay('3,6', '3,7'));
    player.build('haus', 1, 7);
    same(player.world.roads, ['3,6', '3,7'], 'Straße nach Süden gelegt, Haus daran gebaut');
    player.do(lay('0,8')).do(unlay('3,7'));
    same(player.world.roads, ['3,6', '0,8'], 'Eigene Straße am Haus entfernt');
    player.deny(lay('4,6', '1,7'), 'occupied', 'Straße unter das Haus, der ganze Zug fällt aus');
    player.deny(lay('9,5'), 'closed_district', 'Straße ins geschlossene Viertel');
    player.deny(lay('16,5'), 'water', 'Straße ins Wasser');
    player.deny(lay('18,5'), 'outside', 'Straße ins Umland');
    player.deny(lay(...Array.from({ length: 65 }, () => '4,6')), 'limit', '65 Felder in einem Zug');
    player.deny(lay('04,6'), 'invalid', 'Feld in falscher Schreibweise');
    player.do(unlay('3,6'));
    same(player.world.roads, ['0,8'], 'Straße ohne Anlieger entfernen');
  }

  console.log('— Anschluss verlieren');
  {
    const player = new Player();
    const mill = player.build('muehle', 4, 4);
    player.wait(5 * 60000);
    same(player.view().world.production[mill].ready, 5, 'Mühle an der Straße mahlt in fünf Minuten 5 Mehl');
    player.do({ type: 'visited', releaseId: 'umbau', episodeId: null, nodeId: null });
    player.wait(HOUR);
    const view = player.view();
    same(view.world.production[mill].ready, 5, 'Neues Release ohne Straße: Mühle bleibt stehen, mahlt nichts, behält 5 Mehl');
    const cutOff = view.placed.find(({ instance }) => instance.id === mill);
    report(/fehlt eine Straße/.test(rules.buildingNote(config, releases.umbau, view, cutOff).outlook), 'Der Zettel nennt die fehlende Straße');
    player.do(collect(mill)).do(lay('4,5')).wait(3 * 60000);
    same([player.stock('mehl'), player.view().world.production[mill].ready], [5, 3], 'Straße davor: ab jetzt wieder 1 Mehl je Minute, die stille Stunde zählt nicht');
  }

  console.log('— Bewohner');
  {
    const player = new Player();
    player.deny(build('baeckerei', 3, 3), 'needs_residents', 'Bäckerei ohne Bewohner');
    const house = player.build('haus', 0, 3);
    const bakery = player.build('baeckerei', 3, 3);
    same([rules.residents(player.world, releases.stadt), rules.workers(player.world, releases.stadt)], [4, 3], 'Mit Haus geht es: 4 Bewohner, 3 arbeiten');
    player.build('haus', 5, 3);
    player.do({ type: 'upgrade', id: house });
    player.deny(remove(player.world.base.buildings.at(-1).id), 'kein Grund', 'Zweites Haus abreißen, 6 Bewohner bleiben');
    player.deny({ type: 'upgrade', id: bakery }, 'not_unlocked', 'Bäckerei auf Stufe 2 ohne ihre Idee');
  }

  /** Was im Gebäude liegt, so wie es die Anzeige gerade rechnet. */
  const inHouse = (player, id) => player.view().world.production[id]?.ready ?? 0;
  /** Stand aus der Zeit der Einzelaufträge: Die Bäckerei arbeitet noch eine Stunde an 4 Brot. */
  const legacy = () => new Player(confirmed({
    base: { buildings: [
      { id: 'hq', buildingId: 'rathaus', level: 1, x: 0, y: 0 },
      { id: 'haus1', buildingId: 'haus', level: 1, x: 0, y: 3 },
      { id: 'haus2', buildingId: 'haus', level: 1, x: 5, y: 3 },
      { id: 'ofen', buildingId: 'baeckerei', level: 1, x: 3, y: 3 },
    ] },
    orders: { ofen: { recipeId: 'brot', resourceId: 'brot', units: 4, readyAtMs: START + HOUR } },
  }));

  console.log('— Freude und Dauerproduktion');
  {
    const world = (joyful) => {
      const player = new Player(confirmed({ blueprints: ['parkplan'] }));
      player.build('haus', 0, 3);
      joyful.forEach((id, index) => player.build(id, index, 7));
      return { player, bakery: player.build('baeckerei', 3, 3) };
    };
    const lanterns = ['laterne', 'laterne', 'laterne', 'laterne'];
    for (const [joyful, percent, units] of [[[], 85, 3], [['laterne'], 85, 3], [lanterns, 100, 4], [['park'], 120, 4]]) {
      const { player, bakery } = world(joyful);
      const actual = rules.joyPercent(rules.cityTotals(player.world, releases.stadt));
      player.wait(8 * HOUR);
      same([actual, inHouse(player, bakery)], [percent, units], `${joyful.length ? joyful.join(' und ') : 'Ohne Schmuck'}: ${percent} % Ertrag, ${units} Brot je Durchgang`);
    }

    const { player, bakery } = world([]);
    player.wait(HOUR);
    same(inHouse(player, bakery), 0, 'Nach einer Stunde ist noch nichts fertig');
    player.wait(11 * HOUR);
    same([inHouse(player, bakery), player.stock('brot')], [3, 0], 'Ohne Auftrag liegen 3 Brot im Haus, noch keines im Lager');
    player.do(collect(bakery)).wait(4 * HOUR);
    same([player.stock('brot'), inHouse(player, bakery)], [3, 3], 'Abholen setzt den angefangenen Durchgang nicht zurück');
    player.wait(200 * HOUR);
    same(inHouse(player, bakery), 30, 'Das Haus fasst 10 Durchgänge, danach ist Schluss');
    player.do(collect(bakery));
    same([player.stock('brot'), inHouse(player, bakery)], [10, 23], 'Ins Lager geht nur, was passt, der Rest bleibt im Haus');
    player.deny(collect(bakery), 'storage_full', 'Abholen bei vollem Lager');
    player.wait(-48 * HOUR);
    same(inHouse(player, bakery), 23, 'Uhr zwei Tage zurück: nichts geht verloren und nichts kommt dazu');

    const lonely = world([]);
    lonely.player.do({ type: 'visited', releaseId: 'umbau', episodeId: null, nodeId: null }).wait(24 * HOUR);
    same(inHouse(lonely.player, lonely.bakery), 0, 'Ohne Straße entsteht nichts');
    lonely.player.deny(order('fehlt'), 'unknown', 'Herstellung in einem Gebäude, das es nicht gibt');
  }

  console.log('— Alter Einzelauftrag');
  {
    const player = legacy();
    player.wait(30 * 60000).do(collect('ofen'));
    same([inHouse(player, 'ofen'), player.world.orders.ofen?.units], [0, 4], 'Vor der Fertigzeit bleibt er Auftrag');
    player.wait(30 * 60000);
    same([inHouse(player, 'ofen'), Object.keys(player.view().world.orders)], [4, []], 'Zur Fertigzeit liegt seine Menge im Haus');
    player.wait(8 * HOUR);
    same(inHouse(player, 'ofen'), 7, 'Danach arbeitet das Haus von selbst weiter');
    player.do(collect('ofen'));
    same([player.stock('brot'), player.world.orders], [7, {}], 'Abholen schreibt Lager und Auftrag zusammen fort');
  }

  console.log('— Zwei Arten und kleines Lager');
  {
    const choose = (id, recipeId) => ({ type: 'start_order', id, recipeId });
    const player = new Player();
    const shop = player.build('werkstatt', 0, 4);
    player.wait(5 * HOUR);
    same(inHouse(player, shop), 0, 'Ohne Wahl entsteht nichts');
    player.do(choose(shop, 'mahlen')).wait(20 * HOUR);
    same(inHouse(player, shop), 6, 'Drei Durchgänge zu 2 Mehl füllen das Lager');
    player.do(choose(shop, 'backen')).wait(10 * HOUR);
    same([inHouse(player, shop), player.view().world.production[shop].resourceId], [6, 'mehl'], 'Nach dem Umstellen bleibt das Mehl, Brot wartet');
    player.do(collect(shop)).wait(2 * HOUR);
    same([player.stock('mehl'), inHouse(player, shop), player.view().world.production[shop].resourceId], [6, 1, 'brot'], 'Nach dem Abholen entsteht Brot');
    player.deny(choose(shop, 'fehlt'), 'unknown', 'Art, die es dort nicht gibt');
  }

  console.log('— Einfache gemeinsame Stadt');
  {
    const player=new Player();
    const a=player.build('werkstatt',0,4),b=player.build('werkstatt',1,4);
    const defaults=rules.idleCityProduction(player.view());
    same(defaults.map(({recipeId})=>recipeId),['mahlen','mahlen'],'Stadt empfiehlt automatisch erstes gültiges Rezept');
    for(const {id,recipeId} of defaults) player.do({type:'start_order',id,recipeId});
    player.wait(5*HOUR);
    same(rules.idleCityProduction(player.view()),[],'Nie eine bereits gewählte Produktion überschreiben');
    const before=player.stock('mehl');
    const ids=rules.claimableCityIds(player.view(),[a,b,a,b,'nonexistent']);
    same(ids.length,2,'Sammeln dedupliziert stehende reife Gebäude');
    for(const id of ids)player.do(collect(id));
    same(player.stock('mehl')-before,12,'Bulkplan wird durch echten Sammelzug verbucht');
    same(rules.claimableCityIds(player.view()),[],'Kein doppeltes Einsammeln');
    const houseKey=rules.housingArchetypeKey({width:1,height:1,road:true,water:false,tiers:[{residents:4,workers:0,joy:0}]});
    const oldHome={id:'a/house',housingKey:houseKey,housingTiers:[4],width:1,height:1,name:'Alt',blocker:{label:'Gesperrt'},unlocked:false};
    const newHome={...oldHome,id:'b/home',name:'Neu',blocker:null,unlocked:true};
    const workshop={...newHome,id:'b/workshop',housingKey:undefined,housingTiers:undefined,name:'Werkstatt'};
    const different={...newHome,id:'c/large',housingKey:houseKey+'different',housingTiers:[8]};
    const grouped=rules.housingChoices([oldHome,newHome,workshop,different]);
    same(grouped.map(row=>row.option.id),['b/home','b/workshop','c/large'],'Nur kompatible Wohn-Archetypen zusammenfassen, konkrete baubare Quelle und Produktion erhalten');
    same(rules.populationPool([4,3],[2,4]),{total:7,assigned:6,free:1,shortage:0,balance:1},'Gemeinsamer Einwohnerpool weltunabhängig');
    const snapshot=player.view();
    const mature={...snapshot,settlement:{...snapshot.settlement,free:new Map([['mehl',1]]),world:{...snapshot.settlement.world,production:{
      [a]:{ready:4,resourceId:'mehl'},[b]:{ready:4,resourceId:'mehl'}
    }}}};
    same(rules.claimableCityIds(mature,[a,b]).length,1,'Teilabholung reserviert gemeinsames freies Lager nur einmal');
    const pending={...mature,settlement:{...mature.settlement,world:{...mature.settlement.world,production:{},orders:{
      [a]:{readyAtMs:mature.nowMs+100,units:1,resourceId:'mehl'},
      [b]:{readyAtMs:mature.nowMs,units:1,resourceId:'mehl'}
    }}}};
    same(rules.claimableCityIds(pending,[a,b]),[b],'Unreife Altaufträge bleiben unberührt');
  }

  console.log('— Abreißen');
  {
    const player = new Player();
    const house = player.build('haus', 0, 3);
    const bakery = player.build('baeckerei', 3, 3);
    player.do({ type: 'upgrade', id: house });
    const second = player.build('haus', 5, 3);
    const before = player.stock('holz');
    player.do(remove(house));
    same(player.stock('holz') - before, 10, 'Haus auf Stufe 2 gibt 4 und 6 Holz zurück');
    player.deny(remove(second), 'dependent', 'Letztes Haus, das der Weg braucht');
    player.deny(remove('hq'), 'dependent', 'Rathaus');
    player.wait(9 * HOUR).do(remove(bakery));
    same([player.stock('brot'), Object.keys(player.world.production)], [3, []], 'Was in der Bäckerei lag, kommt beim Abriss mit ins Lager');
    const busy = legacy();
    busy.deny(remove('ofen'), 'occupied', 'Bäckerei mit angefangenem Einzelauftrag');
    busy.wait(HOUR).do(remove('ofen'));
    same([busy.stock('brot'), busy.world.orders], [4, {}], 'Fertiger Einzelauftrag kommt beim Abriss mit ins Lager');

    const mill = player.build('muehle', 0, 4);
    player.wait(3 * 60000).do(remove(mill));
    same([player.stock('mehl'), Object.keys(player.world.production)], [3, []], 'Gemahlenes Mehl der Mühle bleibt erhalten');

    const free = new Player();
    const home = free.build('haus', 0, 3);
    free.build('baeckerei', 3, 3);
    free.build('haus', 5, 3);
    free.build('schuppen', 0, 7);
    free.do(remove(home));
    free.deny(remove(free.world.base.buildings.find(({ buildingId }) => buildingId === 'haus').id), 'dependent', 'Pflichthaus vor Bewohnern');
    const needed = new Player(confirmed({}, 'stadt'));
    needed.build('haus', 0, 3);
    needed.build('baeckerei', 3, 3);
    const spare = needed.build('haus', 5, 3);
    needed.build('baeckerei', 0, 6);
    needed.deny(remove(spare), 'needs_residents', 'Haus, dessen Bewohner gebraucht werden');

    const full = new Player(confirmed({
      base: { buildings: [
        { id: 'hq', buildingId: 'rathaus', level: 1, x: 0, y: 0 },
        { id: 'schuppen1', buildingId: 'schuppen', level: 1, x: 0, y: 7 },
      ] },
      resources: { holz: 120 },
    }));
    full.deny(remove('schuppen1'), 'storage_full', 'Schuppen, dessen Platz noch gebraucht wird');
  }

  console.log('— Ruinen');
  {
    const closed = new Player(confirmed({ resources: { zahnrad: 10 } }));
    closed.deny(restore, 'closed_district', 'Ruine im geschlossenen Viertel');
    const poor = new Player(confirmed({ ...withHarbour, resources: { zahnrad: 4 } }));
    poor.build('haus', 0, 3);
    poor.deny(restore, 'not_enough', 'Ruine mit 4 von 5 Zahnrädern');
    poor.deny(build('laterne', 11, 7), 'occupied', 'Laterne auf der Ruine');
    poor.deny(lay('11,7'), 'occupied', 'Straße durch die Ruine');
    same(rules.workers(poor.world, releases.stadt), 0, 'Die Ruine wirkt nicht');

    const player = new Player(confirmed({ ...withHarbour, resources: { zahnrad: 10 } }));
    player.deny(restore, 'needs_residents', 'Theater ohne Bewohner');
    player.build('haus', 0, 3);
    player.do(restore);
    const theatre = player.world.base.buildings.find(({ buildingId }) => buildingId === 'theater');
    same(theatre, { id: 'landmark:theater', buildingId: 'theater', level: 1, x: 10, y: 6 }, 'Theater steht an seinem Platz auf Stufe 1');
    same(player.stock('zahnrad'), 5, 'Es hat 5 Zahnräder gekostet');
    player.deny(restore, 'already_restored', 'Theater ein zweites Mal aufbauen');
    player.do({ type: 'upgrade', id: 'landmark:theater' });
    player.deny(remove('landmark:theater'), 'dependent', 'Theater abreißen');

    const standing = ({ world }) => world.base.buildings.some(({ id }) => id === 'landmark:leuchtturm');
    const before = new Player();
    before.build('laterne', 0, 7);
    same([standing(before), standing(player)], [false, true], 'Fertiger Leuchtturm steht, sobald sein Viertel offen ist');
  }

  console.log('— Ideen und Pläne');
  {
    const player = new Player();
    player.deny(idea('hausplan'), 'unknown', 'Plan ohne Preis kaufen');
    player.deny(idea('grosser_ofen'), 'not_unlocked', 'Idee vor ihrer Mission');
    player.do(idea('parkplan'));
    same([player.stock('holz'), player.world.blueprints], [57, ['hausplan', 'parkplan']], 'Parkplan für 3 Holz gekauft');
    player.deny(idea('parkplan'), 'already_owned', 'Dieselbe Idee zweimal');
    player.build('park', 0, 7);

    const baker = new Player(confirmed({ ...withHarbour, resources: { brot: 1 } }));
    baker.build('haus', 0, 3);
    baker.build('haus', 5, 3);
    const bakery = baker.build('baeckerei', 3, 3);
    baker.deny(idea('grosser_ofen'), 'not_enough', 'Großer Ofen für 1 von 2 Brot');
    baker.wait(9 * HOUR).do(collect(bakery)).do(idea('grosser_ofen')).wait(8 * HOUR);
    baker.do({ type: 'upgrade', id: bakery });
    same([baker.world.base.buildings.find(({ id }) => id === bakery).level, inHouse(baker, bakery)], [2, 3], 'Mit der Idee auf Stufe 2 ausgebaut, das Brot im Haus bleibt');
    baker.wait(8 * HOUR);
    same(inHouse(baker, bakery), 9, 'Danach bringt ein Durchgang 6 Brot, der Leuchtturm allein macht nicht genug Freude');
  }

  console.log('— Doppelte Züge');
  {
    const rich = () => new Player(confirmed({ ...withHarbour, resources: { zahnrad: 10, brot: 5 }, blueprints: [] }));
    const prepared = () => {
      const player = rich();
      player.build('haus', 0, 3);
      const bakery = player.build('baeckerei', 3, 3);
      const spare = player.build('haus', 5, 3);
      return { player, bakery, spare };
    };
    const cases = [
      ['Straße legen', () => lay('3,6', '3,7')],
      ['Ruine aufbauen', () => restore],
      ['Idee kaufen', () => idea('grosser_ofen')],
      ['Herstellung wählen', ({ shop }) => ({ type: 'start_order', id: shop, recipeId: 'backen' }), (player, made) => {
        made.shop = player.build('werkstatt', 2, 4);
      }],
      ['Haus abreißen', ({ spare }) => remove(spare)],
      ['Straße entfernen', () => unlay('6,7'), (player) => player.do(lay('6,7'))],
      ['Brot abholen', ({ bakery }) => collect(bakery), (player) => player.wait(9 * HOUR)],
      ['Mehl einsammeln', ({ mill }) => collect(mill), (player, made) => {
        made.mill = player.build('muehle', 2, 4);
        player.wait(4 * 60000);
      }],
    ];
    for (const [name, inputOf, prepare = () => undefined] of cases) {
      const made = prepared();
      prepare(made.player, made);
      const input = inputOf(made);
      // Diesen Stand hat der Server bestätigt, beide Tabs starten von ihm.
      const packet = rules.freeze(made.player.entry).packet;
      const base = { state: packet.state, episodeId: null, nodeId: null, revision: 1, updatedAt: '' };

      const once = new Player(base, made.player.now);
      once.do(input);
      const twice = new Player(base, made.player.now);
      twice.do(input).try(input);
      same(twice.world, once.world, `${name}: zweimal getippt wie einmal`);

      const first = new Player(base, made.player.now);
      const second = new Player(base, made.player.now);
      first.do(input);
      second.do(input);
      const sent = rules.freeze(first.entry).packet;
      const server = { state: sent.state, episodeId: null, nodeId: null, revision: 2, updatedAt: '' };
      second.entry = rules.reconcile(second.entry, server, 1, rulesFor);
      same([second.world, second.entry.conflicts.length], [once.world, 0], `${name}: zwei Tabs wie einer, ohne Konfliktmeldung`);
    }

    // Beide Tabs bauen dasselbe Haus. Das zweite kostet nichts, der Spieler erfährt davon.
    const { player } = prepared();
    const base = { ...rules.freeze(player.entry).packet, revision: 1, updatedAt: '' };
    const first = new Player(base, player.now);
    const second = new Player(base, player.now);
    first.build('laterne', 0, 7);
    second.build('laterne', 0, 7);
    second.entry = rules.reconcile(second.entry, { ...rules.freeze(first.entry).packet, revision: 2, updatedAt: '' }, 1, rulesFor);
    same([second.world, second.entry.conflicts[0]?.moves[0]?.reason], [first.world, 'occupied'], 'Zwei Tabs bauen auf demselben Feld: eines steht, einmal bezahlt');
  }

  console.log('— Alter Spielstand');
  {
    // Fassung 3 ohne Straßen und Aufträge, gebaut nach den Regeln vor der Stadt.
    const old = {
      version: 3,
      sync: { generation: 'initial', packages: [] },
      progress: {}, run: null, settings: { difficultyLevel: null },
      worldProgress: {
        version: 2, releaseId: 'basis',
        base: { buildings: [
          { id: 'hq', buildingId: 'rathaus', level: 1, x: 0, y: 0 },
          { id: 'muehle1', buildingId: 'muehle', level: 1, x: 3, y: 9 },
          { id: 'laterne1', buildingId: 'laterne', level: 1, x: 17, y: 3 },
          { id: 'laterne2', buildingId: 'laterne', level: 1, x: 11, y: 7 },
        ] },
        resources: { holz: 40 }, items: {}, blueprints: ['hausplan'], medals: [], cards: [],
        production: { muehle1: { lastSettledAtMs: START - 120000, remainderMs: 0, ready: 0 } },
        completedMissions: ['m1'], receipts: [], unlockedAreas: [], unlockedMissions: [],
      },
    };
    const player = new Player({ state: rules.decodeState(old), episodeId: null, nodeId: null, revision: 0, updatedAt: '' });
    player.do({ type: 'visited', releaseId: 'stadt', episodeId: null, nodeId: null });
    const { buildings } = player.world.base;
    same(buildings.slice(0, 4), old.worldProgress.base.buildings, 'Alle Gebäude bleiben, auch ohne Straße, im Wasser und auf der Ruine');
    player.wait(10 * 60000);
    same(player.view().world.production.muehle1.ready, 2, 'Bis zum Wechsel 2 Mehl gemahlen, danach ohne Straße nichts mehr');
    same(player.view().world.sites?.theater !== undefined, true, 'Auf dem Platz des Theaters steht eine Laterne, die Ruine weicht aus (ADR-059)');
    player.deny(restore, 'needs_residents', 'Am Ausweichplatz fehlen dem Theater nur noch die Bewohner');
    player.build('haus', 0, 3);
    player.do({ type: 'move_building', id: 'laterne2', x: 1, y: 8 });
    player.do({ type: 'move_building', id: 'muehle1', x: 3, y: 4 }).wait(60000);
    same(player.view().world.production.muehle1.ready, 3, 'An die Straße geschoben mahlt die Mühle wieder');
  }

  console.log('— Basis ohne Stadt');
  {
    const player = new Player(confirmed({}, 'basis'));
    player.build('haus', 9, 9);
    const mill = player.build('muehle', 18, 3);
    player.build('baeckerei', 12, 3);
    player.wait(2 * 60000);
    same(player.view().world.production[mill].ready, 2, 'Bauen und Mahlen ohne Viertel und Straßen');
    player.deny(build('haus', 19, 11), 'bounds', 'Haus über den Rand, alter Grund');
    player.deny(build('park', 0, 7), 'requirement', 'Park ohne Bauplan, alter Grund');
    player.deny(lay('1,5'), 'unknown', 'Straße ohne Stadt');
  }

  console.log('— Größe des Spielstands');
  {
    const cells = (count) => Array.from({ length: count }, (_, index) => `${index % 64},${Math.floor(index / 64)}`);
    const sizeOf = (count, roads, orderCount) => {
      const buildings = Array.from({ length: count }, (_, index) => ({ id: crypto.randomUUID(), buildingId: `gebaeude_mit_namen_${index % 40}`, level: 3, x: index, y: 40 }));
      const production = Object.fromEntries(buildings.map(({ id }) => [id, { lastSettledAtMs: START, remainderMs: 123456, ready: 99, resourceId: 'zahnrad_gross', recipeId: 'rezept_12' }]));
      const orders = Object.fromEntries(Array.from({ length: orderCount }, (_, index) => [
        buildings[index]?.id ?? crypto.randomUUID(),
        { recipeId: `rezept_${index}`, resourceId: 'zahnrad_gross', units: 120, readyAtMs: START },
      ]));
      const { state } = confirmed({ base: { buildings }, production, orders, roads: cells(roads) });
      return Buffer.byteLength(JSON.stringify(rules.encodeState(state)));
    };
    const usual = sizeOf(200, 600, 200);
    const extreme = sizeOf(200, rules.MAX_ROADS, 200);
    report(usual < MAX_BYTES, `200 Gebäude, 200 Aufträge, 600 Straßenfelder: ${usual} Byte von ${MAX_BYTES}`);
    report(extreme < MAX_BYTES, `200 Gebäude, 200 Aufträge, ${rules.MAX_ROADS} Straßenfelder: ${extreme} Byte`);
    const reject = (world, text) => {
      let isRejected = false;
      try {
        rules.decodeState(confirmed(world).state);
      } catch {
        isRejected = true;
      }
      report(isRejected, text);
    };
    reject({ roads: cells(rules.MAX_ROADS + 1) }, 'Ein Straßenfeld zu viel wird abgelehnt');
    reject({ roads: ['1;2'] }, 'Straßenfeld in falscher Form wird abgelehnt');
  }

  playShared({ rules, releases, Player, confirmed, same, report });

  console.log('— Gemeinsame Fälle mit dem Server');
  playCases(rules, same);

  console.log(failures === 0 ? 'Alle Fälle wie erwartet.' : `${failures} Abweichungen.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
