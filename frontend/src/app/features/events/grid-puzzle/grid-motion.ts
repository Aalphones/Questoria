import { openCell as open } from './grid-puzzle.rules';
import type {
  GridBoard,
  GridMotionPhase,
  GridPuzzleConfig,
  GridTile,
  GridTurn,
} from './grid-puzzle.types';

export const GRID_MOTION_MAX_MS = 750;
export type GridTileMotion =
  | 'steady'
  | 'travel'
  | 'fall'
  | 'drop-in'
  | 'appear'
  | 'vanish'
  | 'merge-away'
  | 'split-out'
  | 'place';
export interface GridMotionTile {
  readonly key: string;
  readonly id: number;
  readonly kind: string;
  /** Destination (or the position from which a disappearing tile leaves). */
  readonly at: number;
  readonly from: number;
  readonly dx: number;
  readonly dy: number;
  readonly motion: GridTileMotion;
  readonly durationMs: number;
  readonly delayMs: number;
}
export interface GridMotionStep {
  readonly sequence: number;
  readonly type: GridMotionPhase['type'];
  readonly durationMs: number;
  readonly tiles: readonly GridMotionTile[];
  readonly after: GridBoard;
}
export interface GridMotionPlan {
  readonly steps: readonly GridMotionStep[];
  readonly durationMs: number;
  readonly skipped: number;
  readonly final: GridBoard;
}
const positions = (board: GridBoard) =>
  new Map(board.flatMap((tile, at) => (tile ? [[tile.id, { tile, at }] as const] : [])));
const sameBoard = (a: GridBoard, b: GridBoard) =>
  a.length === b.length && a.every((tile, i) => tile?.id === b[i]?.id && tile?.kind === b[i]?.kind);
const distance = (w: number, a: number, b: number) =>
  Math.abs((a % w) - (b % w)) + Math.abs(Math.floor(a / w) - Math.floor(b / w));
const nearest = (w: number, from: number, options: readonly number[]): number =>
  options.reduce(
    (best, to) => (distance(w, from, to) < distance(w, from, best) ? to : best),
    options[0] ?? from,
  );
function spawnEntry(c: GridPuzzleConfig, at: number): number {
  let top = at;
  while (open(c, top - c.width)) top -= c.width;
  return top;
}
/** An actual completed row or column (masked gaps are not tiles). The same
 * crossing tile fades once, with the earlier of the two sweep timings. */
