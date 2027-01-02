import type { PhysicsAction, PhysicsBackend, PhysicsFrame, PhysicsSpec, PhysicsWorld, Vec2 } from '../../../services/physics/physics-types';
import { physicsBackend2d } from '../../../services/physics/rapier-backend';
import { canonical } from '../../../services/physics/physics-validation';
import { registerPhysicsProfilePreloader } from '../../../services/physics/profile-preload';
import { sampleWater, type WaterDefinition } from '../../../services/physics/water-surface';
import { advanceWarning, createWarningWindow, isWarningActive, type WarningWindowState } from '../hazards/warning-window';
import {
  HILL_DEFAULT_TICKS, HILL_MAX_RAW, HILL_SAILING_PROFILE,
  hillGarage, isHillConfig, isHillGarage, readHillReplay, sailingPaddle, upgradeCost,
  type HillAction, type HillConfig, type HillGarage, type HillInput, type HillReplay, type HillState,
  type SailingFrame, type SailingSettings, type SailingVolley, type SailingWaveTrain,
} from './hill.rules';
import { hillRigidGround, hillRigidTerrain } from './hill-rigid';

const DT = 1 / 60;
const GRAVITY = 9.81;
const HULL_ID = 'hull';
const TERRAIN_ID = 'terrain';
const MAX_DRAG_FORCE = 250;

type Factory = () => PhysicsWorld<2>;

const sailingCache = new Map<string, Promise<Factory>>();
const sailingPrepared = new Map<string, Factory>();
const sailingResults = new Map<string, HillReplay>();

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function sailingKey(config: HillConfig): string {
  return canonical({ profile: HILL_SAILING_PROFILE, sailing: config.sailing, track: config.track, goal: config.goal, mode: config.mode ?? 'distance' });
}

export function sailingWater(config: HillConfig): WaterDefinition {
  const sailing = config.sailing as SailingSettings;
  return {
    baseline: sailing.water.baseline,
    waves: sailing.water.waves as readonly SailingWaveTrain[],
    ...(sailing.water.flows ? { flows: sailing.water.flows } : {}),
  };
}

function restingY(config: HillConfig, x: number, waterTick: number): number {
  const sailing = config.sailing as SailingSettings;
  const surface = sampleWater(sailingWater(config), x, waterTick);
  const ground = hillRigidGround(config, x);
  const sink = sailing.mass * GRAVITY / (2 * sailing.spring);
  return Math.max(ground + sailing.hull_half_height + 0.05, surface.height + sailing.hull_half_height - sink);
}

export function hillSailingSpec(config: HillConfig): PhysicsSpec<2> {
  const sailing = config.sailing as SailingSettings;
  const startX = sailing.track_start_x ?? 1.5;
  const startY = restingY(config, startX, 0);
  const inertia = sailing.mass * ((2 * sailing.hull_half_length) ** 2 + (2 * sailing.hull_half_height) ** 2) / 12;
  return {
    version: 1, dimension: 2, gravity: { x: 0, y: -GRAVITY },
    materials: [
      { id: 'hull', density: 1, friction: 0.25, restitution: 0 },
      { id: 'ground', density: 1, friction: 0.9, restitution: 0 },
    ],
    bodies: [
      {
        id: HULL_ID, kind: 'dynamic', position: { x: startX, y: startY }, rotation: 0,
        shape: { kind: 'box', half: { x: sailing.hull_half_length, y: sailing.hull_half_height } },
        material: 'hull', mass: { value: sailing.mass, center: { x: 0, y: 0 }, inertia },
        linearDamping: 0.02, angularDamping: 0.18, ccd: true, collision: { membership: 1, mask: 8 },
      },
      {
        id: TERRAIN_ID, kind: 'static', position: { x: 0, y: 0 }, rotation: 0,
        shape: { kind: 'polyline', vertices: [...hillRigidTerrain(config)].reverse(), oneSided: true },
        material: 'ground', collision: { membership: 8, mask: 3 },
      },
    ],
    joints: [],
  };
}

