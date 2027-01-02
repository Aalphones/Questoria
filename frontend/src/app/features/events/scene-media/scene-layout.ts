import type { StorybookStageObject } from '../../../models/content.types';
import type { MotionCatalog } from '../../../services/motion/motion';
import { sampleStageActor } from './stage';
import type { MultiplaneCamera } from '../storybook/cinema-camera';
import { stageOrder } from './stage';

export type NodeKind = 'sprite' | 'group' | 'overlay';
export type NodeCapability = 'figure' | 'tool' | 'state' | 'hit' | 'shadow' | 'effect' | 'scenery';

/** Gemeinsamer Knotenvertrag; nur Sprite, Gruppe und Overlay spezialisieren ihn. */
export interface MultiplanNode extends StorybookStageObject {
  readonly kind?: NodeKind;
  readonly capabilities?: readonly NodeCapability[];
  /** Dekoration nimmt keinen Fokus, keine Eingabe und keine Trefferfläche an. */
  readonly decorative?: boolean;
}

export interface Matrix2D {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
  readonly e: number;
  readonly f: number;
}

export interface PointPercent {
  readonly x: number;
  readonly y: number;
}

export interface SceneLayoutFrame {
  readonly time: number;
  readonly durationMs?: number;
  readonly reduced?: boolean;
  readonly camera?: MultiplaneCamera;
  readonly motionCatalog?: MotionCatalog;
}

export interface SceneLayoutNode {
  readonly id: string;
  readonly kind: NodeKind;
  readonly capabilities: readonly NodeCapability[];
  readonly decorative: boolean;
  readonly z: number;
  readonly depth: number;
  readonly localBounds: { readonly left: number; readonly top: number; readonly width: number; readonly height: number };
  readonly anchor: { readonly x: number; readonly y: number };
  readonly matrix: Matrix2D;
  readonly inverse: Matrix2D | null;
  readonly sprite: string | undefined;
  readonly visible: boolean;
  readonly lifetime: { readonly start: number; readonly end: number };
  readonly transform: string;
  readonly opacity: number;
  readonly filter: string;
}

export interface SceneZone {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly object_id?: string;
}

/** Eine berechnete Szene: sichtbare und unsichtbare Knoten in stabiler Zeichenreihenfolge. */
export function computeSceneLayout(nodes: readonly MultiplanNode[], frame: SceneLayoutFrame): readonly SceneLayoutNode[] {
  const duration = Math.max(1, frame.durationMs ?? 120000);
  const reduced = frame.reduced ?? false;
  const pan = frame.camera ?? { x: 0, y: 0 };
  return stageOrder(nodes).map((node) => {
    const anchor = node.anchor ?? { x: .5, y: .5 };
    const start = node.start_ms ?? 0;
    const end = node.end_ms ?? duration;
    const pose = sampleStageActor(node, frame.time, duration, reduced, pan, frame.motionCatalog);
    const radians = (pose.pose.rotation * Math.PI) / 180;
    const scale = pose.pose.scale;
    const cosine = Math.cos(radians);
    const sine = Math.sin(radians);
    const matrix: Matrix2D = {
      a: cosine * scale,
      b: sine * scale,
      c: -sine * scale,
      d: cosine * scale,
      e: pose.position.x,
      f: pose.position.y,
    };
    return {
      id: node.id,
      kind: node.kind ?? 'sprite',
      capabilities: node.capabilities ?? [],
      decorative: node.decorative === true,
      z: node.z,
      depth: reduced ? 0 : node.depth ?? 0,
      localBounds: {
        left: node.x - anchor.x * node.width,
        top: node.y - anchor.y * node.height,
        width: node.width,
        height: node.height,
      },
      anchor,
      matrix,
      inverse: invertMatrix(matrix),
      sprite: pose.sprite,
      visible: pose.visible,
      lifetime: { start, end },
      transform: pose.motion.transform,
      opacity: pose.motion.opacity,
      filter: pose.motion.filter,
    };
  });
}

export function invertMatrix(matrix: Matrix2D): Matrix2D | null {
  const determinant = matrix.a * matrix.d - matrix.b * matrix.c;
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-9) return null;
  return {
    a: matrix.d / determinant,
    b: -matrix.b / determinant,
    c: -matrix.c / determinant,
    d: matrix.a / determinant,
    e: (matrix.c * matrix.f - matrix.d * matrix.e) / determinant,
    f: (matrix.b * matrix.e - matrix.a * matrix.f) / determinant,
  };
}

