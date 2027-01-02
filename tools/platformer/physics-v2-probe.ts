// Neutrale Laborproben für Bewegungsprofil Version 2: Seil, Tragen, Ziehen, Griff, Stab.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseLevel, type Level } from '../../frontend/src/app/features/events/platformer/level';
import { startState, step, JUMP_SPEED, type PlatformerInput, type PlatformerState, type PlatformerEvent } from '../../frontend/src/app/features/events/platformer/physics';
import { PlatformerDynamicLayer } from '../../frontend/src/app/features/events/platformer/dynamic-layer';
import type { PlatformerPhysicsProfile } from '../../frontend/src/app/features/events/platformer/dynamic-profile';
import { createRapier2dBackend } from '../../frontend/src/app/services/physics/rapier-backend';
import * as solver from '../../frontend/node_modules/@dimforge/rapier2d-deterministic-compat/dist/rapier.mjs';

const backend = createRapier2dBackend(async () => solver);
const noArt = (): null => null;
interface Fixture { level: string[]; physics_profile: PlatformerPhysicsProfile }
const load = (name: string): Fixture => JSON.parse(readFileSync(new URL(`./v2/${name}.json`, import.meta.url), 'utf8')) as Fixture;
const neutral: PlatformerInput = { run: 0, isJumpHeld: false };
let failures = 0;
function check(label: string, ok: boolean, detail = ''): void {
  if (!ok) failures++;
  console.log(`${ok ? 'OK  ' : 'FEHL'} ${label}${detail ? ' — ' + detail : ''}`);
}

interface Lab { layer: PlatformerDynamicLayer; level: Level; profile: PlatformerPhysicsProfile }
async function create(name: string, mutate?: (profile: PlatformerPhysicsProfile) => PlatformerPhysicsProfile): Promise<Lab> {
  const fixture = load(name);
  const level = parseLevel(fixture.level);
  const profile = mutate ? mutate(fixture.physics_profile) : fixture.physics_profile;
  const layer = await PlatformerDynamicLayer.create(profile, level, noArt, undefined, backend);
  return { layer, level, profile };
}

interface Turn { state: PlatformerState; events: readonly PlatformerEvent[] }
function tick(layer: PlatformerDynamicLayer, state: PlatformerState, level: Level, input: PlatformerInput): Turn {
  const result = step(state, input, level, layer);
  layer.advance();
  return { state: result.state, events: result.events };
}
/** Zweiter Druck: Finger einen Takt hoch, dann neu drücken. */
function secondPress(layer: PlatformerDynamicLayer, state: PlatformerState, level: Level, aimX = 0, aimY = 0): Turn {
  const up = tick(layer, state, level, { ...neutral, aimX, aimY, contextHeld: false });
  return tick(layer, up.state, level, { ...neutral, aimX, aimY, contextHeld: true, contextPressed: true });
}
function bodyX(layer: PlatformerDynamicLayer, id: string): number {
  const view = layer.frame(1).props.find(prop => prop.spec.id === id);
  assert(view, 'missing prop ' + id);
  return view.pose.position.x;
}

async function swingLanding(layer: PlatformerDynamicLayer, level: Level, aimY: number, releaseXMin: number, releaseXMax: number, yMin: number, yMax: number): Promise<PlatformerState> {
  let state = startState(level);
  state = tick(layer, state, level, neutral).state;
  for (let i = 0; i < 40 && (state.isGrounded || state.x <= 3.4); i++) {
    state = tick(layer, state, level, { run: 1, runStrength: 1, isJumpHeld: true, aimX: 1, aimY: 0 }).state;
  }
  state = tick(layer, state, level, { ...neutral, aimX: 1, aimY, contextHeld: true, contextPressed: true }).state;
  assert.equal(state.motion?.mode, 'swing');
  let released = false;
  for (let i = 0; i < 400 && !released; i++) {
    state = tick(layer, state, level, { ...neutral, aimX: 1, aimY: 0, contextHeld: true }).state;
    if (state.velocityY > 1.5 && state.x >= releaseXMin && state.x <= releaseXMax && state.y > yMin && state.y < yMax) {
      state = secondPress(layer, state, level, 0, 0).state;
      released = state.motion === undefined;
    }
  }
  assert(released, 'release failed');
  for (let i = 0; i < 240 && !state.isGrounded; i++) state = tick(layer, state, level, neutral).state;
  return state;
}

