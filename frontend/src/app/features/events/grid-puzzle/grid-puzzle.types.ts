import { quantityValue } from '../../../models/learning/quantity-rules';
/** Declarative, bounded solo grid rules. Cell indices are row-major integer coordinates. */
export type GridMode = 'match3' | 'block' | 'merge' | 'slide';
export type GridDirection = 'left' | 'right' | 'up' | 'down';
export interface GridKind {
  readonly id: string;
  readonly label: string;
  readonly sprite?: string;
  /** Optional dynamic text over a reusable blank-faced sprite. */
  readonly show_label?: boolean;
  readonly label_layout?: {
    readonly x?: number;
    readonly y?: number;
    readonly scale?: number;
    readonly ink?: 'dark' | 'light';
  };
  readonly audio_path?: string;
  readonly color?: string;
  readonly value?: number;
  readonly match_kind?: string;
  readonly special?: 'row' | 'column' | 'burst';
}
export type GridGoal =
  | { readonly type: 'score'; readonly target: number }
  | { readonly type: 'collect'; readonly kind: string; readonly target: number }
  | { readonly type: 'reach'; readonly kind: string };
export interface GridShape {
  readonly id: string;
  readonly kind: string;
  readonly cells: readonly (readonly [number, number])[];
  readonly rotatable?: boolean;
}
export interface GridUpgrade {
  readonly from: string;
  readonly to: string;
}
export interface GridRecipe {
  readonly id: string;
  readonly inputs: readonly string[];
  readonly outputs: readonly string[];
  readonly ordered?: boolean;
  readonly conserve_value?: boolean;
}
export interface GridPuzzleConfig {
  readonly title: string;
  readonly question?: string;
  readonly question_audio_path?: string;
  readonly mode: GridMode;
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  readonly palette: readonly GridKind[];
  readonly mask?: readonly string[];
  readonly initial?: readonly (string | null)[];
  readonly spawn?: readonly string[];
  readonly shapes?: readonly GridShape[];
  readonly tray_size?: number;
  readonly upgrades?: readonly GridUpgrade[];
  readonly recipes?: readonly GridRecipe[];
  readonly goal: GridGoal;
  readonly assessment?: {
    readonly recipe_id: string;
    readonly question: string;
    readonly item?: number;
    readonly question_audio_path?: string;
  };
  readonly max_turns: number;
  readonly background_asset_id?: string;
  readonly frame_asset_id?: string;
}
export type GridMove =
  | { readonly type: 'swap'; readonly from: number; readonly to: number }
  | {
      readonly type: 'place';
      readonly slot: number;
      readonly at: number;
      readonly rotation: number;
    }
  | { readonly type: 'slide'; readonly direction: GridDirection }
  | {
      readonly type: 'recipe';
      readonly recipe: string;
      readonly input: readonly number[];
      readonly output: readonly number[];
      readonly confirmed?: true;
    };
export interface GridTile {
  readonly id: number;
  readonly kind: string;
}
export type GridBoard = readonly (GridTile | null)[];
export interface GridState {
  readonly version: 1;
  readonly rng: number;
  readonly nextId: number;
  readonly turn: number;
  readonly board: GridBoard;
  readonly tray: readonly (string | null)[];
  readonly score: number;
  readonly collected: Readonly<Record<string, number>>;
  readonly combo: number;
  readonly result: 'running' | 'won' | 'lost';
}
export interface GridEffect {
  readonly type: 'move' | 'clear' | 'spawn' | 'merge' | 'place' | 'refill' | 'limit';
  readonly cells: readonly number[];
  readonly ids?: readonly number[];
}
/** Exact transient board checkpoint, paired with actual effects just emitted. Never persisted. */
export interface GridMotionPhase {
  readonly type: 'swap' | 'clear' | 'fall' | 'place' | 'slide' | 'merge' | 'spawn';
  readonly board: GridBoard;
  readonly effects: readonly GridEffect[];
}
export interface GridTurn {
  readonly state: GridState;
  readonly effects: readonly GridEffect[];
  readonly motion?: readonly GridMotionPhase[];
}
const array = (v: unknown): boolean => Array.isArray(v);
const record = (v: unknown): boolean => !!v && typeof v === 'object' && !array(v);
const int = (v: unknown, lo: number, hi: number): v is number =>
  Number.isSafeInteger(v) && Number(v) >= lo && Number(v) <= hi;
const id = (v: unknown): v is string =>
  typeof v === 'string' &&
  /^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,47}$/.test(v) &&
  !['__proto__', 'constructor', 'prototype'].includes(v);
const raster = (v: unknown): v is string =>
  typeof v === 'string' && /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(?:png|webp|jpe?g)$/.test(v);