function sweep(c: GridPuzzleConfig, cleared: ReadonlySet<number>, i: number): number {
  if (c.mode !== 'block') return 0;
  const row = Math.floor(i / c.width),
    col = i % c.width;
  const r = Array.from({ length: c.width }, (_, x) => row * c.width + x).filter((j) => open(c, j));
  const v = Array.from({ length: c.height }, (_, y) => y * c.width + col).filter((j) => open(c, j));
  const delays: number[] = [];
  if (r.length >= 2 && r.every((j) => cleared.has(j)))
    delays.push(Math.round((54 * col) / Math.max(1, c.width - 1)));
  if (v.length >= 2 && v.every((j) => cleared.has(j)))
    delays.push(Math.round((54 * row) / Math.max(1, c.height - 1)));
  return delays.length ? Math.min(...delays) : 0;
}
function step(
  c: GridPuzzleConfig,
  prior: GridBoard,
  phase: GridMotionPhase,
  sequence: number,
): GridMotionStep {
  const before = positions(prior),
    after = positions(phase.board),
    w = c.width,
    tiles: GridMotionTile[] = [];
  const removed = [...before.values()].filter((v) => !after.has(v.tile.id));
  const added = [...after.values()].filter((v) => !before.has(v.tile.id));
  const cleared = new Set(phase.effects.filter((e) => e.type === 'clear').flatMap((e) => e.cells));
  const duration: Readonly<Record<GridMotionPhase['type'], number>> = {
    swap: 125,
    clear: 115,
    fall: 155,
    place: 130,
    slide: 170,
    merge: 190,
    spawn: 105,
  };
  const ms = duration[phase.type];
  const push = (
    tile: GridTile,
    at: number,
    from: number,
    motion: GridTileMotion,
    durationMs = ms,
    delayMs = 0,
    dyAdjust = 0,
  ) => {
    tiles.push({
      key: sequence + ':' + tile.id,
      id: tile.id,
      kind: tile.kind,
      at,
      from,
      dx: (from % w) - (at % w),
      dy: Math.floor(from / w) - Math.floor(at / w) + dyAdjust,
      motion,
      durationMs,
      delayMs,
    });
  };
  for (const [id, v] of after) {
    const old = before.get(id);
    if (old) {
      push(
        v.tile,
        v.at,
        old.at,
        old.at === v.at ? 'steady' : phase.type === 'fall' ? 'fall' : 'travel',
      );
      continue;
    }
    if (phase.type === 'fall') {
      const from = spawnEntry(c, v.at);
      // A sealed segment appears at its own top, never behind a blocked cell.
      const depth = Math.floor((v.at - from) / w);
      const maxDepth = Math.max(
        depth,
        ...added
          .filter((x) => spawnEntry(c, x.at) === from)
          .map((x) => Math.floor((x.at - from) / w)),
      );
      const delay = Math.min(36, (maxDepth - depth) * 9);
      push(v.tile, v.at, from, 'drop-in', ms - delay, delay, from < w ? -0.65 - depth * 0.45 : 0);
    } else if (phase.type === 'merge') {
      const split = added.length > removed.length;
      const from = split
        ? nearest(
            w,
            v.at,
            removed.map((x) => x.at),
          )
        : v.at;
      push(v.tile, v.at, from, split ? 'split-out' : 'appear', 115, 75);
    } else if (phase.type === 'slide') {
      // Native 2048 merge outputs arrive after both real source tiles converge.
      push(v.tile, v.at, v.at, 'appear', 100, 70);
    } else if (phase.type === 'place') push(v.tile, v.at, v.at, 'place', ms, 0, -0.12);
    else push(v.tile, v.at, v.at, 'appear');
  }
  for (const old of removed) {
    if (phase.type === 'slide') {
      const target =
        phase.effects.find((e) => e.type === 'merge' && e.ids?.slice(0, 2).includes(old.tile.id))
          ?.cells[0] ?? old.at;
      push(old.tile, target, old.at, 'merge-away', 90);
    } else if (phase.type === 'merge') {
      const split = added.length > removed.length,
        target = split
          ? old.at
          : nearest(
              w,
              old.at,
              added.map((x) => x.at),
            );
      push(old.tile, target, old.at, 'merge-away', 100);
    } else push(old.tile, old.at, old.at, 'vanish', ms, sweep(c, cleared, old.at));
  }
  return {
    sequence,
    type: phase.type,
    durationMs: Math.max(ms, ...tiles.map((t) => t.durationMs + t.delayMs)),
    tiles,
    after: phase.board,
  };
}
/** Renderer consumes only exact committed phase checkpoints. A long cascade
 * is fast-forwarded to the actual final board, never replayed from guesses. */
export function planGridMotion(
  c: GridPuzzleConfig,
  before: GridBoard,
  turn: GridTurn,
  reduced = false,
): GridMotionPlan {
  const final = turn.state.board,
    phases = turn.motion ?? [];
  if (reduced || !phases.length || !sameBoard(phases[phases.length - 1].board, final))
    return { steps: [], durationMs: 0, skipped: phases.length, final };
  const steps: GridMotionStep[] = [];
  let prior = before,
    durationMs = 0;
  for (const [i, phase] of phases.entries()) {
    const next = step(c, prior, phase, i);
    if (durationMs + next.durationMs > GRID_MOTION_MAX_MS) break;
    steps.push(next);
    durationMs += next.durationMs;
    prior = phase.board;
  }
  return { steps, durationMs, skipped: phases.length - steps.length, final };
}
