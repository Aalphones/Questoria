import {
  isGridPuzzleConfig,
  type GridBoard,
  type GridDirection,
  type GridEffect,
  type GridMotionPhase,
  type GridMove,
  type GridPuzzleConfig,
  type GridShape,
  type GridState,
  type GridTile,
  type GridTurn,
} from './grid-puzzle.types';
import { recipeMove, recipeLegal } from './grid-puzzle-recipes';

const MAX_CASCADES = 12;
const gridMask = (c: GridPuzzleConfig): string =>
  c.mask?.join('') ?? '.'.repeat(c.width * c.height);
export const openCell = (c: GridPuzzleConfig, i: number): boolean =>
  Number.isInteger(i) && i >= 0 && i < c.width * c.height && gridMask(c)[i] !== '#';
export const adjacent = (c: GridPuzzleConfig, a: number, b: number): boolean =>
  openCell(c, a) &&
  openCell(c, b) &&
  Math.abs((a % c.width) - (b % c.width)) +
    Math.abs(Math.floor(a / c.width) - Math.floor(b / c.width)) ===
    1;
const tileKind = (c: GridPuzzleConfig, id: string) => c.palette.find((k) => k.id === id);
const matchKind = (c: GridPuzzleConfig, t: GridTile | null) =>
  t ? (tileKind(c, t.kind)?.match_kind ?? t.kind) : null;