/** Lokale normierte Punktkoordinate (0..1 innerhalb des Objektrechtecks) auf die Bühne abbilden. */
export function nodePointToStage(node: SceneLayoutNode, u: number, v: number): PointPercent {
  const dx = (u - node.anchor.x) * node.localBounds.width;
  const dy = (v - node.anchor.y) * node.localBounds.height;
  const { a, b, c, d, e, f } = node.matrix;
  return { x: a * dx + c * dy + e, y: b * dx + d * dy + f };
}

/** Bühnenpunkt über die Inverse auf das lokale Objektrechteck zurückrechnen. */
export function stagePointToNode(node: SceneLayoutNode, point: PointPercent): { readonly u: number; readonly v: number } | null {
  if (!node.inverse) return null;
  const { a, b, c, d, e, f } = node.inverse;
  const dx = a * point.x + c * point.y + e;
  const dy = b * point.x + d * point.y + f;
  return { u: dx / node.localBounds.width + node.anchor.x, v: dy / node.localBounds.height + node.anchor.y };
}

/** Gebundene Zonen folgen dem Objekt über dieselbe Pose; ausgeblendete und dekorative Ebenen fangen keine Eingabe. */
export function zoneTarget(zone: SceneZone, layout: readonly SceneLayoutNode[]): { readonly space: 'scene' } | { readonly space: 'object'; readonly node: SceneLayoutNode } | null {
  if (zone.object_id === undefined) return { space: 'scene' };
  const node = layout.find((candidate) => candidate.id === zone.object_id);
  if (!node || node.decorative || !node.visible || !node.inverse) return null;
  return { space: 'object', node };
}

export function zoneContains(zone: SceneZone, layout: readonly SceneLayoutNode[], point: PointPercent): boolean {
  const target = zoneTarget(zone, layout);
  if (!target) return false;
  if (target.space === 'object') {
    const local = stagePointToNode(target.node, point);
    if (!local) return false;
    return local.u >= zone.x && local.u <= zone.x + zone.width && local.v >= zone.y && local.v <= zone.y + zone.height;
  }
  const u = point.x / 100;
  const v = point.y / 100;
  return u >= zone.x && u <= zone.x + zone.width && v >= zone.y && v <= zone.y + zone.height;
}

/** Vier Eckpunkte der Zone in Bühnenprozent für Maske und Markierung; null bei ausgeblendetem Ziel. */
export function zoneCorners(zone: SceneZone, layout: readonly SceneLayoutNode[]): readonly PointPercent[] | null {
  const target = zoneTarget(zone, layout);
  if (!target) return null;
  const corners: readonly (readonly [number, number])[] = [
    [zone.x, zone.y],
    [zone.x + zone.width, zone.y],
    [zone.x + zone.width, zone.y + zone.height],
    [zone.x, zone.y + zone.height],
  ];
  if (target.space === 'object') {
    return corners.map(([u, v]) => nodePointToStage(target.node, u, v));
  }
  return corners.map(([u, v]) => ({ x: u * 100, y: v * 100 }));
}

export type StageSlot = 'speakerLeft' | 'speakerRight' | 'center' | 'front' | 'back' | 'workbench' | 'toolTray' | 'result';
export type StageSize = 'small' | 'normal' | 'large' | 'closeup';
export interface StageInsets {
  readonly top?: number;
  readonly right?: number;
  readonly bottom?: number;
  readonly left?: number;
  readonly text?: number;
  readonly subtitles?: number;
  readonly control?: number;
}
export interface StageArea {
  readonly width: number;
  readonly height: number;
  readonly insets?: StageInsets;
}
export interface PlacementRequest {
  readonly id: string;
  readonly slot: StageSlot;
  readonly size: StageSize;
  readonly aspect?: number;
  readonly required?: boolean;
  readonly interactive?: boolean;
}
export interface PixelRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export interface StagePlacement {
  readonly id: string;
  readonly slot: StageSlot;
  readonly rect: PixelRect;
  readonly source: 'required' | 'optional';
}
export interface StagePlacementReport {
  readonly placements: readonly StagePlacement[];
  readonly dropped: readonly string[];
  readonly conflicts: readonly string[];
  readonly safe: PixelRect;
}

