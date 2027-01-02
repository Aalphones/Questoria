// Neutrale Laborproben für Kaderfreischaltung und taktischen Kampf (Phasen 1 und 2).
import { catalogRules } from '../../frontend/src/app/services/catalog.rules';
import { reduce } from '../../frontend/src/app/services/world-actions';
import { EMPTY_SAVEGAME_STATE } from '../../frontend/src/app/models/savegame.types';
import type { WorldSave } from '../../frontend/src/app/models/savegame.types';
import { isRosterUnlocked, rosterReady } from '../../frontend/src/app/features/hero-rpg/hero-rpg.types';
import {
  autoBattleMove, battleBinding, battleTeam, heroStats, isRoster, isSquadConfig, legalMoves, play, prepare, previewMove,
  readSession, replay, startBattle, MAX_GEAR_SLOTS, MAX_TEAM, type Ability, type Battle, type Hero, type Roster, type SquadConfig,
} from '../../frontend/src/app/features/events/squad-battle/squad.rules';

let failures = 0;
function check(label: string, ok: boolean, detail = ''): void {
  if (!ok) failures++;
  console.log(`${ok ? 'OK  ' : 'FEHL'} ${label}${detail ? ' — ' + detail : ''}`);
}

const basic = (id = 'hit'): Ability => ({ id, label: 'Stoss', effect: 'damage', target: 'enemy', power: 100, cooldown: 0 });
const heroA: Hero = { id: 'a', name: 'A', role: 'tank', hp: 100, attack: 20, speed: 30, starter: true, max_level: 30, train_resource_id: 'mark_a', train_cost: 2, equipment: Array.from({ length: MAX_GEAR_SLOTS }, (_, i) => ({ slot: 's' + i, item_id: 'g' + i, label: 'G' + i, attack: 1 })), abilities: [
  basic(), { id: 'ward', label: 'Schild', effect: 'shield', target: 'self', power: 20, cooldown: 1 },
  { id: 'hex', label: 'Fluch', effect: 'expose', target: 'enemy', power: 1, cooldown: 0, duration: 2 },
] };
const heroB: Hero = { id: 'b', name: 'B', role: 'attacker', hp: 90, attack: 18, speed: 20, starter: true, abilities: [basic(), { id: 'blast', label: 'Strahl', effect: 'damage', target: 'enemy', power: 100, cooldown: 0 }] };
const enemy: Hero = { id: 'e', name: 'E', role: 'attacker', hp: 40, attack: 10, speed: 10, abilities: [basic()] };

function config(overrides: Partial<SquadConfig> = {}): SquadConfig {
  return { title: 'Labor', roster_id: 'team', team_size: 6, heroes: [heroA, heroB], waves: [[enemy]], ...overrides };
}
const roster = (overrides: Partial<Roster> = {}): Roster => ({ levels: { a: 1, b: 1 }, team: ['a', 'b'], revision: 1, ...overrides });

// --- Grenzen: sechs Team- und Ausrüstungsplätze, zwölf Optionen bleiben ---
check('team_size 6 gültig', isSquadConfig(config()));
check('team_size 7 abgelehnt', !isSquadConfig(config({ team_size: 7 })));
check('Welle mit 7 Gegnern abgelehnt', !isSquadConfig(config({ waves: [[enemy, enemy, enemy, enemy, enemy, enemy, enemy]] })));
check('Roster mit 6 Mitgliedern gültig', isRoster({ levels: { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1 }, team: ['a', 'b', 'c', 'd', 'e', 'f'], revision: 1 }));
check('Roster mit 7 Mitgliedern abgelehnt', !isRoster({ levels: { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1, g: 1 }, team: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], revision: 1 }));
check('Bestehender Vierplatzstand bleibt lesbar', isRoster({ levels: { a: 1, b: 1 }, team: ['a', 'b'], revision: 3 }));

