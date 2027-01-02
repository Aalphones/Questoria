// Neutrale Laborproben für Paket 4: Platten, Ausgangsalternativen, einklemmende Tür,
// Gelenkbruch, gemeinsame Wasserfläche, Schwimmen, schwimmendes Holz, Verfolgung und Begleitung.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseLevel, type Level } from '../../frontend/src/app/features/events/platformer/level';
import { startState, step as physicsStep, type PlatformerInput, type PlatformerState } from '../../frontend/src/app/features/events/platformer/physics';
import { PlatformerDynamicLayer } from '../../frontend/src/app/features/events/platformer/dynamic-layer';
import type { PlatformerPhysicsProfile } from '../../frontend/src/app/features/events/platformer/dynamic-profile';
import { FluidZone, advanceThreatClock, entersSwimming, scaledWarningTicks } from '../../frontend/src/app/features/events/platformer/fluid-zone';
import { PursuitGraph, PursuitScheduler, buildPursuitGraph, guardHeadStart, stepCompanion, stepPursuer, hasSight, type PursuerAgent } from '../../frontend/src/app/features/events/platformer/pursuit';
import { createPursuitState, pursuitTarget, stepPursuit } from '../../frontend/src/app/features/events/hazards/pursuit-state';
import { advanceWarning, createWarningWindow, isWarningActive, warningLead } from '../../frontend/src/app/features/events/hazards/warning-window';
import { sampleWater, sampleWaterYDown } from '../../frontend/src/app/services/physics/water-surface';
import { createRapier2dBackend } from '../../frontend/src/app/services/physics/rapier-backend';
import * as solver from '../../frontend/node_modules/@dimforge/rapier2d-deterministic-compat/dist/rapier.mjs';

const backend = createRapier2dBackend(async () => solver);
const noArt = (): null => null;
interface Fixture { level: string[]; physics_profile: PlatformerPhysicsProfile }
const load = (name: string): Fixture => JSON.parse(readFileSync(new URL(`./v3/${name}.json`, import.meta.url), 'utf8')) as Fixture;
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
function tick(layer: PlatformerDynamicLayer, state: PlatformerState, input: PlatformerInput): PlatformerState {
  const result = physicsStep(state, input, levelOf(layer), layer);
  layer.advance();
  return result.state;
}
function levelOf(layer: PlatformerDynamicLayer): Level {
  return (layer as unknown as { level: Level }).level;
}
function layerProfile(layer: PlatformerDynamicLayer): PlatformerPhysicsProfile {
  return (layer as unknown as { profile: PlatformerPhysicsProfile }).profile;
}
function woodPose(layer: PlatformerDynamicLayer): { x: number; y: number } {
  const view = layer.frame(1).props.find(prop => prop.spec.id === 'wood');
  assert(view, 'wood body missing');
  return view.pose.position;
}