async function tower(): Promise<void> {
  const { layer, level } = await create('tower');
  const first = await swingLanding(layer, level, -0.2, 11.5, 15, 0, 7.5);
  check('Turm: erster Anker trägt, Landung auf erstem Dach', first.isGrounded && first.y === 8, `x=${first.x.toFixed(2)} y=${first.y}`);
  assert.equal(first.y, 8);
  // Vom ersten Dach über a2 auf das zweite Dach (Zeile 11) und über a3 auf den Boden (Zeile 14).
  let state = first;
  for (let i = 0; i < 40 && (state.isGrounded || state.x <= 15.3); i++) state = tick(layer, state, level, { run: 1, runStrength: 1, isJumpHeld: true, aimX: 1, aimY: -0.4 }).state;
  state = tick(layer, state, level, { ...neutral, aimX: 1, aimY: -0.4, contextHeld: true, contextPressed: true }).state;
  assert.equal(state.motion?.anchorId, 'a2');
  let released = false;
  for (let i = 0; i < 400 && !released; i++) {
    state = tick(layer, state, level, { ...neutral, aimX: 1, aimY: 0, contextHeld: true }).state;
    if (state.velocityY > 1.5 && state.x >= 17.6 && state.x <= 20.4 && state.y > 5 && state.y < 10.5) {
      state = secondPress(layer, state, level).state; released = state.motion === undefined;
    }
  }
  assert(released);
  for (let i = 0; i < 200 && !state.isGrounded; i++) state = tick(layer, state, level, neutral).state;
  check('Turm: zweiter Anker trägt, Landung auf zweitem Dach', state.isGrounded && state.y === 11, `x=${state.x.toFixed(2)} y=${state.y}`);
  assert.equal(state.y, 11);
  for (let i = 0; i < 40 && (state.isGrounded || state.x <= 21.2); i++) state = tick(layer, state, level, { run: 1, runStrength: 1, isJumpHeld: true, aimX: 1, aimY: -0.2 }).state;
  state = tick(layer, state, level, { ...neutral, aimX: 1, aimY: -0.2, contextHeld: true, contextPressed: true }).state;
  assert.equal(state.motion?.anchorId, 'a3');
  released = false;
  for (let i = 0; i < 400 && !released; i++) {
    state = tick(layer, state, level, { ...neutral, aimX: 1, aimY: 0, contextHeld: true }).state;
    if (state.velocityY > 1.5 && state.x >= 22.2 && state.x <= 25 && state.y > 7 && state.y < 12) {
      state = secondPress(layer, state, level).state; released = state.motion === undefined;
    }
  }
  assert(released);
  for (let i = 0; i < 200 && !state.isGrounded; i++) state = tick(layer, state, level, neutral).state;
  check('Turm: dritter Anker trägt, Landung auf dem Boden', state.isGrounded && state.y === 14, `x=${state.x.toFixed(2)} y=${state.y}`);
  assert.equal(state.y, 14);
  let doorEvents = 0;
  for (let i = 0; i < 200 && !state.door; i++) {
    const turn = tick(layer, state, level, { run: 1, runStrength: 1, isJumpHeld: false, aimX: 1, aimY: 0 }); state = turn.state;
    doorEvents += turn.events.filter(event => event.kind === 'door').length;
  }
  check('Turm: Tür am Ende erreicht', state.door !== null && doorEvents >= 1, `x=${state.x.toFixed(2)}`);
  layer.checkpoint();
  const saved = layer.save();
  const rebuilt = await PlatformerDynamicLayer.create(layerProfile(layer), level, noArt, saved, backend, level.start);
  check('Turm: Replay baut gleichen Physikstand auf', rebuilt.save() === saved && rebuilt.frame(1).rope === undefined);
  rebuilt.dispose();
  layer.dispose();
}

function layerProfile(layer: PlatformerDynamicLayer): PlatformerPhysicsProfile {
  return (layer as unknown as { profile: PlatformerPhysicsProfile }).profile;
}

