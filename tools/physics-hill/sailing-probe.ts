// Neutrale Laborproben für Paket 5: gemeinsame Wasserfläche, Auftrieb an Bug und Heck,
// Segeldruck, Paddelschub, Verfolgung, angekündigte Salven, Durchbruch und Replay.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepareHillPhysics } from '../../frontend/src/app/features/events/hill-climb/hill-rigid';
import { createHillSailingSession } from '../../frontend/src/app/features/events/hill-climb/hill-sailing';
import {
  HILL_SAILING_PROFILE, appendHillTick, encodeHillSession, isHillConfig, readHillReplay, replayHill, sailingPaddle,
  type HillAction, type HillConfig, type HillInput, type HillState,
} from '../../frontend/src/app/features/events/hill-climb/hill.rules';
import { sampleWater, sampleWaterYDown } from '../../frontend/src/app/services/physics/water-surface';
import { createRapier2dBackend } from '../../frontend/src/app/services/physics/rapier-backend';
import * as solver from '../../frontend/node_modules/@dimforge/rapier2d-deterministic-compat/dist/rapier.mjs';

const backend = createRapier2dBackend(async () => solver);
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const load = (name: string): HillConfig => JSON.parse(readFileSync(new URL(`./${name}.json`, import.meta.url), 'utf8')) as HillConfig;
let failures = 0;
function check(label: string, ok: boolean, detail = ''): void {
  if (!ok) failures++;
  console.log(`${ok ? 'OK  ' : 'FEHL'} ${label}${detail ? ' — ' + detail : ''}`);
}
const TIGHTEN: HillInput = { gas: true, brake: false, nitro: false };
const RELEASE: HillInput = { gas: false, brake: true, nitro: false };
const NEUTRAL: HillInput = { gas: false, brake: false, nitro: false };
const BOTH: HillInput = { gas: true, brake: true, nitro: false };

async function prepared(config: HillConfig): Promise<HillConfig> {
  assert(isHillConfig(config), 'invalid sailing lab config');
  await prepareHillPhysics(config, backend);
  return config;
}
interface Run { actions: HillAction[]; state: HillState }
function record(config: HillConfig, script: (state: HillState, tick: number) => HillInput, limit = 1200): Run {
  const session = createHillSailingSession(config);
  assert(session.apply({ type: 'start' }));
  const actions: HillAction[] = [{ type: 'start' }];
  for (let tick = 0; tick < limit && session.state.phase === 'driving'; tick++) {
    const input = script(session.state, tick);
    assert(appendHillTick(actions, input), 'action budget');
    session.step(input);
  }
  const state = clone(session.state);
  session.dispose();
  return { actions, state };
}
function stepTicks(session: ReturnType<typeof createHillSailingSession>, input: HillInput, ticks: number): void {
  for (let tick = 0; tick < ticks && session.state.phase === 'driving'; tick++) session.step(input);
}