export function prepareHillSailing(config: HillConfig, backend: PhysicsBackend<2> = physicsBackend2d): Promise<void> {
  if (!isHillConfig(config) || config.physics_profile !== HILL_SAILING_PROFILE) return Promise.reject(new Error('Ungültiges Segelprofil'));
  const key = sailingKey(config);
  if (sailingPrepared.has(key)) return Promise.resolve();
  let pending = sailingCache.get(key);
  if (!pending) {
    if (sailingCache.size >= 128) return Promise.reject(new Error('Zu viele gleichzeitig vorbereitete Segelprofile.'));
    pending = backend.prepare(hillSailingSpec(config), 'profile').then(factory => {
      sailingPrepared.set(key, factory);
      return factory;
    }).catch(error => {
      sailingCache.delete(key);
      sailingPrepared.delete(key);
      throw error;
    });
    sailingCache.set(key, pending);
  }
  return pending.then(() => undefined);
}

const preloadSailing = async (raw: unknown): Promise<void> => {
  if (!isHillConfig(raw) || raw.physics_profile !== HILL_SAILING_PROFILE) throw new Error('Ungültiges Segelprofil');
  await prepareHillSailing(raw);
};
registerPhysicsProfilePreloader(HILL_SAILING_PROFILE, preloadSailing);

function rotate(local: Vec2, angle: number): Vec2 {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return { x: local.x * cosine - local.y * sine, y: local.x * sine + local.y * cosine };
}

function pointToObbDistance(point: Vec2, center: Vec2, angle: number, half: Vec2): number {
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const lx = dx * cosine + dy * sine;
  const ly = -dx * sine + dy * cosine;
  const ox = Math.max(0, Math.abs(lx) - half.x);
  const oy = Math.max(0, Math.abs(ly) - half.y);
  return Math.hypot(ox, oy);
}

function parseSailingEnvelope(config: HillConfig, raw: string): { actions: HillAction[]; route: string | null } | null {
  const actions = readHillReplay(raw, 'sailing');
  if (!actions) return null;
  let route: string | null = null;
  try {
    const parsed: unknown = raw === '' ? [] : JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const candidate = (parsed as Record<string, unknown>)['route'];
      if (typeof candidate === 'string') route = candidate;
    }
  } catch {
    return null;
  }
  const allowed = config.sailing?.routes;
  if (allowed && allowed.length > 0) {
    if (route === null) route = allowed[0] ?? null;
    if (route === null || !allowed.includes(route)) return null;
  } else if (route !== null) {
    return null;
  }
  return { actions, route };
}

export class HillSailingSession {
  private world: PhysicsWorld<2>;
  private frame: PhysicsFrame<2>;
  state: HillState;
  garage: HillGarage;
  private previous: HillState;
  private readonly factory: Factory;
  private readonly waterDefinition: WaterDefinition;
  private readonly paddle: { boost_ticks: number; charge_ticks: number; thrust_factor: number };
  private waterTick = 0;
  private safeMarkIndex = 0;
  private resets = 0;
  private pressure = 0;
  private charge: number;
  private boostLeft = 0;
  private previousPaddle = false;
  private breakthroughPassed = false;
  private readonly route: string | null;
  private volleyIndex = 0;
  private volleyWarning: WarningWindowState = createWarningWindow();
  private pursuerX = 0;
  private pursuerVelocity = 0;
  private previousGap = 0;

  constructor(readonly config: HillConfig, initial: HillGarage, factory: Factory, route: string | null = null) {
    this.factory = factory;
    this.waterDefinition = sailingWater(config);
    this.paddle = sailingPaddle(config);
    this.charge = this.paddle.charge_ticks;
    this.route = route ?? config.sailing?.routes?.[0] ?? null;
    this.garage = { ...initial };
    this.world = factory();
    try {
      this.frame = this.world.step();
      this.resetInternals();
      this.state = this.ready();
      this.previous = this.state;
    } catch (error) {
      this.world.dispose();
      throw error;
    }
  }

  private resetInternals(): void {
    const sailing = this.config.sailing as SailingSettings;
    this.waterTick = 0;
    this.safeMarkIndex = 0;
    this.resets = 0;
    this.pressure = 0;
    this.charge = this.paddle.charge_ticks;
    this.boostLeft = 0;
    this.previousPaddle = false;
    this.breakthroughPassed = false;
    this.volleyIndex = 0;
    this.volleyWarning = createWarningWindow();
    const mark = sailing.safe_marks[0];
    const startX = sailing.track_start_x ?? 1.5;
    this.pursuerX = (mark?.x ?? startX) - (sailing.pursuit?.start_gap ?? 0);
    this.pursuerVelocity = 0;
    this.previousGap = startX - this.pursuerX;
  }