export const MIN_TOUCH_TARGET = 44;

const SIZE_FRACTION: Readonly<Record<StageSize, number>> = { small: .14, normal: .22, large: .36, closeup: .68 };
const SLOT_ANCHOR: Readonly<Record<StageSlot, readonly [number, number]>> = {
  speakerLeft: [.27, .82],
  speakerRight: [.73, .82],
  center: [.5, .48],
  front: [.5, .8],
  back: [.5, .22],
  workbench: [.5, .64],
  toolTray: [.82, .84],
  result: [.5, .42],
};
const SLOT_FALLBACKS: Readonly<Record<StageSlot, readonly StageSlot[]>> = {
  speakerLeft: ['speakerLeft', 'front', 'center'],
  speakerRight: ['speakerRight', 'front', 'center'],
  center: ['center', 'back', 'front'],
  front: ['front', 'center', 'back'],
  back: ['back', 'center', 'front'],
  workbench: ['workbench', 'center', 'front'],
  toolTray: ['toolTray', 'result', 'front'],
  result: ['result', 'center', 'front'],
};

function intersects(left: PixelRect, right: PixelRect): boolean {
  return left.x < right.x + right.width && left.x + left.width > right.x && left.y < right.y + right.height && left.y + left.height > right.y;
}

function within(rect: PixelRect, bounds: PixelRect): boolean {
  return rect.width > 0 && rect.height > 0 && rect.x >= bounds.x - 0.01 && rect.y >= bounds.y - 0.01 &&
    rect.x + rect.width <= bounds.x + bounds.width + 0.01 && rect.y + rect.height <= bounds.y + bounds.height + 0.01;
}

/** Tatsächliche Fläche nach sicheren Rändern, Text, Untertiteln und Steuerung. */
export function safeStageRect(area: StageArea): PixelRect {
  const insets = area.insets ?? {};
  const left = Math.max(0, insets.left ?? 0);
  const right = Math.max(0, insets.right ?? 0);
  const top = Math.max(0, insets.top ?? 0) + Math.max(0, insets.text ?? 0);
  const bottom = Math.max(0, insets.bottom ?? 0) + Math.max(0, insets.subtitles ?? 0) + Math.max(0, insets.control ?? 0);
  return {
    x: left,
    y: top,
    width: Math.max(0, area.width - left - right),
    height: Math.max(0, area.height - top - bottom),
  };
}

/**
 * Platziert zuerst Pflichtziele und Fokus, dann Unterstützung und Dekoration.
 * Kollisionen: Dekoration fällt zuerst, dann wechselt der Platz, erst danach
 * wird ein Konflikt gemeldet. Pflichtziele bleiben gemeinsam sichtbar.
 */
