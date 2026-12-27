// Spielt beide Referenzwelten mit den Regeln des Browsers durch (catalog.rules + world-actions).
// Aufruf: node probe.mjs <arbeitsordner>  (nach build.cjs). Der Ordner enthält cfg/*.json (export.php) und die state-Dateien.
import { readFileSync, readdirSync } from 'node:fs';

import { catalogRules, keepsEconomy } from '../../frontend/src/app/services/catalog.rules';
import { reduce, tokenOf } from '../../frontend/src/app/services/world-actions';
import { EMPTY_SAVEGAME_STATE } from '../../frontend/src/app/models/savegame.types';
import type { WorldSave } from '../../frontend/src/app/models/savegame.types';
import type { WorldRules, WorldActionInput } from '../../frontend/src/app/models/world-actions.types';

const DIR = process.argv[2];
const cfgs: Record<string, { world_id: string; release_id: string; number: number; config: any }> = {};
for (const f of readdirSync(`${DIR}/cfg`)) {
  const j = JSON.parse(readFileSync(`${DIR}/cfg/${f}`, 'utf8'));
  cfgs[`${j.world_id}:${j.number}`] = j;
}
const sh = JSON.parse(readFileSync(`${DIR}/signalhafen.state.json`, 'utf8'));
const wg = JSON.parse(readFileSync(`${DIR}/wolkengarten.state.json`, 'utf8'));

let failures = 0;
function check(label: string, ok: boolean, detail = ''): void {
  if (!ok) failures++;
  console.log(`${ok ? 'OK  ' : 'FEHL'} ${label}${detail ? ' — ' + detail : ''}`);
}

class Player {
  save: WorldSave = { state: EMPTY_SAVEGAME_STATE, episodeId: null, nodeId: null };
  now = 1_000_000;
  n = 0;
  constructor(
    readonly worldId: string,
    readonly names: Record<string, string>,
    public rel: { release_id: string; rules: WorldRules },
  ) {}
  get w() {
    return this.save.state.worldProgress;
  }
  act(input: WorldActionInput, dt = 1000, expectError?: string) {
    this.now += dt;
    const bound = this.w.releaseId;
    const action = {
      id: `a${++this.n}`,
      worldId: this.worldId,
      releaseId: input.type === 'visited' ? bound : this.rel.release_id,
      generation: this.save.state.sync.generation,
      baseRevision: 0,
      atMs: this.now,
      input,
    };
    const rules = bound === null ? null : (input.type === 'visited' ? this.prevRules : this.rel.rules);
    const out = reduce(this.save, action as any, rules, this.rel.rules);
    if ('error' in out) {
      if (expectError) check(`abgelehnt: ${input.type}`, out.error === expectError, `${out.error} ${out.path}`);
      else check(`Zug ${input.type}`, false, `${out.error} ${out.path}`);
      return null;
    }
    if (expectError) check(`hätte abgelehnt werden müssen: ${input.type}`, false);
    this.save = out.state;
    return { action, effects: out.effects };
  }
  prevRules: WorldRules = { buildings: {} };
  visit(): void {
    this.act({ type: 'visited', releaseId: this.rel.release_id, episodeId: null, nodeId: null });
    this.prevRules = this.rel.rules;
  }
  /** Spielt eine Mission zweistufig (Dialog, Aufgabe) bis zum Abschluss. */
  mission(name: string): string[] {
    const episodeId = this.names[name];
    const mission = this.rel.rules.missions![episodeId];
    const attempt = (this.save.state.attempts[episodeId] ?? 0) + 1;
    const runId = `run-${episodeId.slice(0, 6)}-${attempt}`;
    this.act({
      type: 'run_started', episodeId, releaseId: this.rel.release_id, eventCount: mission.eventCount,
      profileId: 1, attempt, runId, expected: null, resume: false,
    });
    const run0 = this.save.state.run!;
    let current = run0 as any;
    for (let step = 0; step < mission.eventCount; step++) {
      const next = {
        ...current,
        eventIndex: step + 1,
        scoredCount: current.scoredCount + (step === mission.eventCount - 1 ? 1 : 0),
        correctFirstTryCount: current.correctFirstTryCount + (step === mission.eventCount - 1 ? 1 : 0),
        results: [...(current.results ?? []), { step, round: 0, retries: 0, correct: step === mission.eventCount - 1 ? true : null, collected: {} }],
      };
      delete next.step;
      this.act({ type: 'run_saved', run: next, expected: tokenOf(this.save.state.run) });
      current = this.save.state.run;
    }
    const done = this.act({ type: 'mission_completed', episodeId, run: tokenOf(this.save.state.run)! });
    return done ? done.effects.flatMap((e: any) => (e.type === 'mission_completed' ? [`${e.isFirst ? 'erst' : 'wdh'}:${e.gains.join('+')}`] : [e.type + (e.reason ? ':' + e.reason : '')])) : ['FEHLER'];
  }
  build(buildingName: string, x: number, y: number) {
    const r = this.act({ type: 'build', buildingId: this.names[buildingName], x, y });
    return r?.action.id ?? '';
  }
  stock(): string {
    this.act({ type: 'settle' }, 0);
    const res = this.w.resources;
    return Object.entries(this.names)
      .filter(([k]) => k.startsWith('res:'))
      .map(([k, id]) => `${k.slice(4)}=${res[id] ?? 0}`)
      .join(' ');
  }
  amount(resName: string): number {
    return this.w.resources[this.names['res:' + resName]] ?? 0;
  }
}