  private currentPose(): { position: Vec2; rotation: number; velocity: Vec2; angularVelocity: number } {
    const pose = this.frame.poses.find(candidate => candidate.id === HULL_ID);
    if (!pose) throw new Error('Segelrumpf fehlt');
    return { position: { x: pose.position.x, y: pose.position.y }, rotation: pose.rotation, velocity: { x: pose.velocity.x, y: pose.velocity.y }, angularVelocity: pose.angularVelocity };
  }

  private buildFrame(pose: { position: Vec2; rotation: number; velocity: Vec2; angularVelocity: number }, totalTick: number): SailingFrame {
    const sailing = this.config.sailing as SailingSettings;
    const bowLocal = sailing.support_points.find(point => point.id === 'bow') as { x: number; y: number };
    const sternLocal = sailing.support_points.find(point => point.id === 'stern') as { x: number; y: number };
    const bowOffset = rotate(bowLocal, pose.rotation);
    const sternOffset = rotate(sternLocal, pose.rotation);
    const bow = { x: pose.position.x + bowOffset.x, y: pose.position.y + bowOffset.y };
    const stern = { x: pose.position.x + sternOffset.x, y: pose.position.y + sternOffset.y };
    const bowSample = sampleWater(this.waterDefinition, bow.x, this.waterTick);
    const sternSample = sampleWater(this.waterDefinition, stern.x, this.waterTick);
    const mark = sailing.safe_marks[Math.min(this.safeMarkIndex, sailing.safe_marks.length - 1)] ?? sailing.safe_marks[0];
    const centerSample = sampleWater(this.waterDefinition, pose.position.x, this.waterTick);
    const volleyFrame = this.currentVolleyFrame(totalTick, pose);
    const pursuitFrame = sailing.pursuit ? {
      x: this.pursuerX,
      gap: pose.position.x - this.pursuerX,
      closing: (pose.position.x - this.pursuerX) < this.previousGap - 1e-4 ? 'closing' as const
        : (pose.position.x - this.pursuerX) > this.previousGap + 1e-4 ? 'falling' as const : 'even' as const,
    } : undefined;
    return {
      x: pose.position.x, y: pose.position.y, angle: pose.rotation, vx: pose.velocity.x, vy: pose.velocity.y, omega: pose.angularVelocity,
      pressure: this.pressure, charge: this.charge, boostLeft: this.boostLeft, waterTick: this.waterTick,
      safeMarkId: mark?.id ?? 'start', safeMarkX: mark?.x ?? sailing.track_start_x ?? 1.5, resets: this.resets,
      bow, stern,
      bowSubmerged: bowSample.height > bow.y, sternSubmerged: sternSample.height > stern.y,
      trainBow: bowSample.trainId, trainStern: sternSample.trainId, waveHeight: centerSample.height,
      route: this.route, breakthroughPassed: this.breakthroughPassed,
      ...(pursuitFrame ? { pursuit: pursuitFrame } : {}),
      ...(volleyFrame ? { volley: volleyFrame } : {}),
    };
  }

  private currentVolleyFrame(totalTick: number, pose: { position: Vec2; rotation: number }): SailingFrame['volley'] {
    const volleys = this.config.sailing?.projectiles;
    if (!volleys || this.volleyIndex >= volleys.length) return undefined;
    const volley = volleys[this.volleyIndex];
    if (!volley) return undefined;
    if (this.volleyWarning.phase === 'idle') return undefined;
    if (this.volleyWarning.phase === 'ended') return undefined;
    const flying = isWarningActive(this.volleyWarning);
    const flightTicks = volley.flight_ticks;
    const progress = flying ? clamp((this.volleyWarning.phaseTick + 1) / flightTicks, 0, 1) : 0;
    const projectile = flying ? { x: volley.from.x + (volley.to.x - volley.from.x) * progress, y: volley.from.y + (volley.to.y - volley.from.y) * progress } : undefined;
    void totalTick; void pose;
    return {
      id: volley.id, phase: flying ? 'flight' : 'warning', phaseTick: this.volleyWarning.phaseTick,
      impact: { x: volley.to.x, y: volley.to.y }, radius: volley.radius, ...(projectile ? { projectile } : {}),
    };
  }