async function ropeRules(): Promise<void> {
  // Schneller Doppeltipp: höchstens eine Verbindung, kein Fehler, sauber gelöst.
  const { layer, level } = await create('tower');
  let state = startState(level);
  state = tick(layer, state, level, neutral).state;
  for (let i = 0; i < 40 && (state.isGrounded || state.x <= 3.4); i++) state = tick(layer, state, level, { run: 1, runStrength: 1, isJumpHeld: true, aimX: 1, aimY: 0 }).state;
  state = tick(layer, state, level, { ...neutral, aimX: 1, aimY: -0.2, contextHeld: true, contextPressed: true }).state;
  check('Seil: erster Druck verbindet', state.motion?.mode === 'swing');
  state = tick(layer, state, level, { ...neutral, aimX: 1, aimY: -0.2, contextHeld: true, contextPressed: true }).state;
  check('Seil: zweiter Druck auf gehaltenem Knopf löst nicht doppelt', state.motion?.mode === 'swing');
  const up = tick(layer, state, level, { ...neutral, contextHeld: false });
  state = tick(layer, up.state, level, { ...neutral, contextHeld: true, contextPressed: true }).state;
  check('Seil: Doppeltipp ergibt genau eine gelöste Verbindung', state.motion === undefined, `modus=${String(state.motion?.mode)}`);
  const joints = layer.frame(1).joints.filter(joint => joint.id === 'bind_rope');
  check('Seil: nach dem Lösen bleibt kein Seilgelenk zurück', joints.length === 0);
  layer.dispose();

  // Sichtlinie: Anker hinter einem festen Block ist nicht wählbar.
  const blockedLab = await create('tower');
  let blocked = startState(blockedLab.level);
  blocked = tick(blockedLab.layer, blocked, blockedLab.level, neutral).state;
  // Auf dem Boden unter dem zweiten Dach (Spalten 17–20, Zeile 11): a3 liegt hinter dem Dach.
  blocked = { ...blocked, x: 19.5, y: 14, isGrounded: true, velocityX: 0, velocityY: 0 };
  const press = tick(blockedLab.layer, blocked, blockedLab.level, { ...neutral, aimX: 1, aimY: -0.5, contextHeld: true, contextPressed: true });
  check('Seil: blockierte Sichtlinie verhindert die Bindung', press.state.motion === undefined && blockedLab.layer.frame(1).rope === undefined);
  blockedLab.layer.dispose();

  // Bewegung eines Trägers: der Aufzug zieht die Figur mit, das Seil bleibt gespannt.
  const carryLab = await create('tower');
  let carried = startState(carryLab.level);
  carried = tick(carryLab.layer, carried, carryLab.level, neutral).state;
  carried = { ...carried, x: 3.5, y: 14, isGrounded: true, velocityX: 0, velocityY: 0 };
  carried = tick(carryLab.layer, carried, carryLab.level, { ...neutral, aimX: 0, aimY: -1, contextHeld: true, contextPressed: true }).state;
  check('Träger: Anker am bewegten Aufzug verbunden', carried.motion?.anchorId === 'mitfahrer' && carried.motion?.mode === 'swing');
  const startY = carried.y;
  let maxRise = 0;
  let maxStretch = 0;
  for (let i = 0; i < 150; i++) {
    carried = tick(carryLab.layer, carried, carryLab.level, { ...neutral, aimY: -1, contextHeld: true }).state;
    maxRise = Math.max(maxRise, startY - carried.y);
    const view = carryLab.layer.frame(1).rope;
    if (view) {
      const anchor = view.anchor; const player = view.hand;
      maxStretch = Math.max(maxStretch, Math.hypot(anchor.x - player.x, anchor.y - player.y) * 0.5);
    }
  }
  check('Träger: bewegter Griff trägt die Figur mit', maxRise > 0.8, `angehoben=${maxRise.toFixed(2)} Kacheln`);
  check('Träger: Seil bleibt unter Zug innerhalb der Länge', maxStretch < 3.4, `max=${maxStretch.toFixed(2)} m`);
  carryLab.layer.dispose();
}

