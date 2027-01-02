import type { StorybookPage, StorybookStageObject, StorybookStageKey, SceneDecoration } from '../../../models/content.types';
import { projectMultiplane, type MultiplaneCamera } from '../storybook/cinema-camera';
import { resolveMotion, sampleMotion, motionTransform, type MotionCatalog } from '../../../services/motion/motion';
import { cuesInInterval, type CrossedCue } from './stage-clock';

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
const ease = (progress: number, easing: StorybookStageKey['easing']): number =>
  easing === 'ease_in' ? progress * progress
    : easing === 'ease_out' ? 1 - (1 - progress) * (1 - progress)
      : easing === 'ease_in_out' ? progress * progress * (3 - 2 * progress)
        : progress;

/** Stable z-sort, with declaration order as the tie break. */
export function stageOrder<T extends { readonly z: number }>(actors: readonly T[]): readonly T[] {
  return [...actors].sort((left, right) => left.z - right.z);
}

/** Static or recipe-animated scenery uses the same actor sampler. */
export function sceneDecorActors(layers: readonly SceneDecoration[]): readonly StorybookStageObject[] {
  return stageOrder(layers.map((layer) => ({ ...layer, keys: [] })));
}

interface Pose {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  sprite?: string;
  at: number;
}

function pose(actor: StorybookStageObject, key: StorybookStageKey, previous: Pose): Pose {
  const next: Pose = {
    x: key.x,
    y: key.y,
    scale: key.scale ?? previous.scale,
    rotation: key.rotation ?? previous.rotation,
    opacity: key.opacity ?? previous.opacity,
    at: key.at_ms,
  };
  if (key.sprite !== undefined) next.sprite = key.sprite;
  else if (previous.sprite !== undefined) next.sprite = previous.sprite;
  return next;
}

/** Deterministic absolute pose. Reduced motion uses a held key pose: content still changes. */
export function sampleStageActor(
  actor: StorybookStageObject,
  elapsed: number,
  shotDuration: number,
  reduced = false,
  pan: { x: number; y: number } | MultiplaneCamera = { x: 0, y: 0 },
  catalog?: MotionCatalog,
) {
  const start = actor.start_ms ?? 0;
  const end = actor.end_ms ?? shotDuration;
  const visible = elapsed >= start && (actor.end_ms === undefined || elapsed <= end);
  const clampedTime = clamp(elapsed, start, end);
  let current: Pose = { x: actor.x, y: actor.y, scale: 1, rotation: 0, opacity: 1, at: start };
  for (const key of actor.keys) {
    const next = pose(actor, key, current);
    if (clampedTime < next.at) {
      if (!reduced) {
        const fraction = ease(clamp((clampedTime - current.at) / Math.max(1, next.at - current.at), 0, 1), key.easing);
        current = {
          ...current,
          x: current.x + (next.x - current.x) * fraction,
          y: current.y + (next.y - current.y) * fraction,
          scale: current.scale + (next.scale - current.scale) * fraction,
          rotation: current.rotation + (next.rotation - current.rotation) * fraction,
          opacity: current.opacity + (next.opacity - current.opacity) * fraction,
        };
      }
      break;
    }
    current = next;
  }
  const depth = reduced ? 0 : actor.depth ?? 0;
  const anchor = actor.anchor ?? { x: .5, y: .5 };
  const motion = sampleMotion(resolveMotion(actor.motion_id, catalog), clampedTime - start, reduced);
  const projected = 'multiplan' in pan
    ? projectMultiplane(current.x, current.y, actor.depth ?? 1, reduced ? { ...pan, x: 0, y: 0, zoom: 1 } : pan)
    : { x: current.x - clamp(pan.x * depth * 100, -15, 15), y: current.y - clamp(pan.y * depth * 100, -15, 15), scale: 1 };
  const position = { x: projected.x, y: projected.y };
  const transform = `translate(${-anchor.x * 100}%,${-anchor.y * 100}%) rotate(${current.rotation}deg) scale(${current.scale * projected.scale}) ${motionTransform(motion)}`;
  return {
    visible,
    position,
    sprite: current.sprite,
    clock: clampedTime - start,
    anchor,
    pose: { scale: current.scale * projected.scale, rotation: current.rotation, opacity: current.opacity },
    motion: {
      transform,
      opacity: visible ? current.opacity * motion.opacity : 0,
      filter: motion.brightness === 1 ? 'none' : `brightness(${motion.brightness})`,
    },
  };
}

/** All crossed authored cues exactly once per forward traversal. */
export function stageCues(page: Pick<StorybookPage, 'stage'>, previous: number, next: number): readonly CrossedCue[] {
  return cuesInInterval((page.stage?.cues ?? []).map((cue) => ({ at_ms: cue.at_ms, id: cue.sound_asset_id })), previous, next);
}