const items: Record<string, number> = { g0: 1, g1: 1, g2: 1, g3: 1, g4: 1, g5: 1, g6: 1 };
let prep = prepare(config(), undefined, {}, items, []);
for (let i = 0; i < MAX_GEAR_SLOTS; i++) prep = prepare(config(), prep?.roster, {}, prep![ 'items' ], [{ hero: 'a', kind: 'equip', slot: 's' + i, item: 'g' + i }]);
check('sechs Ausrüstungsplätze belegbar', !!prep && Object.keys(prep.roster.equipment?.['a'] ?? {}).length === MAX_GEAR_SLOTS);
const seventh = prepare(config(), prep?.roster, {}, { ...prep!['items'], g6: 1 }, [{ hero: 'a', kind: 'equip', slot: 's6', item: 'g6' }]);
check('kein siebter Ausrüstungsplatz', seventh === null);
const swapped = prepare(config(), prep?.roster, {}, prep!['items'], [{ hero: 'a', kind: 'unequip', slot: 's1' }]);
check('Ablegen gibt Gegenstand zurück', !!swapped && swapped.items['g1'] === (prep!['items']['g1'] ?? 0) + 1 && !swapped.roster.equipment?.['a']?.['s1']);
check('Statistik mit sechs Teilen', heroStats(heroA, 1, 1, Object.fromEntries(Array.from({ length: MAX_GEAR_SLOTS }, (_, i) => ['s' + i, 'g' + i]))).attack === 26);

// --- Profil tactics: Story ---
const partyTactics = { party: [{ hero: 'b', abilities: ['blast'] }, { hero: 'a', abilities: ['ward', 'hex'] }], once_per_encounter: ['hex'] };
const tacticsConfig = config({ team_size: 2, tactics: partyTactics });
check('tactics Party gültig', isSquadConfig(tacticsConfig));
check('tactics unbekannter Held abgelehnt', !isSquadConfig(config({ tactics: { party: [{ hero: 'x', abilities: [] }] } })));
check('tactics unbekannte Aktion abgelehnt', !isSquadConfig(config({ team_size: 2, tactics: { party: [{ hero: 'b', abilities: ['ward'] }] } })));
check('tactics Partei über Teamgröße abgelehnt', !isSquadConfig(config({ team_size: 1, tactics: { party: [{ hero: 'a', abilities: [] }, { hero: 'b', abilities: [] }] } })));
check('tactics ohne Partei abgelehnt', !isSquadConfig(config({ tactics: {} })));
check('Training ohne Partei gültig', isSquadConfig(config({ tactics: { training: true } })));
check('once_per_encounter fremder Aktion abgelehnt', !isSquadConfig(config({ team_size: 2, tactics: { party: [{ hero: 'a', abilities: [] }], once_per_encounter: ['blast'] } })));

const storyPrep = prepare(tacticsConfig, undefined, {}, {}, []);
check('Storybindung speichert die Besetzung nicht als Wunschteam um', !!storyPrep && JSON.stringify(storyPrep.roster.team) === JSON.stringify(['a', 'b']));
check('Storybindung kämpft in Partyreihenfolge', JSON.stringify(battleTeam(tacticsConfig, storyPrep!.roster, ['a', 'b'])) === JSON.stringify(['b', 'a']));
const recruit: Hero = { ...heroB, id: 'c', name: 'C', starter: false, fragment_item_id: 'frag', recruit_cost: 2 };
check('Storybindung verweigert fehlendes Parteimitglied', prepare(config({ team_size: 1, heroes: [heroA, recruit], tactics: { party: [{ hero: 'c', abilities: [] }] } }), undefined, {}, {}, []) === null);

const start = startBattle(tacticsConfig, storyPrep!.roster, ['a', 'b']);
check('Erste Figur ist die schnellste Partymitglied', start.order[0] === 'hero_a');
check('Grundattacke ist frei', legalMoves(tacticsConfig, start).some(m => m.ability === 'hit'));
check('Spezialaktion vor Ladung 100 gesperrt', !legalMoves(tacticsConfig, start).some(m => m.ability === 'blast' || m.ability === 'ward' || m.ability === 'hex'));
check('Auto wartet im Profil auf Eingabe', autoBattleMove(start, false, [], tacticsConfig) === null);
check('Unzulässiger Zug ändert nichts', play(tacticsConfig, start, { ability: 'blast', target: 'enemy_e' }) === null);
const firstEnemyTurn: Battle = { ...start, order: ['enemy_e', 'hero_a', 'hero_b'], cursor: 0 };
check('Gegner nutzt dieselben legalen Züge', autoBattleMove(firstEnemyTurn, false, [], tacticsConfig)?.target === 'hero_a');