const nudge = (rng: number): number => {
  let x = rng || 0x6d2b79f5;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return x >>> 0;
};
/** The only mutable state is a private transaction copy; rejected turns return the original. */
export class GridTransaction {
  board: (GridTile | null)[];
  tray: (string | null)[];
  rng: number;
  nextId: number;
  score: number;
  collected: Record<string, number>;
  combo: number;
  readonly effects: GridEffect[] = [];
  readonly motion: GridMotionPhase[] = [];
  private motionEffectIndex = 0;
  constructor(
    readonly config: GridPuzzleConfig,
    readonly before: GridState,
    private readonly captureMotion = false,
  ) {
    this.board = [...before.board];
    this.tray = [...before.tray];
    this.rng = before.rng;
    this.nextId = before.nextId;
    this.score = before.score;
    this.collected = { ...before.collected };
    this.combo = before.combo;
  }
  /** Visual-only inspection of the exact real board after the preceding effects. */
  capture(type: GridMotionPhase['type']): void {
    if (!this.captureMotion || this.effects.length === this.motionEffectIndex) return;
    this.motion.push({
      type,
      board: [...this.board],
      effects: this.effects.slice(this.motionEffectIndex),
    });
    this.motionEffectIndex = this.effects.length;
  }
  random(n: number): number {
    this.rng = nudge(this.rng);
    return this.rng % n;
  }
  create(kind: string): GridTile {
    return { id: this.nextId++, kind };
  }
  remove(cells: readonly number[]): number {
    let count = 0;
    const actual: number[] = [],
      ids: number[] = [];
    for (const i of new Set(cells)) {
      const t = this.board[i];
      if (!t) continue;
      this.collected[t.kind] = (this.collected[t.kind] ?? 0) + 1;
      this.board[i] = null;
      count++;
      actual.push(i);
      ids.push(t.id);
    }
    if (count) this.effects.push({ type: 'clear', cells: actual, ids });
    return count;
  }
  spawn(i: number, kind: string): void {
    const t = this.create(kind);
    this.board[i] = t;
    this.effects.push({ type: 'spawn', cells: [i], ids: [t.id] });
  }
  finish(turn: number, result: GridState['result'] = 'running'): GridState {
    return {
      version: 1,
      rng: this.rng,
      nextId: this.nextId,
      turn,
      board: this.board,
      tray: this.tray,
      score: this.score,
      collected: this.collected,
      combo: this.combo,
      result,
    };
  }
}
function blank(c: GridPuzzleConfig): GridState {
  return {
    version: 1,
    rng: c.seed >>> 0,
    nextId: 1,
    turn: 0,
    board: Array(c.width * c.height).fill(null),
    tray: [],
    score: 0,
    collected: {},
    combo: 0,
    result: 'running',
  };
}
/** Connected horizontal/vertical runs; intersections occur once in the union. */
export function matchCells(c: GridPuzzleConfig, board: GridBoard): number[] {
  const out = new Set<number>();
  const scan = (line: number[]) => {
    let start = 0;
    while (start < line.length) {
      const k = matchKind(c, board[line[start]]);
      let end = start + 1;
      while (
        k &&
        end < line.length &&
        openCell(c, line[end]) &&
        matchKind(c, board[line[end]]) === k
      )
        end++;
      if (k && openCell(c, line[start]) && end - start >= 3)
        for (let i = start; i < end; i++) out.add(line[i]);
      start = end;
    }
  };
  for (let y = 0; y < c.height; y++)
    scan(Array.from({ length: c.width }, (_, x) => y * c.width + x));
  for (let x = 0; x < c.width; x++)
    scan(Array.from({ length: c.height }, (_, y) => y * c.width + x));
  return [...out].sort((a, b) => a - b);
}
function expandSpecials(t: GridTransaction, found: number[]): number[] {
  const c = t.config,
    all = new Set(found);
  for (const i of all) {
    const tile = t.board[i],
      special = tile && tileKind(c, tile.kind)?.special;
    if (!special) continue;
    const x = i % c.width,
      y = Math.floor(i / c.width);
    for (let j = 0; j < t.board.length; j++) {
      if (!openCell(c, j) || !t.board[j]) continue;
      const dx = Math.abs((j % c.width) - x),
        dy = Math.abs(Math.floor(j / c.width) - y);
      if (
        (special === 'row' && dy === 0) ||
        (special === 'column' && dx === 0) ||
        (special === 'burst' && dx <= 1 && dy <= 1)
      )
        all.add(j);
    }
  }
  return [...all].sort((a, b) => a - b);
}
/** Gravity is split at masked cells, so no tile moves through a physical wall. */
function lines(c: GridPuzzleConfig, direction: GridDirection): number[][] {
  const vertical = direction === 'up' || direction === 'down',
    reverse = direction === 'down' || direction === 'right',
    count = vertical ? c.width : c.height,
    length = vertical ? c.height : c.width,
    result: number[][] = [];
  for (let lane = 0; lane < count; lane++) {
    let segment: number[] = [];
    for (let step = 0; step < length; step++) {
      const p = reverse ? length - step - 1 : step,
        i = vertical ? p * c.width + lane : lane * c.width + p;
      if (openCell(c, i)) segment.push(i);
      else if (segment.length) {
        result.push(segment);
        segment = [];
      }
    }
    if (segment.length) result.push(segment);
  }
  return result;
}
function fallAndFill(t: GridTransaction): void {
  for (const line of lines(t.config, 'down')) {
    const old = line.map((i) => t.board[i]).filter((x): x is GridTile => x !== null);
    for (let j = 0; j < line.length; j++) {
      const i = line[j],
        v = old[j];
      if (v) {
        if (t.board[i]?.id !== v.id) t.effects.push({ type: 'move', cells: [i], ids: [v.id] });
        t.board[i] = v;
      } else t.spawn(i, t.config.spawn![t.random(t.config.spawn!.length)]);
    }
  }
}
function hasSwap(c: GridPuzzleConfig, board: GridBoard): boolean {
  for (let a = 0; a < board.length; a++) {
    if (!board[a]) continue;
    for (const b of [a + 1, a + c.width]) {
      if (!adjacent(c, a, b) || !board[b] || matchKind(c, board[a]) === matchKind(c, board[b]))
        continue;
      const copy = [...board];
      [copy[a], copy[b]] = [copy[b], copy[a]];
      if (matchCells(c, copy).some((i) => i === a || i === b)) return true;
    }
  }
  return false;
}
function applySwap(t: GridTransaction, move: GridMove): boolean {
  if (move.type !== 'swap') return false;
  const { from: a, to: b } = move,
    c = t.config;
  if (
    !adjacent(c, a, b) ||
    !t.board[a] ||
    !t.board[b] ||
    matchKind(c, t.board[a]) === matchKind(c, t.board[b])
  )
    return false;
  [t.board[a], t.board[b]] = [t.board[b], t.board[a]];
  let found = matchCells(c, t.board);
  if (!found.some((i) => i === a || i === b)) return false;
  t.effects.push({ type: 'move', cells: [a, b], ids: [t.board[a]!.id, t.board[b]!.id] });
  t.capture('swap');
  let cascade = 0;
  while (found.length && cascade < MAX_CASCADES) {
    cascade++;
    t.score += t.remove(expandSpecials(t, found)) * cascade;
    t.capture('clear');
    fallAndFill(t);
    t.capture('fall');
    found = matchCells(c, t.board);
  }
  t.combo = cascade;
  if (found.length) t.effects.push({ type: 'limit', cells: [] });
  return true;
}
export function shapeCells(
  c: GridPuzzleConfig,
  shape: GridShape,
  at: number,
  rotation: number,
): number[] | null {
  if (
    !openCell(c, at) ||
    !Number.isInteger(rotation) ||
    rotation < 0 ||
    rotation > 3 ||
    (rotation !== 0 && !shape.rotatable)
  )
    return null;
  let points = shape.cells.map(([x, y]) => [x, y]);
  for (let r = 0; r < rotation; r++) points = points.map(([x, y]) => [-y, x]);
  const minX = Math.min(...points.map((p) => p[0])),
    minY = Math.min(...points.map((p) => p[1]));
  const x = at % c.width,
    y = Math.floor(at / c.width),
    out = points.map(([a, b]) => [x + a - minX, y + b - minY]);
  if (
    out.some(
      ([a, b]) => a < 0 || a >= c.width || b < 0 || b >= c.height || !openCell(c, b * c.width + a),
    )
  )
    return null;
  return out.map(([a, b]) => b * c.width + a);
}
export function placement(
  c: GridPuzzleConfig,
  s: GridState,
  slot: number,
  at: number,
  rotation: number,
): number[] | null {
  if (!Number.isInteger(slot) || slot < 0 || slot >= s.tray.length) return null;
  const shape = c.shapes?.find((x) => x.id === s.tray[slot]);
  if (!shape) return null;
  const cells = shapeCells(c, shape, at, rotation);
  return cells && cells.every((i) => !s.board[i]) ? cells : null;
}
function refillTray(t: GridTransaction): void {
  t.tray = Array.from(
    { length: t.config.tray_size ?? 3 },
    () => t.config.shapes![t.random(t.config.shapes!.length)].id,
  );
  t.effects.push({ type: 'refill', cells: [] });
}
function clearLines(t: GridTransaction): number[] {
  const c = t.config,
    all = new Set<number>();
  const add = (cells: number[]) => {
    const playable = cells.filter((i) => openCell(c, i));
    if (playable.length >= 2 && playable.every((i) => !!t.board[i]))
      playable.forEach((i) => all.add(i));
  };
  for (let y = 0; y < c.height; y++)
    add(Array.from({ length: c.width }, (_, x) => y * c.width + x));
  for (let x = 0; x < c.width; x++)
    add(Array.from({ length: c.height }, (_, y) => y * c.width + x));
  return [...all].sort((a, b) => a - b);
}
function applyPlacement(t: GridTransaction, move: GridMove): boolean {
  if (move.type !== 'place') return false;
  const cells = placement(t.config, t.before, move.slot, move.at, move.rotation);
  if (!cells) return false;
  const shape = t.config.shapes!.find((s) => s.id === t.tray[move.slot])!;
  for (const i of cells) t.board[i] = t.create(shape.kind);
  t.effects.push({ type: 'place', cells, ids: cells.map((i) => t.board[i]!.id) });
  t.capture('place');
  t.score += cells.length;
  t.tray[move.slot] = null;
  const clear = clearLines(t);
  t.combo = clear.length ? t.combo + 1 : 0;
  t.score += t.remove(clear) * t.combo * 2;
  t.capture('clear');
  if (t.tray.every((s) => s === null)) refillTray(t);
  return true;
}
function canPlace(c: GridPuzzleConfig, s: GridState): boolean {
  return s.tray.some((id, slot) => {
    const shape = c.shapes?.find((x) => x.id === id);
    return (
      !!shape &&
      s.board.some((_, i) =>
        Array.from({ length: shape.rotatable ? 4 : 1 }, (_, r) => r).some(
          (r) => placement(c, s, slot, i, r) !== null,
        ),
      )
    );
  });
}
function upgrade(c: GridPuzzleConfig, kind: string): string | undefined {
  return c.upgrades?.find((u) => u.from === kind)?.to;
}
function spawnRandom(t: GridTransaction): boolean {
  const empty = t.board.flatMap((v, i) => (!v && openCell(t.config, i) ? [i] : []));
  if (!empty.length || !t.config.spawn?.length) return false;
  t.spawn(empty[t.random(empty.length)], t.config.spawn[t.random(t.config.spawn.length)]);
  return true;
}
function applySlide(t: GridTransaction, move: GridMove): boolean {
  if (move.type !== 'slide' || !['left', 'right', 'up', 'down'].includes(move.direction))
    return false;
  const c = t.config;
  let changed = false;
  for (const line of lines(c, move.direction)) {
    const before = line.map((i) => t.board[i]),
      tiles = before.filter((v): v is GridTile => v !== null),
      after: GridTile[] = [];
    for (let i = 0; i < tiles.length; i++) {
      const a = tiles[i],
        b = tiles[i + 1],
        to = b?.kind === a.kind ? upgrade(c, a.kind) : undefined;
      if (to) {
        after.push(t.create(to));
        t.collected[a.kind] = (t.collected[a.kind] ?? 0) + 2;
        t.score += tileKind(c, to)?.value ?? 2;
        t.effects.push({
          type: 'merge',
          cells: [line[after.length - 1]],
          ids: [a.id, b.id, after[after.length - 1].id],
        });
        i++;
      } else after.push(a);
    }
    for (let j = 0; j < line.length; j++) {
      const v = after[j] ?? null;
      if (before[j]?.id !== v?.id) {
        changed = true;
        if (v) t.effects.push({ type: 'move', cells: [line[j]], ids: [v.id] });
      }
      t.board[line[j]] = v;
    }
  }
  if (!changed) return false;
  t.capture('slide');
  spawnRandom(t);
  t.capture('spawn');
  return true;
}
function canSlide(c: GridPuzzleConfig, s: GridState): boolean {
  for (const direction of ['left', 'right', 'up', 'down'] as const) {
    for (const line of lines(c, direction)) {
      let gap = false;
      for (let i = 0; i < line.length; i++) {
        const a = s.board[line[i]],
          b = s.board[line[i + 1]];
        if (!a) gap = true;
        else if (gap || (b && a.kind === b.kind && upgrade(c, a.kind))) return true;
      }
    }
  }
  return false;
}
function goalMet(c: GridPuzzleConfig, s: GridState): boolean {
  const g = c.goal;
  return g.type === 'score'
    ? s.score >= g.target
    : g.type === 'collect'
      ? (s.collected[g.kind] ?? 0) >= g.target
      : s.board.some((t) => t?.kind === g.kind);
}
function canContinue(c: GridPuzzleConfig, s: GridState): boolean {
  return c.mode === 'match3'
    ? hasSwap(c, s.board)
    : c.mode === 'block'
      ? canPlace(c, s)
      : c.mode === 'slide'
        ? canSlide(c, s)
        : recipeLegal(c, s);
}
/** Start without existing matches, with a bounded deterministic retry for a legal move. */
export function startGrid(c: GridPuzzleConfig): GridState {
  if (!isGridPuzzleConfig(c)) throw new Error('Invalid grid configuration');
  const t = new GridTransaction(c, blank(c));
  if (c.initial) {
    c.initial.forEach((k, i) => {
      if (k) t.board[i] = t.create(k);
    });
  } else if (c.mode === 'match3') {
    for (let attempt = 0; attempt < 32; attempt++) {
      t.board.fill(null);
      t.nextId = 1;
      for (let i = 0; i < t.board.length; i++) {
        if (!openCell(c, i)) continue;
        const options = c.spawn!.filter((k) => {
          const kind = tileKind(c, k)?.match_kind ?? k,
            x = i % c.width;
          return (
            !(
              x >= 2 &&
              matchKind(c, t.board[i - 1]) === kind &&
              matchKind(c, t.board[i - 2]) === kind
            ) &&
            !(
              i >= 2 * c.width &&
              matchKind(c, t.board[i - c.width]) === kind &&
              matchKind(c, t.board[i - 2 * c.width]) === kind
            )
          );
        });
        if (!options.length) break;
        t.board[i] = t.create(options[t.random(options.length)]);
      }
      if (t.board.every((v, i) => v !== null || !openCell(c, i)) && hasSwap(c, t.board)) break;
    }
  } else if (c.mode === 'slide') {
    spawnRandom(t);
    spawnRandom(t);
  }
  if (c.mode === 'block') refillTray(t);
  const s = t.finish(0);
  if (
    c.mode === 'match3' &&
    (matchCells(c, s.board).length || s.board.some((v, i) => !v && openCell(c, i)))
  )
    return { ...s, result: 'lost' };
  return { ...s, result: goalMet(c, s) ? 'won' : canContinue(c, s) ? 'running' : 'lost' };
}
/** One public atomic turn. Invalid action, stale end-state, or no-op returns the same object and zero effects/RNG. */
export function applyGridTurn(
  c: GridPuzzleConfig,
  s: GridState,
  m: GridMove,
  captureMotion = true,
): GridTurn {
  if (s.result !== 'running') return { state: s, effects: [] };
  const t = new GridTransaction(c, s, captureMotion),
    accepted =
      c.mode === 'match3'
        ? applySwap(t, m)
        : c.mode === 'block'
          ? applyPlacement(t, m)
          : c.mode === 'slide'
            ? applySlide(t, m)
            : recipeMove(t, m);
  if (!accepted) return { state: s, effects: [] };
  const next = t.finish(s.turn + 1);
  const result = goalMet(c, next)
    ? 'won'
    : next.turn >= c.max_turns || t.effects.some((e) => e.type === 'limit') || !canContinue(c, next)
      ? 'lost'
      : 'running';
  return {
    state: { ...next, result },
    effects: t.effects,
    ...(captureMotion ? { motion: t.motion } : {}),
  };
}
function validMove(m: unknown): m is GridMove {
  if (!m || typeof m !== 'object') return false;
  const v = m as GridMove,
    cell = (i: unknown) => Number.isInteger(i) && Number(i) >= 0 && Number(i) < 100,
    cells = (xs: unknown) =>
      Array.isArray(xs) &&
      xs.length > 0 &&
      xs.length <= 4 &&
      new Set(xs).size === xs.length &&
      xs.every(cell);
  return v.type === 'swap'
    ? cell(v.from) && cell(v.to)
    : v.type === 'place'
      ? Number.isInteger(v.slot) &&
        v.slot >= 0 &&
        v.slot < 3 &&
        cell(v.at) &&
        Number.isInteger(v.rotation) &&
        v.rotation >= 0 &&
        v.rotation < 4
      : v.type === 'slide'
        ? ['left', 'right', 'up', 'down'].includes(v.direction)
        : v.type === 'recipe' &&
          typeof v.recipe === 'string' &&
          /^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,47}$/.test(v.recipe) &&
          cells(v.input) &&
          cells(v.output) &&
          (v.confirmed === undefined || v.confirmed === true);
}
export function readGridReplay(replay: unknown): readonly GridMove[] | null {
  if (typeof replay !== 'string' || replay.length > 32000) return null;
  try {
    const data = JSON.parse(replay) as { version: number; moves: unknown[] };
    if (
      data.version !== 1 ||
      !Array.isArray(data.moves) ||
      data.moves.length > 200 ||
      !data.moves.every(validMove)
    )
      return null;
    return data.moves;
  } catch {
    return null;
  }
}
/** Persist only moves, reconstruct every stable turn through the same deterministic rule adapter. */
export function restoreGrid(
  c: GridPuzzleConfig,
  replay: string,
): { state: GridState; moves: readonly GridMove[] } | null {
  const moves = readGridReplay(replay);
  if (!moves || moves.length > c.max_turns) return null;
  try {
    let state = startGrid(c);
    for (const m of moves) {
      const next = applyGridTurn(c, state, m, false).state;
      if (next === state) return null;
      state = next;
    }
    return { state, moves };
  } catch {
    return null;
  }
}
export function isPlayableGridConfig(value: unknown): value is GridPuzzleConfig {
  if (!isGridPuzzleConfig(value)) return false;
  try {
    return startGrid(value).result === 'running';
  } catch {
    return false;
  }
}
export const gridReplay = (moves: readonly GridMove[]): string =>
  JSON.stringify({ version: 1, moves });