async function validation(): Promise<void> {
  const A = await prepared(load('sailing-pursuit'));
  const B = await prepared(load('sailing-projectiles'));
  check('Beide MCP-Segelvarianten sind gültig', isHillConfig(A) && isHillConfig(B) && A.sailing?.pursuit !== undefined && B.sailing?.projectiles !== undefined);
  const water = A.sailing?.water;
  assert(water);
  const breaks: readonly [string, (c: HillConfig) => void][] = [
    ['Aufrüstung erlaubt', c => { c.allow_upgrades = true as never; }],
    ['Münzpflicht', c => { c.coins = [{ x: 5, y: 1, value: 1 }] as never; }],
    ['kein physischer Wellenzug', c => { c.sailing = { ...c.sailing!, water: { ...c.sailing!.water, waves: c.sailing!.water.waves.map(w => ({ ...w, physical: false })) } }; }],
    ['doppelter Auflagepunkt', c => { c.sailing = { ...c.sailing!, support_points: [c.sailing!.support_points[0]!, c.sailing!.support_points[0]!] }; }],
    ['Bug nicht vor Heck', c => { c.sailing = { ...c.sailing!, support_points: [{ id: 'bow', x: -1, y: -0.3 }, { id: 'stern', x: 1, y: -0.3 }] }; }],
    ['erste sichere Marke nach Start', c => { c.sailing = { ...c.sailing!, safe_marks: c.sailing!.safe_marks.map((m, i) => i === 0 ? { ...m, x: 5 } : m) }; }],
    ['Verfolgung und Projektile zugleich', c => { c.sailing = { ...c.sailing!, projectiles: [{ id: 'v', at_x: 14, warn_ticks: 60, flight_ticks: 30, from: { x: 28, y: 8 }, to: { x: 18, y: 1.4 }, radius: 1 }] }; }],
    ['Durchbruch ohne Mindestgeschwindigkeit', c => { delete (c.sailing as { breakthrough?: unknown }).breakthrough; c.sailing!.finish; }],
    ['Durchbruch vor dem Ziel', c => { c.sailing = { ...c.sailing!, breakthrough: { x: 20, min_speed: 2.5 } }; }],
    ['Salve vor dem Start', c => { c.sailing = { ...c.sailing!, projectiles: [{ id: 'v', at_x: 0, warn_ticks: 60, flight_ticks: 30, from: { x: 28, y: 8 }, to: { x: 18, y: 1.4 }, radius: 1 }] }; }],
    ['Segelprofil am Radprofil gemischt', c => { c.physics_profile = 'hill-rigid-v1'; }],
    ['Paddel außerhalb der Grenzen', c => { c.sailing = { ...c.sailing!, paddle: { boost_ticks: 90, charge_ticks: 300, thrust_factor: 0.5 } }; }],
    ['Strömung nicht aufsteigend', c => { c.sailing = { ...c.sailing!, water: { ...c.sailing!.water, flows: [{ id: 'b', from_x: 4, to_x: 6, vx: 1 }, { id: 'a', from_x: 2, to_x: 5, vx: 1 }] } }; }],
    ['Hindernisse überlappend', c => { c.sailing = { ...c.sailing!, obstacles: [{ id: 'a', from_x: 2, to_x: 4, slow: 0.5 }, { id: 'b', from_x: 3, to_x: 5, slow: 0.5 }] }; }],
    ['doppelte Routen-Kennung', c => { c.sailing = { ...c.sailing!, routes: ['a', 'a'] }; }],
  ];
  let rejected = 0;
  for (const [label, mutate] of breaks) {
    const value = clone(A);
    if (label === 'Durchbruch ohne Mindestgeschwindigkeit') {
      const b = clone(B);
      mutate(b);
      if (!isHillConfig(b)) rejected++;
      else console.log('akzeptiert statt abgelehnt:', label);
      continue;
    }
    if (label === 'Durchbruch vor dem Ziel') {
      const b = clone(B);
      mutate(b);
      if (!isHillConfig(b)) rejected++;
      else console.log('akzeptiert statt abgelehnt:', label);
      continue;
    }
    if (label === 'Salve vor dem Start') {
      const b = clone(B);
      mutate(b);
      if (!isHillConfig(b)) rejected++;
      else console.log('akzeptiert statt abgelehnt:', label);
      continue;
    }
    mutate(value);
    if (!isHillConfig(value)) rejected++;
    else console.log('akzeptiert statt abgelehnt:', label);
  }
  check('Grenzen und Gegenbeispiele werden abgewiesen', rejected === breaks.length, `${rejected}/${breaks.length}`);
}

