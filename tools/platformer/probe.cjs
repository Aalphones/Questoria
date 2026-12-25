// Messwerkzeug für Laufen, Springen, Items, Schirm und Laterne (ADR-047), kein Test-Setup.
// Aufruf: node tools/platformer/probe.cjs [Teil | datei.json ...]. Ohne Angabe laufen alle Teile nebeneinander, Dauer rund
// zwei Minuten. Rechnet die erreichbaren Abstände aus `step`, misst Steuerung und Kräfte und sucht die Level aus levels/
// ab: was ist mit welcher Kraft erreichbar, was ohne sie nicht. Über ganze Level fällt sie dasselbe Urteil wie der Server
// (`check-levels.php`), auch über eigene Dateien in diesem Format. Liegen dort Leuchtflächen `L`, dauert ein Level bis zu fünf Minuten, weil die Suche
// auf den Schnittling warten muss. Exit 1 bei Abweichung.
const { spawn } = require('node:child_process');
const os = require('node:os');

const rules = require('./rules.cjs');
const { explore, inputsTo } = require('./explore.cjs');
const { judge } = require('./verdict.cjs');
const { parseLevel, startState, step, countThreads, sectionOf, readCourse, fileOf, COURSE_IDS, FixedStepClock, NO_POWERS, NO_SKILLS, POWER_STEPS } = rules;

const UMBRELLA = { hasUmbrella: true, hasLantern: false };
const LANTERN = { hasUmbrella: false, hasLantern: true };
const SHOES = { ...NO_POWERS, shoes: POWER_STEPS };
const ALL_ITEMS = { ...SHOES, giant: POWER_STEPS };
/** Fäden und Knöpfe je Prüflevel. */
const FINDS = { roofs: [60, 3], tower: [25, 1], yard: [25, 1] };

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
  grid[0][columns - 1] = 'T';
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
const holdJump = { run: 0, isJumpHeld: true };
const runRight = { run: 1, isJumpHeld: false };
const isKind = (kind) => (event) => event.kind === kind;
const nameOf = (cell) => `${cell.column}/${cell.row}`;

// ── Erreichbare Abstände ─────────────────────────────────────────────────────

/** Springt mit Anlauf von einer Kante bei Spalte 20 auf eine Fläche `rise` Kacheln höher hinter `gap` Kacheln Luft. */
function canReach(gap, rise, { powers = NO_POWERS, skills = NO_SKILLS, maximumSpeed = Infinity } = {}) {
  const level = field({
    paint: (box) => {
      box(0, 19, 20, 29, '#');
      box(20 + gap, 59, 20 - rise, 29, '#');
    },
  });
  let state = { ...startState(level, { skills }), powers };
  for (let index = 0; index < 600; index++) {
    ({ state } = step(state, { run: 1, isJumpHeld: state.x > 20 || !state.isGrounded }, level));
    if (state.velocityX > maximumSpeed) state = { ...state, velocityX: maximumSpeed };
    if (state.isGrounded && state.y === 20 - rise && state.x > 20 + gap - 0.4) return true;
  }
  return false;
}

function widestGap(rise, options) {
  let gap = 0;
  while (gap < 30 && canReach(gap + 1, rise, options)) gap++;
  return gap;
}

/** So schnell darf die Figur höchstens sein, damit keine Lücke über drei Kacheln geht. */
const GENTLE_SPEED = 3.4;

function measureReach() {
  const gaps = [0, 1, 2, 3].map((rise) => widestGap(rise));
  const fastGaps = [0, 1, 2, 3].map((rise) => widestGap(rise, { powers: SHOES }));
  report(gaps[0] >= 3, `Lücke von 3 Kacheln auf gleicher Höhe geht (weiteste ${gaps[0]})`);
  report(gaps[2] >= 2, `zwei Kacheln höher über 2 Kacheln Lücke geht (weiteste ${gaps[2]})`);
  report(fastGaps[0] >= 6 && gaps[0] < 6, `Lücke von 6 Kacheln geht nur mit Flitzeschuhen (weiteste ${fastGaps[0]})`);
  console.log(`       weiteste Lücke bei 0/1/2/3 Kacheln höher: ${gaps.join('/')}, mit Flitzeschuhen ${fastGaps.join('/')}`);
  const gentle = widestGap(0, { maximumSpeed: GENTLE_SPEED });
  report(gentle === 3, `auf Tempo ${GENTLE_SPEED} gebremst geht genau eine Lücke von ${gentle}`);
}

