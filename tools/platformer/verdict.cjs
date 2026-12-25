// Urteilt mit den echten Spielregeln über ein ganzes Level, in der Reihenfolge von `LevelRoutes.php` auf dem Server:
// Antwortblöcke, Ziele, Sackgassen, Umwege um ein Tor. Zeile und Spalte zählen wie dort ab 1.
const { explore, chart } = require('./explore.cjs');

/** So viele Spalten neben einer Strecke gehören noch dazu. */
const MARGIN = 12;
/** Zählt keine Antwort als richtig, dann bleibt jedes Tor zu. */
const NEVER = 9;

/** Wechselnder Aufwind: vier Abschnitte je Umlauf. */
const WIND_STEPS = 60;

const placeOf = (column, row) => ({ row: row + 1, column: column + 1 });
const between = (from, to) => (state) => state.x < Math.min(from.column, to.column) - MARGIN || state.x > Math.max(from.column, to.column) + MARGIN;

/**
 * Trägt auf der Strecke etwas nur zeitweise, gehört der Stand von Wind und Licht zur Lage der Figur. Sonst käme Warten in der Suche nicht vor.
 */
function clockFor(level, from, to) {
  const left = Math.min(from.column, to.column) - MARGIN;
  const right = Math.max(from.column, to.column) + MARGIN;
  const hasWind = level.tiles.some((row) => row.slice(Math.max(left, 0), right + 1).some((tile) => tile === 'updraftFirst' || tile === 'updraftSecond'));
  const glows = level.glows.filter((glow) => glow.needsCritterLight && glow.column >= left && glow.column <= right);

  return (state) => {
    const wind = hasWind ? Math.floor(state.steps / WIND_STEPS) % 4 : 0;
    const lights = glows.length === 0 ? [] : state.critters.filter((critter) => critter.carriesLight);
    return [wind, ...lights.map((light) => Math.round(light.x) * light.direction)].join('/');
  };
}

/** Bereich und Uhr einer Strecke. */
const stretch = (level, from, to) => ({ isOutside: between(from, to), timeBucket: clockFor(level, from, to) });

function judge(rules, { rows, gates, powers }) {
  const skills = rules.skillsFrom(powers);
  const parse = (correct) => rules.parseLevel(rows, { gates: gates.map((gate) => ({ answerCount: gate.answers, correctAnswer: correct ?? gate.correct })) });
  const locked = parse(NEVER);
  const open = parse();
  const opened = { skills, openGates: new Set(open.gates) };
  const door = open.doors[0];
  const stops = [open.start, ...open.checkpoints, door];
  const game = { rules, skills };

  return (
    findClosedAnswer(game, locked) ??
    findClosedGoal(game, open, opened, stops) ??
    findTrap(game, open, opened, stops, locked) ??
    findBypass(game, rows, open)
  );
}

/** Berührt den Haltepunkt oder ist durch die Tür. */
const isAt = (goal) => (state) =>
  state.door === goal || (Math.abs(state.x - goal.column - 0.5) < 0.85 && state.y > goal.row + 0.05 && state.y - 1.4 < goal.row + 0.95);

/** Die andern Tore sind offen, wie auf dem Server. */
const onlyClosed = (level, gate) => new Set(level.gates.filter((other) => other !== gate));

function findClosedAnswer({ rules, skills }, level) {
  for (const gate of level.gates) {
    const start = rules.startState(level, { respawn: gate.trigger, skills, openGates: onlyClosed(level, gate) });
    const section = stretch(level, gate.trigger, { column: gate.barrierColumn });
    const closed = gate.blocks.find((block) => explore(rules, level, start, { ...section, isDone: (state) => state.answerBlock === block }).goal === null);
    if (closed !== undefined) return { code: 'unreachable_answer', ...placeOf(closed.left, closed.row) };
  }
  return null;
}

function findClosedGoal({ rules }, level, options, stops) {
  for (const [index, goal] of stops.slice(1).entries()) {
    const start = rules.startState(level, { ...options, respawn: stops[index] });
    const section = stretch(level, stops[index], goal);
    if (explore(rules, level, start, { ...section, isDone: isAt(goal) }).goal !== null) continue;
    // Hier geht es nicht weiter: gleich hinter dem letzten Boden, auf dem die Figur noch stand.
    const { spots } = chart(rules, level, start, { ...section, isExit: isAt(goal) });
    const last = spots.reduce((best, spot) => (spot.column > best.column ? spot : best));
    return { code: 'unreachable_goal_tile', ...placeOf(last.column + 1, last.row + 1) };
  }
  return null;
}

function findTrap({ rules, skills }, level, options, stops, locked) {
  const trapped = stops.slice(1).flatMap((goal, index) => {
    const start = rules.startState(level, { ...options, respawn: stops[index] });
    return chart(rules, level, start, { ...stretch(level, stops[index], goal), isExit: isAt(goal) }).trapped;
  });
  for (const gate of locked.gates) {
    const start = rules.startState(locked, { respawn: gate.trigger, skills, openGates: onlyClosed(locked, gate) });
    const section = stretch(locked, gate.trigger, { column: gate.barrierColumn });
    for (const block of gate.blocks) trapped.push(...chart(rules, locked, start, { ...section, isExit: (state) => state.answerBlock === block }).trapped);
  }
  const [first] = trapped.sort((one, other) => one.column - other.column || one.row - other.row);
  return first === undefined ? null : { code: 'level_dead_end', ...placeOf(first.column, first.row) };
}

/** Das Spiel sperrt die ganze Spalte. Hier zählt die Schranke so, wie sie gezeichnet ist. */
function findBypass({ rules, skills }, rows, level) {
  const drawn = rules.parseLevel(rows.map((line) => line.replace(/\|/g, '#').replace(/[123]/g, '=').replace(/!/g, '.')));
  for (const gate of level.gates) {
    const start = rules.startState(drawn, { respawn: gate.trigger, skills });
    const behind = gate.barrierColumn + 1;
    const isOutside = (state) => state.y < 1 || between(gate.trigger, { column: behind })(state);
    const { goal } = explore(rules, drawn, start, { isOutside, isDone: (state) => state.x > behind + 0.4 });
    if (goal === null) continue;
    let node = goal;
    while (node.parent !== null && node.state.x > gate.barrierColumn + 0.5) node = node.parent;
    let row = Math.floor(node.state.y - 0.5);
    while (drawn.tiles[row - 1]?.[gate.barrierColumn] === 'air') row--;
    return { code: 'gate_bypass', ...placeOf(gate.barrierColumn, row) };
  }
  return null;
}

module.exports = { judge };