function load(worldId: string, number: number, extra: Record<string, string>): { release_id: string; rules: WorldRules; config: any } {
  const j = cfgs[`${worldId}:${number}`];
  return { release_id: j.release_id, rules: catalogRules(j.config), config: j.config };
}

function names(local: Record<string, string>, map: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [alias, name] of Object.entries(map)) out[name] = local[alias];
  return out;
}

// ---------------------------------------------------------------- Signalhafen
console.log('=== Signalhafen, Release 1, Profil A');
const shNames = {
  ...names(sh.local_ids, {
    '@holz': 'res:Holz', '@stein': 'res:Stein', '@glas': 'res:Glas',
    '@werkstatt': 'werkstatt', '@lager': 'lager', '@steinbruch': 'steinbruch', '@saegewerk': 'saegewerk', '@hq': 'hq',
    '@sturm': 'sturm', '@kai': 'kai', '@feuer': 'feuer', '@heimkehr': 'heimkehr',
    '@kompass': 'kompass', '@medaille': 'medaille', '@werkplan': 'werkplan',
  }),
};
const r1 = load(sh.world_id, 1, shNames);
const r2 = load(sh.world_id, 2, shNames);
console.log('Release 1', r1.release_id, '| Release 2', r2.release_id);

const a = new Player(sh.world_id, shNames, r1);
a.visit();
const hq = a.w.base.buildings;
check('Start: nur Zentrale Stufe 1 auf (0,0)', hq.length === 1 && hq[0].buildingId === shNames.hq && hq[0].level === 1 && hq[0].x === 0 && hq[0].y === 0, JSON.stringify(hq.map((b) => [b.x, b.y, b.level])));
check('Raster 4x3, Lager 20 je Rohstoff', r1.rules.base!.width === 4 && r1.rules.base!.height === 3 && Object.values(r1.rules.base!.capacity).every((c) => c === 20), JSON.stringify(r1.rules.base!.capacity));
console.log('Startbestand:', a.stock(), '| offene Missionen:', a.w.unlockedMissions.length, '| Gebiete:', a.w.unlockedAreas.length);
check('Mission 2 anfangs gesperrt (Werkstatt fehlt)', !a.w.unlockedMissions.includes(shNames.kai));

console.log('M1 Der Sturm:', a.mission('sturm').join(' | '), '→', a.stock());
check('Holz 6 und Bauplan Glaswerkstatt', a.amount('Holz') === 6 && a.w.blueprints.includes(shNames.werkplan));
const wsId = a.build('werkstatt', 1, 0);
check('Werkstatt für 4 Holz → Holz 2', a.amount('Holz') === 2, a.stock());
const tBuilt = a.now;
check('M2 nach Werkstatt freigeschaltet', a.w.unlockedMissions.includes(shNames.kai));
console.log('M2 Der Kai:', a.mission('kai').join(' | '), '→', a.stock());
check('Stein 4', a.amount('Stein') === 4);
a.act({ type: 'upgrade', id: a.w.base.buildings.find((b) => b.buildingId === shNames.hq)!.id }, 1000, 'funds');
a.now = tBuilt + 120_000;
const col = a.act({ type: 'collect', id: wsId });
console.log('nach 2 min einsammeln:', col?.effects.map((e: any) => `${e.resourceId === shNames['res:Glas'] ? 'Glas' : e.resourceId}+${e.amount}`).join(','), '→', a.stock());
check('Glas 2', a.amount('Glas') === 2);
a.act({ type: 'upgrade', id: a.w.base.buildings.find((b) => b.buildingId === shNames.hq)!.id });
check('Zentrale 2: Rest 0/0/0', a.amount('Holz') === 0 && a.amount('Stein') === 0 && a.amount('Glas') === 0, a.stock());
check('Insel freigeschaltet', a.w.unlockedAreas.includes('insel'), JSON.stringify(a.w.unlockedAreas));
console.log('M3 Das Leuchtfeuer:', a.mission('feuer').join(' | '), '→', a.stock());
check('Medaille besitzt', a.w.medals.includes(shNames.medaille));
console.log('M4 Die Heimkehr:', a.mission('heimkehr').join(' | '), '→', a.stock(), '| Kompass:', a.w.items[shNames.kompass]);
check('Kompass besitzt', (a.w.items[shNames.kompass] ?? 0) === 1);
const bagBefore = a.stock();
for (const m of ['sturm', 'kai', 'feuer', 'heimkehr']) console.log(`Wiederholung ${m}:`, a.mission(m).join(' | '));
console.log('nach Wiederholungen:', bagBefore, '→', a.stock());
check('Medaille und Kompass nicht doppelt', a.w.medals.filter((m) => m === shNames.medaille).length === 1 && (a.w.items[shNames.kompass] ?? 0) === 1);

