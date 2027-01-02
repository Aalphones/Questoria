import type { JointSpec, PhysicsAction, Vec2 } from '../../../services/physics/physics-types';
import { lengthOf, scale, subtract } from '../../../services/physics/attachment';
import type { StaffSettings } from './dynamic-profile';
import { PLAYER_HAND_LOCAL, handPoint } from './grapple';
import type { BodyPose } from '../../../services/physics/physics-types';

export const STAFF_HALF = 0.1;
export const STAFF_SEGMENT = 2 * STAFF_HALF;
export const STAFF_TIP_OFFSET = 4 * STAFF_HALF;

export interface StaffPlacement {
  readonly top: Vec2;
  readonly bottom: Vec2;
  readonly rotation: number;
  readonly separation: number;
}

/** Legt beide Stabsegmente längs der Richtung so an, dass die obere Spitze am Griff liegt. */
export function staffPlacement(hand: Vec2, direction: Vec2, settings: StaffSettings, requiredSpan?: number): StaffPlacement {
  const span = lengthOf(direction);
  const unit = span < 0.0001 ? { x: 0, y: 1 } : scale(direction, 1 / span);
  const rawSeparation = requiredSpan === undefined ? settings.min_length : requiredSpan - STAFF_TIP_OFFSET;
  const separation = Math.max(settings.min_length, Math.min(settings.max_length, rawSeparation));
  const top = { x: hand.x + unit.x * STAFF_HALF, y: hand.y + unit.y * STAFF_HALF };
  const bottom = { x: top.x + unit.x * (STAFF_SEGMENT + separation), y: top.y + unit.y * (STAFF_SEGMENT + separation) };
  return { top, bottom, rotation: Math.atan2(-unit.x, unit.y), separation };
}

export function staffPoseActions(placement: StaffPlacement): PhysicsAction<2>[] {
  return [
    { kind: 'pose', body: 'staff_a', position: placement.top, rotation: placement.rotation, velocity: { x: 0, y: 0 }, angularVelocity: 0 },
    { kind: 'pose', body: 'staff_b', position: placement.bottom, rotation: placement.rotation, velocity: { x: 0, y: 0 }, angularVelocity: 0 },
  ];
}

export function staffGripJoint(): JointSpec<2> {
  return { id: 'staff_grip', kind: 'hinge', a: 'platformer_player', b: 'staff_a', anchorA: PLAYER_HAND_LOCAL, anchorB: { x: 0, y: -STAFF_HALF } };
}

export function staffGroundJoint(groundBody: string, groundLocal: Vec2): JointSpec<2> {
  return { id: 'staff_ground', kind: 'hinge', a: groundBody, b: 'staff_b', anchorA: groundLocal, anchorB: { x: 0, y: STAFF_HALF } };
}

/** Motor des Schiebers: nur beim Halten ausfahren, einfahren ohne Lastzug. */
export function staffMotorAction(speed: number, settings: StaffSettings, engaged: boolean): PhysicsAction<2> {
  return { kind: 'motor', joint: 'staff_slide', speed, factor: settings.motor_factor, maxForce: engaged ? settings.motor_force : 0 };
}

/** Begrenzte dämpfende Balancehilfe als Gelenkmotor: Zielwinkel und seitliche Neigung aus Profilwerten. */
export function staffBalanceMotor(jointId: string, rotation: number, targetRotation: number, stickX: number, settings: StaffSettings): PhysicsAction<2>[] {
  const error = Math.atan2(Math.sin(rotation - targetRotation), Math.cos(rotation - targetRotation));
  const speed = Math.max(-12, Math.min(12, -error * settings.balance_factor + stickX * settings.balance_factor * 3));
  const leanForce = jointId === 'staff_ground' && Math.abs(stickX) > 0.1 ? Math.min(1000, settings.motor_force * 2.5) : 0;
  const maxForce = Math.max(settings.balance_torque, leanForce);
  if (maxForce <= 0) return [];
  return [{ kind: 'motor', joint: jointId, speed, factor: settings.motor_factor, maxForce }];
}

export function staffReleaseActions(braced: boolean): PhysicsAction<2>[] {
  const actions: PhysicsAction<2>[] = [
    { kind: 'jointRemove', joint: 'staff_grip' },
    { kind: 'motor', joint: 'staff_slide', speed: 0, factor: 1, maxForce: 0 },
  ];
  if (braced) actions.push({ kind: 'jointRemove', joint: 'staff_ground' });
  return actions;
}

export function handDirection(playerPose: BodyPose<2>, stick: Vec2): Vec2 {
  const hand = handPoint(playerPose);
  if (lengthOf(stick) < 0.15) return { x: 0, y: 1 };
  return subtract(hand, { x: hand.x + stick.x, y: hand.y + stick.y });
}
