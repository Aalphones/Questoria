import type { Box, Cue, Meta, Vec } from './renderer.ts';

export interface Controls {
  moveX: number;
  moveZ: number;
  yawDelta: number;
  jump: boolean;
}
export const neutral: Controls = { moveX: 0, moveZ: 0, yawDelta: 0, jump: false };
export const dt = 1 / 60;
export const axes = [0, 1, 2] as const;

export class Clock {
  private remaining = 0;
  advance(seconds: number, step: () => void): void {
    this.remaining = Math.min(5 * dt, this.remaining + seconds);
    while (this.remaining >= dt) {
      this.remaining -= dt;
      step();
    }
  }
}

export class Controller {
  position: Vec;
  velocity: Vec = [0, 0, 0];
  lift: Vec;
  platform: Box;
  boxes: Box[];
  grounded = true;
  private riding = false;
  private grace = 0;
  private buffer = 0;
  private meta: Meta;
  heading: number;
  yaw: number;

  constructor(meta: Meta) {
    this.meta = meta;
    this.position = [...meta.spawn.position];
    this.heading = this.yaw = (meta.spawn.yaw_deg * Math.PI) / 180;
    this.lift = [...meta.moving_platform.from];
    this.platform = { id: 'lift', min: [0, 0, 0], max: [0, 0, 0] };
    this.boxes = [...meta.colliders, this.platform];
    this.moveLift(0);
  }

  private moveLift(time: number): void {
    const { size, from, to, period_s } = this.meta.moving_platform;
    const t = (1 - Math.cos((2 * Math.PI * time) / period_s)) / 2;
    for (const i of axes) {
      const next = from[i] + t * (to[i] - from[i]);
      if (this.riding) this.position[i] += next - this.lift[i];
      this.lift[i] = next;
      this.platform.min[i] = next - size[i] / 2;
      this.platform.max[i] = next + size[i] / 2;
    }
    if (this.riding) this.position[1] = this.platform.max[1];
  }

  step(input: Controls, time: number, events: Cue[]): void {
    this.moveLift(time);
    this.heading += input.yawDelta;
    const c = Math.cos(this.heading),
      s = Math.sin(this.heading);
    const v = this.velocity;
    const dx = 6 * (input.moveX * c + input.moveZ * s) - v[0];
    const dz = 6 * (input.moveZ * c - input.moveX * s) - v[2];
    const factor = Math.min(1, ((this.grounded ? 40 : 20) * dt) / Math.hypot(dx, dz));
    v[0] += dx * factor;
    v[2] += dz * factor;
    if (Math.hypot(v[0], v[2]) > 0.1) this.yaw = Math.atan2(-v[0], -v[2]);
    this.grace = this.grounded ? 6 : this.grace - 1;
    this.buffer = input.jump ? 8 : this.buffer - 1;
    if (this.buffer > 0 && this.grace >= 0) {
      this.buffer = 0;
      this.grace = -1;
      this.grounded = false;
      v[1] = Math.sqrt(2 * 25 * 1.8);
      events.push('jump');
    }
    this.slide(0);
    this.slide(2);
    const wasGrounded = this.grounded;
    this.riding = this.grounded = false;
    v[1] -= (25 * dt) / 2;
    this.slide(1);
    if (v[1] !== 0) v[1] -= (25 * dt) / 2;
    if (!wasGrounded && this.grounded) events.push('land');
  }

  private slide(axis: 0 | 1 | 2): void {
    const p = this.position;
    const { radius_m: r, height_m: h } = this.meta.character;
    const delta = this.velocity[axis] * dt;
    p[axis] += delta;
    const startY = p[1];
    for (const box of this.boxes) {
      const { min, max } = box;
      if (
        p[0] + r <= min[0] ||
        p[0] - r >= max[0] ||
        p[2] + r <= min[2] ||
        p[2] - r >= max[2] ||
        p[1] >= max[1] ||
        p[1] + h <= min[1]
      )
        continue;
      if (axis === 1) {
        if (delta <= 0) {
          p[1] = max[1];
          this.grounded = true;
          this.riding = box === this.platform;
        } else p[1] = min[1] - h;
      } else if (this.grounded && max[1] - startY <= 0.55) {
        p[1] = max[1];
        continue;
      } else {
        p[axis] = delta > 0 ? min[axis] - r : max[axis] + r;
      }
      this.velocity[axis] = 0;
    }
  }
}