const longEnemy: Hero = { ...enemy, hp: 400 };
const longConfig = config({ team_size: 2, waves: [[longEnemy]], tactics: { party: [{ hero: 'b', abilities: ['blast'] }, { hero: 'a', abilities: ['hex'] }], once_per_encounter: ['hex'] } });
const stepWith = (state: Battle, ability: string, chosen: SquadConfig) => {
  const move = legalMoves(chosen, state).find(v => v.ability === ability);
  return move ? play(chosen, state, move) : null;
};
let fight = startBattle(longConfig, roster({ levels: { a: 10, b: 10 } }));
let rounds = 0;
while (fight.status === 'playing' && rounds++ < 10) {
  const actor = fight.order[fight.cursor]!;
  const heroId = actor.startsWith('hero_') ? actor.slice(5) : null;
  if (heroId && !legalMoves(longConfig, fight).some(m => m.ability === 'blast' || m.ability === 'hex')) {
    const next = stepWith(fight, 'hit', longConfig); if (!next) break; fight = next; continue;
  }
  if (!heroId) { const move = autoBattleMove(fight, false, [], longConfig); const next = move ? play(longConfig, fight, move) : null; if (!next) break; fight = next; continue; }
  const special = legalMoves(longConfig, fight).find(m => m.ability === 'blast' || m.ability === 'hex');
  if (!special) break;
  const actorKey = actor;
  check('Spezialaktion ab Ladung 100 erlaubt', (fight.units.find(u => u.key === actorKey)?.charge ?? 0) >= 100);
  check('Fremde Spezialaktion bleibt gesperrt', actorKey === 'hero_b' ? !legalMoves(longConfig, fight).some(m => m.ability === 'hex') : !legalMoves(longConfig, fight).some(m => m.ability === 'blast'));
  const preview = previewMove(longConfig, fight, special);
  check('Vorschau liefert tatsächliche Wirkung', !!preview && (preview.damage > 0 || preview.shield > 0 || preview.healed > 0 || preview.blocked >= 0));
  const next = play(longConfig, fight, special);
  check('Spezialaktion leert Ladung', !!next && (next.units.find(u => u.key === actorKey)?.charge ?? 0) === 0);
  if (!next) break;
  fight = next;
}

// Einmal pro Begegnung
const onceConfig = config({ team_size: 1, waves: [[longEnemy]], tactics: { party: [{ hero: 'a', abilities: ['hex'] }], once_per_encounter: ['hex'] } });
let onceBattle = startBattle(onceConfig, roster({ levels: { a: 10, b: 10 }, team: ['a'] }), ['a']);
let onceRounds = 0;
let hexUsed = false;
while (onceBattle.status === 'playing' && onceRounds++ < 10) {
  const actor = onceBattle.order[onceBattle.cursor]!;
  if (actor === 'enemy_e') {
    const move = autoBattleMove(onceBattle, false, [], onceConfig); const next = move ? play(onceConfig, onceBattle, move) : null;
    if (!next) break; onceBattle = next; continue;
  }
  const hex = legalMoves(onceConfig, onceBattle).find(m => m.ability === 'hex');
  const next = hex ? play(onceConfig, onceBattle, hex) : stepWith(onceBattle, 'hit', onceConfig);
  if (!next) break;
  if (hex) { hexUsed = true; check('Einmalige Aktion wird verbraucht', (next.spent ?? []).includes('hex')); }
  onceBattle = next;
  if (hexUsed && onceBattle.status === 'playing') {
    // bis zur nächsten Ladung 100 laden und prüfen, dass hex erneut nicht angeboten wird
    let later = onceBattle; let guard = 0;
    while (later.status === 'playing' && guard++ < 6) {
      const actorNow = later.order[later.cursor]!;
      if (actorNow === 'enemy_e') { const move = autoBattleMove(later, false, [], onceConfig); const after = move ? play(onceConfig, later, move) : null; if (!after) break; later = after; continue; }
      const charged = (later.units.find(u => u.key === 'hero_a')?.charge ?? 0) >= 100;
      check('Verbrauchte Aktion bleibt auch geladen gesperrt', !charged || !legalMoves(onceConfig, later).some(m => m.ability === 'hex'));
      const after = stepWith(later, 'hit', onceConfig); if (!after) break; later = after;
    }
    break;
  }
}

// Training
const trainingConfig = config({ team_size: 2, tactics: { training: true } });
const trainPrep = prepare(trainingConfig, undefined, {}, {}, []);
check('Training erlaubt freie Auswahl aus eigenem Kader', JSON.stringify(battleTeam(trainingConfig, trainPrep!.roster, ['b'])) === JSON.stringify(['b']));
check('Training verweigert fremde Figur', battleTeam(trainingConfig, trainPrep!.roster, ['x']) === null);
check('Replay mit Partei liefert Sieg oder laufenden Kampf', (() => { const b = replay(tacticsConfig, roster({ levels: { a: 10, b: 10 }, team: ['a', 'b'] }), [{ ability: 'hit', target: 'enemy_e' }, { ability: 'hit', target: 'enemy_e' }], ['a', 'b']); return !!b; })());

