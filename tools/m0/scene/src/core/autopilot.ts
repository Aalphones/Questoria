import { neutral, type Controls } from './controller.ts';
import { Game } from './game.ts';
import { Replay, type Recording } from './replay.ts';
import type { Meta } from './renderer.ts';

export function recordRoute(meta: Meta): Recording {
  const game = new Game(meta);
  const replay = new Replay();
  let waypoint = 1;
  let jumped = false;
  for (let frame = 0; frame < 60 * 60 && !game.completed; frame++) {
    const goal = meta.route[waypoint];
    if (!goal) break;
    const player = game.player;
    const [x, y, z] = player.position;
    const dx = goal.position[0] - x,
      dz = goal.position[2] - z;
    const distance = Math.hypot(dx, dz);
    const lift = meta.moving_platform;
    const aboard = Math.abs(goal.position[0] - lift.from[0]) < lift.size[0] / 2;
    const liftY = player.platform.max[1];
    let input: Controls = neutral;
    if (distance < 0.16 && player.grounded) {
      if (
        !goal.wait_for_lift ||
        (aboard ? y >= lift.to[1] + lift.size[1] / 2 - 0.02 : liftY < y + 0.05)
      ) {
        waypoint++;
        jumped = false;
      }
    } else {
      const jump: boolean = goal.jump && !jumped && player.grounded;
      jumped ||= jump;
      // Analoger Stick mit reduzierter Geschwindigkeit für die engen Kurven.
      const speed = distance < 0.15 ? 0 : waypoint === meta.route.length - 1 ? 0.08 : 0.4;
      const angle = Math.atan2(dz, dx) + player.heading;
      input = {
        ...neutral,
        jump,
        moveX: Math.round(100 * Math.cos(angle) * speed) / 100,
        moveZ: Math.round(100 * Math.sin(angle) * speed) / 100,
      };
    }
    replay.record(game.tick, input);
    game.step(input);
  }
  if (!game.completed)
    throw new Error('Route stockt bei ' + waypoint + ' @ ' + game.player.position);
  return replay.changes;
}