const unique = (v: readonly unknown[]) => new Set(v).size === v.length;
export function validGridLabel(k: GridKind): boolean {
  if (k.show_label !== undefined && typeof k.show_label !== 'boolean') return false;
  const layout = k.label_layout;
  if (layout === undefined) return true;
  const bounded = (v: unknown, lo: number, hi: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  return (
    !!k.sprite &&
    k.show_label === true &&
    record(layout) &&
    Object.keys(layout).length > 0 &&
    Object.keys(layout).every((key) => ['x', 'y', 'scale', 'ink'].includes(key)) &&
    (layout.x === undefined || bounded(layout.x, 0.1, 0.9)) &&
    (layout.y === undefined || bounded(layout.y, 0.1, 0.9)) &&
    (layout.scale === undefined || bounded(layout.scale, 0.55, 1.4)) &&
    (layout.ink === undefined || ['dark', 'light'].includes(layout.ink))
  );
}
/** One visual label model for static, travelling, tray and goal tokens. */
export function gridLabelPresentation(
  k: GridKind,
): { text: string; x: number; y: number; scale: number; ink: 'dark' | 'light' } | null {
  if (k.sprite && k.show_label !== true) return null;
  return {
    text: k.label,
    x: k.label_layout?.x ?? 0.5,
    y: k.label_layout?.y ?? 0.5,
    scale:
      (k.label_layout?.scale ?? 1) * Math.max(0.5, Math.min(1, 4 / Math.max(1, k.label.length))),
    ink: k.label_layout?.ink ?? 'dark',
  };
}
export function isGridPuzzleConfig(value: unknown): value is GridPuzzleConfig {
  if (!record(value)) return false;
  const c = value as unknown as GridPuzzleConfig;
  if (
    (c.question!==undefined&&(typeof c.question!=='string'||!c.question.trim()||c.question.length>500||!!c.assessment)) ||
    (c.question_audio_path!==undefined&&(!c.question||typeof c.question_audio_path!=='string'||!c.question_audio_path)) ||
    typeof c.title !== 'string' ||
    !c.title.length ||
    c.title.length > 100 ||
    !['match3', 'block', 'merge', 'slide'].includes(c.mode) ||
    !int(c.width, 3, 10) ||
    !int(c.height, 3, 10) ||
    !int(c.seed, 0, 0xffffffff) ||
    !int(c.max_turns, 1, 200) ||
    !array(c.palette) ||
    c.palette.length < 1 ||
    c.palette.length > 24
  )
    return false;
  if (
    c.palette.some(
      (k) =>
        !record(k) ||
        !id(k.id) ||
        typeof k.label !== 'string' ||
        !k.label.length ||
        k.label.length > 32 ||
        (k.sprite !== undefined && !raster(k.sprite)) ||
        !validGridLabel(k) ||
        (k.audio_path !== undefined &&
          (typeof k.audio_path !== 'string' ||
            !/[.](?:wav|mp3|ogg|m4a|opus)$/i.test(k.audio_path))) ||
        (k.color !== undefined && !/^#[0-9a-f]{6}$/i.test(k.color)) ||
        (k.value !== undefined && !int(k.value, 0, 1000000)) ||
        (k.special !== undefined && !['row', 'column', 'burst'].includes(k.special)) ||
        (k.match_kind !== undefined && !id(k.match_kind)),
    ) ||
    !unique(c.palette.map((k) => k.id))
  )
    return false;
  const kinds = new Set(c.palette.map((k) => k.id)),
    known = (v: unknown) => typeof v === 'string' && kinds.has(v);
  if (c.palette.some((k) => k.match_kind !== undefined && !known(k.match_kind))) return false;
  if (
    c.mask !== undefined &&
    (!array(c.mask) ||
      c.mask.length !== c.height ||
      c.mask.some(
        (row) => typeof row !== 'string' || row.length !== c.width || !/^[.#]+$/.test(row),
      ) ||
      c.mask.join('').replace(/#/g, '').length < 3)
  )
    return false;
  const mask = c.mask?.join('') ?? '.'.repeat(c.width * c.height);
  if (
    c.initial !== undefined &&
    (!array(c.initial) ||
      c.initial.length !== mask.length ||
      c.initial.some((k, i) => k !== null && (!known(k) || mask[i] === '#')))
  )
    return false;
  if (
    c.spawn !== undefined &&
    (!array(c.spawn) || c.spawn.length < 1 || c.spawn.length > 24 || c.spawn.some((k) => !known(k)))
  )
    return false;
  if (
    (c.background_asset_id !== undefined && !raster(c.background_asset_id)) ||
    (c.frame_asset_id !== undefined && !raster(c.frame_asset_id))
  )
    return false;
  if (!record(c.goal)) return false;
  if (c.goal.type === 'score') {
    if (!int(c.goal.target, 1, 1000000000)) return false;
  } else if (c.goal.type === 'collect') {
    if (!known(c.goal.kind) || !int(c.goal.target, 1, 100000)) return false;
  } else if (c.goal.type === 'reach') {
    if (!known(c.goal.kind)) return false;
  } else return false;
  if (
    c.mode === 'match3' &&
    (!c.spawn ||
      new Set(c.spawn.map((k) => c.palette.find((p) => p.id === k)?.match_kind ?? k)).size < 3)
  )
    return false;
  if (c.mode === 'block') {
    if (c.spawn !== undefined) return false;
    if (
      !c.shapes ||
      !array(c.shapes) ||
      c.shapes.length < 1 ||
      c.shapes.length > 24 ||
      c.shapes.some((s) => !record(s)) ||
      !int(c.tray_size ?? 3, 1, 3)
    )
      return false;
    if (
      !unique(c.shapes.map((s) => s.id)) ||
      c.shapes.some(
        (s) =>
          !record(s) ||
          !id(s.id) ||
          !known(s.kind) ||
          !array(s.cells) ||
          s.cells.length < 1 ||
          s.cells.length > 9 ||
          s.cells.some(
            (p) => !array(p) || p.length !== 2 || !int(p[0], 0, 4) || !int(p[1], 0, 4),
          ) ||
          !unique(s.cells.map((p) => p.join(','))) ||
          Math.min(...s.cells.map((p) => p[0])) !== 0 ||
          Math.min(...s.cells.map((p) => p[1])) !== 0 ||
          (s.rotatable !== undefined && typeof s.rotatable !== 'boolean'),
      )
    )
      return false;
  } else if (c.shapes !== undefined || c.tray_size !== undefined) return false;
  if (c.mode === 'slide') {
    if (
      !c.spawn ||
      !c.upgrades ||
      !array(c.upgrades) ||
      !c.upgrades.length ||
      c.upgrades.length > 23 ||
      c.upgrades.some((u) => !record(u)) ||
      !unique(c.upgrades.map((u) => u.from)) ||
      c.upgrades.some((u) => !record(u) || !known(u.from) || !known(u.to) || u.from === u.to)
    )
      return false;
    if (
      c.upgrades.some((u) => {
        const from = c.palette.find((p) => p.id === u.from)?.value,
          to = c.palette.find((p) => p.id === u.to)?.value;
        return from !== undefined && to !== undefined && to !== from * 2;
      })
    )
      return false;
    const next = new Map(c.upgrades.map((u) => [u.from, u.to]));
    for (const key of next.keys()) {
      const seen = new Set<string>();
      let k: string | undefined = key;
      while (k && next.has(k)) {
        if (seen.has(k)) return false;
        seen.add(k);
        k = next.get(k);
      }
    }
  } else if (c.upgrades !== undefined) return false;
  if (c.mode === 'merge') {
    if (c.spawn !== undefined) return false;
    if (
      !c.initial ||
      !c.recipes ||
      !array(c.recipes) ||
      !c.recipes.length ||
      c.recipes.length > 24 ||
      c.recipes.some((r) => !record(r)) ||
      !unique(c.recipes.map((r) => r.id))
    )
      return false;
    if (
      c.recipes.some(
        (r) =>
          !record(r) ||
          !id(r.id) ||
          !array(r.inputs) ||
          !array(r.outputs) ||
          r.inputs.length < 1 ||
          r.inputs.length > 4 ||
          r.outputs.length < 1 ||
          r.outputs.length > 4 ||
          r.inputs.some((k) => !known(k)) ||
          r.outputs.some((k) => !known(k)) ||
          (r.ordered !== undefined && typeof r.ordered !== 'boolean') ||
          (r.conserve_value !== undefined && typeof r.conserve_value !== 'boolean') ||
          (r.conserve_value === true &&
            [...r.inputs, ...r.outputs].some(
              (k) => c.palette.find((p) => p.id === k)?.value === undefined,
            )),
      )
    )
      return false;
    const value = (kinds: readonly string[]) =>
      quantityValue(
        kinds.map((kind) => ({ value: c.palette.find((p) => p.id === kind)!.value!, count: 1 })),
      );
    if (c.recipes.some((r) => r.conserve_value && value(r.inputs) !== value(r.outputs)))
      return false;
  } else if (c.recipes !== undefined) return false;
  if (c.assessment !== undefined) {
    const a = c.assessment;
    if (
      !record(a) ||
      c.mode !== 'merge' ||
      c.recipes?.length !== 1 ||
      c.goal.type !== 'reach' ||
      !id(a.recipe_id) ||
      typeof a.question !== 'string' ||
      a.question.length < 1 ||
      a.question.length > 180 ||
      (a.item !== undefined && !int(a.item, 0, 127)) ||
      (a.question_audio_path !== undefined &&
        (typeof a.question_audio_path !== 'string' ||
          !/[.](?:wav|mp3|ogg|m4a|opus)$/i.test(a.question_audio_path)))
    )
      return false;
    const goalKind = c.goal.kind;
    const producers = c.recipes!.filter((r) => r.outputs.includes(goalKind));
    if (producers.length !== 1 || producers[0].id !== a.recipe_id || c.initial?.includes(goalKind))
      return false;
  }
  return true;
}