async function ropeEnergy(): Promise<void> {
  const { layer, level } = await create('tower');
  let state = startState(level);
  state = tick(layer, state, level, neutral).state;
  for (let i = 0; i < 40 && (state.isGrounded || state.x <= 3.4); i++) state = tick(layer, state, level, { run: 1, runStrength: 1, isJumpHeld: true, aimX: 1, aimY: 0 }).state;
  state = tick(layer, state, level, { ...neutral, aimX: 1, aimY: -0.2, contextHeld: true, contextPressed: true }).state;
  // Einmal anschwingen, danach ohne Eingabe am ruhenden Anker pendeln.
  for (let i = 0; i < 14; i++) state = tick(layer, state, level, { ...neutral, aimX: 1, aimY: 0, contextHeld: true }).state;
  const speeds: number[] = [];
  for (let i = 0; i < 600; i++) {
    state = tick(layer, state, level, { ...neutral, contextHeld: true }).state;
    speeds.push(Math.hypot(state.velocityX, state.velocityY));
  }
  const early = Math.max(...speeds.slice(60, 180));
  const late = Math.max(...speeds.slice(420, 600));
  check('Schwung: ohne Eingabe wächst die Geschwindigkeit nicht von Umlauf zu Umlauf', late <= early * 1.02 + 0.05, `früh=${early.toFixed(2)} spät=${late.toFixed(2)}`);
  layer.dispose();
}

async function pullLoad(): Promise<void> {
  const heavy = await create('tower');
  const light = await create('tower', (profile) => {
    assert(profile.version === 2);
    const world = { ...profile.world, bodies: profile.world.bodies.map(body => body.id === 'load' ? { ...body, material: 'wood' } : body) };
    return { ...profile, world };
  });
  const run = async (lab: Lab): Promise<{ moved: number; displacement: number; stopped: number; pulledPlayer: boolean }> => {
    let state = startState(lab.level);
    state = tick(lab.layer, state, lab.level, neutral).state;
    // Neben der Last auf dem Boden stehen, links von ihr.
    state = { ...state, x: 15, y: 14, isGrounded: true, velocityX: 0, velocityY: 0 };
    const startLoad = bodyX(lab.layer, 'load');
    state = tick(lab.layer, state, lab.level, { ...neutral, aimX: -1, aimY: 0, contextHeld: true, contextPressed: true }).state;
    assert.equal(state.motion?.mode, 'pull');
    for (let i = 0; i < 30; i++) state = tick(lab.layer, state, lab.level, { ...neutral, aimX: -1, aimY: 0, contextHeld: true }).state;
    const midLoad = bodyX(lab.layer, 'load');
    // Loslassen stoppt die Zugkraft; die Last bleibt liegen.
    const released = tick(lab.layer, state, lab.level, { ...neutral, contextHeld: false });
    for (let i = 0; i < 30; i++) state = tick(lab.layer, released.state, lab.level, { ...neutral, contextHeld: false }).state;
    const stoppedLoad = bodyX(lab.layer, 'load');
    const loadView = lab.layer.frame(1).props.find(prop => prop.spec.id === 'load'); const finalSpeed = loadView ? Math.hypot(loadView.pose.velocity.x, loadView.pose.velocity.y) : 99; return { moved: midLoad - startLoad, displacement: stoppedLoad - midLoad, stopped: finalSpeed, pulledPlayer: state.x < 15 };
  };
  const heavyRun = await run(heavy);
  const lightRun = await run(light);
  check('Zuglast: Halten zieht die schwere Last', heavyRun.moved > 0.05, `bewegt=${heavyRun.moved.toFixed(2)} m`);
  check('Zuglast: leichte Last folgt weiter als schwere', lightRun.moved > heavyRun.moved * 1.2, `leicht=${lightRun.moved.toFixed(2)} schwer=${heavyRun.moved.toFixed(2)}`);
  check('Zuglast: Loslassen stoppt die Kraft', heavyRun.stopped < 0.05 && lightRun.stopped < 0.05, `v=${heavyRun.stopped.toFixed(3)}/${lightRun.stopped.toFixed(3)}`);
  check('Zuglast: Gegenkraft zieht die Figur zur Last', heavyRun.pulledPlayer);
  heavy.layer.dispose(); light.layer.dispose();
}