  private initialFreshState(previous?: HillState, phase: 'ready' | 'driving' = 'ready'): HillState {
    const pose = this.currentPose();
    const frame = this.buildFrame(pose, 0);
    return {
      phase, distance: 0, x: pose.position.x, y: pose.position.y, vx: pose.velocity.x, vy: pose.velocity.y,
      angle: pose.rotation, omega: pose.angularVelocity, wheel: 0, grounded: false, nitroLeft: 0, boost: false,
      ticks: 0, attempt: previous?.attempt ?? 0, claimed: previous?.claimed ?? [], earned: previous?.earned ?? 0, tipping: 0,
      sailing: frame,
    };
  }

  private ready(previous?: HillState): HillState {
    return this.initialFreshState(previous, 'ready');
  }

  private restartWorld(): void {
    const previous = this.state;
    this.world.dispose();
    this.world = this.factory();
    this.frame = this.world.step();
    this.resetInternals();
    this.state = this.initialFreshState(previous, 'ready');
    this.previous = this.state;
  }

  apply(action: HillAction): boolean {
    if (action.type === 'upgrade') {
      if (this.state.phase === 'driving') return false;
      const cost = upgradeCost(this.garage, action.part);
      if (cost === null || this.garage.coins < cost) return false;
      this.garage = { ...this.garage, coins: this.garage.coins - cost, [action.part]: this.garage[action.part] + 1 };
      return true;
    }
    if (action.type === 'start' || action.type === 'retry') {
      if (action.type === 'start' && this.state.phase !== 'ready' || action.type === 'retry' && (this.state.phase !== 'crashed' && this.state.phase !== 'driving')) return false;
      if (action.type === 'retry') this.restartWorld();
      this.state = { ...this.state, phase: 'driving', attempt: this.state.attempt + 1 };
      this.previous = this.state;
      return true;
    }
    if (action.type !== 'drive' || this.state.phase !== 'driving') return false;
    for (let index = 0; index < action.ticks; index++) {
      if (this.state.phase !== 'driving') return false;
      this.step(action);
    }
    return true;
  }

  private teleport(position: Vec2, rotation: number): void {
    this.frame = this.world.step([{ kind: 'pose', body: HULL_ID, position, rotation, velocity: { x: 0, y: 0 }, angularVelocity: 0 }]);
  }

  private performSafeReset(reason: string): void {
    const sailing = this.config.sailing as SailingSettings;
    const mark = sailing.safe_marks[Math.min(this.safeMarkIndex, sailing.safe_marks.length - 1)] ?? sailing.safe_marks[0];
    const x = mark?.x ?? sailing.track_start_x ?? 1.5;
    this.waterTick = 0;
    this.pressure = 0;
    this.charge = this.paddle.charge_ticks;
    this.boostLeft = 0;
    this.previousPaddle = false;
    this.resets += 1;
    this.pursuerX = x - (sailing.pursuit?.start_gap ?? 0);
    this.pursuerVelocity = 0;
    this.previousGap = sailing.pursuit?.start_gap ?? 0;
    const allowed = sailing.projectiles ?? [];
    this.volleyIndex = allowed.findIndex(volley => volley.at_x > x);
    if (this.volleyIndex < 0) this.volleyIndex = allowed.length;
    this.volleyWarning = createWarningWindow();
    this.breakthroughPassed = false;
    void reason;
    this.teleport({ x, y: restingY(this.config, x, 0) }, 0);
  }