function measureHeights() {
  const ground = field({ paint: (box) => box(0, 59, 20, 29, '#') });
  const peak = (states) => 20 - Math.min(...states.map((state) => state.y));
  const held = peak(play(ground, 120, () => holdJump).states);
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
    return play(level, 60, () => holdJump, from).states.some((state) => state.y < 17.5);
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

// ── Schirm, Laterne, Brücke ──────────────────────────────────────────────────

function measureUmbrella() {
  const drop = field({ start: [2, 2], paint: (box) => box(0, 59, 28, 29, '#') });
  const fastestFall = (skills, input) => {
    const from = { ...startState(drop, { skills }), isGrounded: false, coyoteSteps: 0 };
    return Math.max(...play(drop, 400, () => input, from).states.map((state) => state.velocityY));
  };
  report(
    fastestFall(UMBRELLA, holdJump) <= 2.5 && fastestFall(UMBRELLA, idle) > 10 && fastestFall(NO_SKILLS, holdJump) > 10,
    `Schirm fällt höchstens mit ${fastestFall(UMBRELLA, holdJump)}, losgelassen oder ohne ihn mit ${fastestFall(UMBRELLA, idle)}`,
  );

  const shaft = groundWith((box) => { box(2, 3, 4, 19, 'u'); box(2, 2, 19, 19, '.'); });
  const rise = (skills) => play(shaft, 200, () => ({ run: 0, isJumpHeld: true }), { ...startState(shaft, { skills }), x: 3.5, y: 12, isGrounded: false, coyoteSteps: 0 }).states;
  const speed = -Math.min(...rise(UMBRELLA).map((state) => state.velocityY));
  report(speed === 7 && Math.min(...rise(NO_SKILLS).map((state) => state.y)) === 12, `Aufwind hebt mit ${speed}, ohne Schirm gar nicht`);
  console.log(`       weiteste Lücke im Gleiten: ${widestGap(0, { skills: UMBRELLA })}`);
}

function measureLantern() {
  const level = field({ paint: (box) => { box(0, 5, 20, 29, '#'); box(6, 40, 20, 20, 'l'); } });
  const walk = (skills, steps) => play(level, steps, () => runRight, startState(level, { skills }));
  const isCarried = walk(LANTERN, 400).states.some((state) => state.x > 40);
  report(isCarried && !walk(NO_SKILLS, 100).states.some((state) => state.isGrounded && state.x > 7), 'Leuchtflächen tragen mit der Laterne, ohne sie fällt die Figur');

  const standing = startState(level, { skills: LANTERN });
  const firm = step(standing, idle, level).state.firmGlows;
  const farthest = Math.max(...firm.map((glow) => Math.hypot(glow.column + 0.5 - standing.x, glow.row + 0.5 - (standing.y - 0.7))));
  report(farthest <= 6 && farthest > 5, `fest bis ${farthest.toFixed(1)} Kacheln Abstand`);
}

/** Lässt die Figur dreimal abstürzen, danach hängt die Brücke. */
function fallThreeTimes(level, state) {
  let current = state;
  for (let fall = 0; fall < rules.FALLS_UNTIL_BRIDGE; fall++) {
    current = step({ ...current, y: level.rows + 5, isGrounded: false }, idle, level).state;
    while (current.fallSteps > 0) current = step(current, idle, level).state;
  }
  return current;
}

function measureBridge() {
  const level = field({ paint: (box) => { box(0, 9, 20, 29, '#'); box(25, 59, 20, 29, '#'); box(27, 27, 19, 19, 'C'); } });
  const { events } = play(level, 2400, () => runRight);
  const bridgeAt = events.findIndex(isKind('bridge'));
  const fallsBefore = events.slice(0, bridgeAt).filter(isKind('fall')).length;
  report(bridgeAt > 0 && fallsBefore === 3 && events.slice(bridgeAt).some(isKind('checkpoint')), `nach ${fallsBefore} Stürzen spannt Zwirn eine Brücke, sie führt zum nächsten Haltepunkt`);

  for (const id of rules.SECTION_IDS) {
    const section = sectionOf(id);
    const stops = stopsOf(section);
    const stuck = stops.slice(0, -1).filter((stop, index) => {
      const goal = stops[index + 1];
      const waiting = fallThreeTimes(section.level, startState(section.level, { respawn: stop }));
      const { states } = play(section.level, 60 * 20, (_, state) => (state.bridges.length === 0 ? idle : { run: state.bridges[0].direction, isJumpHeld: false }), { ...waiting, critters: [] });
      return !states.some((state) => state.respawn === goal || state.door === goal);
    });
    report(stuck.length === 0, `${id}: die Brücke führt ohne jede Kraft von jedem Haltepunkt zum nächsten${stuck.length ? `, nicht ab ${stuck.map(nameOf).join(', ')}` : ''}`);
  }
}

// ── Fragentore ───────────────────────────────────────────────────────────────

const GATE_COLUMNS = 14;

/**
 * Tore hintereinander auf ebenem Boden, hinter jedem eine Dachrinne. Unter jeder Schranke liegt ein offener Gang.
 * `correctAnswer` außerhalb der drei Antworten ergibt ein Tor, das nie aufgeht.
 */
function gateLevel(count, correctAnswer) {
  const columns = 30 + count * GATE_COLUMNS;
  const grid = Array.from({ length: 30 }, (_, row) => Array(columns).fill([20, 25].includes(row) ? '#' : '.'));
  for (let index = 0; index < count; index++) {
    const from = 6 + index * GATE_COLUMNS;
    grid[19][from] = '!';
    grid[17].fill('1', from + 2, from + 4);
    grid[14].fill('2', from + 3, from + 7);
    grid[17].fill('3', from + 7, from + 9);
    for (let row = 0; row < 20; row++) grid[row][from + 10] = '|';
    grid[20].fill('^', from + 11, from + 13);
  }
  // Hier geht es hinunter in den Gang.
  grid[20].fill('.', 3, 5);
  grid[19][1] = 'S';
  grid[19][columns - 2] = 'T';
  return parseLevel(grid.map((line) => line.join('')), { gates: Array(count).fill({ answerCount: 3, correctAnswer }) });
}

/** Stellt die Figur mitten auf einen Antwortblock. */
function standOn(level, answer) {
  const [gate] = level.gates;
  const block = gate.blocks[answer];
  return { ...startState(level, { respawn: gate.trigger }), x: (block.left + block.right + 1) / 2, y: block.row };
}

function measureGates() {
  const locked = gateLevel(1, 9);
  const { goal, isComplete, size } = explore(rules, locked, startState(locked), { powers: SHOES, isDone: (state) => state.x > locked.gates[0].barrierColumn });
  report(goal === null && isComplete, `ohne richtige Antwort führt kein Weg am Tor vorbei, auch nicht darüber oder darunter (${size} Lagen)`);

  const level = gateLevel(1, 1);
  const wrong = play(level, 600, () => idle, standOn(level, 0));
  report(
    wrong.events.filter(isKind('gate_answered')).length === 1 && !wrong.events.some(isKind('gate_opened')) && wrong.states.at(-1).openGates.size === 0,
    'falsche Antwort zählt einmal je Stehen und öffnet das Tor nicht',
  );
  const right = play(level, 1200, (index) => (index < 100 || index % 200 < 60 ? idle : { run: index % 400 < 200 ? 1 : -1, isJumpHeld: index % 40 < 20 }), standOn(level, 1));
  const answeredAt = right.events.find(isKind('gate_answered')).index + 1;
  report(right.events.filter(isKind('gate_opened')).length === 1 && right.states.at(-1).openGates.size === 1, 'richtige Antwort öffnet das Tor genau einmal');
  report(answeredAt === rules.ANSWER_STEPS, `eine Antwort zählt nach ${(answeredAt / 60).toFixed(2)} s im Stehen`);
  const passing = { ...standOn(level, 1), x: level.gates[0].blocks[1].left - 0.3, velocityX: rules.RUN_SPEED };
  report(!play(level, 60, () => runRight, passing).events.some(isKind('gate_answered')), 'über einen Block zu laufen ist keine Antwort');
}

/** Spielt nur mit Laufen und Stehen: an jedem Halt „Hilf mir rüber“, an jedem Tor kommt erst eine falsche Antwort. */
function measureHelp() {
  for (const count of [0, 1, 5]) {
    const level = gateLevel(count, 2);
    let state = startState(level);
    let mistakes = 0;
    let hasJumped = false;
    for (let index = 0; index < 60 * 240 && state.door === null; index++) {
      if (state.bridges.length === 0 && state.isGrounded) state = rules.helpAcross(state, level);
      const block = state.answerBlock;
      const isThinking = block !== null && block.answer !== 1 && state.answerSteps < rules.ANSWER_STEPS && Math.abs(state.x - (block.left + block.right + 1) / 2) < 0.6;
      const result = step(state, isThinking ? idle : runRight, level);
      state = result.state;
      mistakes += result.events.filter((event) => event.kind === 'gate_answered' && !event.isCorrect).length;
      hasJumped ||= result.events.some(isKind('jump'));
    }
    report(state.door !== null && !hasJumped && state.openGates.size === count && mistakes === count, `mit „Hilf mir rüber“ geht es ohne eigenen Sprung durch ${count} Tore bis zur Tür, falsche Antworten ${mistakes}`);
  }
}

// ── Aufbau der Abschnitte ────────────────────────────────────────────────────

/** Start, Haltepunkte in Wegreihenfolge, letzte Tür. */
function stopsOf({ level }) {
  return [level.start, ...level.checkpoints, level.doors.at(-1)];
}

function checkSections() {
  for (const id of rules.SECTION_IDS) {
    const section = sectionOf(id);
    const { level, houses } = section;
    const threadBoxes = level.boxes.filter((box) => box.content === 'threads');
    const threads = level.threads.length + rules.BOX_THREADS * threadBoxes.length;
    const [expectedThreads, expectedButtons] = FINDS[id];
    const perHouse = houses.map((house) => {
      const isInside = ({ column }) => column >= house.from && column <= house.to;
      return `${house.name} ${level.threads.filter(isInside).length + rules.BOX_THREADS * threadBoxes.filter(isInside).length}`;
    });
    report(threads === expectedThreads && level.buttons.length === expectedButtons, `${id}: ${level.columns} × ${level.rows}, ${threads} Fäden, ${level.buttons.length} Knöpfe (${perHouse.join(', ')})`);
    report(
      houses[0].from === 0 && houses.at(-1).to === level.columns - 1 && houses.every((house, index) => index === 0 || house.from === houses[index - 1].to + 1),
      `${id}: jede Spalte gehört zu genau einem Haus`,
    );

    const stops = stopsOf(section);
    const widest = stops.slice(1).map((stop, index) => [Math.abs(stop.column - stops[index].column), Math.abs(stop.row - stops[index].row)]);
    report(widest.every(([columns, rows]) => columns <= 25 && rows <= 12), `${id}: Haltepunkte höchstens ${Math.max(...widest.map(([columns]) => columns))} Spalten und ${Math.max(...widest.map(([, rows]) => rows))} Zeilen auseinander`);

    let critters = startState(level).critters;
    const visited = [];
    let state = startState(level);
    for (let index = 0; index < 3600; index++) {
      state = step(state, idle, level).state;
      critters = state.critters;
      critters.forEach((critter) => visited.push(critter));
    }
    const crowded = [level.start, ...level.checkpoints].filter((stop) => visited.some((critter) => Math.abs(critter.y - stop.row - 1) < 0.5 && Math.abs(critter.x - stop.column - 0.5) < 1.2));
    report(crowded.length === 0, `${id}: kein Schnittling kommt an einen Haltepunkt${crowded.length ? `, außer ${crowded.map(nameOf).join(', ')}` : ''}`);

    checkBoxes(id, level);
  }

  const { doors } = sectionOf('roofs').level;
  const [hatch, yard, atelier] = doors;
  report(atelier.column - hatch.column <= 25 && atelier.column - yard.column <= 25, `Turmluke ${atelier.column - hatch.column} und Hofeinstieg ${atelier.column - yard.column} Spalten vor der Ateliertür`);
}

/** Jedes Kästchen lässt sich vom Boden aus öffnen, sein Item erreicht die Figur auch im Weiterlaufen. */
function checkBoxes(id, level) {
  const floorBelow = (column, row) => {
    let floor = row + 1;
    while (!['solid', 'platform'].includes(level.tiles[floor]?.[column])) floor++;
    return floor;
  };
  const problems = [];
  for (const box of level.boxes) {
    const feet = floorBelow(box.column, box.row);
    const start = { ...startState(level), x: box.column + 0.5, y: feet, critters: [] };
    const { events } = play(level, 60, (index) => ({ run: 0, isJumpHeld: index < 20 }), start);
    if (!events.some((event) => event.kind === 'box' && event.cell === box)) problems.push(`${nameOf(box)} geht nicht auf`);
    if (level.boxes.some((other) => other !== box && other.row === box.row && Math.abs(other.column - box.column) < 3)) problems.push(`${nameOf(box)} zu nah am nächsten`);
    if (box.content === 'threads') continue;
    if ([1, 2, 3, 4, 5].some((offset) => !['solid', 'platform'].includes(level.tiles[feet]?.[box.column + offset]))) problems.push(`hinter ${nameOf(box)} fehlt Boden`);
    const running = play(level, 180, (index) => ({ run: 1, isJumpHeld: index < 20 }), { ...start, x: box.column - 0.6, velocityX: 6.5 });
    if (!running.events.some(isKind('power'))) problems.push(`Item aus ${nameOf(box)} verfehlt die laufende Figur`);
  }
  report(problems.length === 0, `${id}: ${level.boxes.length} Kästchen vom Boden aus zu öffnen, Items treffen die laufende Figur${problems.length ? ` – ${problems.join(', ')}` : ''}`);
}

function checkLevelErrors() {
  const rows = [...Array(9).fill('.'.repeat(70)), `.S......T.${'.'.repeat(60)}`, '#'.repeat(70)];
  const withRow = (row, line) => rows.map((current, index) => (index === row ? line : current));
  const cases = {
    'zu kurze Zeile': withRow(1, '.o...'),
    'zweiter Start': withRow(1, `S${rows[1].slice(1)}`),
    'keine Tür': rows.map((line) => line.replace('T', '.')),
    'fremdes Zeichen': withRow(1, `..§${rows[1].slice(3)}`),
    'zu wenige Zeilen': rows.slice(0, 5),
    'Tor ohne Frage': withRow(9, `.S.!${rows[9].slice(4)}`),
    'Schranke ohne Tor': withRow(1, `....|${rows[1].slice(5)}`),
  };
  for (const [label, broken] of Object.entries(cases)) {
    let message = '';
    try {
      parseLevel(broken);
    } catch (error) {
      message = error.message;
    }
    report(message !== '', `${label}: ${message || 'kein Fehler'}`);
  }
}

// ── Abschnitte absuchen ──────────────────────────────────────────────────────

/** Mit wechselndem Aufwind zählt die Zeit als Teil des Zustands, ebenso mit laufenden Lichtern. */
const WIND_TIME = (state) => Math.floor((state.steps % 240) / 30);
const CRITTER_TIME = (state) => Math.floor(state.steps / 60);

const missing = (cells, found) => cells.filter((cell) => !found.has(cell));
const listOf = (cells) => cells.map(nameOf).join(', ') || 'nichts';

/** Spielt dieselben Eingaben mit beliebig langen Bildern und liefert den ganzen Verlauf als Text. */
function replay(level, inputs, frameSeconds, from) {
  const clock = new FixedStepClock();
  const course = [];
  let state = from;
  for (let frame = 0; course.length < inputs.length; frame++) {
    clock.advance(frameSeconds(frame), () => {
      if (course.length >= inputs.length) return;
      ({ state } = step(state, inputs[course.length], level));
      course.push(`${state.x},${state.y},${state.velocityX},${state.velocityY},${countThreads(state)},${state.firmGlows.length},${[...state.critters, ...state.items, ...state.pulledThreads].map((thing) => thing.x).join('/')}`);
    });
  }
  return { state, text: course.join('\n') };
}

function checkFrameRates(id, goal, from) {
  const { level } = sectionOf(id);
  const inputs = inputsTo(goal);
  const rates = {
    '24 B/s': () => 1 / 24,
    '30 B/s': () => 1 / 30,
    '90 B/s': () => 1 / 90,
    '120 B/s': () => 1 / 120,
    '144 B/s': () => 1 / 144,
    'unregelmäßig': (frame) => 0.004 + ((frame * 7919) % 97) / 1000,
  };
  for (const [label, start] of [['ohne Items', from], ['mit Magnet und Riesenknopf', { ...from, powers: { magnet: 3000, shoes: 0, giant: 3000 } }]]) {
    const expected = replay(level, inputs, () => 1 / 60, start).text;
    const differing = Object.keys(rates).filter((rate) => replay(level, inputs, rates[rate], start).text !== expected);
    report(differing.length === 0, `${id} ${label}: gleicher Verlauf über ${(inputs.length / 60).toFixed(1)} s bei ${Object.keys(rates).join(', ')}${differing.length ? ` – abweichend: ${differing.join(', ')}` : ''}`);
  }
}

function exploreRoofs(skills, powers, openDoors, label) {
  const { level } = sectionOf('roofs');
  const isDone = (state) => state.door === level.doors.at(-1);
  const { touched, goal, isComplete } = explore(rules, level, startState(level, { skills }), { powers, isDone, isExhaustive: true });
  const names = ['Turmluke', 'Hof', 'Atelier'];
  const open = level.doors.filter((door) => touched.doors.has(door)).map((door) => names[level.doors.indexOf(door)]);
  report(isComplete && open.join() === openDoors.join(), `Dächer ${label}: offen sind ${open.join(', ') || 'keine Türen'}`);
  return { touched, goal };
}

function exploreRoofsFree() {
  const section = sectionOf('roofs');
  const { level } = section;
  const { touched, goal } = exploreRoofs(NO_SKILLS, undefined, ['Atelier'], 'ohne Kraft');
  const lost = missing(level.threads, touched.threads);
  report(lost.every((cell) => level.crates.some((crate) => crate.row === cell.row)) && missing(level.buttons, touched.buttons).length === 0, `Dächer ohne Item: nur hinter Kisten fehlen Fäden (${listOf(lost)}), alle Knöpfe erreichbar`);

  // Je Strecke gesucht: über den ganzen Weg gingen langsame Zustände in der Rundung verloren.
  const stops = stopsOf(section);
  const paths = stops.slice(1).map((stop, index) => explore(rules, level, startState(level, { respawn: stops[index] }), { maximumSpeed: GENTLE_SPEED, isDone: hasArrived(stop) }).goal);
  const seconds = paths.reduce((sum, path) => sum + (path === null ? NaN : inputsTo(path).length / 60), 0);
  report(!Number.isNaN(seconds), `Hauptweg der Dächer geht auch auf Tempo ${GENTLE_SPEED} gebremst, also ohne Sprung über drei Kacheln: ${seconds.toFixed(1)} s`);
  checkFrameRates('roofs', goal, startState(level));
}

function exploreTower() {
  const { level } = sectionOf('tower');
  const door = level.doors.at(-1);
  const from = startState(level, { skills: UMBRELLA });
  const { touched, goal } = explore(rules, level, from, { timeBucket: WIND_TIME, isDone: (state) => state.door === door, isExhaustive: true });
  report(goal !== null, `Turm mit Schirm bis zur letzten Tür: ${goal ? `${(inputsTo(goal).length / 60).toFixed(1)} s` : 'kein Weg'}`);
  const lost = [...missing(level.threads, touched.threads), ...missing(level.buttons, touched.buttons), ...missing(level.checkpoints, touched.checkpoints)];
  report(lost.length === 0, `Turm mit Schirm: unerreichbar ist ${listOf(lost)}`);
  if (goal !== null) checkFrameRates('tower', goal, from);
}

const STRETCH_MARGIN = 8;

/** Grenzen der Strecke zwischen zwei Haltepunkten. */
function stretchOf(from, to) {
  const left = Math.min(from.column, to.column) - STRETCH_MARGIN;
  const right = Math.max(from.column, to.column) + STRETCH_MARGIN;
  return { left, right, isOutside: (state) => state.x < left || state.x > right };
}

const hasArrived = (goal) => (state) =>
  state.door === goal || (state.isGrounded && Math.abs(state.x - goal.column - 0.5) < 0.85 && Math.abs(state.y - goal.row - 1) < 0.1);

/** Der Hof in Strecken: jede wird für sich ganz abgesucht, sonst dauert er zu lange. */
function exploreYardStretch(index) {
  const section = sectionOf('yard');
  const { level } = section;
  const stops = stopsOf(section);
  const [from, to] = [stops[index], stops[index + 1]];
  const { left, right, isOutside } = stretchOf(from, to);
  const start = startState(level, { respawn: from, skills: LANTERN });
  const { touched, goal, isComplete } = explore(rules, level, start, { timeBucket: CRITTER_TIME, isOutside, isDone: hasArrived(to), isExhaustive: true, maximumSteps: 60 * 12 });
  const isHere = ({ column }) => column >= Math.max(from.column, left) && column <= Math.min(to.column, right);
  const lost = [...missing(level.threads, touched.threads), ...missing(level.buttons, touched.buttons)].filter(isHere);
  report(goal !== null && isComplete, `Hof mit Laterne, ${nameOf(from)} bis ${nameOf(to)}: ${goal ? `${(inputsTo(goal).length / 60).toFixed(1)} s` : 'kein Weg'}`);
  report(lost.length === 0, `Hof mit Laterne, ${nameOf(from)} bis ${nameOf(to)}: unerreichbar ist ${listOf(lost)}`);
  if (index === 1 && goal !== null) checkFrameRates('yard', goal, start);
}

/** Zwischen den Haltepunkten hilft nichts außer der eigenen Kraft. Die letzten Schritte zur Tür zählen nicht. */
function exploreWithout(id, label, skills, powers) {
  const section = sectionOf(id);
  const { level } = section;
  const stops = stopsOf(section).slice(0, -1);
  const passable = stops.slice(0, -1).filter((from, index) => {
    const to = stops[index + 1];
    const { isOutside } = stretchOf(from, to);
    return explore(rules, level, startState(level, { respawn: from, skills }), { powers, isOutside, isDone: hasArrived(to), timeBucket: WIND_TIME }).goal !== null;
  });
  report(passable.length === 0, `${id} ${label}: keine Strecke zwischen zwei Haltepunkten geht${passable.length ? `, außer ab ${passable.map(nameOf).join(', ')}` : ''}`);
}

/** Spielt ein ganzes Level und vergleicht das Urteil mit `expected`. */
function judgeCourse(file) {
  const course = readCourse(file);
  const expected = course.expected ?? null;
  const found = judge(rules, course);
  const text = (verdict) => (verdict === null ? 'schaffbar' : `${verdict.code} in Zeile ${verdict.row}, Spalte ${verdict.column}`);
  report(text(found) === text(expected), `${course.title}: ${text(found)}, erwartet ${text(expected)}`);
}

/** Die längsten zuerst, dann sind alle früher fertig. */
const PARTS = {
  turm: exploreTower,
  'turm-ohne': () => exploreWithout('tower', 'ohne Kraft, mit Schuhen und Riesenknopf', NO_SKILLS, ALL_ITEMS),
  'turm-laterne': () => exploreWithout('tower', 'nur mit der Laterne', LANTERN),
  'hof-ohne': () => exploreWithout('yard', 'ohne Kraft, mit Schuhen und Riesenknopf', NO_SKILLS, ALL_ITEMS),
  'hof-schirm': () => exploreWithout('yard', 'nur mit dem Schirm', UMBRELLA),
  ...Object.fromEntries(COURSE_IDS.map((id) => [`level-${id}`, () => judgeCourse(fileOf(id))])),
  regeln: () => [checkLevelErrors, measureHeights, measureReach, measureForgiveness, measureFall, measureBoxes, measureMagnet, measureGiant, measureUmbrella, measureLantern, measureGates, measureHelp].forEach((measure) => measure()),
  aufbau: () => [checkSections, measureBridge].forEach((check) => check()),
  daecher: exploreRoofsFree,
  'daecher-schuhe': () => exploreRoofs(NO_SKILLS, SHOES, ['Atelier'], 'mit Flitzeschuhen'),
  'daecher-items': () => {
    const { threads } = exploreRoofs(NO_SKILLS, ALL_ITEMS, ['Atelier'], 'mit Schuhen und Riesenknopf').touched;
    report(missing(sectionOf('roofs').level.threads, threads).length === 0, 'Dächer mit Riesenknopf: alle Fäden erreichbar');
  },
  'daecher-schirm': () => exploreRoofs(UMBRELLA, SHOES, ['Turmluke', 'Atelier'], 'mit Schirm und Schuhen'),
  'daecher-laterne': () => exploreRoofs(LANTERN, SHOES, ['Hof', 'Atelier'], 'mit Laterne und Schuhen'),
  ...Object.fromEntries([0, 1, 2, 3, 4].map((index) => [`hof-${index + 1}`, () => exploreYardStretch(index)])),
};

/** Jeder Teil läuft als eigener Prozess, zwei Kerne bleiben frei. */
async function runAll() {
  const waiting = Object.keys(PARTS).reverse();
  const total = waiting.length;
  let done = 0;
  let failed = 0;
  const runNext = async () => {
    for (let part = waiting.pop(); part !== undefined; part = waiting.pop()) {
      const startedAt = Date.now();
      const child = spawn(process.execPath, [__filename, part]);
      let output = '';
      child.stdout.on('data', (chunk) => (output += chunk));
      child.stderr.on('data', (chunk) => (output += chunk));
      const code = await new Promise((resolve) => child.on('close', resolve));
      if (code !== 0) failed++;
      console.log(`[${++done}/${total}] ${part}, ${Math.round((Date.now() - startedAt) / 1000)} s\n${output.trimEnd()}`);
    }
  };
  await Promise.all(Array.from({ length: Math.max(os.availableParallelism() - 2, 1) }, runNext));
  console.log(failed === 0 ? 'Alles erreicht.' : `${failed} Teile mit Abweichungen.`);
  process.exitCode = failed === 0 ? 0 : 1;
}

const [, , part] = process.argv;
if (part === undefined) {
  runAll();
} else if (part.endsWith('.json')) {
  process.argv.slice(2).forEach(judgeCourse);
  process.exitCode = failures === 0 ? 0 : 1;
} else if (PARTS[part] === undefined) {
  console.error(`Unbekannter Teil „${part}“. Möglich: ${Object.keys(PARTS).join(', ')}`);
  process.exitCode = 1;
} else {
  PARTS[part]();
  process.exitCode = failures === 0 ? 0 : 1;
}