export function placeStage(area: StageArea, requests: readonly PlacementRequest[]): StagePlacementReport {
  const safe = safeStageRect(area);
  const ordered = [...requests].sort((left, right) => Number(right.required !== false) - Number(left.required !== false));
  const placements: StagePlacement[] = [];
  const dropped: string[] = [];
  const conflicts: string[] = [];
  if (safe.width < 1 || safe.height < 1) {
    return { placements, dropped: requests.map((request) => request.id), conflicts: requests.filter((request) => request.required !== false).map((request) => request.id), safe };
  }
  for (const request of ordered) {
    const required = request.required !== false;
    const aspect = request.aspect !== undefined && Number.isFinite(request.aspect) && request.aspect >= .3 && request.aspect <= 3 ? request.aspect : 1;
    const base = Math.min(safe.width, safe.height) * SIZE_FRACTION[request.size];
    const sizedWidth = aspect >= 1 ? base * aspect : base;
    const sizedHeight = aspect >= 1 ? base : base / aspect;
    let placed: StagePlacement | null = null;
    const slots: readonly StageSlot[] = required ? SLOT_FALLBACKS[request.slot] : [request.slot];
    for (const slot of slots) {
      let width = Math.min(safe.width, sizedWidth);
      let height = Math.min(safe.height, sizedHeight);
      if (request.interactive) {
        width = Math.min(safe.width, Math.max(MIN_TOUCH_TARGET, width));
        height = Math.min(safe.height, Math.max(MIN_TOUCH_TARGET, height));
      }
      const [anchorX, anchorY] = SLOT_ANCHOR[slot];
      const rect: PixelRect = {
        x: Math.min(safe.x + safe.width - width, Math.max(safe.x, safe.x + safe.width * anchorX - width / 2)),
        y: Math.min(safe.y + safe.height - height, Math.max(safe.y, safe.y + safe.height * anchorY - height / 2)),
        width,
        height,
      };
      const candidate: StagePlacement = { id: request.id, slot, rect, source: required ? 'required' : 'optional' };
      if (!within(rect, safe)) continue;
      if (placements.some((existing) => intersects(existing.rect, candidate.rect))) continue;
      if (request.interactive && (width < MIN_TOUCH_TARGET - .01 || height < MIN_TOUCH_TARGET - .01)) {
        conflicts.push(`${request.id}:target_below_minimum`);
      }
      placed = candidate;
      break;
    }
    if (!placed) {
      if (!required) {
        dropped.push(request.id);
        continue;
      }
      // Pflichtziel bleibt erhalten; der erste Konflikt nennt beide Beteiligten.
      const slot = request.slot;
      const width = Math.min(safe.width, sizedWidth);
      const height = Math.min(safe.height, sizedHeight);
      const rect: PixelRect = {
        x: Math.min(safe.x + safe.width - width, Math.max(safe.x, safe.x + safe.width * SLOT_ANCHOR[slot][0] - width / 2)),
        y: Math.min(safe.y + safe.height - height, Math.max(safe.y, safe.y + safe.height * SLOT_ANCHOR[slot][1] - height / 2)),
        width,
        height,
      };
      const overlapping = placements.find((existing) => intersects(existing.rect, rect));
      conflicts.push(overlapping ? `${request.id}:overlaps:${overlapping.id}` : `${request.id}:no_space`);
      placements.push({ id: request.id, slot, rect, source: 'required' });
    } else {
      placements.push(placed);
    }
  }
  return { placements, dropped, conflicts, safe };
}

export type SemanticAction = 'enter' | 'exit' | 'speak' | 'react' | 'lookAt' | 'highlight' | 'discover' | 'collect' | 'transform' | 'celebrate' | 'idle' | 'focus';

export interface SemanticActionRecipe {
  readonly motionId?: string;
  readonly endPose: { readonly scale?: number; readonly rotation?: number; readonly opacity?: number };
}

/** Semantische Aktionen bilden auf vorhandene Bewegungsrezepte und definierte Endposen ab. */
export const SEMANTIC_ACTION_RECIPES: Readonly<Record<SemanticAction, SemanticActionRecipe>> = Object.freeze({
  enter: { motionId: 'builtin_fade_in', endPose: { opacity: 1, scale: 1 } },
  exit: { motionId: 'builtin_fade_in', endPose: { opacity: 0, scale: 1 } },
  speak: { motionId: 'builtin_wobble', endPose: { rotation: 0 } },
  react: { motionId: 'builtin_pulse', endPose: { scale: 1 } },
  lookAt: { endPose: { rotation: 0 } },
  highlight: { motionId: 'builtin_pulse', endPose: { scale: 1 } },
  discover: { motionId: 'builtin_impact', endPose: { opacity: 1, scale: 1 } },
  collect: { motionId: 'builtin_flight', endPose: { opacity: 0, scale: .9 } },
  transform: { motionId: 'builtin_impact', endPose: { scale: 1, opacity: 1 } },
  celebrate: { motionId: 'builtin_pulse', endPose: { scale: 1 } },
  idle: { endPose: {} },
  focus: { endPose: {} },
});

/** Schnitt, Blende und Schieben als definierte Übergangsarten der Szene. */
export type SceneTransition = 'cut' | 'fade' | 'slide';
export function transitionProgress(kind: SceneTransition, progress: number): { readonly opacity: number; readonly shiftPercent: number } {
  const clamped = Math.max(0, Math.min(1, progress));
  if (kind === 'cut') return { opacity: clamped > 0 ? 1 : 0, shiftPercent: 0 };
  if (kind === 'fade') return { opacity: clamped, shiftPercent: 0 };
  return { opacity: 1, shiftPercent: (1 - clamped) * 12 };
}