async function switchesAndAlternatives(): Promise<void> {
  // Senkrechte Platte rastet ein: unterer Weg über die Platte allein öffnet den Ausgang.
  {
    const { layer, level } = await create('flood-switch');
    let state = startState(level);
    for (let i = 0; i < 20; i++) state = tick(layer, state, neutral);
    check('R11 Alternative 1: Ausgang zunächst gesperrt', layer.frame(1).canExit === false);
    let guard = 0;
    while (state.x < 13.2 && guard++ < 400) state = tick(layer, state, { run: 1, runStrength: 1, aimX: 1, isJumpHeld: false });
    const onPlate = layer.switchStates();
    check('R11 Platte rastet ein (latch) bei Kontakt', onPlate['plate_latch'] === true && layer.frame(1).plates?.['plate_latch'] === true, `x=${state.x.toFixed(2)}`);
    for (let i = 0; i < 30; i++) state = tick(layer, state, neutral);
    check('R11 Ausgang über Platten-Alternative erfüllt', layer.frame(1).canExit === true, JSON.stringify(layer.frame(1).exits));
    layer.dispose();
  }
  // Oberer Weg: eigener Zielsensor über dem Boden; Platte bleibt unberührt.
  {
    const { layer, level } = await create('flood-switch');
    let state = startState(level);
    let solved = false;
    let touchedPlate = false;
    for (let jumpAt = 0; jumpAt < 24 && !solved; jumpAt++) {
      layer.dispose();
      const fresh = await create('flood-switch');
      const l = fresh.layer;
      const lv = fresh.level;
      let s = startState(lv);
      for (let t = 0; t < 100 && !solved; t++) {
        const jumping = t >= jumpAt && t < jumpAt + 40;
        s = tick(l, s, { run: 1, runStrength: 1, aimX: 1, isJumpHeld: jumping });
        if (l.switchStates()['plate_latch']) touchedPlate = true;
        if (l.frame(1).canExit) solved = true;
      }
      if (solved) {
        check('R11 Alternative 2: oberer Zielsensor löst ohne Platte', !touchedPlate && l.frame(1).canExit === true, `jumpAt=${jumpAt}`);
      }
      if (l !== layer) l.dispose();
    }
    check('R11 oberer Weg aus demselben Start erreichbar', solved);
    void state;
    layer.dispose();
  }
  // Momentane Platte gilt nur während Kontakt.
  {
    const { layer, level } = await create('flood-momentary');
    let state = startState(level);
    let guard = 0;
    while (state.x < 13.2 && guard++ < 400) state = tick(layer, state, { run: 1, runStrength: 1, aimX: 1, isJumpHeld: false });
    const touching = layer.frame(1).canExit === true && layer.switchStates()['plate_momentary'] === true;
    for (let i = 0; i < 140; i++) state = tick(layer, state, { run: -1, runStrength: 1, aimX: -1, isJumpHeld: false });
    check('R11 Platte momentary: nur bei Kontakt aktiv, danach wieder gesperrt', touching && layer.switchStates()['plate_momentary'] === false && layer.frame(1).canExit === false, `x=${state.x.toFixed(2)}`);
    layer.dispose();
  }
}

async function seesawAndCounterweight(): Promise<void> {
  const fixture = load('flood-switch');
  const profile = cloneProfile(fixture.physics_profile) as PlatformerPhysicsProfile & { version: 2 };
  assert.equal(profile.version, 2);
  profile.world.bodies.push(
    { id: 'seesaw_post', kind: 'static', position: { x: 2, y: 2 }, rotation: 0, shape: { kind: 'circle', radius: 0.06 }, material: 'stone' },
    { id: 'seesaw_plank', kind: 'dynamic', position: { x: 2, y: 2 }, rotation: 0, shape: { kind: 'box', half: { x: 0.6, y: 0.08 } }, material: 'wood' },
    { id: 'counterweight', kind: 'dynamic', position: { x: 7.5, y: 2.5 }, rotation: 0, shape: { kind: 'box', half: { x: 0.15, y: 0.15 } }, material: 'stone' }
  );
  profile.world.joints.push(
    { id: 'seesaw_hinge', kind: 'hinge', a: 'seesaw_post', b: 'seesaw_plank', anchorA: { x: 0, y: 0 }, anchorB: { x: 0, y: 0 }, limits: [-0.4, 0.4] },
    { id: 'counter_slider', kind: 'slider', a: 'seesaw_post', b: 'counterweight', anchorA: { x: 5.5, y: 0.5 }, anchorB: { x: 0, y: 0 }, axis: { x: 0, y: 1 }, limits: [-1, 1] }
  );
  profile.art.push({ body: 'seesaw_post', sprite: 'lab-wippe-punkt.webp' }, { body: 'seesaw_plank', sprite: 'lab-wippe.webp' }, { body: 'counterweight', sprite: 'lab-gegengewicht.webp' });
  profile.grips.push({ id: 'mitfahrer', kind: 'moving', direction: 'any', reach: 1.5, body: 'door', local: { x: 0, y: 0 } });
  const level = parseLevel(fixture.level);
  const layer = await PlatformerDynamicLayer.create(profile, level, noArt, undefined, backend);
  const state = startState(level);
  let current = tick(layer, state, neutral);
  for (let i = 0; i < 8; i++) current = tick(layer, current, neutral);
  const ids = layer.frame(1).props.map(prop => prop.spec.id);
  check('Wippe am Drehgelenk, Gegengewicht am Schieber und beweglicher Griff sind gültig und laufen', ids.includes('seesaw_plank') && ids.includes('counterweight') && layer.activeJointIds().includes('seesaw_hinge') && layer.activeJointIds().includes('counter_slider'));
  layer.dispose();
}