console.log('--- optionale Gebäude (Profil A, Bestand reicht gestaffelt)');
for (let i = 0; i < 4; i++) a.mission('sturm');
console.log('Bestand', a.stock());
const lager = a.build('lager', 2, 0);
check('Lagerschuppen für 2 Holz gebaut', lager !== '' && a.amount('Holz') === 15, a.stock());
const sb = a.build('steinbruch', 3, 0);
console.log('Steinbruch', sb !== '' ? 'gebaut' : 'nicht gebaut', '→', a.stock());
a.now += 60_000;
const sbc = sb ? a.act({ type: 'collect', id: sb }) : null;
console.log('Steinbruch nach 1 min:', sbc?.effects.map((e: any) => `+${e.amount}`).join(','), a.stock());
const sg = a.build('saegewerk', 0, 1);
console.log('Sägewerk', sg !== '' ? 'gebaut' : 'nicht gebaut', '→', a.stock());
a.now += 60_000;
const sgc = sg ? a.act({ type: 'collect', id: sg }) : null;
console.log('Sägewerk nach 1 min:', sgc?.effects.map((e: any) => `+${e.amount}`).join(','), a.stock());
// Was bisher entstanden ist, liegt im Gebäude und bleibt beim Ausbau dort.
a.act({ type: 'collect', id: wsId });
const ws2 = a.act({ type: 'upgrade', id: wsId });
console.log('Werkstatt Stufe 2:', ws2 ? 'ok' : 'abgelehnt', a.stock());
const glasWs = a.amount('Glas');
a.now += 60_000;
a.act({ type: 'collect', id: wsId });
check('Werkstatt Stufe 2: 1 Glas je 30 s (60 s → +2)', a.amount('Glas') - glasWs === 2, a.stock());
for (let i = 0; i < 8; i++) a.mission('sturm');
check('Lager hebt Limit über 20 (Holz steigt über 20, bleibt unter 25; was im Sägewerk liegt, belegt ihn nicht)', a.amount('Holz') > 20 && a.amount('Holz') <= 25, a.stock());
a.act({ type: 'build', buildingId: shNames.lager, x: 1, y: 1 } as any, 1000, 'limit');
a.act({ type: 'build', buildingId: shNames.lager, x: 1, y: 1 } as any, 1000, 'limit');
a.act({ type: 'build', buildingId: shNames.werkstatt, x: 2, y: 2 } as any, 1000, 'limit');

console.log('=== Profil B (zweites Profil) derselben Welt');
const b = new Player(sh.world_id, shNames, r1);
b.visit();
console.log('Start B:', b.stock(), '| Bauten:', b.w.base.buildings.length, '| Medaillen:', b.w.medals.length);
check('B startet unabhängig mit eigenen Startwerten', b.w.base.buildings.length === 1 && b.w.medals.length === 0 && b.amount('Holz') === (a.rel.rules.base!.startingResources[shNames['res:Holz']] ?? 0));
b.act({ type: 'build', buildingId: shNames.werkstatt, x: 1, y: 0 }, 1000, 'requirement');
check('A hat weiter eigene Medaille', a.w.medals.length === 1);

