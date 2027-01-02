/** Public, solver-independent contracts. Dimension 3 is a reserved backend interface, not available authoring. */
export type PhysicsDimension = 2 | 3;
export type Vec2 = Readonly<{ x: number; y: number }>;
export type Vec3 = Readonly<{ x: number; y: number; z: number }>;
export type Quaternion = Readonly<{ x: number; y: number; z: number; w: number }>;
export type PhysicsVector<D extends PhysicsDimension> = D extends 2 ? Vec2 : Vec3;
export type PhysicsRotation<D extends PhysicsDimension> = D extends 2 ? number : Quaternion;
export type PhysicsAngular<D extends PhysicsDimension> = D extends 2 ? number : Vec3;
export type PhysicsShape<D extends PhysicsDimension> = D extends 2
  ? { kind: 'circle'; radius: number }
    | { kind: 'box'; half: Vec2 }
    | { kind: 'capsule'; radius: number; halfHeight: number }
    | { kind: 'polyline'; vertices: readonly Vec2[]; oneSided?: boolean }
  : { kind: 'sphere'; radius: number }
    | { kind: 'box'; half: Vec3 }
    | { kind: 'capsule'; radius: number; halfHeight: number };
export interface Material {
  id: string;
  density: number;
  friction: number;
  restitution: number;
}
export interface BodySpec<D extends PhysicsDimension> {
  id: string;
  kind: 'static' | 'dynamic' | 'kinematic';
  position: PhysicsVector<D>;
  rotation: PhysicsRotation<D>;
  shape: PhysicsShape<D>;
  material: string;
  velocity?: PhysicsVector<D>;
  angularVelocity?: PhysicsAngular<D>;
  sensor?: boolean;
  ccd?: boolean;
  collision?: { membership: number; mask: number };
  gravityScale?: number;
  linearDamping?: number;
  angularDamping?: number;
  mass?: { value: number; center: PhysicsVector<D>; inertia: PhysicsAngular<D> };
}
interface JointBase<D extends PhysicsDimension> {
  id: string;
  a: string;
  b: string;
  anchorA: PhysicsVector<D>;
  anchorB: PhysicsVector<D>;
  collide?: boolean;
}
interface Motor { speed: number; factor: number; maxForce: number }
export type JointSpec<D extends PhysicsDimension> = JointBase<D> & (
  | ({ kind: 'hinge'; limits?: readonly [number, number]; motor?: Motor } & (D extends 3 ? { axis: Vec3 } : { axis?: never }))
  | { kind: 'slider'; axis: PhysicsVector<D>; limits?: readonly [number, number]; motor?: Motor }
  | { kind: 'rope'; length: number }
  | { kind: 'spring'; length: number; stiffness: number; damping: number }
  | (D extends 2 ? { kind: 'pulley'; guideA: Vec2; guideB: Vec2; length: number; collide: true } : never)
);
export interface PhysicsSpec<D extends PhysicsDimension> {
  version: 1;
  dimension: D;
  gravity: PhysicsVector<D>;
  materials: readonly Material[];
  bodies: readonly BodySpec<D>[];
  joints: readonly JointSpec<D>[];
}
export interface BodyPose<D extends PhysicsDimension> {
  id: string;
  position: PhysicsVector<D>;
  rotation: PhysicsRotation<D>;
  velocity: PhysicsVector<D>;
  angularVelocity: PhysicsAngular<D>;
  sleeping: boolean;
}
export type PhysicsAction<D extends PhysicsDimension> =
  | { kind: 'impulse' | 'force'; body: string; vector: PhysicsVector<D>; point?: PhysicsVector<D> }
  | { kind: 'angularImpulse'; body: string; value: PhysicsAngular<D> }
  | { kind: 'kinematicTarget'; body: string; position: PhysicsVector<D>; rotation: PhysicsRotation<D> }
  | { kind: 'motor'; joint: string; speed: number; factor: number; maxForce: number }
  /** Adds or removes a joint during the same step as impulses and motors. */
  | { kind: 'jointAdd'; joint: JointSpec<D> }
  | { kind: 'jointRemove'; joint: string }
  /** Releases a pre-defined joint once at this tick; repeated breaks are harmless. */
  | { kind: 'jointBreak'; joint: string }
  /** Hands a dynamic body over to the solver with the exact pose and velocity. */
  | { kind: 'pose'; body: string; position: PhysicsVector<D>; rotation: PhysicsRotation<D>; velocity?: PhysicsVector<D>; angularVelocity?: PhysicsAngular<D> };