async function climbLadder(): Promise<void> {
  const { layer, level } = await create('tower');
  let state = startState(level);
  state = tick(layer, state, level, neutral).state;
  state = { ...state, x: 2, y: 14, isGrounded: true, velocityX: 0, velocityY: 0 };
  state = tick(layer, state, level, { ...neutral, aimX: 0, aimY: -1 }).state;
  check('Griff: Leiter nur bei Aufwärtsrichtung genommen', state.motion?.mode === 'climb', `modus=${String(state.motion?.mode)}`);
  const startY = state.y;
  for (let i = 0; i < 90; i++) state = tick(layer, state, level, { ...neutral, aimX: 0, aimY: -1 }).state;
  check('Klettern: Aufstieg ohne Ausdauer bis zum Griffende', startY - state.y >= 3.9 && state.motion?.mode === 'climb', `hoch=${(startY - state.y).toFixed(2)} Kacheln`);
  const before = state;
  const jump = tick(layer, state, level, { ...neutral, aimX: 0, aimY: -1, isJumpHeld: true });
  check('Klettern: Sprung verlässt den Griff mit Sprunggeschwindigkeit', jump.state.motion === undefined && jump.state.velocityY === -JUMP_SPEED && before.motion?.mode === 'climb');
  layer.dispose();
}

async function stairsAscent(): Promise<void> {
  const { layer, level } = await create('tower');
  let state = startState(level);
  state = tick(layer, state, level, neutral).state;
  state = { ...state, x: 6.7, y: 14, isGrounded: true, velocityX: 0, velocityY: 0 };
  const jumpTo = async (direction: -1 | 1, expectedY: number, moveTicks = 120): Promise<void> => {
    state = tick(layer, state, level, neutral).state;
    for (let i = 0; i < 120; i++) {
      const drive = i < moveTicks ? direction : 0;
      state = tick(layer, state, level, { run: drive, runStrength: Math.abs(drive), isJumpHeld: true, aimX: drive, aimY: 0 }).state;
      if (state.isGrounded && Math.abs(state.y - expectedY) < 1e-6) return;
      if (state.isGrounded && i > 6) return;
    }
  };
  // Start auf dem Boden: Sprung auf die erste Stufe links (Zeile 11), dann rechts (Zeile 8), links (Zeile 5), rechts aufs Startpodest (Zeile 4).
  await jumpTo(-1, 11);
  check('Aufstieg ohne Seil: erste Stufe', state.isGrounded && state.y === 11, `x=${state.x.toFixed(2)} y=${state.y}`);
  await jumpTo(1, 8);
  check('Aufstieg ohne Seil: zweite Stufe', state.isGrounded && state.y === 8, `x=${state.x.toFixed(2)} y=${state.y}`);
  await jumpTo(-1, 5);
  check('Aufstieg ohne Seil: dritte Stufe', state.isGrounded && state.y === 5, `x=${state.x.toFixed(2)} y=${state.y}`);
  await jumpTo(-1, 4, 12);
  check('Aufstieg ohne Seil: zurück auf dem Startpodest', state.isGrounded && state.y === 4, `x=${state.x.toFixed(2)} y=${state.y}`);
  layer.dispose();
}

