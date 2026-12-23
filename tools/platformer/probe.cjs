// Messwerkzeug für Laufen, Springen und Items (ADR-047), kein Test-Setup. Aufruf: node tools/platformer/probe.cjs
// Rechnet die erreichbaren Abstände aus `step`, misst die verzeihende Steuerung und die Items und spielt das
// Probelevel mit festen Eingaben durch, bei jeder Bildrate mit demselben Verlauf. Exit 1 bei Abweichung.
const path = require('node:path');
const esbuild = require('../../frontend/node_modules/esbuild');

const APP = path.join(__dirname, '../../frontend/src/app/features');

function loadRules() {
  const { outputFiles } = esbuild.buildSync({
    stdin: {
      contents: `export * from './events/platformer/physics';
        export * from './events/platformer/level';
        export * from './events/platformer/fixed-step';
        export * from './events/platformer/powers';
        export * from './events/platformer/units';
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
const { parseLevel, startState, step, countThreads, FixedStepClock, NO_POWERS, POWER_STEPS } = rules;
let failures = 0;

function report(isOk, text) {
  if (!isOk) failures++;
  console.log(`${isOk ? 'ok    ' : 'FEHLER'} ${text}`);
}

/** Leeres Feld, in das die Messungen ihre Kacheln setzen. */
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
function play(level, steps, inputAt, from = startState(level)) {
  const states = [from];
  const events = [];
  for (let index = 0; index < steps; index++) {
    const result = step(states[index], inputAt(index, states[index]), level);
    states.push(result.state);
    result.events.forEach((event) => events.push({ ...event, index }));
  }
  return { states, events };
}

const idle = { run: 0, isJumpHeld: false };
const runRight = { run: 1, isJumpHeld: false };
const isKind = (kind) => (event) => event.kind === kind;

// ── Erreichbare Abstände ─────────────────────────────────────────────────────

/** Springt mit Anlauf von einer Kante bei Spalte 20 auf eine Fläche `rise` Kacheln höher hinter `gap` Kacheln Luft. */
function canReach(gap, rise, powers = NO_POWERS) {
  const level = field({
    paint: (box) => {
      box(0, 19, 20, 29, '#');
      box(20 + gap, 59, 20 - rise, 29, '#');
    },
  });
  const { states } = play(level, 400, (index, state) => ({ run: 1, isJumpHeld: state.x > 20 || !state.isGrounded }), { ...startState(level), powers });
  return states.some((state) => state.isGrounded && state.y === 20 - rise && state.x > 20 + gap - 0.4);
}

function widestGap(rise, powers) {
  let gap = 0;
  while (gap < 14 && canReach(gap + 1, rise, powers)) gap++;
  return gap;
}

function measureReach() {
  const gaps = [0, 1, 2, 3].map((rise) => widestGap(rise));
  const fastGaps = [0, 1, 2, 3].map((rise) => widestGap(rise, { ...NO_POWERS, shoes: POWER_STEPS }));
  report(gaps[0] >= 3, `Lücke von 3 Kacheln auf gleicher Höhe geht (weiteste ${gaps[0]})`);
  report(gaps[2] >= 2, `zwei Kacheln höher über 2 Kacheln Lücke geht (weiteste ${gaps[2]})`);
  report(fastGaps[0] >= 6 && gaps[0] < 6, `Lücke von 6 Kacheln geht nur mit Flitzeschuhen (weiteste ${fastGaps[0]})`);
  console.log(`       weiteste Lücke bei 0/1/2/3 Kacheln höher: ${gaps.join('/')}, mit Flitzeschuhen ${fastGaps.join('/')}`);
}

function measureHeights() {
  const ground = field({ paint: (box) => box(0, 59, 20, 29, '#') });
  const peak = (states) => 20 - Math.min(...states.map((state) => state.y));
  const held = peak(play(ground, 120, () => ({ run: 0, isJumpHeld: true })).states);
  const tapped = peak(play(ground, 120, (index) => ({ run: 0, isJumpHeld: index === 0 })).states);
  const awning = field({ paint: (box) => { box(0, 59, 25, 29, '#'); box(0, 5, 20, 20, '~'); } });
  const bounced = peak(play(awning, 120, () => idle).states);
  const expected = rules.JUMP_SPEED ** 2 / (2 * rules.GRAVITY);
  report(Math.abs(held - expected) < 0.05, `Sprunghöhe ${held.toFixed(2)} (gerechnet ${expected.toFixed(2)}), kurzer Tipp ${tapped.toFixed(2)}, Markise ${bounced.toFixed(2)}`);
}

// ── Verzeihende Steuerung ────────────────────────────────────────────────────

function measureForgiveness() {
  const ledge = field({ paint: (box) => box(0, 9, 20, 29, '#') });
  const jumpsAfterEdge = (delay) => {
    let airborne = 0;
    const { events } = play(ledge, 240, (index, state) => {
      airborne = state.isGrounded ? 0 : airborne + 1;
      return { run: 1, isJumpHeld: airborne >= delay };
    });
    return events.some(isKind('jump'));
  };
  report(jumpsAfterEdge(6) && !jumpsAfterEdge(7), 'Sprung bis 6 Schritte (0,1 s) nach der Kante, danach nicht mehr');

  const drop = field({ start: [2, 10], paint: (box) => box(0, 59, 20, 29, '#') });
  const falling = { ...startState(drop), isGrounded: false, coyoteSteps: 0 };
  const landing = play(drop, 120, () => idle, falling).events.find(isKind('land')).index;
  const jumpsWithEarlyTap = (lead) =>
    play(drop, 120, (index) => ({ run: 0, isJumpHeld: index === landing + 1 - lead }), falling).events.some(isKind('jump'));
  report(jumpsWithEarlyTap(7) && !jumpsWithEarlyTap(8), 'Tipp 7 Schritte (0,12 s) vor der Landung zählt, 8 Schritte vorher nicht');

  const slipsPast = (overlap) => {
    const level = field({ paint: (box) => { box(0, 59, 20, 29, '#'); box(10, 14, 17, 17, '#'); } });
    const from = { ...startState(level), x: 10 - 0.4 + overlap };
    return play(level, 60, () => ({ run: 0, isJumpHeld: true }), from).states.some((state) => state.y < 17.5);
  };
  report(slipsPast(0.29) && !slipsPast(0.31), 'Kopf rutscht an Ecken unter 0,3 Kacheln vorbei');
}

function measureFall() {
  const level = field({ rows: 40, start: [2, 0], paint: (box) => box(0, 59, 38, 38, '=') });
  const falling = { ...startState(level), isGrounded: false, coyoteSteps: 0 };
  const { states } = play(level, 300, () => idle, falling);
  const fastest = Math.max(...states.map((state) => state.velocityY));
  report(states.at(-1).y === 38 && fastest === 20, `fällt mit Tempo ${fastest} auf ein Brett und bleibt liegen`);
}

// ── Items ────────────────────────────────────────────────────────────────────

/** Ebener Boden in Zeile 20, darüber gemalt, was die Messung braucht. */
function groundWith(paint) {
  return field({ paint: (box) => { box(0, 59, 20, 29, '#'); paint(box); } });
}

function measureBoxes() {
  const jumpOnce = (index) => ({ run: 0, isJumpHeld: index < 20 });
  const threads = groundWith((box) => box(2, 2, 16, 16, '?'));
  const twice = play(threads, 200, (index) => ({ run: 0, isJumpHeld: index % 100 < 20 }));
  report(
    twice.events.filter(isKind('box')).length === 1 && countThreads(twice.states.at(-1)) === rules.BOX_THREADS,
    `Fadenkästchen öffnet sich genau einmal und gibt ${countThreads(twice.states.at(-1))} Fäden`,
  );

  for (const [sign, power] of [['M', 'magnet'], ['F', 'shoes'], ['G', 'giant']]) {
    const level = groundWith((box) => { box(2, 2, 16, 16, sign); box(9, 9, 18, 19, '#'); });
    const { states, events } = play(level, 1400, (index, state) => (index < 20 ? jumpOnce(index) : { run: state.items.length > 0 ? Math.sign(state.items[0].x - state.x) : 0, isJumpHeld: false }));
    const start = events.find(isKind('power'));
    const end = events.find(isKind('powerEnd'));
    const seconds = start && end ? (end.index - start.index) / 60 : 0;
    report(start?.power === power && Math.abs(seconds - 8) < 0.05 && !states.at(-1).isBig, `${sign}: ${power} kommt aus dem Kästchen, wirkt ${seconds.toFixed(2)} s und endet`);
  }

  // Zwischen Wand und Abgrund: das Item kehrt an beiden um und geht nie verloren.
  const island = field({ paint: (box) => { box(0, 12, 20, 29, '#'); box(2, 2, 16, 16, 'M'); } });
  const wandering = play(island, 1800, (index) => ({ run: 0, isJumpHeld: index < 20 }));
  const item = wandering.states.at(-1).items[0];
  const isTaken = wandering.events.some(isKind('power'));
  report(isTaken || item?.y === 20, `Item kehrt vor dem Abgrund um${isTaken ? ' und kommt zur Figur zurück' : ''}`);
}

function measureMagnet() {
  const level = groundWith((box) => box(8, 8, 16, 16, 'o'));
  const from = { ...startState(level), x: 6 };
  const without = play(level, 120, () => idle, from);
  const pulled = play(level, 120, () => idle, { ...from, powers: { ...NO_POWERS, magnet: POWER_STEPS } });
  const arrival = pulled.events.find(isKind('thread'));
  report(without.states.at(-1).takenThreads.size === 0 && arrival !== undefined, `Magnet holt einen Faden rund 4 Kacheln entfernt in ${((arrival?.index ?? 0) / 60).toFixed(2)} s, ohne ihn bleibt er hängen`);

  const cliff = field({ paint: (box) => { box(0, 3, 20, 29, '#'); box(5, 12, 29, 29, '^'); box(9, 9, 24, 24, 'o'); } });
  const lost = play(cliff, 200, (index, state) => (state.fallSteps > 0 ? idle : runRight), { ...startState(cliff), powers: { ...NO_POWERS, magnet: POWER_STEPS } });
  report(lost.events.some(isKind('fall')) && lost.states.every((state) => state.fallSteps === 0 || state.pulledThreads.length === 0), 'nach einem Sturz hängt kein Faden in der Luft');
}

function measureGiant() {
  const level = groundWith((box) => { box(10, 20, 16, 16, '#'); box(10, 10, 17, 19, 'x'); box(20, 20, 17, 19, 'x'); box(6, 6, 19, 19, 'w'); });
  const small = play(level, 300, () => runRight, { ...startState(level), critters: [] });
  report(small.states.at(-1).x < 10 && !small.events.some(isKind('crate')), 'kleine Figur bleibt vor den Kisten stehen');
  const big = play(level, 400, () => runRight, { ...startState(level), powers: { ...NO_POWERS, giant: POWER_STEPS } });
  report(
    big.states.some((state) => state.x > 22) && big.events.filter(isKind('crate')).length === 6 && big.events.some(isKind('fold')),
    `große Figur faltet den Schnittling, bricht ${big.events.filter(isKind('crate')).length} Kisten auf und läuft durch den Durchgang`,
  );

  // Unter einer niedrigen Decke darf sie nicht in die Wand wachsen.
  const low = groundWith((box) => box(0, 8, 17, 17, '#'));
  const cramped = play(low, 200, (index) => (index < 60 ? idle : runRight), { ...startState(low), powers: { ...NO_POWERS, giant: POWER_STEPS } });
  report(!cramped.states[50].isBig && cramped.states.at(-1).isBig, 'wächst unter niedriger Decke erst, wenn der Platz reicht');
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
  { column: 92.6, feet: 13, land: 95.5 },
  { column: 95.6, feet: 11, land: 99.5 },
  { column: 117.2, feet: 13, land: 121 },
  { column: 121.2, feet: 14 },
];

/** Laufrichtung, die unter Beachtung des Bremswegs bei `target` endet. */
function steer({ x, velocityX }, target) {
  const rest = target - (x + (velocityX * Math.abs(velocityX)) / 140);
  return Math.abs(rest) < 0.1 ? 0 : Math.sign(rest);
}

/** Spielt den Hauptweg und schreibt dabei die Eingaben je Schritt mit. */
function recordInputs(level) {
  const inputs = [];
  let state = startState(level);
  let isJumping = false;
  let land;
  while (inputs.length < 60 * 60 && !state.isFinished) {
    const { x, y, isGrounded } = state;
    const jumpHere = JUMPS.find((jump) => jump.feet === y && x >= jump.column && x < jump.column + 0.5);
    const isAtJump = isGrounded && jumpHere !== undefined;
    if (isGrounded) land = jumpHere?.land;
    // Schnittlinge: draufspringen, wenn einer kurz vor der Figur ist.
    const isCritterAhead = isGrounded && state.critters.some((critter) => critter.foldedSteps === 0 && critter.y === y && critter.x > x && critter.x - x < 1.9);
    isJumping = isAtJump || isCritterAhead || (isJumping && state.velocityY < 0);
    const input = { run: isGrounded || land === undefined ? 1 : steer(state, land), isJumpHeld: isJumping };
    inputs.push(input);
    state = step(state, input, level).state;
  }
  return inputs;
}

/** Spielt dieselben Eingaben mit beliebig langen Bildern und liefert den ganzen Verlauf als Text. */
function replay(level, inputs, frameSeconds, from = startState(level)) {
  const clock = new FixedStepClock();
  const course = [];
  const events = [];
  let state = from;
  for (let frame = 0; course.length < inputs.length; frame++) {
    clock.advance(frameSeconds(frame), () => {
      if (course.length >= inputs.length) return;
      const result = step(state, inputs[course.length], level);
      state = result.state;
      events.push(...result.events);
      course.push(`${state.x},${state.y},${state.velocityX},${state.velocityY},${countThreads(state)},${[...state.critters, ...state.items, ...state.pulledThreads].map((thing) => thing.x).join('/')}`);
    });
  }
  return { state, events, text: course.join('\n') };
}

function playProbeLevel() {
  const level = parseLevel(rules.PROBE_LEVEL_ROWS);
  const inputs = recordInputs(level);
  const reference = replay(level, inputs, () => 1 / 60);
  const count = (kind) => reference.events.filter(isKind(kind)).length;
  const total = level.threads.length + rules.BOX_THREADS * level.boxes.filter((box) => box.content === 'threads').length;
  report(
    reference.state.isFinished && count('power') === 0,
    `Probelevel ohne Item bis zum Ausgang in ${(inputs.length / 60).toFixed(1)} s, Fäden ${countThreads(reference.state)}/${total}, Sprünge ${count('jump')}, Federn ${count('bounce')}, Stürze ${count('fall')}, Items ${count('power')}${reference.state.isFinished ? '' : `, steht bei ${reference.state.x.toFixed(1)}/${reference.state.y.toFixed(1)}`}`,
  );
  const rates = {
    '24 B/s': () => 1 / 24,
    '30 B/s': () => 1 / 30,
    '90 B/s': () => 1 / 90,
    '120 B/s': () => 1 / 120,
    '144 B/s': () => 1 / 144,
    'unregelmäßig': (frame) => 0.004 + ((frame * 7919) % 97) / 1000,
  };
  // Einmal ohne und einmal mit allen Wirkungen: Items, Magnetfäden und Kisten müssen ebenso gleich laufen.
  const powered = { ...startState(level), powers: { magnet: 3000, shoes: 0, giant: 3000 } };
  for (const [label, from] of [['ohne Items', startState(level)], ['mit Magnet und Riesenknopf', powered]]) {
    const expected = replay(level, inputs, () => 1 / 60, from).text;
    const differing = Object.keys(rates).filter((rate) => replay(level, inputs, rates[rate], from).text !== expected);
    report(differing.length === 0, `${label}: gleicher Verlauf bei ${Object.keys(rates).join(', ')}${differing.length ? ` – abweichend: ${differing.join(', ')}` : ''}`);
  }
}

/** Der Umweg über die drei Bretter: führt er zum Knopf? */
function playDetour() {
  const level = parseLevel(rules.PROBE_LEVEL_ROWS);
  const boards = [
    { from: 52.6, feet: 10, to: 54.6, target: 8 },
    { from: 54.6, feet: 8, to: 52.4, target: 6 },
    { from: 50.6, feet: 6, to: 48.4, target: 4 },
  ];
  const isReached = boards.every(({ from, feet, to, target }) => {
    const start = { ...startState(level), x: from, y: feet, critters: [] };
    const { states } = play(level, 90, (index, state) => ({ run: Math.abs(to - state.x) < 0.15 ? 0 : Math.sign(to - state.x), isJumpHeld: true }), start);
    return states.some((state) => state.isGrounded && state.y === target);
  });
  report(isReached, 'Umweg zum Knopf ist springbar');
}

/** Jedes Kästchen des Probelevels lässt sich vom Boden aus öffnen, das Item erreicht die Figur, die Wirkung passt zur Stelle. */
function playBoxes() {
  const level = parseLevel(rules.PROBE_LEVEL_ROWS);
  for (const box of level.boxes) {
    const feet = box.row + 4;
    const start = { ...startState(level), x: box.column + 0.5, y: feet, critters: [] };
    const { events } = play(level, 600, (index, state) => ({ run: state.items.length > 0 ? steer(state, state.items[0].x) : 0, isJumpHeld: index < 20 }), start);
    const isOpened = events.some((event) => event.kind === 'box' && event.cell === box);
    report(isOpened && (box.content === 'threads' || events.some(isKind('power'))), `Kästchen Spalte ${box.column} (${box.content}) geht vom Boden aus auf`);
  }
  // Wer einfach weiterrennt, bekommt das Item trotzdem.
  for (const box of level.boxes.filter(({ content }) => content !== 'threads')) {
    const start = { ...startState(level), x: box.column - 0.6, y: box.row + 4, velocityX: 6.5, critters: [] };
    const { events } = play(level, 180, (index) => ({ run: 1, isJumpHeld: index < 20 }), start);
    const power = events.find(isKind('power'));
    report(power !== undefined, `Item aus Spalte ${box.column} trifft die weiterlaufende Figur${power ? ` nach ${(power.index / 60).toFixed(1)} s` : ''}`);
  }

  const tunnel = play(level, 170, () => runRight, { ...startState(level), x: 95, y: 13, critters: [], powers: { ...NO_POWERS, giant: POWER_STEPS } });
  report(tunnel.events.filter(isKind('thread')).length === 7 && tunnel.states.some((state) => state.x > 110), 'Riesenknopf öffnet den Durchgang mit 7 Fäden');
}

// ── Levelform ────────────────────────────────────────────────────────────────

function checkLevelErrors() {
  const rows = rules.PROBE_LEVEL_ROWS;
  const withRow = (row, line) => rows.map((current, index) => (index === row ? line : current));
  const cases = {
    'zu kurze Zeile': withRow(4, rows[4].slice(0, 70)),
    'zweiter Start': withRow(2, `S${rows[2].slice(1)}`),
    'kein Ausgang': rows.map((line) => line.replace('Z', '.')),
    'fremdes Zeichen': withRow(1, `..!${rows[1].slice(3)}`),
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

for (const measure of [checkLevelErrors, measureHeights, measureReach, measureForgiveness, measureFall, measureBoxes, measureMagnet, measureGiant, playProbeLevel, playDetour, playBoxes]) {
  measure();
}
console.log(failures === 0 ? 'Alles erreicht.' : `${failures} Abweichungen.`);
process.exitCode = failures === 0 ? 0 : 1;