function cloneProfile(value: PlatformerPhysicsProfile): PlatformerPhysicsProfile {
  return JSON.parse(JSON.stringify(value)) as PlatformerPhysicsProfile;
}

async function doorPinch(): Promise<void> {
  const { layer, level } = await create('flood-switch');
  const base = startState(level);
  const inside: PlatformerState = { ...base, x: 5.6, y: 8, isGrounded: true, velocityX: 0, velocityY: 0 };
  layer.controlStep(inside, neutral, level);
  layer.advance();
  const held = layer.pathPhases()['door_path'] ?? 0;
  for (let i = 0; i < 12; i++) {
    layer.controlStep(inside, neutral, level);
    layer.advance();
  }
  const stillHeld = layer.pathPhases()['door_path'] ?? 0;
  const heldDoorX = layer.frame(1).props.find(prop => prop.spec.id === 'door')?.pose.position.x ?? 0;
  check('Bewegte Tür hält vor eingeklemmter Figur an', held === stillHeld && Math.abs(heldDoorX - 2.4) < 1e-6, `phase=${stillHeld.toFixed(3)} x=${heldDoorX.toFixed(3)}`);
  const away: PlatformerState = { ...base, x: 1.2, y: 8, isGrounded: true, velocityX: 0, velocityY: 0 };
  for (let i = 0; i < 20; i++) {
    layer.controlStep(away, neutral, level);
    layer.advance();
  }
  const moved = layer.pathPhases()['door_path'] ?? 0;
  const doorX = layer.frame(1).props.find(prop => prop.spec.id === 'door')?.pose.position.x ?? 0;
  check('Tür läuft nach Verlassen weiter', moved > stillHeld && doorX > 2.4, `phase=${moved.toFixed(3)} x=${doorX.toFixed(2)}`);
  layer.dispose();
}

async function fractureAndRestore(): Promise<void> {
  const profile = load('flood-switch').physics_profile as PlatformerPhysicsProfile & { version: 2 };
  assert.equal(profile.version, 2);
  const jointId = profile.world.joints[0]?.id;
  assert(jointId);
  // Direkter Physikkern: Bruch einmalig, Wiederholung harmlos, Restore konsistent.
  const spec = { version: 1 as const, dimension: 2 as const, gravity: { x: 0, y: 0 }, materials: [{ id: 'm', density: 1, friction: 0.5, restitution: 0 }],
    bodies: [
      { id: 'anchor', kind: 'static' as const, position: { x: 0, y: 0 }, rotation: 0, shape: { kind: 'circle' as const, radius: 0.1 }, material: 'm' },
      { id: 'arm', kind: 'dynamic' as const, position: { x: 1, y: 0 }, rotation: 0, shape: { kind: 'box' as const, half: { x: 0.5, y: 0.1 } }, material: 'm' },
      { id: 'arm2', kind: 'dynamic' as const, position: { x: 0, y: 1 }, rotation: 0, shape: { kind: 'box' as const, half: { x: 0.2, y: 0.2 } }, material: 'm' }
    ],
    joints: [
      { id: 'j1', kind: 'hinge' as const, a: 'anchor', b: 'arm', anchorA: { x: 0, y: 0 }, anchorB: { x: -0.5, y: 0 } },
      { id: 'j2', kind: 'rope' as const, a: 'anchor', b: 'arm2', anchorA: { x: 0, y: 0 }, anchorB: { x: 0, y: 0 }, length: 1 }
    ] };
  const world = await backend.create(spec, 'profile');
  const before = world.checkpoint();
  world.step();
  assert.equal(world.step([{ kind: 'jointBreak', joint: 'j1' }]).joints.length, 1);
  const after = world.step([{ kind: 'jointBreak', joint: 'j1' }, { kind: 'jointBreak', joint: 'j1' }]);
  check('Bruch entfernt Gelenk einmalig, Wiederholung dupliziert nicht', after.joints.length === 1 && after.joints[0]?.id === 'j2');
  world.restoreCheckpoint(before);
  const restored = world.step();
  check('Restore rekonstruiert vorhandene Gelenke mit Kennungen', restored.joints.length === 2 && restored.joints.map(j => j.id).sort().join(',') === 'j1,j2');
  world.step([{ kind: 'jointBreak', joint: 'j1' }]);
  check('Bruch nach Restore erneut genau einmal', world.step().joints.length === 1);
  world.dispose();

  const { layer, level } = await create('flood-switch');
  let state = startState(level);
  for (let i = 0; i < 10; i++) state = tick(layer, state, neutral);
  check('Gelenk vor Bruch aktiv', layer.activeJointIds().includes(jointId));
  layer.checkpoint();
  for (let i = 0; i < 25; i++) state = tick(layer, state, neutral);
  check('Bruch bei at_tick gibt Gelenk frei', layer.brokenJointIds().includes('plank_break') && !layer.activeJointIds().includes(jointId), `tick=${(layer as unknown as { world: { tick: number } }).world.tick}`);
  const saved = layer.save();
  const rebuilt = await PlatformerDynamicLayer.create(layerProfile(layer), level, noArt, saved, backend, level.start);
  check('Neuladen nach Bruch: gleicher Stand, kein doppeltes Gelenk', rebuilt.save() === saved && !rebuilt.activeJointIds().includes(jointId) && rebuilt.frame(1).props.length === layer.frame(1).props.length);
  rebuilt.dispose();
  layer.restore();
  check('Checkpoint vor Bruch stellt Gelenk wieder her', layer.activeJointIds().includes(jointId) && layer.brokenJointIds().length === 0);
  for (let i = 0; i < 25; i++) state = tick(layer, state, neutral);
  check('Bruch nach Restore wieder einmalig', layer.brokenJointIds().includes('plank_break') && layer.activeJointIds().filter(id => id === jointId).length === 0);
  layer.dispose();
}

