import type { GesturePoint, GestureShape } from '../../../models/gesture.types';
import { matchesGesture } from '../gesture/path-match';

export interface TraceConfig extends Omit<GestureShape, 'path'> {
  readonly id: string;
  readonly question: string;
  readonly question_audio_path?: string;
  readonly mode: 'trace' | 'connect' | 'contour' | 'route' | 'free';
  readonly strokes: readonly (readonly GesturePoint[])[];
  readonly stroke_order?: boolean;
  readonly width?: number;
  readonly illustration?: string;
  readonly time_limit_ms?: number;
}

export function isTraceConfig(value: unknown): value is TraceConfig {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const c = value as Record<string, unknown>;
  const number = (x: unknown, min: number, max: number): x is number =>
    typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
  const point = (p: unknown): p is GesturePoint => Array.isArray(p) && p.length === 2 && p.every(v => number(v, 0, 1));
  if (typeof c['id'] !== 'string' || !/^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/.test(c['id']) ||
      typeof c['question'] !== 'string' || !c['question'].trim() ||
      !['trace', 'connect', 'contour', 'route', 'free'].includes(String(c['mode'])) ||
      !Array.isArray(c['strokes']) || c['strokes'].length > 12 ||
      (c['mode'] !== 'free' && !c['strokes'].length)) return false;
  if (!c['strokes'].every(stroke => Array.isArray(stroke) && stroke.length >= 2 && stroke.length <= 64 &&
      stroke.every(point) && stroke.some(p => Math.hypot(p[0] - stroke[0][0], p[1] - stroke[0][1]) >= .03))) return false;
  if (c['mode'] === 'contour' && c['strokes'].some(s => Math.hypot(s[0][0] - s.at(-1)[0], s[0][1] - s.at(-1)[1]) > .05)) return false;
  return (c['guide'] === undefined || ['trace', 'faint', 'memory'].includes(String(c['guide']))) &&
    ['anchored', 'ordered', 'direction', 'alternative', 'stroke_order'].every(key => c[key] === undefined || typeof c[key] === 'boolean') &&
    (c['tolerance'] === undefined || number(c['tolerance'], .025, .25)) &&
    (c['coverage'] === undefined || number(c['coverage'], .75, 1)) &&
    (c['width'] === undefined || number(c['width'], 1, 8)) &&
    (c['min_size'] === undefined || number(c['min_size'], .02, .8)) &&
    (c['max_size'] === undefined || number(c['max_size'], .1, 1)) &&
    Number(c['min_size'] ?? .02) <= Number(c['max_size'] ?? 1) &&
    (c['time_limit_ms'] === undefined || number(c['time_limit_ms'], 5000, 180000)) &&
    ['illustration', 'question_audio_path'].every(key => c[key] === undefined || typeof c[key] === 'string');
}

/** Match a stroke using exactly the same normalisation and arc-length recogniser as spells. */
export function findTraceStroke(config: TraceConfig, points: readonly GesturePoint[],
  completed: readonly number[]): number {
  const shape = { ...config, anchored: config.anchored ?? true, min_size: config.min_size ?? .02,
    tolerance: config.tolerance ?? .09, coverage: config.coverage ?? .92 };
  const open = config.strokes.map((_, i) => i).filter(i => !completed.includes(i));
  for (const index of config.stroke_order === false ? open : open.slice(0, 1)) {
    if (matchesGesture(points, { ...shape, path: config.strokes[index] })) return index;
  }
  return -1;
}
