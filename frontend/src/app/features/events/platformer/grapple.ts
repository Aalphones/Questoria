import type { BodyPose, JointSpec, PhysicsAction, Vec2 } from '../../../services/physics/physics-types';
import {
  add, distanceBetween, lengthOf, localToWorld, scale, subtract, type AnchorMode,
} from '../../../services/physics/attachment';
import type { RopeSettings } from './dynamic-profile';

export const PLAYER_HAND_LOCAL: Vec2 = { x: 0, y: -0.2 };
const TAUT_TOLERANCE = 0.005;
const PULL_DOT_MIN = 0.25;
const REEL_DOT_MIN = 0.35;

export interface RopeBinding {
  readonly anchorId: string;
  readonly anchorBody: string;
  readonly anchorLocal: Vec2;
  readonly mode: AnchorMode;
  readonly length: number;
}

export function handPoint(playerPose: BodyPose<2>): Vec2 {
  return localToWorld(playerPose, PLAYER_HAND_LOCAL);
}

/** Positioniert die Figur einmal exakt und erzeugt das Zugseil im selben Schritt. */
export function ropeAttachActions(binding: RopeBinding, anchorPose: BodyPose<2>, playerPosition: Vec2, playerVelocity: Vec2): PhysicsAction<2>[] {
  void anchorPose;
  return [
    { kind: 'pose', body: 'platformer_player', position: playerPosition, rotation: 0, velocity: playerVelocity, angularVelocity: 0 },
    { kind: 'jointAdd', joint: ropeJoint(binding) },
  ];
}

export function ropeLengthAt(anchorPose: BodyPose<2>, binding: RopeBinding, playerPosition: Vec2): number {
  return distanceBetween(localToWorld(anchorPose, binding.anchorLocal), playerPosition);
}

export function isRopeTaut(anchorWorld: Vec2, playerPosition: Vec2, length: number): boolean {
  return distanceBetween(anchorWorld, playerPosition) >= length - TAUT_TOLERANCE;
}

/** Hält den Abstand und begrenzt Zugkraft und Geschwindigkeit beim Einholen. */
export interface RopeDrive {
  readonly settings: RopeSettings;
  readonly stick: Vec2;
  readonly anchorForce?: number;
  readonly anchorSpeed?: number;
  readonly contextHeld: boolean;
}

/**
 * Erzeugt Kräfte für Schwung und Zug. Bei Durchhang bleibt das Seil kraftfrei; ohne Eingabe
 * wirkt keine Kraft. Ziehen am Zuganker wirkt auf beide Körper mit gleicher Gegenkraft.
 */
export function ropeDriveActions(
  binding: RopeBinding,
  anchorPose: BodyPose<2>,
  playerPose: BodyPose<2>,
  drive: RopeDrive,
): PhysicsAction<2>[] {
  const anchorWorld = localToWorld(anchorPose, binding.anchorLocal);
  const playerHand = handPoint(playerPose);
  const actions: PhysicsAction<2>[] = [];
  if (binding.mode === 'pull') {
    if (!drive.contextHeld) return actions;
    const toPlayer = subtract(playerHand, anchorWorld);
    const span = lengthOf(toPlayer);
    if (span < 0.15 || span > binding.length + 0.15) return actions;
    const direction = scale(toPlayer, 1 / span);
    const forceLimit = Math.min(drive.settings.reel_force, drive.anchorForce ?? drive.settings.reel_force);
    const speedLimit = Math.min(drive.settings.reel_speed, drive.anchorSpeed ?? drive.settings.reel_speed);
    const anchor = anchorPose.velocity;
    const closing = anchor.x * direction.x + anchor.y * direction.y;
    if (closing >= speedLimit) return actions;
    const playerSpeed = Math.hypot(playerPose.velocity.x, playerPose.velocity.y);
    actions.push({ kind: 'force', body: binding.anchorBody, vector: scale(direction, forceLimit) });
    if (playerSpeed < drive.settings.max_speed) actions.push({ kind: 'force', body: 'platformer_player', vector: scale(direction, -forceLimit) });
    return actions;
  }
  const taut = isRopeTaut(anchorWorld, playerHand, binding.length);
  if (!taut) return actions;
  const stickLength = lengthOf(drive.stick);
  if (stickLength < 0.01) return actions;
  const toAnchor = subtract(anchorWorld, playerHand);
  const span = lengthOf(toAnchor);
  if (span < 0.05) return actions;
  const radial = scale(toAnchor, 1 / span);
  const tangent = { x: -radial.y, y: radial.x };
  const speed = Math.hypot(playerPose.velocity.x, playerPose.velocity.y);
  if (speed < drive.settings.max_speed) {
    const tangentialInput = drive.stick.x * tangent.x + drive.stick.y * tangent.y;
    if (Math.abs(tangentialInput) > 0.001) {
      actions.push({ kind: 'force', body: 'platformer_player', vector: scale(tangent, tangentialInput * drive.settings.steer_force) });
    }
    const towardAnchor = -(drive.stick.x * radial.x + drive.stick.y * radial.y);
    if (towardAnchor >= PULL_DOT_MIN || drive.stick.y <= -REEL_DOT_MIN) {
      const radialSpeed = playerPose.velocity.x * radial.x + playerPose.velocity.y * radial.y;
      const closing = -radialSpeed;
      if (closing < drive.settings.reel_speed) {
        const factor = Math.abs(towardAnchor) > PULL_DOT_MIN ? 1 : 0.7;
        actions.push({ kind: 'force', body: 'platformer_player', vector: scale(radial, drive.settings.reel_force * factor) });
      }
    }
  }
  return actions;
}

export function ropeReleaseActions(): PhysicsAction<2>[] {
  return [{ kind: 'jointRemove', joint: 'bind_rope' }];
}

export function ropeJoint(binding: RopeBinding): JointSpec<2> {
  return {
    id: 'bind_rope', kind: 'rope', a: binding.anchorBody, b: 'platformer_player',
    anchorA: binding.anchorLocal, anchorB: PLAYER_HAND_LOCAL, length: binding.length,
  };
}

export function ropeAnchorWorld(anchorPose: BodyPose<2>, anchorLocal: Vec2): Vec2 {
  return localToWorld(anchorPose, anchorLocal);
}

export function playerFeetFromBody(pose: BodyPose<2>): Vec2 {
  return { x: pose.position.x, y: pose.position.y + 0.3 };
}

export function velocityFromBody(pose: BodyPose<2>): Vec2 {
  return { x: pose.velocity.x, y: pose.velocity.y };
}

export function offsetPoint(point: Vec2, delta: Vec2): Vec2 {
  return add(point, delta);
}
