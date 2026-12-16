import { axes, dt, type Controller } from './controller.ts';
import type { Box, CameraPose, Meta, Vec } from './renderer.ts';

function rayLimit(from: Vec, delta: Vec, box: Box): number {
  let enter = 0,
    exit = 1;
  for (const i of axes) {
    if (Math.abs(delta[i]) < 1e-6) {
      if (from[i] < box.min[i] || from[i] > box.max[i]) return 1;
    } else {
      const a = (box.min[i] - from[i]) / delta[i],
        b = (box.max[i] - from[i]) / delta[i];
      enter = Math.max(enter, Math.min(a, b));
      exit = Math.min(exit, Math.max(a, b));
    }
  }
  return enter <= exit && enter > 0 ? Math.max(0.03, enter - 0.04) : 1;
}

export class Chase {
  private focus: Vec | null = null;
  follow(player: Controller): CameraPose {
    const { position, heading, boxes } = player;
    const target: Vec = [position[0], position[1] + 1, position[2]];
    const focus = (this.focus ??= [...target]);
    const delta: Vec = [6 * Math.sin(heading), 1.5, 6 * Math.cos(heading)];
    for (const i of axes) {
      focus[i] += (target[i] - focus[i]) * (1 - Math.exp(-dt / 0.15));
      delta[i] += focus[i] - target[i];
    }
    const limit = Math.min(...boxes.map((box) => rayLimit(target, delta, box)));
    const eye: Vec = [...target];
    for (const i of axes) eye[i] += limit * delta[i];
    return { eye, target };
  }
}

export function overview(target: Vec, width: number): CameraPose {
  const [x, y, z] = target;
  return { eye: [x + 36, y + 36, z + 36], target, width };
}

export function photo(shot: string | null, meta: Meta): CameraPose | null {
  switch (shot) {
    case '1':
      return { eye: [0, 2.5, 8], target: [0, 1, 2] };
    case '2':
      return { eye: [-5, 5.6, -10.5], target: [0, 1, 8] };
    case '3':
      return overview([0, 6, 0], 54);
    case 'sun': {
      const [x, y, z] = meta.spawn.position,
        [a, , b] = meta.sun.direction;
      return {
        eye: [x, y + 1.6, z],
        target: [x - a, y + 1.6 + Math.hypot(a, b) * Math.tan(Math.PI / 12), z - b],
      };
    }
    default:
      return null;
  }
}