async function waterAndSwimmer(): Promise<void> {
  const fixture = load('flood-switch');
  const profile = fixture.physics_profile as PlatformerPhysicsProfile & { version: 2 };
  assert.equal(profile.version, 2);
  const water = profile.fluid?.water;
  assert(water);
  // Gleiche X-Position, andere Zeit: Wasserhöhe ändert sich; dekorativer Zug ohne Kraft.
  const early = sampleWaterYDown(water, 5.5, 0);
  const late = sampleWaterYDown(water, 5.5, 300);
  check('Wasserhöhe ändert sich bei gleicher X-Position über die Zeit', Math.abs(early.height - late.height) > 0.5, `${early.height.toFixed(2)} → ${late.height.toFixed(2)}`);
  const decorated = { ...water, waves: water.waves?.map(train => train.id === 'foam' ? { ...train, baseline: train.baseline + 5, shares: train.shares.map(share => ({ ...share, amplitude: share.amplitude + 4 })) } : train) };
  const plain = sampleWaterYDown(water, 5.5, 77);
  const fancy = sampleWaterYDown(decorated, 5.5, 77);
  check('Dekorationswechsel ändert die wirksame Wasserfläche nicht', plain.height === fancy.height && plain.verticalVelocity === fancy.verticalVelocity && plain.normal.x === fancy.normal.x && plain.normal.y === fancy.normal.y && plain.trainId === fancy.trainId);
  check('Wellenzüge wechseln unter Bug und Heck unabhängig (gemeinsame Abfrage)', sampleWater(water, 1, 20).height !== sampleWater(water, 9.4, 20).height);
  const flowSample = sampleWaterYDown(water, 4.0, 10);
  check('Strömung wirkt nur im Abschnitt', Math.abs(flowSample.flow.x + 0.8) < 1e-9 && sampleWaterYDown(water, 9.5, 10).flow.x === 0);

  // Holz: gedämpfte Auftriebskraft, positiv nach oben (y nach unten: negativ), begrenzt.
  const zone = new FluidZone(profile.fluid);
  const floater = profile.fluid?.floaters?.[0];
  assert(floater);
  const rising = zone.floaterImpulse(floater, { x: 5.5, y: 4.0 }, { x: 0.25, y: 0.25 }, { x: 0, y: 0 }, 250);
  const sinking = zone.floaterImpulse(floater, { x: 5.5, y: 4.0 }, { x: 0.25, y: 0.25 }, { x: 0, y: 4 }, 250);
  const lifting = zone.floaterImpulse(floater, { x: 5.5, y: 4.0 }, { x: 0.25, y: 0.25 }, { x: 0, y: -4 }, 250);
  check('Holz erhält Auftrieb nach oben und Dämpfung gegen Bewegung', rising.share > 0 && rising.impulse.y < 0 && sinking.impulse.y < rising.impulse.y && Math.abs(lifting.impulse.y) < Math.abs(rising.impulse.y) && Math.hypot(sinking.impulse.x, sinking.impulse.y) <= 180.01, JSON.stringify({ rising, sinking, lifting }));

  const { layer, level } = await create('flood-switch');
  let state = startState(level);
  for (let i = 0; i < 60; i++) state = tick(layer, state, neutral);
  const restingWood = woodPose(layer);
  for (let i = 0; i < 260; i++) state = tick(layer, state, neutral);
  const floatingWood = woodPose(layer);
  check('Schwimmendes Holz wird von steigender Flut angehoben (gedämpft)', floatingWood.y < restingWood.y, `${restingWood.y.toFixed(3)} → ${floatingWood.y.toFixed(3)}`);
  check('Figur wechselt am Oberflächenband zum Schwimmen', state.motion?.mode === 'swim' && layer.frame(1).swimming === true, `mode=${state.motion?.mode} y=${state.y.toFixed(2)}`);
  let guard = 0;
  while (state.motion?.mode === 'swim' && guard++ < 400) state = tick(layer, state, { run: 1, runStrength: 1, aimX: 1, isJumpHeld: false });
  check('Figur steigt am Ufer aus dem Wasser', state.motion === undefined && state.isGrounded === true && state.y === 7, `x=${state.x.toFixed(2)} y=${state.y.toFixed(2)} ticks=${guard}`);
  check('Keine tödliche Rückkehr: Wiederholung im steigenden Wasser bleibt schwimmfähig', entersSwimming(4.0, 3.4, 1.2) && !entersSwimming(4.0, 3.75, 1.2) === false);
  layer.dispose();

  // Ruhige Bereiche stoppen die Bedrohungsuhr; Schwierigkeit skaliert nur den Vorlauf.
  check('Ruhiger Bereich hält die Bedrohungsuhr an', advanceThreatClock(12, false) === 12 && advanceThreatClock(12, true) === 13);
  check('Entspannt verlängert, anspruchsvoll verkürzt nur den Vorlauf', scaledWarningTicks(60, 'forgiving') > 60 && scaledWarningTicks(60, 'challenging') < 60);
  const warning = advanceWarning(advanceWarning(createWarningWindow(), 10, { warnTicks: 20, activeTicks: 15 }, true), 15, { warnTicks: 20, activeTicks: 15 }, false);
  check('Warnfenster kündigt vor Aktivität an und meldet Restvorlauf', warning.phase === 'announced' && warningLead(warning, { warnTicks: 20, activeTicks: 15 }) === 15);
  const active = advanceWarning(warning, 40, { warnTicks: 20, activeTicks: 15 }, false);
  check('Warnfenster schaltet zur Aktivität und endet', isWarningActive(active) && advanceWarning(active, 70, { warnTicks: 20, activeTicks: 15 }, false).phase === 'ended');
}

