// Messwerkzeug für Laufen und Springen (ADR-047), kein Test-Setup. Aufruf: node tools/platformer/probe.cjs
// Rechnet je Einstellung die erreichbaren Abstände aus `step`, misst die verzeihende Steuerung und spielt
// das Probelevel mit festen Eingaben durch, bei jeder Bildrate mit demselben Verlauf. Exit 1 bei Abweichung.
const path = require('node:path');
const esbuild = require('../../frontend/node_modules/esbuild');

const APP = path.join(__dirname, '../../frontend/src/app/features');

function loadRules() {
  const { outputFiles } = esbuild.buildSync({
    stdin: {
      contents: `export * from './events/platformer/physics';
        export * from './events/platformer/level';
        export * from './events/platformer/fixed-step';
        export * from './probe/probe-level';`,
      resolveDir: APP,
      loader: 'ts',
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
  });
  const bundled = { exports: {} };
  new Function('module', 'exports', outputFiles[0].text)(bundled, bundled.exports);
  return bundled.exports;
}

const rules = loadRules();
const { TUNINGS, TUNING_NAMES, parseLevel, startState, step, FixedStepClock } = rules;
let failures = 0;

function report(isOk, text) {
  if (!isOk) failures++;
  console.log(`${isOk ? 'ok    ' : 'FEHLER'} ${text}`);
}

/** Leeres Feld, in das die Messungen ihre Kacheln setzen. Boden ab Zeile `ground`. */
function field({ rows = 30, columns = 60, paint, start = [2, 19] }) {
  const grid = Array.from({ length: rows }, () => Array(columns).fill('.'));
  const box = (left, right, top, bottom, sign) => {
    for (let row = top; row <= bottom; row++) for (let column = left; column <= right; column++) grid[row][column] = sign;
  };
  paint(box);
  grid[start[1]][start[0]] = 'S';
  grid[0][columns - 1] = 'Z';
  return parseLevel(grid.map((line) => line.join('')));
}

/** Spielt `inputAt(schritt, zustand)` und liefert alle Zustände und Ereignisse. */
function play(level, tuning, steps, inputAt, from = startState(level)) {
  const states = [from];
  const events = [];
  for (let index = 0; index < steps; index++) {
    const result = step(states[index], inputAt(index, states[index]), level, tuning);
    states.push(result.state);
    result.events.forEach((event) => events.push({ ...event, index }));
  }
  return { states, events };
}

const idle = { run: 0, isJumpHeld: false };

// ── Erreichbare Abstände ─────────────────────────────────────────────────────

/** Springt mit Anlauf von einer Kante bei Spalte 20 auf eine Fläche `rise` Kacheln höher hinter `gap` Kacheln Luft. */
function canReach(tuning, gap, rise) {
  const level = field({
    paint: (box) => {
      box(0, 19, 20, 29, '#');
      box(20 + gap, 59, 20 - rise, 29, '#');
    },
  });
  const { states } = play(level, tuning, 400, (index, state) => ({ run: 1, isJumpHeld: state.x > 20 || !state.isGrounded }));
  return states.some((state) => state.isGrounded && state.y === 20 - rise && state.x > 20 + gap - 0.4);
}

function measureReach(name) {
  const tuning = TUNINGS[name];
  const parts = [];
  for (const rise of [0, 1, 2, 3]) {
    let gap = 0;
    while (gap < 12 && canReach(tuning, gap + 1, rise)) gap++;
    parts.push(`${rise} hoch: ${gap}`);
    if (rise === 0) report(gap >= 3, `${name}: Lücke von 3 Kacheln auf gleicher Höhe geht (weiteste ${gap})`);
    if (rise === 2) report(gap >= 2, `${name}: zwei Kacheln höher über 2 Kacheln Lücke geht (weiteste ${gap})`);
  }
  console.log(`       ${name}: weiteste Lücke je Höhe – ${parts.join(', ')}`);
}

function measureHeights(name) {
  const tuning = TUNINGS[name];
  const ground = field({ paint: (box) => box(0, 59, 20, 29, '#') });
  const peak = (states) => 20 - Math.min(...states.map((state) => state.y));
  const held = peak(play(ground, tuning, 120, () => ({ run: 0, isJumpHeld: true })).states);
  const tapped = peak(play(ground, tuning, 120, (index) => ({ run: 0, isJumpHeld: index === 0 })).states);
  const awning = field({ paint: (box) => { box(0, 59, 25, 29, '#'); box(0, 5, 20, 20, '~'); } });
  const bounced = peak(play(awning, tuning, 120, () => idle).states);
  const expected = tuning.jumpSpeed ** 2 / (2 * tuning.gravity);
  report(Math.abs(held - expected) < 0.05, `${name}: Sprunghöhe ${held.toFixed(2)} (gerechnet ${expected.toFixed(2)}), kurzer Tipp ${tapped.toFixed(2)}, Markise ${bounced.toFixed(2)}`);
}

// ── Verzeihende Steuerung ────────────────────────────────────────────────────

function measureForgiveness(name) {
  const tuning = TUNINGS[name];
  const ledge = field({ paint: (box) => box(0, 9, 20, 29, '#') });
  const jumpsAfterEdge = (delay) => {
    let airborne = 0;
    const { events } = play(ledge, tuning, 240, (index, state) => {
      airborne = state.isGrounded ? 0 : airborne + 1;
      return { run: 1, isJumpHeld: airborne >= delay };
    });
    return events.some((event) => event.kind === 'jump');
  };
  report(jumpsAfterEdge(6) && !jumpsAfterEdge(7), `${name}: Sprung bis 6 Schritte (0,1 s) nach der Kante, danach nicht mehr`);

  const drop = field({ start: [2, 10], paint: (box) => box(0, 59, 20, 29, '#') });
  const falling = { ...startState(drop), isGrounded: false, coyoteSteps: 0 };
  const landing = play(drop, tuning, 120, () => idle, falling).events.find((event) => event.kind === 'land').index;
  const jumpsWithEarlyTap = (lead) =>
    play(drop, tuning, 120, (index) => ({ run: 0, isJumpHeld: index === landing + 1 - lead }), falling).events.some((event) => event.kind === 'jump');
  report(jumpsWithEarlyTap(7) && !jumpsWithEarlyTap(8), `${name}: Tipp 7 Schritte (0,12 s) vor der Landung zählt, 8 Schritte vorher nicht`);

  const slipsPast = (overlap) => {
    const level = field({ paint: (box) => { box(0, 59, 20, 29, '#'); box(10, 14, 17, 17, '#'); } });
    const from = { ...startState(level), x: 10 - 0.4 + overlap };
    return play(level, tuning, 60, () => ({ run: 0, isJumpHeld: true }), from).states.some((state) => state.y < 17.5);
  };
  report(slipsPast(0.29) && !slipsPast(0.31), `${name}: Kopf rutscht an Ecken unter 0,3 Kacheln vorbei`);
}

function measureFall(name) {
  const level = field({ rows: 40, start: [2, 0], paint: (box) => box(0, 59, 38, 38, '=') });
  const falling = { ...startState(level), isGrounded: false, coyoteSteps: 0 };
  const { states } = play(level, TUNINGS[name], 300, () => idle, falling);
  const fastest = Math.max(...states.map((state) => state.velocityY));
  report(states.at(-1).y === 38 && fastest === 20, `${name}: fällt mit Tempo ${fastest} auf ein Brett und bleibt liegen`);
}

// ── Probelevel ───────────────────────────────────────────────────────────────

/**
 * Hauptweg: immer nach rechts, an diesen Stellen springen und halten. `column` ist die Lage der Figur,
 * `feet` die Zeile, auf der sie dabei steht, `land` die Stelle, auf die sie im Flug zusteuert.
 */
const JUMPS = [
  { column: 13.2, feet: 16 },
  { column: 20.2, feet: 16 },
  { column: 28.2, feet: 16 },
  { column: 35.8, feet: 16, land: 38.5 },
  { column: 39.0, feet: 14, land: 42.5 },
  { column: 43.2, feet: 12 },
  { column: 68.4, feet: 9 },
];

/** Laufrichtung, die unter Beachtung des Bremswegs bei `target` endet. */
function steer({ x, velocityX }, target) {
  const rest = target - (x + (velocityX * Math.abs(velocityX)) / 140);
  return Math.abs(rest) < 0.1 ? 0 : Math.sign(rest);
}

/** Spielt den Hauptweg und schreibt dabei die Eingaben je Schritt mit. */
function recordInputs(level, tuning) {
  const inputs = [];
  let state = startState(level);
  let isJumping = false;
  let land;
  while (inputs.length < 60 * 60 && !state.isFinished) {
    const { x, y, isGrounded } = state;
    const jumpHere = JUMPS.find((jump) => jump.feet === y && x >= jump.column && x < jump.column + 0.5);
    const isAtJump = isGrounded && jumpHere !== undefined;
    if (isGrounded) land = jumpHere?.land;
    // Der Schnittling auf dem Dach und der auf der Straße: draufspringen, wenn er kurz vor der Figur ist.
    const isCritterAhead = isGrounded && state.critters.some((critter) => critter.foldedSteps === 0 && critter.y === y && critter.x > x && critter.x - x < 1.9);
    isJumping = isAtJump || isCritterAhead || (isJumping && state.velocityY < 0);
    const input = { run: isGrounded || land === undefined ? 1 : steer(state, land), isJumpHeld: isJumping };
    inputs.push(input);
    state = step(state, input, level, tuning).state;
  }
  return inputs;
}

/** Spielt dieselben Eingaben mit beliebig langen Bildern und liefert den ganzen Verlauf als Text. */
function replay(level, tuning, inputs, frameSeconds) {
  const clock = new FixedStepClock();
  const course = [];
  const events = [];
  let state = startState(level);
  for (let frame = 0; course.length < inputs.length; frame++) {
    clock.advance(frameSeconds(frame), () => {
      if (course.length >= inputs.length) return;
      const result = step(state, inputs[course.length], level, tuning);
      state = result.state;
      events.push(...result.events);
      course.push(`${state.x},${state.y},${state.velocityX},${state.velocityY},${state.takenThreads.size},${state.critters.map((critter) => critter.x).join('/')}`);
    });
  }
  return { state, events, text: course.join('\n') };
}

function playProbeLevel(name) {
  const tuning = TUNINGS[name];
  const level = parseLevel(rules.PROBE_LEVEL_ROWS);
  const inputs = recordInputs(level, tuning);
  const reference = replay(level, tuning, inputs, () => 1 / 60);
  const count = (kind) => reference.events.filter((event) => event.kind === kind).length;
  report(
    reference.state.isFinished,
    `${name}: Probelevel bis zum Ausgang in ${(inputs.length / 60).toFixed(1)} s, Fäden ${reference.state.takenThreads.size}/${level.threads.length}, Sprünge ${count('jump')}, Federn ${count('bounce')}, Stürze ${count('fall')}${reference.state.isFinished ? '' : `, steht bei ${reference.state.x.toFixed(1)}/${reference.state.y.toFixed(1)}`}`,
  );
  const rates = {
    '24 B/s': () => 1 / 24,
    '30 B/s': () => 1 / 30,
    '90 B/s': () => 1 / 90,
    '120 B/s': () => 1 / 120,
    '144 B/s': () => 1 / 144,
    'unregelmäßig': (frame) => 0.004 + ((frame * 7919) % 97) / 1000,
  };
  const differing = Object.keys(rates).filter((rate) => replay(level, tuning, inputs, rates[rate]).text !== reference.text);
  report(differing.length === 0, `${name}: gleicher Verlauf bei ${Object.keys(rates).join(', ')}${differing.length ? ` – abweichend: ${differing.join(', ')}` : ''}`);
}

/** Der Umweg über die drei Bretter: führt er in jeder Einstellung zum Knopf? */
function playDetour(name) {
  const level = parseLevel(rules.PROBE_LEVEL_ROWS);
  const boards = [
    { from: 52.6, feet: 10, to: 54.6 },
    { from: 54.6, feet: 8, to: 52.4 },
    { from: 50.6, feet: 6, to: 48.4 },
  ];
  const isReached = boards.every(({ from, feet, to }) => {
    const start = { ...startState(level), x: from, y: feet, critters: [] };
    const target = { 10: 8, 8: 6, 6: 4 }[feet];
    const { states } = play(level, TUNINGS[name], 90, (index, state) => ({ run: Math.abs(to - state.x) < 0.15 ? 0 : Math.sign(to - state.x), isJumpHeld: true }), start);
    return states.some((state) => state.isGrounded && state.y === target);
  });
  report(isReached, `${name}: Umweg zum Knopf ist springbar`);
}

// ── Levelform ────────────────────────────────────────────────────────────────

function checkLevelErrors() {
  const rows = rules.PROBE_LEVEL_ROWS;
  const withRow = (row, line) => rows.map((current, index) => (index === row ? line : current));
  const cases = {
    'zu kurze Zeile': withRow(4, rows[4].slice(0, 70)),
    'zweiter Start': withRow(2, `S${rows[2].slice(1)}`),
    'kein Ausgang': rows.map((line) => line.replace('Z', '.')),
    'fremdes Zeichen': withRow(1, `..?${rows[1].slice(3)}`),
    'zu wenige Zeilen': rows.slice(0, 5),
  };
  for (const [label, broken] of Object.entries(cases)) {
    let message = '';
    try {
      parseLevel(broken);
    } catch (error) {
      message = error.message;
    }
    report(/Zeile \d+, Spalte \d+/.test(message), `${label}: ${message || 'kein Fehler'}`);
  }
}

checkLevelErrors();
for (const name of TUNING_NAMES) {
  measureHeights(name);
  measureReach(name);
  measureForgiveness(name);
  measureFall(name);
  playProbeLevel(name);
  playDetour(name);
}
console.log(failures === 0 ? 'Alles erreicht.' : `${failures} Abweichungen.`);
process.exitCode = failures === 0 ? 0 : 1;