// Bindung und Lesbarkeit der Sitzung
const binding = battleBinding(tacticsConfig);
check('Bindung unterscheidet Begegnung', binding !== battleBinding(config({ team_size: 2, tactics: { party: [{ hero: 'a', abilities: ['ward'] }, { hero: 'b', abilities: [] }] } })));
check('Sitzung mit Bindung lesbar', readSession(JSON.stringify({ purchases: [], team: ['a', 'b'], moves: [], started: false, auto: false, revision: 0, binding }))?.binding === binding);
check('Sitzung mit Team von sieben abgelehnt', readSession(JSON.stringify({ purchases: [], team: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], moves: [], started: false, auto: false, revision: 0 })) === null);

// --- Kaderfreischaltung im gemischten Profil ---
const world: any = {
  world_type: 'hero_rpg',
  hero_rpg: { roster_id: 'team', team_size: 2, heroes: [heroA, heroB], campaign_policy: { mode: 'mixed', roster_after_node: { map_id: 'karte', node_id: 'n02' } } },
  arc_overview: { stages: [{ map_id: 'karte', name: 'Kapitel' }] },
  maps: [{ id: 'karte', nodes: [{ id: 'n01', episode_ref: 'm01' }, { id: 'n02', episode_ref: 'm02' }, { id: 'n03', episode_ref: 'm03' }] }],
  economy: { resource: {}, item: {}, reward: {}, blueprint: {}, building: {}, medal: {}, mission: {
    m01: { optional: false, encounter: 'story', eventCount: 1, eventTypes: ['dialog'] },
    m02: { optional: false, encounter: 'story', eventCount: 1, eventTypes: ['dialog'] },
    m03: { optional: false, encounter: 'battle', eventCount: 1, eventTypes: ['squad_battle'] },
  } },
};
const rules = catalogRules(world);
check('Regeln tragen die Freischaltmission', rules.heroRpg?.rosterUnlocked === 'm02');
const baseSave: WorldSave = { state: { ...EMPTY_SAVEGAME_STATE, worldProgress: { ...EMPTY_SAVEGAME_STATE.worldProgress, releaseId: 'r1' } }, episodeId: null, nodeId: null };
const prepareAction = { id: 'p1', worldId: 'w', releaseId: 'r1', generation: baseSave.state.sync.generation, baseRevision: 0, atMs: 1, input: { type: 'hero_prepared' as const, expectedRevision: 0, team: ['a'], purchases: [] } };
const before = reduce(baseSave, prepareAction, rules);
check('Vor M02 wird Vorbereiten abgelehnt', 'error' in before && before.error === 'requirement', 'error' in before ? before.error + ' ' + before.path : '');
check('Vor M02 kein vorhandener Kader', !rosterReady(rules.heroRpg, baseSave.state.worldProgress));
const afterMission: WorldSave = { ...baseSave, state: { ...baseSave.state, worldProgress: { ...baseSave.state.worldProgress, completedMissions: ['m02'], rosterUnlocked: true } } };
const unlocked = reduce(afterMission, prepareAction, rules);
check('Nach M02 werden Startfiguren angelegt', !('error' in unlocked) && (unlocked.state.state.worldProgress.heroRosters?.['team']?.levels['a'] ?? 0) === 1);
const repeat = reduce(unlocked.state, { ...prepareAction, id: 'p2', input: { ...prepareAction.input, expectedRevision: 1 } }, rules);
check('Wiederholen erzeugt keine neuen Kopien', !('error' in repeat) && repeat.state.state.worldProgress.heroRosters?.['team']?.revision === 2 && Object.keys(repeat.state.state.worldProgress.heroRosters?.['team']?.levels ?? {}).length === 2);
const existingRoster: any = { ...baseSave.state.worldProgress, heroRosters: { team: { levels: { a: 1, b: 1 }, team: ['a', 'b'], revision: 1 } } };
check('Bestehender Kader bleibt trotz neuer Sperre zugänglich', rosterReady(rules.heroRpg, existingRoster) && isRosterUnlocked(world, world.hero_rpg, existingRoster, () => false));

if (failures > 0) process.exit(1);
console.log('PASS squad rules and campaign unlock probes');
