// Sucht mit den echten Regeln ab, wohin die Figur in einem Abschnitt kommt (Breitensuche über gerundete Zustände).
// Jede Eingabe wird `HOLD_STEPS` Schritte gehalten, das sind zehn Entscheidungen je Sekunde.
const HOLD_STEPS = 6;
const INPUTS = [-1, 0, 1].flatMap((run) => [true, false].map((isJumpHeld) => ({ run, isJumpHeld })));
/** Halbe Kacheln, Tempo in Stufen: fein genug für jeden Sprung, grob genug für wenige Sekunden Rechenzeit. */
const CELL = 2;

function keyOf(state, timeBucket) {
  return [
    Math.round(state.x * CELL),
    Math.round(state.y * CELL),
    Math.round(state.velocityX / 3.3),
    Math.round(state.velocityY / 4),
    state.isGrounded ? 1 : 0,
    state.wasJumpHeld ? 1 : 0,
    timeBucket(state),
  ].join();
}

/** Ohne Fäden rechnet ein Schritt ein Vielfaches schneller, sie werden an den Lagen der Figur abgelesen. */
function withoutFinds(level) {
  return { ...level, threads: [], buttons: [], treasures: [], checkpoints: [] };
}

/**
 * @param options.maximumSpeed Bremst die Figur, um einen leichten Weg nachzuweisen.
 * @param options.isDone Beendet die Suche, sobald ein Zustand genügt.
 * @param options.isExhaustive Sucht nach dem ersten Ziel weiter, um alles Erreichbare zu finden.
 * @param options.maximumSteps Längster Weg in Rechenschritten.
 * @param options.isOutside Verwirft Zustände außerhalb der Strecke, das spart Rechenzeit.
 * @param options.powers Items, die dauerhaft wirken, für den Nachweis, dass sie nichts öffnen.
 */
function explore(rules, level, start, options = {}) {
  const { maximumSpeed = Infinity, isDone = () => false, isOutside = () => false, isExhaustive = false, maximumSteps = Infinity, powers, timeBucket = () => 0, limit = 1_500_000 } = options;
  const bare = withoutFinds(level);
  const first = { ...start, ...(powers ? { powers } : {}) };
  const seen = new Set([keyOf(first, timeBucket)]);
  const touched = { threads: new Set(), buttons: new Set(), checkpoints: new Set(), doors: new Set() };
  const reachesOf = (state, cell) =>
    Math.abs(state.x - cell.column - 0.5) < 0.85 && state.y > cell.row + 0.05 && state.y - 1.4 < cell.row + 0.95;
  let frontier = [{ state: first, parent: null, input: null }];
  let steps = 0;
  let goal = null;
  let depth = 0;

  while (frontier.length > 0 && (goal === null || isExhaustive) && seen.size < limit && depth < maximumSteps) {
    depth += HOLD_STEPS;
    const next = [];
    for (const node of frontier) {
      for (const input of INPUTS) {
        let { state } = node;
        let isLost = false;
        for (let index = 0; index < HOLD_STEPS && !isLost; index++) {
          state = rules.step(state, input, bare).state;
          steps++;
          if (Math.abs(state.velocityX) > maximumSpeed) state = { ...state, velocityX: Math.sign(state.velocityX) * maximumSpeed };
          if (powers) state = { ...state, powers };
          if (state.fallSteps > 0 || isOutside(state)) isLost = true;
          for (const kind of ['threads', 'buttons', 'checkpoints']) {
            for (const cell of level[kind]) if (reachesOf(state, cell)) touched[kind].add(cell);
          }
          if (state.door !== null) {
            touched.doors.add(state.door);
            isLost = true;
          }
        }
        const reached = { state, parent: node, input };
        if (isDone(state)) {
          goal ??= reached;
          if (!isExhaustive) break;
        }
        if (isLost) continue;
        const key = keyOf(state, timeBucket);
        if (seen.has(key)) continue;
        seen.add(key);
        next.push(reached);
      }
      if (goal !== null && !isExhaustive) break;
    }
    frontier = next;
  }

  return { touched, goal, size: seen.size, steps, isComplete: seen.size < limit };
}

/** Die Eingaben je Schritt bis zu einem gefundenen Zustand. */
function inputsTo(node) {
  const inputs = [];
  for (let current = node; current.input !== null; current = current.parent) {
    for (let index = 0; index < HOLD_STEPS; index++) inputs.push(current.input);
  }
  return inputs.reverse();
}

module.exports = { explore, inputsTo };