function pursuitAndCompanion(): void {
  const abilities = { jump: true, climb: false, jumpDistance: 5, jumpHeight: 2, climbDistance: 4, speed: 4 };
  const nodes = [
    { id: 'a', position: { x: 0, y: 0 } }, { id: 'b', position: { x: 4, y: 0 } }, { id: 'c', position: { x: 14, y: 0 } },
    { id: 'upper', position: { x: 6, y: -1 } }, { id: 'ledge', position: { x: 4, y: -3 } }
  ];
  const links: readonly { from: string; to: string; kind: 'run' | 'jump' | 'climb' | 'land' }[] = [
    { from: 'a', to: 'b', kind: 'run' }, { from: 'b', to: 'c', kind: 'run' }, { from: 'b', to: 'upper', kind: 'jump' },
    { from: 'upper', to: 'c', kind: 'land' }, { from: 'b', to: 'ledge', kind: 'climb' }
  ];
  const withClimb = buildPursuitGraph(nodes, links, { ...abilities, climb: true });
  const withoutClimb = buildPursuitGraph(nodes, links, abilities);
  check('Fähigkeitsprofil ohne Klettern lässt Kletterkanten weg', withClimb.edges.some(edge => edge.kind === 'climb') && !withoutClimb.edges.some(edge => edge.kind === 'climb'));
  const graph = new PursuitGraph(withoutClimb);
  const route = graph.shortest('a', 'c');
  check('Pursuit-Graph findet Weg über Sprung und Landung', route?.edges.length === 3 && route.nodes.join('>') === 'a>b>upper>c', JSON.stringify(route));
  graph.setBlocked(['b>c:run'], true);
  check('Blockierte Kante erzwingt Umweg', graph.shortest('a', 'c')?.nodes.join('>') === 'a>b>upper>c');
  graph.setBlocked(['b>upper:jump'], true);
  check('Ist der Weg ungeklärt, bleibt kein falscher Weg übrig', graph.shortest('a', 'c') === null);
  const scheduler = new PursuitScheduler();
  scheduler.enqueue({ id: 2, from: 'a', to: 'c' });
  scheduler.enqueue({ id: 1, from: 'a', to: 'b' });
  const first = scheduler.processOne(graph);
  const second = scheduler.processOne(graph);
  check('Ein wartender Suchauftrag je Tick, stabile Reihenfolge', first?.id === 1 && second?.id === 2 && scheduler.routeOf(1)?.nodes.join('>') === 'a>b');
  const waitingAgent: PursuerAgent = { id: 'guard', node: 'a', path: [], memory: createPursuitState(), headStartLeft: 0 };
  const idleStep = stepPursuer(waitingAgent, graph, { tick: 1, sees: true, target: { x: 8, y: 0 }, home: { x: 0, y: 0 } });
  check('Vor ungeklärtem Weg wartet der Verfolger, kein Aufholteleport', idleStep.waiting && !idleStep.moved && idleStep.agent.node === 'a');
  const blockedAgent: PursuerAgent = { id: 'guard', node: 'a', path: ['b>c:run'], memory: createPursuitState(), headStartLeft: 0 };
  const blockedStep = stepPursuer(blockedAgent, graph, { tick: 2, sees: true, target: { x: 8, y: 0 }, home: { x: 0, y: 0 } });
  check('Vor gesperrter Kante wird gewartet', blockedStep.waiting && !blockedStep.moved && blockedStep.agent.node === 'a');
  const openGraph = new PursuitGraph(withoutClimb);
  const leader = { ...waitingAgent, path: ['a>b:run'] };
  const spacingStep = stepPursuer(leader, openGraph, { tick: 3, sees: true, target: { x: 8, y: 0 }, home: { x: 0, y: 0 }, spacing: 2, leaderDistance: 1 });
  check('Gruppen halten Abstand', spacingStep.waiting && !spacingStep.moved);
  const sight = hasSight({ x: 0, y: 0 }, { x: 4, y: 0 }, point => point.x > 2 && point.x < 3);
  check('Sichtkontakt wird von Blockade unterbrochen', sight === false);

  // Verfolgungszustand: Sicht → letzter Ort → Suche → Rückzug / erneuter Kontakt.
  let memory = createPursuitState();
  memory = stepPursuit(memory, { searchTicks: 3 }, { tick: 1, sees: true, target: { x: 5, y: 2 } });
  memory = stepPursuit(memory, { searchTicks: 3 }, { tick: 2, sees: false, target: { x: 6, y: 2 } });
  check('Sichtverlust führt zum letzten gesehenen Ort und in die Suche', memory.mode === 'search' && memory.lastSeen?.x === 5 && pursuitTarget(memory, { x: 6, y: 2 }, { x: 0, y: 0 }).x === 5);
  memory = stepPursuit(memory, { searchTicks: 3 }, { tick: 3, sees: false, target: { x: 6, y: 2 } });
  memory = stepPursuit(memory, { searchTicks: 3 }, { tick: 4, sees: false, target: { x: 6, y: 2 } });
  memory = stepPursuit(memory, { searchTicks: 3 }, { tick: 5, sees: false, target: { x: 6, y: 2 } });
  check('Abgelaufene Suche endet im Rückzug', memory.mode === 'return');
  memory = stepPursuit(memory, { searchTicks: 3 }, { tick: 6, sees: true, target: { x: 7, y: 2 } });
  check('Erneuter Sichtkontakt nimmt die Verfolgung wieder auf', memory.mode === 'pursuit' && memory.lastSeen?.x === 7);
  let recontact = stepPursuit(stepPursuit(createPursuitState(), { searchTicks: 3 }, { tick: 1, sees: true, target: { x: 1, y: 0 } }), { searchTicks: 3 }, { tick: 2, sees: false, target: { x: 2, y: 0 } });
  recontact = stepPursuit(recontact, { searchTicks: 3 }, { tick: 3, sees: true, target: { x: 3, y: 0 } });
  check('Suche mit erneutem Kontakt bleibt Verfolgung', recontact.mode === 'pursuit');

  const safe = { contains: (point: { x: number; y: number }) => point.x < 3 };
  const guardStart = guardHeadStart({ safeZone: safe, difficulty: 'challenging', baseHeadStartTicks: 40 }, false, true);
  const guardEasy = guardHeadStart({ safeZone: safe, difficulty: 'forgiving', baseHeadStartTicks: 40 }, false, true);
  check('Wache gibt beim Verlassen sichtbaren Vorsprung nach Schwierigkeit', guardStart < 40 && guardEasy > 40);
  check('Wache wartet innerhalb der Denkzone', stepPursuer({ ...leader, memory: createPursuitState() }, openGraph, { tick: 4, sees: false, target: { x: 8, y: 0 }, home: { x: 0, y: 0 }, safeZone: safe, leaderDistance: 10 }).waiting);

  let companion = { mode: 'follow' as const, position: { x: 0, y: 0 }, helpedTransitions: [] as string[], blocksGoal: false as const };
  companion = stepCompanion(companion, { target: { x: 1, y: 0 }, pathBlocked: false, step: 0.4 });
  check('Begleiter folgt schrittweise', companion.position.x === 0.4 && companion.mode === 'follow');
  const blocked = stepCompanion(companion, { target: { x: 9, y: 0 }, pathBlocked: true, step: 0.4 });
  check('Bei versperrtem Weg bleibt Begleiter am sicheren Ort', blocked.mode === 'wait' && blocked.position.x === 0.4);
  const helped = stepCompanion(blocked, { target: { x: 9, y: 0 }, pathBlocked: false, transitionId: 'tor', step: 0.4 });
  const helpedAgain = stepCompanion(helped, { target: { x: 9, y: 0 }, pathBlocked: false, transitionId: 'tor', step: 0.4 });
  check('Einmalige Hilfe an markiertem Übergang', helped.mode === 'help' && helpedAgain.mode === 'follow' && helped.helpedTransitions.join(',') === 'tor');
  const nextScene = stepCompanion(helpedAgain, { target: { x: 4, y: 2 }, pathBlocked: false, sceneChanged: true });
  check('Beim nächsten Szenenwechsel schließt Begleiter auf, sperrt kein Ziel', nextScene.position.x === 4 && nextScene.position.y === 2 && nextScene.blocksGoal === false);
}

async function main(): Promise<void> {
  await switchesAndAlternatives();
  await seesawAndCounterweight();
  await doorPinch();
  await fractureAndRestore();
  await waterAndSwimmer();
  pursuitAndCompanion();
  if (failures > 0) {
    console.log(`${failures} Prüfungen gescheitert`);
    process.exitCode = 1;
  } else {
    console.log('ALLE PRÜFUNGEN BESTANDEN');
  }
}

await main();