async function waterShared(): Promise<void> {
  const A = await prepared(load('sailing-pursuit'));
  const water = A.sailing!.water;
  const earlier = sampleWater(water, 13, 0);
  const later = sampleWater(water, 13, 45);
  check('Gleiche X-Position, andere Wasserhöhe über die Zeit', Math.abs(earlier.height - later.height) > 0.05, `${earlier.height.toFixed(3)} → ${later.height.toFixed(3)}`);
  const bow = sampleWater(water, A.sailing!.support_points.find(p => p.id === 'bow')!.x + 1.5, 0);
  const stern = sampleWater(water, A.sailing!.support_points.find(p => p.id === 'stern')!.x + 1.5, 0);
  check('Bug und Heck fragen dieselbe Wasserfläche an verschiedenen Orten ab', bow.height !== stern.height || bow.trainId !== stern.trainId, `bug=${bow.trainId} heck=${stern.trainId}`);
  // Höchster physischer Zug gewinnt, Dekoration wirkt nie.
  const trains = water.waves.filter(train => train.physical);
  const heights = trains.map(train => {
    const single = { ...water, waves: [train] };
    return sampleWater(single, 7.3, 33).height;
  });
  const chosen = sampleWater(water, 7.3, 33);
  check('Je Auflagepunkt gewinnt der höchste physische Wellenzug', Math.abs(chosen.height - Math.max(...heights)) < 1e-9, `gewählt=${chosen.height.toFixed(3)}`);
  const decorated = clone(A);
  decorated.sailing!.water.waves = decorated.sailing!.water.waves.map(train => train.physical ? train : { ...train, baseline: train.baseline + 9, shares: train.shares.map(share => ({ ...share, amplitude: share.amplitude + 5 })) });
  const plainSample = sampleWater(water, 9.2, 57);
  const fancySample = sampleWater(decorated.sailing!.water, 9.2, 57);
  check('Dekorationswechsel ändert die wirksame Wasserfläche nicht', plainSample.height === fancySample.height && plainSample.verticalVelocity === fancySample.verticalVelocity && plainSample.normal.x === fancySample.normal.x && plainSample.trainId === fancySample.trainId);
  const down = sampleWaterYDown(water, 9.2, 57);
  check('Y-Achsen werden ausdrücklich umgerechnet', down.height === -plainSample.height && down.normal.y === -plainSample.normal.y && down.verticalVelocity === -plainSample.verticalVelocity);
}