console.log('=== Release 2 (Beitrag „Echo“), Profil A wechselt');
const c = new Player(sh.world_id, shNames, r1);
c.visit();
c.mission('sturm'); const wsc = c.build('werkstatt', 1, 0); c.mission('kai');
c.now += 120_000; c.act({ type: 'collect', id: wsc });
c.act({ type: 'upgrade', id: c.w.base.buildings.find((x) => x.buildingId === shNames.hq)!.id });
c.mission('feuer'); c.mission('heimkehr');
console.log('C nach M4:', c.stock(), '| Medaillen', c.w.medals.length);
check('Wechsel auf Release 2 verträglich (keepsEconomy)', keepsEconomy(r1.rules, r2.rules, c.w));
const echoId = Object.keys(r2.rules.missions!).find((id) => !r1.rules.missions![id])!;
check('Release 2 bringt genau eine neue Mission', echoId !== undefined && Object.keys(r2.rules.missions!).length === 5, echoId);
shNames['echo'] = echoId;
c.rel = r2;
c.visit();
check('Profil bleibt gebunden an Release 2', c.w.releaseId === r2.release_id);
check('Echo-Mission offen (verlangt Heimkehr)', c.w.unlockedMissions.includes(echoId), JSON.stringify(c.w.unlockedMissions));
check('neues Gebiet Echobucht offen', c.w.unlockedAreas.length > 2, JSON.stringify(c.w.unlockedAreas));
const stockC = c.stock();
console.log('Echo:', c.mission('echo').join(' | '), '→', stockC, '=>', c.stock());
check('Medaille nicht erneut vergeben', c.w.medals.length === 1 && (c.w.items[shNames.kompass] ?? 0) === 1);
console.log('Echo erneut:', c.mission('echo').join(' | '), '→', c.stock());
const hold = c.mission('sturm');
console.log('M1 nach Wechsel:', hold.join(' | '));
check('M1 nach Wechsel nur Wiederholungsvergabe', hold[0].startsWith('wdh'));

console.log('=== Wolkengarten');
const wgNames = names(wg.local_ids, {
  '@saatgut': 'res:Saatgut', '@wasser': 'res:Wasser', '@pavillon': 'pavillon', '@quelle': 'quelle',
  '@bluete': 'bluete', '@regen': 'regen', '@medaille': 'medaille', '@quellenplan': 'plan',
});
const g1 = load(wg.world_id, 1, wgNames);
const g2 = load(wg.world_id, 2, wgNames);
console.log('Release 1', g1.release_id, '| Release 2', g2.release_id);
const w = new Player(wg.world_id, wgNames, g1);
w.visit();
check('Raster 3x3, Kapazität 10 je Rohstoff', g1.rules.base!.width === 3 && g1.rules.base!.height === 3 && Object.values(g1.rules.base!.capacity).every((x) => x === 10));
console.log('Start:', w.stock(), '| Zentrale', JSON.stringify(w.w.base.buildings.map((x) => [x.x, x.y])));
console.log('Blüte:', w.mission('bluete').join(' | '), '→', w.stock());
check('Saatgut 3 und Bauplan Quelle', w.amount('Saatgut') === 3 && w.w.blueprints.includes(wgNames.plan));
const q = w.build('quelle', 0, 1);
check('Quelle für 2 Saatgut → Saatgut 1', w.amount('Saatgut') === 1, w.stock());
const tq = w.now;
w.now = tq + 60_000;
w.act({ type: 'collect', id: q });
check('nach 1 min Wasser 1', w.amount('Wasser') === 1, w.stock());
w.act({ type: 'upgrade', id: w.w.base.buildings.find((x) => x.buildingId === wgNames.pavillon)!.id });
check('Pavillon 2: Rest 0/0', w.amount('Saatgut') === 0 && w.amount('Wasser') === 0, w.stock());
check('zweite Karte offen', w.w.unlockedAreas.includes('dach'), JSON.stringify(w.w.unlockedAreas));
console.log('Regen:', w.mission('regen').join(' | '), '→', w.stock());
check('Medaille besitzt', w.w.medals.includes(wgNames.medaille));
console.log('Wiederholung Blüte:', w.mission('bluete').join(' | '), '→', w.stock());
const bw = w.w.base.buildings.find((x) => x.buildingId === wgNames.quelle)!;
check('Folgerelease ohne Neubau: Wechsel verträglich', keepsEconomy(g1.rules, g2.rules, w.w));
w.rel = g2;
w.visit();
check('Profil auf Folgerelease gebunden', w.w.releaseId === g2.release_id);
const sprite = (cfg: any) => JSON.stringify(Object.values(cfg.economy.building).map((x: any) => x.levels.map((l: any) => l.sprite_asset_id)));
check('Quelle zeigt im Folgerelease ein anderes Sprite', sprite(g1.config) !== sprite(g2.config));
check('Bestand nach Wechsel unverändert', w.w.base.buildings.length === 2 && w.w.medals.length === 1);
console.log('Wiederholung nach Wechsel:', w.mission('regen').join(' | '));

console.log(failures === 0 ? '\nALLE PRÜFUNGEN OK' : `\n${failures} PRÜFUNG(EN) FEHLGESCHLAGEN`);
process.exit(failures === 0 ? 0 : 1);