  step(input: HillInput): void {
    if (this.state.phase !== 'driving') return;
    const old = this.state;
    const sailing = this.config.sailing as SailingSettings;
    const pose = this.currentPose();
    const totalTick = old.ticks + 1;
    this.waterTick += 1;

    const tighten = input.gas && !input.brake;
    const release = input.brake && !input.gas;
    if (tighten) this.pressure = Math.min(1, this.pressure + sailing.sail_response);
    else if (release || (!input.gas && !input.brake)) this.pressure = Math.max(0, this.pressure - sailing.sail_decay);

    if (input.nitro && !this.previousPaddle && this.boostLeft === 0 && this.charge >= this.paddle.charge_ticks) {
      this.boostLeft = this.paddle.boost_ticks;
      this.charge = 0;
    }
    this.previousPaddle = input.nitro;
    const boosting = this.boostLeft > 0;
    if (boosting) this.boostLeft -= 1;
    else if (this.charge < this.paddle.charge_ticks) this.charge += 1;

    const actions: PhysicsAction<2>[] = [];
    const velocity = pose.velocity;
    const obstacle = sailing.obstacles?.find(entry => pose.position.x >= entry.from_x && pose.position.x <= entry.to_x);
    if (obstacle) {
      actions.push({
        kind: 'pose', body: HULL_ID, position: pose.position, rotation: pose.rotation,
        velocity: { x: velocity.x * obstacle.slow, y: velocity.y }, angularVelocity: pose.angularVelocity,
      });
    }
    const breakthrough = sailing.finish === 'breakthrough' ? sailing.breakthrough : undefined;
    if (breakthrough && !this.breakthroughPassed) {
      const nextX = pose.position.x + velocity.x * DT;
      if (nextX >= breakthrough.x - 0.01 && velocity.x < breakthrough.min_speed) {
        actions.push({
          kind: 'pose', body: HULL_ID, position: { x: Math.min(pose.position.x, breakthrough.x - 0.05), y: pose.position.y },
          rotation: pose.rotation, velocity: { x: Math.min(velocity.x, breakthrough.min_speed * 0.4), y: velocity.y }, angularVelocity: pose.angularVelocity,
        });
      }
    }

    let submerged = 0;
    for (const point of sailing.support_points) {
      const offset = rotate({ x: point.x, y: point.y }, pose.rotation);
      const worldPoint = { x: pose.position.x + offset.x, y: pose.position.y + offset.y };
      const surface = sampleWater(this.waterDefinition, worldPoint.x, this.waterTick);
      const depth = surface.height - worldPoint.y;
      if (depth <= 0) continue;
      submerged += 1;
      const pointVelocityY = pose.velocity.y + pose.angularVelocity * offset.x;
      const force = clamp(sailing.spring * depth - sailing.damping * (pointVelocityY - surface.verticalVelocity), 0, sailing.max_buoyancy_force);
      if (force > 0) actions.push({ kind: 'force', body: HULL_ID, vector: { x: 0, y: force }, point: worldPoint });
    }
    if (submerged > 0) {
      const share = submerged / sailing.support_points.length;
      const centerSample = sampleWater(this.waterDefinition, pose.position.x, this.waterTick);
      let dragX = -(velocity.x - centerSample.flow.x) * sailing.water_drag * share;
      let dragY = -(velocity.y - centerSample.flow.y) * sailing.water_drag * share;
      const dragMagnitude = Math.hypot(dragX, dragY);
      if (dragMagnitude > MAX_DRAG_FORCE) {
        dragX *= MAX_DRAG_FORCE / dragMagnitude;
        dragY *= MAX_DRAG_FORCE / dragMagnitude;
      }
      if (Math.hypot(dragX, dragY) > 1e-4) actions.push({ kind: 'force', body: HULL_ID, vector: { x: dragX, y: dragY }, point: pose.position });
    }
    if (sailing.crosswind) actions.push({ kind: 'force', body: HULL_ID, vector: { x: sailing.crosswind, y: 0 }, point: pose.position });
    if (this.pressure > 0) actions.push({ kind: 'force', body: HULL_ID, vector: { x: sailing.wind_direction * sailing.sail_force * this.pressure, y: 0 }, point: pose.position });
    if (boosting) actions.push({ kind: 'force', body: HULL_ID, vector: { x: this.paddle.thrust_factor * sailing.sail_force, y: 0 }, point: pose.position });

    this.frame = this.world.step(actions);
    const nextPose = this.currentPose();

    if (breakthrough && !this.breakthroughPassed && nextPose.position.x >= breakthrough.x && nextPose.velocity.x >= breakthrough.min_speed) {
      this.breakthroughPassed = true;
    }

    const volleys = sailing.projectiles;
    let dangerous = false;
    if (volleys && volleys.length > 0) {
      if (this.volleyIndex < volleys.length) {
        const volley = volleys[this.volleyIndex] as SailingVolley;
        if (this.volleyWarning.phase === 'idle') {
          if (nextPose.position.x >= volley.at_x) {
            this.volleyWarning = advanceWarning(this.volleyWarning, totalTick, { warnTicks: volley.warn_ticks, activeTicks: volley.flight_ticks }, true);
          }
        } else {
          this.volleyWarning = advanceWarning(this.volleyWarning, totalTick, { warnTicks: volley.warn_ticks, activeTicks: volley.flight_ticks }, false);
        }
        if (isWarningActive(this.volleyWarning)) {
          const progress = clamp((this.volleyWarning.phaseTick + 1) / volley.flight_ticks, 0, 1);
          const projectile = { x: volley.from.x + (volley.to.x - volley.from.x) * progress, y: volley.from.y + (volley.to.y - volley.from.y) * progress };
          const distance = pointToObbDistance(projectile, nextPose.position, nextPose.rotation, { x: sailing.hull_half_length, y: sailing.hull_half_height });
          if (distance <= volley.radius) dangerous = true;
        }
        if (this.volleyWarning.phase === 'ended') {
          this.volleyIndex += 1;
          this.volleyWarning = createWarningWindow();
        }
      }
    }

    const pursuit = sailing.pursuit;
    if (pursuit) {
      const targetSpeed = pursuit.speed;
      this.pursuerVelocity += clamp(targetSpeed - this.pursuerVelocity, -pursuit.acceleration * DT, pursuit.acceleration * DT);
      const pursuerObstacle = sailing.obstacles?.find(entry => this.pursuerX >= entry.from_x && this.pursuerX <= entry.to_x);
      if (pursuerObstacle) this.pursuerVelocity *= pursuerObstacle.slow;
      this.pursuerX += this.pursuerVelocity * DT;
    }

    const capsize = Math.abs(wrap(nextPose.rotation)) > sailing.tilt_limit;
    const caught = pursuit !== undefined && nextPose.position.x - this.pursuerX <= pursuit.catch_gap;
    const won = nextPose.position.x >= this.config.goal && (sailing.finish !== 'breakthrough' || this.breakthroughPassed);

    if (!won && (dangerous || capsize || caught)) {
      this.performSafeReset(dangerous ? 'hit' : capsize ? 'capsize' : 'caught');
      const restartPose = this.currentPose();
      const frame = this.buildFrame(restartPose, totalTick);
      this.previous = old;
      this.state = {
        ...old, phase: 'driving', distance: Math.max(old.distance, nextPose.position.x), ticks: totalTick,
        x: restartPose.position.x, y: restartPose.position.y, vx: 0, vy: 0, angle: 0, omega: 0, wheel: 0, grounded: false,
        nitroLeft: 0, boost: false, tipping: 0, sailing: frame,
      };
      return;
    }

    if (!caught && pursuit) {
      const gapNow = nextPose.position.x - this.pursuerX;
      this.previousGap = gapNow;
    }

    const volleyPending = volleys !== undefined && this.volleyIndex < volleys.length && this.volleyWarning.phase !== 'idle' && this.volleyWarning.phase !== 'ended';
    if (!dangerous && !capsize && !volleyPending) {
      let nextMark = this.safeMarkIndex;
      while (nextMark + 1 < sailing.safe_marks.length && nextPose.position.x >= (sailing.safe_marks[nextMark + 1]?.x ?? Infinity)) nextMark += 1;
      this.safeMarkIndex = nextMark;
    }

    const frame = this.buildFrame(nextPose, totalTick);
    let phase: HillState['phase'] = 'driving';
    if (won) phase = 'won';
    else if (totalTick >= (this.config.max_ticks ?? HILL_DEFAULT_TICKS) || nextPose.position.x < -5 || nextPose.position.y < Math.min(...this.config.track.map(point => point.y)) - 8) phase = 'crashed';

    this.previous = old;
    this.state = {
      ...old, phase, distance: Math.max(old.distance, nextPose.position.x),
      x: nextPose.position.x, y: nextPose.position.y, vx: nextPose.velocity.x, vy: nextPose.velocity.y,
      angle: wrap(nextPose.rotation), omega: nextPose.angularVelocity, wheel: 0, grounded: false,
      nitroLeft: 0, boost: boosting, ticks: totalTick, tipping: 0, sailing: frame,
    };
  }

