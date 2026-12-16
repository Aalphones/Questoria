import { axes, Controller, dt, type Controls } from './controller.ts';
import type { Meta, Vec, Cue } from './renderer.ts';

export class Game {
  player: Controller;
  meta: Meta;
  tick = 0;
  retries = 0;
  completed = false;
  collected = new Set<string>();
  events: Cue[] = [];
  private checkpoint: Vec;
  constructor(meta: Meta) {
    this.meta = meta;
    this.player = new Controller(meta);
    this.checkpoint = meta.spawn.position;
  }

  result() {
    return {
      completed: this.completed,
      collected: this.collected.size,
      elapsed_ms: Math.round(this.tick * 1000 * dt),
      retries: this.retries,
    };
  }

  step(input: Controls): void {
    if (
      this.completed ||
      (!this.tick && !input.jump && !input.moveX && !input.moveZ && !input.yawDelta)
    )
      return;
    this.player.step(input, ++this.tick * dt, this.events);
    const [x, y, z] = this.player.position;
    const { kill_y, checkpoints, collectibles, finish, required_collectibles, character } =
      this.meta;
    if (y < kill_y) {
      this.player = new Controller(this.meta);
      this.player.position = [...this.checkpoint];
      this.retries++;
      return;
    }
    for (const { position: p } of checkpoints) {
      if (Math.hypot(x - p[0], y - p[1], z - p[2]) < 2) this.checkpoint = p;
    }
    for (const { position: p, id, radius_m } of collectibles) {
      const dy = Math.max(y + 0.4 - p[1], p[1] - y - character.height_m + 0.4, 0);
      if (!this.collected.has(id) && Math.hypot(x - p[0], dy, z - p[2]) < radius_m + 0.4) {
        this.collected.add(id);
        this.events.push('collect');
      }
    }
    if (
      this.collected.size >= required_collectibles &&
      this.player.grounded &&
      axes.every(
        (i) => this.player.position[i] >= finish.min[i] && this.player.position[i] <= finish.max[i],
      )
    ) {
      this.completed = true;
      this.events.push('finish');
    }
  }
}