async function mechanics(): Promise<void> {
  const A = await prepared(load('sailing-pursuit'));
  {
    const session = createHillSailingSession(A);
    session.apply({ type: 'start' });
    const startFrame = session.state.sailing!;
    check('Kreuzende Wellenzüge wählen unter Bug und Heck verschiedene Züge', startFrame.trainBow !== null && startFrame.trainStern !== null && startFrame.trainBow !== startFrame.trainStern, `${startFrame.trainBow}/${startFrame.trainStern}`);
    check('Segelladung startet voll, Segeldruck beginnt bei null', startFrame.charge === 300 && startFrame.pressure === 0 && startFrame.boostLeft === 0);
    stepTicks(session, TIGHTEN, 20);
    const pressureTight = session.state.sailing!.pressure;
    const speedTight = session.state.vx;
    check('Segel anziehen erzeugt Druck und Vortrieb', pressureTight > 0.35 && speedTight > 0.3, `druck=${pressureTight.toFixed(2)} vx=${speedTight.toFixed(2)}`);
    stepTicks(session, BOTH, 15);
    check('Gleichzeitige Gegeneingaben sind neutral', session.state.sailing!.pressure === pressureTight);
    stepTicks(session, NEUTRAL, 30);
    check('Ohne Eingabe baut sich Segeldruck ab', session.state.sailing!.pressure < pressureTight);
    session.dispose();
  }
  {
    // Lösen bremst nicht aktiv: bei leerem Druck identisch mit Auslaufen.
    const first = createHillSailingSession(A); first.apply({ type: 'start' });
    const second = createHillSailingSession(A); second.apply({ type: 'start' });
    for (const session of [first, second]) { stepTicks(session, TIGHTEN, 10); stepTicks(session, NEUTRAL, 200); }
    const before = first.state.x;
    for (let i = 0; i < 20; i++) { first.step(RELEASE); second.step(NEUTRAL); }
    check('Segel lösen bremst nicht aktiv', Math.abs(first.state.x - second.state.x) < 1e-9 && Math.abs(first.state.vx - second.state.vx) < 1e-9 && Math.abs(first.state.x - before) > 0);
    first.dispose(); second.dispose();
  }
  {
    // Auslaufen und Rückwärtsdrift durch Strömung.
    const session = createHillSailingSession(A); session.apply({ type: 'start' });
    stepTicks(session, TIGHTEN, 100);
    const atRelease = session.state.x;
    let peakSpeed = session.state.vx;
    for (let i = 0; i < 140 && session.state.phase === 'driving'; i++) {
      session.step(RELEASE);
      peakSpeed = Math.max(peakSpeed, session.state.vx);
    }
    check('Loslassen lässt das Boot auslaufen', session.state.vx < peakSpeed - 0.1 && session.state.x > atRelease, `vx ${peakSpeed.toFixed(2)} → ${session.state.vx.toFixed(2)}`);
    let guard = 0;
    while (session.state.x < 13.2 && session.state.phase === 'driving' && guard++ < 400) session.step(TIGHTEN);
    const entered = session.state.x;
    let maxX = entered;
    for (let i = 0; i < 240 && session.state.phase === 'driving'; i++) { session.step(NEUTRAL); maxX = Math.max(maxX, session.state.x); }
    check('Strömung erlaubt reproduzierbare Rückwärtsdrift ohne Segel', session.state.vx < -0.1 && session.state.x < maxX - 0.1, `x=${session.state.x.toFixed(2)} vx=${session.state.vx.toFixed(2)}`);
    session.dispose();
  }
  {
    // Kippen und Wiederaufsetzen an der sicheren Marke (Labor mit kräftigen Wellen).
    const heavy = clone(A);
    delete (heavy.sailing as { pursuit?: unknown }).pursuit;
    heavy.sailing!.tilt_limit = 0.3;
    heavy.sailing!.water.waves = [
      { id: 'tip-a', physical: true, baseline: 0, shares: [{ amplitude: 8, wavelength: 3, direction: 1, period: 0.9 }] },
      { id: 'tip-b', physical: true, baseline: 0, shares: [{ amplitude: 6, wavelength: 2, direction: -1, period: 0.7 }] }
    ];
    await prepared(heavy);
    const session = createHillSailingSession(heavy); session.apply({ type: 'start' });
    stepTicks(session, NEUTRAL, 400);
    const resets = session.state.sailing?.resets ?? 0;
    check('Kentern setzt an der sicheren Marke wieder auf', resets > 0 && (session.state.sailing?.safeMarkX ?? 99) === 0 && session.state.phase === 'driving', `resets=${resets} angle=${session.state.angle.toFixed(2)}`);
    session.dispose();
  }
  {
    // Paddelschub: voll starten, Auslösung entleert, 30 Ticks Schub, danach 300 Ticks bis voll, kein Stapeln.
    const session = createHillSailingSession(A); session.apply({ type: 'start' });
    const control = createHillSailingSession(A); control.apply({ type: 'start' });
    check('Paddelstandard aus dem Katalog', sailingPaddle(A).boost_ticks === 30 && sailingPaddle(A).charge_ticks === 300 && sailingPaddle(A).thrust_factor === 0.5);
    session.step({ ...TIGHTEN, nitro: true });
    control.step(TIGHTEN);
    check('Paddelschub löst bei voller Ladung aus und entleert sie', session.state.sailing!.charge === 0 && session.state.sailing!.boostLeft === 29 && session.state.boost === true);
    stepTicks(session, TIGHTEN, 5);
    stepTicks(control, TIGHTEN, 5);
    check('Paddelschub verstärkt Vortrieb in voller Ladung', session.state.vx > control.state.vx + 0.05, `${session.state.vx.toFixed(3)} > ${control.state.vx.toFixed(3)}`);
    stepTicks(session, { ...TIGHTEN, nitro: true }, 1);
    check('Erneuter Druck während des Schubs stapelt nicht', session.state.sailing!.boostLeft === 23, `boostLeft=${session.state.sailing!.boostLeft}`);
    stepTicks(session, TIGHTEN, 23);
    check('Nach 30 Ticks endet der Schub, Ladung beginnt bei null', session.state.sailing!.boostLeft === 0 && session.state.sailing!.charge === 0);
    stepTicks(session, TIGHTEN, 10);
    const chargeTen = session.state.sailing!.charge;
    const boostBefore = session.state.sailing!.boostLeft;
    session.step({ ...TIGHTEN, nitro: true });
    check('Paddeldruck während der Ladung bleibt wirkungslos', chargeTen === 10 && session.state.sailing!.boostLeft === 0 && boostBefore === 0 && session.state.sailing!.charge === 11);
    stepTicks(session, TIGHTEN, 289);
    check('Nach 300 aktiven Ticks ist die Ladung wieder voll', session.state.sailing!.charge === 300);
    session.step({ ...TIGHTEN, nitro: true });
    check('Volle Ladung löst erneut aus', session.state.sailing!.charge === 0 && session.state.sailing!.boostLeft === 29);
    session.dispose(); control.dispose();
  }
}