/** Academic evidence derives exclusively from the deliberately confirmed goal recipe. */
export function gridAssessmentEvidence(
  c: GridPuzzleConfig,
  moves: readonly GridMove[],
  retries: number,
) {
  if (!c.assessment || !Number.isInteger(retries) || retries < 0 || retries > 1000) return [];
  const last = moves.at(-1),
    recipe = c.recipes?.find((r) => r.id === c.assessment!.recipe_id);
  if (!recipe || last?.type !== 'recipe' || last.recipe !== recipe.id || last.confirmed !== true)
    return [];
  const before = restoreGrid(c, gridReplay(moves.slice(0, -1))),
    after = before && applyGridTurn(c, before.state, last, false).state;
  if (!before || after?.result !== 'won') return [];
  const picked = last.input.map((i) => before.state.board[i]?.kind ?? '');
  const labels = (kinds: readonly string[]) =>
    kinds.map((k) => c.palette.find((p) => p.id === k)?.label ?? k).join(' + ');
  const expected = recipe.ordered ? recipe.inputs : [...recipe.inputs].sort();
  const given = recipe.ordered ? picked : [...picked].sort();
  return [
    {
      item: c.assessment.item ?? 0,
      question: c.assessment.question,
      given: labels(given),
      expected: labels(expected),
      correct: true,
      retries,
    },
  ];
}