async function staffBrace(): Promise<void> {
  const assist = await create('staff-brace');
  let state = startState(assist.level);
  state = tick(assist.layer, state, assist.level, neutral).state;
  state = tick(assist.layer, state, assist.level, { ...neutral, contextHeld: true, contextPressed: true }).state;
  check('Stab: Stütze am markierten Boden verbunden', state.motion?.mode === 'staff_brace' && state.motion.anchorId === 'boden');
  for (let i = 0; i < 120; i++) {
    state = tick(assist.layer, state, assist.level, { ...neutral, contextHeld: false }).state;
  }
  const view = assist.layer.frame(1).staff?.[0];
  check('Stab: Balancehilfe hält den Stab aufrecht', state.motion?.mode === 'staff_brace' && view !== undefined && Math.abs(view.rotation) < 0.2, `winkel=${view?.rotation.toFixed(3)}`);
  // Vertikal Länge ändern über den begrenzten Motor.
  let state2 = state;
  for (let i = 0; i < 90; i++) {
    state2 = tick(assist.layer, state2, assist.level, { ...neutral, contextHeld: false, aimY: -1 }).state;
  }
  const extended = assist.layer.frame(1).staff?.[0];
  const lengthOf = (entry: { top: { x: number; y: number }; bottom: { x: number; y: number } } | undefined): number => entry ? Math.hypot(entry.bottom.x - entry.top.x, entry.bottom.y - entry.top.y) * 0.5 : 0;
  check('Stab: Motor ändert die Länge begrenzt', lengthOf(extended) > lengthOf(view) + 0.05 && lengthOf(extended) <= 2.0 + 0.4 + 0.05, `${lengthOf(view).toFixed(2)} -> ${lengthOf(extended).toFixed(2)} m`);
  // Sprung löst mit Griffgeschwindigkeit.
  const beforeJump = state2;
  const jumped = tick(assist.layer, state2, assist.level, { ...neutral, contextHeld: false, isJumpHeld: true });
  check('Stab: Sprung löst die Stütze mit Geschwindigkeit', beforeJump.motion?.mode === 'staff_brace' && jumped.state.motion === undefined && jumped.state.velocityY < -8, `vy=${jumped.state.velocityY.toFixed(2)}`);
  assist.layer.dispose();

  // Offener Stab ohne Hilfe kippt bei seitlicher Neigung und löst am Winkelgrenzwert.
  const open = await create('staff-brace', (profile) => {
    assert(profile.version === 2 && profile.movement.staff);
    return { ...profile, movement: { ...profile.movement, staff: { ...profile.movement.staff, balance_torque: 0, tilt_limit: 0.08 } } };
  });
  let tipped = startState(open.level);
  tipped = tick(open.layer, tipped, open.level, neutral).state;
  tipped = tick(open.layer, tipped, open.level, { ...neutral, contextHeld: true, contextPressed: true }).state;
  assert.equal(tipped.motion?.mode, 'staff_brace');
  let maxTilt = 0;
  let releasedAt = -1;
  for (let i = 0; i < 240; i++) {
    tipped = tick(open.layer, tipped, open.level, { ...neutral, contextHeld: false, aimX: 0.6, aimY: 0 }).state;
    const staff = open.layer.frame(1).staff?.[0];
    if (staff) maxTilt = Math.max(maxTilt, Math.abs(staff.rotation));
    if (tipped.motion === undefined) { releasedAt = i; break; }
  }
  check('Stab: offener Stab kippt ohne Hilfe und löst am Grenzwinkel', releasedAt >= 0 && maxTilt > 0.05, `freigegeben bei Takt ${releasedAt}, max=${maxTilt.toFixed(2)}`);
  open.layer.dispose();
}

async function staffPush(): Promise<void> {
  const free = await create('staff-push');
  let state = startState(free.level);
  state = tick(free.layer, state, free.level, neutral).state;
  const startPlayer = state.x;
  const startLoad = bodyX(free.layer, 'last_frei');
  state = tick(free.layer, state, free.level, { ...neutral, aimX: 1, aimY: 0, contextHeld: true, contextPressed: true }).state;
  check('Stab: Druckmodus ohne Bodenbindung gestartet', state.motion?.mode === 'staff_push');
  for (let i = 0; i < 90; i++) {
    state = tick(free.layer, state, free.level, { ...neutral, aimX: 1, aimY: 0, contextHeld: true }).state;
  }
  const pushedLoad = bodyX(free.layer, 'last_frei');
  check('Stab: fährt nur beim Halten aus und drückt die freie Last', pushedLoad - startLoad > 0.25, `Last=${(pushedLoad - startLoad).toFixed(2)} m`);
  // Einfahren zieht keine Last mit.
  let retract = state;
  for (let i = 0; i < 160 && retract.motion?.mode === 'staff_push'; i++) {
    retract = tick(free.layer, retract, free.level, { ...neutral, aimX: 1, aimY: 0, contextHeld: false }).state;
  }
  const afterRetract = bodyX(free.layer, 'last_frei');
  check('Stab: Einfahren zieht die Last nicht zurück', afterRetract - pushedLoad > -0.02, `nach=${(afterRetract - pushedLoad).toFixed(3)} m`);
  check('Stab: Druckmodus endet nach dem Einfahren', retract.motion === undefined);
  void startPlayer;
  free.layer.dispose();

  // Fixierte Last drückt die Figur zurück.
  const fixed = await create('staff-push');
  let blocked = startState(fixed.level);
  blocked = tick(fixed.layer, blocked, fixed.level, neutral).state;
  blocked = { ...blocked, x: 8.8, y: 14, isGrounded: true, velocityX: 0, velocityY: 0 };
  const blockX = bodyX(fixed.layer, 'last_fest');
  blocked = tick(fixed.layer, blocked, fixed.level, { ...neutral, aimX: 1, aimY: 0, contextHeld: true, contextPressed: true }).state;
  const playerStart = blocked.x;
  for (let i = 0; i < 90; i++) blocked = tick(fixed.layer, blocked, fixed.level, { ...neutral, aimX: 1, aimY: 0, contextHeld: true }).state;
  check('Stab: fixierte Last bleibt stehen und drückt die Figur zurück', Math.abs(bodyX(fixed.layer, 'last_fest') - blockX) < 0.001 && blocked.x < playerStart - 0.05, `Figur=${(blocked.x - playerStart).toFixed(2)} Kacheln`);
  fixed.layer.dispose();

  // Decke begrenzt den Hub, die Spitze stoppt am Kontakt.
  const ceiling = await create('staff-push');
  let up = startState(ceiling.level);
  up = tick(ceiling.layer, up, ceiling.level, neutral).state;
  up = tick(ceiling.layer, up, ceiling.level, { ...neutral, aimX: 0, aimY: -1, contextHeld: true, contextPressed: true }).state;
  for (let i = 0; i < 120; i++) up = tick(ceiling.layer, up, ceiling.level, { ...neutral, aimX: 0, aimY: -1, contextHeld: true }).state;
  const ceilingStaff = ceiling.layer.frame(1).staff?.[0];
  const ceilingLength = ceilingStaff ? Math.hypot(ceilingStaff.bottom.x - ceilingStaff.top.x, ceilingStaff.bottom.y - ceilingStaff.top.y) * 0.5 : 0;
  check('Stab: Decke begrenzt den Hub der Spitze', ceilingLength < 2.4 - 0.05, `länge=${ceilingLength.toFixed(2)} m statt voll 2.4`);
  check('Stab: blockierte Spitze stoppt, ohne den Zustand zu sprengen', up.motion?.mode === 'staff_push' || up.motion === undefined);
  ceiling.layer.dispose();
}