export interface ContactEvent<D extends PhysicsDimension> {
  /** Stable within one profile run; consumers scope by run/release, not globally. */
  id: string;
  tick: number;
  pair: readonly [string, string];
  materials: readonly [string, string];
  phase: 'begin' | 'end' | 'contact';
  sensor: boolean;
  point?: PhysicsVector<D>;
  normal?: PhysicsVector<D>;
  normalImpulse: number;
  tangentImpulse: number;
  relativeSpeed: number;
  slip: number;
  load: number;
}
export interface JointState<D extends PhysicsDimension> {
  id: string;
  anchorA: PhysicsVector<D>;
  anchorB: PhysicsVector<D>;
  /** Sum of both free segments for a pulley; otherwise direct anchor distance. */
  distance: number;
  /** Fixed world-space guides: anchorA → guideA → guideB → anchorB. */
  guides?: readonly [PhysicsVector<D>, PhysicsVector<D>];
}
export interface PhysicsFrame<D extends PhysicsDimension> {
  tick: number;
  poses: readonly BodyPose<D>[];
  contacts: readonly ContactEvent<D>[];
  joints: readonly JointState<D>[];
}
export interface PhysicsIdentity<D extends PhysicsDimension> {
  dimension: D;
  backend: string;
  solverVersion: string;
  version: 1;
  configHash: string;
}
export interface PhysicsReplay<D extends PhysicsDimension> {
  identity: PhysicsIdentity<D>;
  /** Sparse ordered input batches; total tick count retains idle intervals. */
  ticks: number;
  batches: readonly { tick: number; actions: readonly PhysicsAction<D>[] }[];
}
export interface PhysicsWorld<D extends PhysicsDimension> {
  readonly identity: PhysicsIdentity<D>;
  readonly tick: number;
  /** Trusted profile-only pair exclusions (e.g. RC height clearance), recomputed by the profile each tick. */
  step(actions?: readonly PhysicsAction<D>[], excludedPairs?: readonly (readonly [string,string])[]): PhysicsFrame<D>;
  poses(alpha?: number): readonly BodyPose<D>[];
  /** Current native narrow-phase sensor overlaps, including sleeping bodies. Events alone encode only transitions. */
  sensorOverlaps(sensorId: string): readonly string[];
  replay(): PhysicsReplay<D>;
  /** Internal checkpoint token only; untrusted saves restore by validated replay. */
  checkpoint(): object;
  restoreCheckpoint(token: object): void;
  reset(): void;
  dispose(): void;
}
export interface PhysicsBackend<D extends PhysicsDimension> {
  readonly dimension: D;
  readonly id: string;
  /** profile recording is for adapters with their own versioned high-level input replay. */
  create(spec: PhysicsSpec<D>, recording?: 'direct' | 'profile', options?: {pairFiltering?: boolean}): Promise<PhysicsWorld<D>>;
  /** For synchronous journal reducers: validate and preload once, then construct exact worlds synchronously. */
  prepare(spec: PhysicsSpec<D>, recording?: 'direct' | 'profile', options?: {pairFiltering?: boolean}): Promise<() => PhysicsWorld<D>>;
  fromReplay(spec: PhysicsSpec<D>, replay: unknown, signal?: AbortSignal): Promise<PhysicsWorld<D>>;
}