  renderState(alpha: number): HillState {
    const t = clamp(alpha, 0, 1);
    const a = this.previous, b = this.state;
    if (t === 1 || !a.sailing || !b.sailing) return b;
    const lerp = (x: number, y: number) => x + (y - x) * t;
    const angle = a.angle + wrap(b.angle - a.angle) * t;
    const x = lerp(a.x, b.x);
    const y = lerp(a.y, b.y);
    const sailing = b.sailing;
    const bow = rotate({ x: sailing.bow.x - sailing.x, y: sailing.bow.y - sailing.y }, angle);
    const stern = rotate({ x: sailing.stern.x - sailing.x, y: sailing.stern.y - sailing.y }, angle);
    return { ...b, x, y, angle, sailing: { ...sailing, x, y, angle, bow: { x: x + bow.x, y: y + bow.y }, stern: { x: x + stern.x, y: y + stern.y } } };
  }

  dispose(): void {
    this.world.dispose();
  }
}

function getFactory(config: HillConfig): Factory | null {
  return sailingPrepared.get(sailingKey(config)) ?? null;
}

/** Baut eine laufende Sitzung aus dem vorbereiteten Profil (für Spiel und Laborproben). */
export function createHillSailingSession(config: HillConfig, initial?: HillGarage): HillSailingSession {
  if (!isHillConfig(config) || config.physics_profile !== HILL_SAILING_PROFILE) throw new Error('Ungültiges Segelprofil');
  const factory = getFactory(config);
  if (!factory) throw new Error('Physics profile not prepared');
  return new HillSailingSession(config, hillGarage(config, initial), factory);
}