async function roofVariants(): Promise<void> {
  for (const [name, graphic] of [['roofs-figure', 'hair'], ['roofs-stick', 'yoyo']] as const) {
    const lab = await create(name);
    const first = await swingLanding(lab.layer, lab.level, -0.2, 11.5, 15, 0, 7.5);
    check(`Dach ${name}: erster Anker trägt und landet auf dem Dach`, first.isGrounded && first.y === 8, `y=${first.y}`);
    lab.layer.dispose();
    const graphics = await create(name);
    let state = startState(graphics.level);
    state = tick(graphics.layer, state, graphics.level, neutral).state;
    for (let i = 0; i < 40 && (state.isGrounded || state.x <= 3.4); i++) state = tick(graphics.layer, state, graphics.level, { run: 1, runStrength: 1, isJumpHeld: true, aimX: 1, aimY: 0 }).state;
    state = tick(graphics.layer, state, graphics.level, { ...neutral, aimX: 1, aimY: -0.2, contextHeld: true, contextPressed: true }).state;
    check(`Dach ${name}: gleiches Seilprofil mit Grafik ${graphic}`, graphics.layer.frame(1).rope?.graphic === graphic);
    graphics.layer.dispose();
    const pull = await create(name);
    let loadState = startState(pull.level);
    loadState = tick(pull.layer, loadState, pull.level, neutral).state;
    loadState = { ...loadState, x: 15, y: 14, isGrounded: true, velocityX: 0, velocityY: 0 };
    const startLoad = bodyX(pull.layer, 'load');
    loadState = tick(pull.layer, loadState, pull.level, { ...neutral, aimX: -1, aimY: 0, contextHeld: true, contextPressed: true }).state;
    for (let i = 0; i < 30; i++) loadState = tick(pull.layer, loadState, pull.level, { ...neutral, aimX: -1, aimY: 0, contextHeld: true }).state;
    const moved = bodyX(pull.layer, 'load') - startLoad;
    check(`Dach ${name}: Zuglast folgt dem Halten`, moved > 0.05, `bewegt=${moved.toFixed(2)} m`);
    pull.layer.dispose();
  }
}

async function main(): Promise<void> {
  await tower();
  await ropeRules();
  await ropeEnergy();
  await pullLoad();
  await climbLadder();
  await stairsAscent();
  await staffBrace();
  await staffPush();
  await roofVariants();
  console.log(failures === 0 ? 'ALLE PRÜFUNGEN BESTANDEN' : `${failures} Prüfungen gescheitert`);
  if (failures > 0) process.exitCode = 1;
}
await main();