async function pursuitAndRoutes(): Promise<void> {
  const A = await prepared(load('sailing-pursuit'));
  {
    const session = createHillSailingSession(A); session.apply({ type: 'start' });
    stepTicks(session, TIGHTEN, 80);
    let previous = session.state.sailing!.pursuit!.x;
    let bounded = true;
    let gapOk = true;
    for (let tick = 0; tick < 120 && session.state.phase === 'driving'; tick++) {
      session.step(TIGHTEN);
      const frame = session.state.sailing!;
      if (!frame.pursuit) break;
      if (Math.abs(frame.pursuit.x - previous) > (A.sailing!.pursuit!.speed + 0.02) / 60 + 1e-6) bounded = false;
      if (Math.abs(frame.pursuit.gap - (session.state.x - frame.pursuit.x)) > 1e-6) gapOk = false;
      previous = frame.pursuit.x;
    }
    check('Verfolger fährt mit eigenem Standort und begrenztem Vortrieb', bounded && gapOk);
    session.dispose();
  }
  {
    const session = createHillSailingSession(A); session.apply({ type: 'start' });
    stepTicks(session, NEUTRAL, 360);
    const frame = session.state.sailing!;
    check('Einholen setzt nur auf die letzte sichere Marke zurück und stellt Abstand wieder her', (frame.resets ?? 0) > 0 && frame.safeMarkX === 0 && Math.abs((frame.pursuit?.gap ?? 0) - 8) < 0.6, `resets=${frame.resets} gap=${frame.pursuit?.gap.toFixed(2)}`);
    session.dispose();
  }
  {
    // Hindernis bremst Boot und Verfolger: Vergleich mit und ohne Hindernis auf gleicher Bahn.
    const gated = clone(A);
    gated.sailing!.obstacles = [{ id: 'gate', from_x: 3, to_x: 3.5, slow: 0.2 }];
    await prepared(gated);
    const withGate = createHillSailingSession(gated); withGate.apply({ type: 'start' });
    const without = createHillSailingSession(A); without.apply({ type: 'start' });
    for (let i = 0; i < 478; i++) { withGate.step(TIGHTEN); without.step(TIGHTEN); }
    const hullSlower = withGate.state.x < without.state.x;
    const pursuerSlower = (withGate.state.sailing?.pursuit?.x ?? 0) < (without.state.sailing?.pursuit?.x ?? 0);
    check('Hindernis bremst Boot und Verfolger', hullSlower && pursuerSlower, `boot ${withGate.state.x.toFixed(1)}<${without.state.x.toFixed(1)} verfolger ${withGate.state.sailing?.pursuit?.x.toFixed(1)}<${without.state.sailing?.pursuit?.x.toFixed(1)}`);
    withGate.dispose(); without.dispose();
  }
  {
    const run = record(A, () => TIGHTEN, 900);
    check('Segel-Labor mit Verfolgung endet am Ziel mit won', run.state.phase === 'won' && run.state.distance >= A.goal, `x=${run.state.x.toFixed(2)} ticks=${run.state.ticks}`);
    const rawUpper = encodeHillSession(A, run.actions, 'upper');
    const rawLower = encodeHillSession(A, run.actions, 'lower');
    const wonUpper = replayHill(A, undefined, rawUpper);
    const wonLower = replayHill(A, undefined, rawLower);
    check('Beide zulässigen Routenvarianten bleiben abschließbar und replaybar', wonUpper?.won === true && wonLower?.won === true && wonUpper.state.ticks === run.state.ticks && wonLower.state.ticks === run.state.ticks);
    const unknownRoute = encodeHillSession(A, run.actions, 'other');
    check('Unzulässige Varianten-Kennung wird abgewiesen', replayHill(A, undefined, unknownRoute) === null);
    const twice = replayHill(A, undefined, rawUpper);
    check('Gleiches Eingabeprotokoll ergibt nach Neuladen dasselbe Ziel', twice?.state.x === wonUpper?.state.x && twice?.state.ticks === wonUpper?.state.ticks && twice?.state.phase === wonUpper?.state.phase);
    check('Replay speichert nur Eingaben, keine Distanz', rawUpper.includes('"actions"') && !rawUpper.includes('"x"') && !rawUpper.includes('"distance"'));
    check('Verfolgungsprofil wird nicht als Radprofil gelesen', readHillReplay(rawUpper, 'rigid') === null && readHillReplay('[]', 'legacy')?.length === 0);
  }
}

