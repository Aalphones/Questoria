import { GesturePoint, GestureShape } from '../../../models/gesture.types';

const SAMPLES = 48;
const DEFAULT_TOLERANCE = 0.13;
const DEFAULT_MIN_SIZE = 0.18;

function length(points: readonly GesturePoint[]): number {
  return points.slice(1).reduce((sum, point, index) => sum + distance(points[index], point), 0);
}

function distance(a: GesturePoint, b: GesturePoint): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function bounds(points: readonly GesturePoint[]): { x: number; y: number; size: number } {
  const x = Math.min(...points.map(point => point[0]));
  const y = Math.min(...points.map(point => point[1]));
  return {
    x, y,
    size: Math.max(Math.max(...points.map(point => point[0])) - x, Math.max(...points.map(point => point[1])) - y),
  };
}

function normalized(points: readonly GesturePoint[]): readonly GesturePoint[] {
  const { x, y, size } = bounds(points);
  return points.map(point => [(point[0] - x) / size, (point[1] - y) / size]);
}

/** Uniform arc-length sampling, independent of mouse/touch sampling rate or drawing speed. */
function resample(points: readonly GesturePoint[]): readonly GesturePoint[] {
  const total = length(points);
  if (total === 0) return [];
  let index = 1;
  let previous = 0;
  let next = distance(points[0], points[1]);
  return Array.from({ length: SAMPLES }, (_, sample): GesturePoint => {
    const target = total * sample / (SAMPLES - 1);
    while (index < points.length - 1 && next < target) {
      previous = next;
      next += distance(points[index], points[++index]);
    }
    const a = points[index - 1];
    const b = points[index];
    const fraction = next === previous ? 0 : (target - previous) / (next - previous);
    return [a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction];
  });
}

/** Reject taps, incomplete strokes, scribbles and poor coverage in both directions. */
export function matchesGesture(stroke: readonly GesturePoint[], shape: GestureShape): boolean {
  if (stroke.length < 2 || shape.path.length < 2 ||
      bounds(stroke).size < (shape.min_size ?? DEFAULT_MIN_SIZE) ||
      bounds(stroke).size > (shape.max_size ?? 1) || bounds(shape.path).size === 0) return false;
  const drawn = shape.anchored ? stroke : normalized(stroke);
  const target = shape.anchored ? shape.path : normalized(shape.path);
  const ratio = length(drawn) / length(target);
  if (ratio < 0.72 || ratio > 1.45) return false;
  const a = resample(drawn);
  const b = resample(target);
  const tolerance = shape.tolerance ?? DEFAULT_TOLERANCE;
  const requiredCoverage = shape.coverage ?? .96;
  const coverage = (first: readonly GesturePoint[], second: readonly GesturePoint[]): boolean =>
    first.filter(point => second.some(candidate => distance(point, candidate) <= tolerance)).length >= SAMPLES * requiredCoverage;
  if (!coverage(a, b) || !coverage(b, a)) return false;
  if (shape.ordered === false && !shape.direction) {
    if (!shape.anchored) return true;
    const nearEnds = (reference: readonly GesturePoint[]): boolean => distance(a[0], reference[0]) <= tolerance &&
      distance(a.at(-1)!, reference.at(-1)!) <= tolerance;
    return nearEnds(b) || nearEnds([...b].reverse());
  }
  const ordered = (reference: readonly GesturePoint[]): boolean =>
    a[0] !== undefined && reference[0] !== undefined &&
    (!shape.anchored || (distance(a[0], reference[0]) <= tolerance &&
      distance(a.at(-1)!, reference.at(-1)!) <= tolerance)) &&
    a.filter((point, index) => distance(point, reference[index]) <= tolerance * 1.7).length >= SAMPLES * (shape.coverage ?? 1);
  return ordered(b) || (!shape.direction && ordered([...b].reverse()));
}
