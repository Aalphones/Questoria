import type { BodyPose, Vec2 } from './physics-types';

/**
 * Gemeinsame lokale Verankerung, Auswahl und Sichtprüfung für Spielfiguren und Physikkörper.
 * Alle Punkte in Weltmetern, y nach unten; lokale Punkte gehören zum jeweiligen Körper.
 */

export type AnchorMode = 'carry' | 'pull' | 'pivot' | 'push';
export const ANCHOR_MODES: readonly AnchorMode[] = ['carry', 'pull', 'pivot', 'push'];
export const MAX_STICK_QUANTUM = 8;
const AXIS_DEAD_ZONE = 0.12;
const ALIGNMENT_MIN = 0.35;

export interface LocalAnchor {
  readonly id: string;
  readonly mode: AnchorMode;
  readonly body: string;
  readonly local: Vec2;
}

export interface AnchorCandidate extends LocalAnchor {
  readonly reach: number;
  readonly position: Vec2;
}

export interface AnchorChoice {
  readonly position: Vec2;
  readonly direction: Vec2;
  readonly lineFree: (anchorWorld: Vec2) => boolean;
}

export function localToWorld(pose: BodyPose<2>, local: Vec2): Vec2 {
  const cosine = Math.cos(pose.rotation);
  const sine = Math.sin(pose.rotation);
  return {
    x: pose.position.x + local.x * cosine - local.y * sine,
    y: pose.position.y + local.x * sine + local.y * cosine,
  };
}

export function worldToLocal(pose: BodyPose<2>, world: Vec2): Vec2 {
  const cosine = Math.cos(pose.rotation);
  const sine = Math.sin(pose.rotation);
  const dx = world.x - pose.position.x;
  const dy = world.y - pose.position.y;
  return { x: dx * cosine + dy * sine, y: -dx * sine + dy * cosine };
}

export function distanceBetween(first: Vec2, second: Vec2): number {
  return Math.hypot(second.x - first.x, second.y - first.y);
}

export function subtract(first: Vec2, second: Vec2): Vec2 {
  return { x: first.x - second.x, y: first.y - second.y };
}

export function add(first: Vec2, second: Vec2): Vec2 {
  return { x: first.x + second.x, y: first.y + second.y };
}

export function scale(vector: Vec2, factor: number): Vec2 {
  return { x: vector.x * factor, y: vector.y * factor };
}

export function lengthOf(vector: Vec2): number {
  return Math.hypot(vector.x, vector.y);
}

/** Quantisiert eine Stickachse auf -8 bis 8, mit einer kleinen Totzone um die Mitte. */
export function quantizeAxis(value: number): number {
  if (!Number.isFinite(value) || Math.abs(value) <= AXIS_DEAD_ZONE) return 0;
  const clamped = Math.max(-1, Math.min(1, value));
  return Math.round(clamped * MAX_STICK_QUANTUM);
}

export function axisFromQuantum(quantum: number): number {
  if (!Number.isInteger(quantum) || Math.abs(quantum) > MAX_STICK_QUANTUM) return 0;
  return quantum / MAX_STICK_QUANTUM;
}

export function quantizeStick(x: number, y: number): { readonly qx: number; readonly qy: number; readonly x: number; readonly y: number } {
  const qx = quantizeAxis(x);
  const qy = quantizeAxis(y);
  return { qx, qy, x: axisFromQuantum(qx), y: axisFromQuantum(qy) };
}

/** Richtet sich ein Kandidat nach der Eingabe? Ohne Richtung bleibt die Auswahl bei Entfernung. */
export function directionAlignment(direction: Vec2, delta: Vec2): number {
  const length = lengthOf(direction);
  const reach = lengthOf(delta);
  if (length < 0.001 || reach < 0.0001) return 0;
  return (direction.x * delta.x + direction.y * delta.y) / (length * reach);
}

/**
 * Hält den bisherigen Kandidaten, solange er in Reichweite, sichtbar und passend zur
 * Eingaberichtung bleibt. Sonst gilt Richtung vor Entfernung, danach die stabile ID.
 */
export function selectAnchor(candidates: readonly AnchorCandidate[], currentId: string | null, choice: AnchorChoice): string | null {
  const hasDirection = lengthOf(choice.direction) >= 0.001;
  const eligible: { candidate: AnchorCandidate; delta: Vec2; distance: number; alignment: number }[] = [];
  for (const candidate of candidates) {
    const delta = subtract(candidate.position, choice.position);
    const distance = lengthOf(delta);
    if (distance > candidate.reach || !choice.lineFree(candidate.position)) continue;
    const alignment = directionAlignment(choice.direction, delta);
    if (hasDirection && alignment < ALIGNMENT_MIN) continue;
    eligible.push({ candidate, delta, distance, alignment });
  }
  if (eligible.length === 0) return null;
  const current = eligible.find(entry => entry.candidate.id === currentId);
  if (current && (!hasDirection || current.alignment >= ALIGNMENT_MIN)) return current.candidate.id;
  const ordered = [...eligible].sort((first, second) => {
    if (hasDirection && Math.abs(first.alignment - second.alignment) > 0.0001) return second.alignment - first.alignment;
    if (Math.abs(first.distance - second.distance) > 0.0001) return first.distance - second.distance;
    return first.candidate.id < second.candidate.id ? -1 : first.candidate.id > second.candidate.id ? 1 : 0;
  });
  return ordered[0]?.candidate.id ?? null;
}

/** Sichtlinie in kleinen Schritten; Zwischenpunkte zählen, die Endpunkte nicht. */
export function hasLineOfSight(from: Vec2, to: Vec2, isBlocked: (point: Vec2) => boolean): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const total = Math.hypot(dx, dy);
  if (total < 0.0001) return true;
  const steps = Math.max(1, Math.ceil(total / 0.1));
  for (let step = 1; step < steps; step++) {
    const share = step / steps;
    if (isBlocked({ x: from.x + dx * share, y: from.y + dy * share })) return false;
  }
  return true;
}

export function sameAnchor(a: string | null, b: string | null): boolean {
  return a === b;
}