async function projectiles(): Promise<void> {
  const B = await prepared(load('sailing-projectiles'));
  {
    const constant = record(B, () => TIGHTEN, 1000);
    check('Ständiges Beschleunigen schafft das Ausweichmanöver nicht', constant.state.phase !== 'won' && (constant.state.sailing?.resets ?? 0) > 0, `phase=${constant.state.phase} resets=${constant.state.sailing?.resets} x=${constant.state.x.toFixed(1)}`);
    check('Echter Treffer vor dem Ziel setzt auf die letzte sichere Marke zurück', constant.state.sailing?.safeMarkX === 12, `safe=${constant.state.sailing?.safeMarkX}`);
  }
  {
    const warnings: number[] = [];
    let impactFixed = true;
    let flightTicks = 0;
    const session = createHillSailingSession(B); session.apply({ type: 'start' });
    const actions: HillAction[] = [{ type: 'start' }];
    let firstHitInfo = '';
    let previousResets = 0;
    for (let tick = 0; tick < 1000 && session.state.phase === 'driving'; tick++) {
      const frame = session.state.sailing;
      const volley = frame?.volley;
      let input: HillInput = TIGHTEN;
      if (frame && frame.x >= 10.5 && frame.x < 14) input = RELEASE;
      else if (volley && volley.phase !== 'spent') input = RELEASE;
      assert(appendHillTick(actions, input));
      session.step(input);
      const after = session.state.sailing;
      if (after?.volley) {
        if (after.volley.impact.x !== 18 || after.volley.impact.y !== 1.4) impactFixed = false;
        if (after.volley.phase === 'warning') warnings.push(tick);
        if (after.volley.phase === 'flight') flightTicks += 1;
      }
      if ((after?.resets ?? 0) > previousResets && !firstHitInfo) firstHitInfo = `tick=${tick} charge=${after?.charge} boost=${after?.boostLeft} waterTick=${after?.waterTick}`;
      previousResets = after?.resets ?? 0;
    }
    check('Feste Flugbahn und Einschlagszone werden vor dem Start angekündigt und nicht nachgeführt', impactFixed && warnings.length === 60 && flightTicks > 0, `warn=${warnings.length} flug=${flightTicks}`);
    check('Ausweichen durch Lösen führt sicher zurück und danach zum Ziel', session.state.phase === 'won' && (session.state.sailing?.resets ?? 0) === 0 && session.state.sailing?.breakthroughPassed === true, `x=${session.state.x.toFixed(2)} ticks=${session.state.ticks} ${firstHitInfo}`);
    const raw = encodeHillSession(B, actions, 'safe');
    const replay = replayHill(B, undefined, raw);
    check('Salvenprofil ist deterministisch replaybar', replay?.won === true && replay.state.x === session.state.x && replay.state.ticks === session.state.ticks);
    session.dispose();
  }
  {
    // Durchbruch verlangt tatsächliche Mindestgeschwindigkeit: dasselbe Profil mit unerreichbarer Schwelle sperrt am Ziel.
    const wall = clone(B);
    wall.sailing!.breakthrough = { x: 30, min_speed: 15 };
    await prepared(wall);
    const run = record(wall, (state) => {
      if (state.x >= 10.5 && state.x < 14) return RELEASE;
      const volley = state.sailing?.volley;
      return volley && volley.phase !== 'spent' ? RELEASE : TIGHTEN;
    }, 900);
    check('Durchbruch ohne Mindestgeschwindigkeit bleibt gesperrt', run.state.phase !== 'won' && run.state.sailing?.breakthroughPassed === false && run.state.x < 30.1, `x=${run.state.x.toFixed(2)} phase=${run.state.phase}`);
  }
  {
    // Neuladen nach Treffer setzt auch Schub und Ladung zurück; Dekoration ändert das Replay nicht.
    const session = createHillSailingSession(B); session.apply({ type: 'start' });
    stepTicks(session, TIGHTEN, 40);
    session.step({ ...TIGHTEN, nitro: true });
    const boosted = session.state.sailing!.boostLeft;
    let reloaded: string | null = null;
    for (let tick = 0; tick < 500 && session.state.phase === 'driving' && reloaded === null; tick++) {
      session.step(TIGHTEN);
      if ((session.state.sailing?.resets ?? 0) > 0) reloaded = JSON.stringify({ charge: session.state.sailing?.charge, boost: session.state.sailing?.boostLeft, waterTick: session.state.sailing?.waterTick, safe: session.state.sailing?.safeMarkX });
    }
    check('Rücksetzung stellt Ladung, Schub und Wasserphase gemeinsam wieder her', boosted > 0 && reloaded !== null && reloaded.includes('"charge":300') && reloaded.includes('"boost":0') && reloaded.includes('"waterTick":0'), reloaded ?? 'kein Treffer');
    session.dispose();

    const decorated = clone(B);
    decorated.sailing!.water.waves = decorated.sailing!.water.waves.map(train => train.physical ? train : { ...train, baseline: train.baseline + 7, shares: train.shares.map(share => ({ ...share, amplitude: share.amplitude + 4 })) });
    await prepared(decorated);
    const dodge = (state: HillState): HillInput => {
      if (state.x >= 10.5 && state.x < 14) return RELEASE;
      return state.sailing?.volley && state.sailing.volley.phase !== 'spent' ? RELEASE : TIGHTEN;
    };
    const runPlain = record(B, dodge, 900);
    const runDecor = record(decorated, dodge, 900);
    const rawPlain = encodeHillSession(B, runPlain.actions, 'safe');
    const rawDecor = encodeHillSession(decorated, runDecor.actions, 'safe');
    check('Dekorationswechsel ändert kein Replay und kein Ergebnis', rawPlain.replace('"route":"safe"', '') === rawDecor.replace('"route":"safe"', '') && runPlain.state.x === runDecor.state.x && runPlain.state.ticks === runDecor.state.ticks && runPlain.state.phase === runDecor.state.phase);
  }
}

async function main(): Promise<void> {
  await validation();
  await waterShared();
  await mechanics();
  await pursuitAndRoutes();
  await projectiles();
  if (failures > 0) {
    console.log(`${failures} Prüfungen gescheitert`);
    process.exitCode = 1;
  } else {
    console.log('ALLE PRÜFUNGEN BESTANDEN');
  }
}

await main();