export function restoreHillSailingSession(config: HillConfig, initial: HillGarage | undefined, raw: string): { session: HillSailingSession; actions: HillAction[] } | null {
  if (config.physics_profile !== HILL_SAILING_PROFILE || !isHillConfig(config) || initial !== undefined && !isHillGarage(initial)) return null;
  const parsed = parseSailingEnvelope(config, raw);
  const garage = hillGarage(config, initial);
  const factory = getFactory(config);
  if (!parsed || !factory) return null;
  let session: HillSailingSession | undefined;
  try {
    session = new HillSailingSession(config, garage, factory, parsed.route);
    for (const action of parsed.actions) {
      if (!session.apply(action)) {
        session.dispose();
        return null;
      }
    }
    return { session, actions: parsed.actions };
  } catch {
    session?.dispose();
    return null;
  }
}

export async function restoreHillSailingSessionAsync(config: HillConfig, initial: HillGarage | undefined, raw: string, signal?: AbortSignal): Promise<{ session: HillSailingSession; actions: HillAction[] } | null> {
  if (config.physics_profile !== HILL_SAILING_PROFILE || !isHillConfig(config) || initial !== undefined && !isHillGarage(initial)) return null;
  const parsed = parseSailingEnvelope(config, raw);
  const garage = hillGarage(config, initial);
  const factory = getFactory(config);
  if (!parsed || !factory) return null;
  let session: HillSailingSession | undefined;
  const yieldNow = async () => {
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    signal?.throwIfAborted();
  };
  try {
    await yieldNow();
    session = new HillSailingSession(config, garage, factory, parsed.route);
    let slice = performance.now();
    let count = 0;
    for (const action of parsed.actions) {
      if (action.type === 'drive') {
        for (let index = 0; index < action.ticks; index++) {
          if (session.state.phase !== 'driving') {
            session.dispose();
            return null;
          }
          session.step(action);
          count += 1;
          if (count >= 90 || performance.now() - slice >= 8) {
            await yieldNow();
            slice = performance.now();
            count = 0;
          }
        }
      } else if (!session.apply(action)) {
        session.dispose();
        return null;
      }
    }
    signal?.throwIfAborted();
    return { session, actions: parsed.actions };
  } catch {
    session?.dispose();
    return null;
  }
}

export async function replayHillSailingAsync(config: HillConfig, initial: HillGarage | undefined, raw: string, signal?: AbortSignal): Promise<HillReplay | null> {
  if (typeof raw !== 'string' || raw.length > HILL_MAX_RAW || signal?.aborted) return null;
  const restored = await restoreHillSailingSessionAsync(config, initial, raw, signal);
  if (!restored) return null;
  const { session, actions } = restored;
  const result: HillReplay = { state: session.state, garage: session.garage, won: session.state.phase === 'won', actions };
  session.dispose();
  return result;
}

export function replayHillSailing(config: HillConfig, initial: HillGarage | undefined, raw: string): HillReplay | null {
  if (typeof raw !== 'string' || raw.length > HILL_MAX_RAW) return null;
  const key = JSON.stringify([sailingKey(config), initial ?? null, raw]);
  const prior = sailingResults.get(key);
  if (prior) return copy(prior);
  const restored = restoreHillSailingSession(config, initial, raw);
  if (!restored) return null;
  const { session, actions } = restored;
  const result: HillReplay = { state: session.state, garage: session.garage, won: session.state.phase === 'won', actions };
  session.dispose();
  if (sailingResults.size >= 8) {
    const oldest = sailingResults.keys().next().value;
    if (oldest) sailingResults.delete(oldest);
  }
  sailingResults.set(key, copy(result));
  return result;
}
