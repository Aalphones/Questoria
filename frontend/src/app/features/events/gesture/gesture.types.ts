import { GestureConfig, GesturePoint, PlatformerSpell } from '../../../models/gesture.types';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function numberIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function isPoint(value: unknown): value is GesturePoint {
  return Array.isArray(value) && value.length === 2 && value.every(axis => numberIn(axis, 0, 1));
}

function isShape(value: Record<string, unknown>): boolean {
  const { path, id, label, guide, tolerance, min_size: size, ordered, direction, alternative, sound } = value;
  return typeof id === 'string' && /^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/.test(id) &&
    typeof label === 'string' && label.trim() !== '' &&
    Array.isArray(path) && path.length >= 2 && path.length <= 64 && path.every(isPoint) &&
    path.some(point => Math.hypot(point[0] - path[0][0], point[1] - path[0][1]) >= 0.15) &&
    (guide === undefined || guide === 'trace' || guide === 'memory') &&
    (tolerance === undefined || numberIn(tolerance, 0.06, 0.22)) &&
    (size === undefined || numberIn(size, 0.1, 0.8)) &&
    [ordered, direction, alternative].every(item => item === undefined || typeof item === 'boolean') &&
    (sound === undefined || sound === 'collect' || sound === 'gate_right' || sound === 'mission_done');
}

export function isGestureConfig(value: unknown): value is GestureConfig {
  if (!record(value) || !isShape(value) || !record(value['effect'])) return false;
  const { kind, sprite, x, y } = value['effect'];
  return (kind === 'light' || (kind === 'reveal' && typeof sprite === 'string' && sprite !== '')) &&
    (x === undefined || numberIn(x, 0, 1)) && (y === undefined || numberIn(y, 0, 1));
}

export function isPlatformerSpells(value: unknown, level: readonly string[]): value is readonly PlatformerSpell[] {
  if (!Array.isArray(value) || value.length > 8) return false;
  const columns = level[0]?.length ?? 0;
  const ids = new Set<string>();
  for (const spell of value) {
    if (!record(spell) || !isShape(spell) || typeof spell['id'] !== 'string' || ids.has(spell['id']) ||
      !numberIn(spell['at'], 0, columns - 1) || !Number.isInteger(spell['at']) || !record(spell['effect'])) return false;
    ids.add(spell['id']);
    const { kind, cells } = spell['effect'];
    if (kind === 'light') continue;
    if (kind !== 'bridge' || !Array.isArray(cells) || cells.length < 1 || cells.length > 40 ||
        !cells.every(cell => record(cell) && numberIn(cell['column'], 0, columns - 1) &&
          numberIn(cell['row'], 0, level.length - 1) &&
          Number.isInteger(cell['column']) && Number.isInteger(cell['row']) &&
          level[cell['row']]?.[cell['column']] === 'l')) return false;
  }
  return true;
}
