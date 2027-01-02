import type { BodySpec, PhysicsSpec, Vec2 } from '../../../services/physics/physics-types';
import { record, validatePhysicsSpec } from '../../../services/physics/physics-validation';
import { ANCHOR_MODES, type AnchorMode } from '../../../services/physics/attachment';
import type { WaterDefinition, WaterLevelPoint, WaterFlowSection, WaterWaveShare, WaterWaveTrain } from '../../../services/physics/water-surface';
import type { Level } from './level';

export interface PlatformerPhysicsProfileV1 {
  readonly version: 1;
  readonly world: PhysicsSpec<2>;
  readonly art: readonly { readonly body: string; readonly sprite: string; readonly reaction?: string }[];
  readonly exit_sensors: readonly string[];
  readonly contact_sounds?:readonly {readonly material:string;readonly impact_sound_asset_id?:string;readonly slide_sound_asset_id?:string;readonly joint_sound_asset_id?:string}[];
}
export type MovementTool = 'none' | 'rope' | 'staff';
export type MovementAction = 'move' | 'jump' | 'grip' | 'tool';
export const MOVEMENT_TOOLS: readonly MovementTool[] = ['none', 'rope', 'staff'];
export const MOVEMENT_ACTIONS: readonly MovementAction[] = ['move', 'jump', 'grip', 'tool'];
export const ROPE_GRAPHICS = ['strand', 'hair', 'yoyo'] as const;
export const STAFF_ACTIONS = ['brace', 'push'] as const;
export type RopeGraphic = (typeof ROPE_GRAPHICS)[number];

export interface RopeSettings {
  readonly graphic: RopeGraphic;
  readonly reach: number;
  readonly steer_force: number;
  readonly reel_speed: number;
  readonly reel_force: number;
  readonly max_speed: number;
}
export interface StaffSettings {
  readonly min_length: number;
  readonly max_length: number;
  readonly extend_speed: number;
  readonly motor_factor: number;
  readonly motor_force: number;
  readonly balance_factor: number;
  readonly balance_torque: number;
  readonly tilt_limit: number;
}
export interface MovementSettings {
  readonly tool: MovementTool;
  readonly actions: readonly MovementAction[];
  readonly rope?: RopeSettings;
  readonly staff?: StaffSettings;
}
export interface GripSpec {
  readonly id: string;
  readonly kind: 'ladder' | 'surface' | 'rope' | 'moving';
  readonly direction: 'up' | 'down' | 'left' | 'right' | 'any';
  readonly reach: number;
  readonly length?: number;
  readonly position?: Vec2;
  readonly body?: string;
  readonly local?: Vec2;
}
export interface AnchorSpec {
  readonly id: string;
  readonly mode: AnchorMode;
  readonly reach: number;
  readonly position?: Vec2;
  readonly body?: string;
  readonly local?: Vec2;
  readonly force?: number;
  readonly speed?: number;
}
export interface PathSpec {
  readonly id: string;
  readonly body: string;
  readonly points: readonly Vec2[];
  readonly speed: number;
  readonly loop: boolean;
  readonly requires?:ExitAlternative;
}
export interface SwitchSpec {
  readonly id: string;
  readonly anchor: string;
  readonly hold: 'hold' | 'toggle';
}
export interface ExitAlternative {
  readonly switches: readonly string[];
  readonly targets: readonly string[];
}
export interface PlateSpec {
  readonly id: string;
  readonly sensor: string;
  readonly hold: 'momentary' | 'latch';
}
export interface BreakSpec {
  readonly id: string;
  readonly joint: string;
  readonly at_tick: number;
}
export interface ContactBreakSpec {
  readonly id:string;readonly joint:string;readonly body:string;readonly other?:string;
  readonly mode:'impact'|'load';readonly threshold:number;readonly min_speed?:number;readonly hold_ticks?:number;
}
export interface MotorBrakeSpec {
  readonly id:string;readonly joint:string;readonly lever:string;readonly engage_angle:number;readonly release_angle:number;
  readonly direction:'positive'|'negative';readonly max_force:number;readonly factor:number;
}
export interface FluidFloaterSpec {
  readonly body: string;
  readonly mass: number;
  readonly linear_drag: number;
  readonly buoyancy_factor: number;
}
export interface FluidSpec {
  readonly water: WaterDefinition;
  readonly swimmer?: { readonly surface_band: number; readonly stroke_speed: number; readonly climb_out_speed: number };
  readonly floaters?: readonly FluidFloaterSpec[];
}
export interface ExitSpec {
  readonly id: string;
  readonly sensor: string;
  readonly alternatives?: readonly ExitAlternative[];
}
export interface PlatformerPhysicsProfileV2 {
  readonly version: 2;
  readonly world: PhysicsSpec<2>;
  readonly art: readonly { readonly body: string; readonly sprite: string; readonly reaction?: string }[];
  readonly contact_sounds?: PlatformerPhysicsProfileV1['contact_sounds'];
  readonly movement: MovementSettings;
  readonly grips: readonly GripSpec[];
  readonly anchors: readonly AnchorSpec[];
  readonly paths: readonly PathSpec[];
  readonly switches: readonly SwitchSpec[];
  readonly exits: readonly ExitSpec[];
  readonly plates?: readonly PlateSpec[];
  readonly one_way_bodies?:readonly string[];
  readonly rotating_rider_bodies?:readonly string[];
  readonly contact_breaks?:readonly ContactBreakSpec[];
  readonly motor_brakes?:readonly MotorBrakeSpec[];
  readonly breaks?: readonly BreakSpec[];
  readonly fluid?: FluidSpec;
}
export type PlatformerPhysicsProfile = PlatformerPhysicsProfileV1 | PlatformerPhysicsProfileV2;

export const TILE_METERS = .5;
export const PLAYER_BODY_ID = 'platformer_player';
export const STAFF_TOP_ID = 'staff_a';
export const STAFF_BOTTOM_ID = 'staff_b';
export const STAFF_SLIDER_ID = 'staff_slide';
export const STAFF_GRIP_ID = 'staff_grip';
export const STAFF_GROUND_ID = 'staff_ground';
export const ROPE_JOINT_ID = 'bind_rope';
const RESERVED_PREFIXES = ['terrain_', 'platformer_', 'staff_', 'anchor_', 'grip_'];
const RESERVED_MATERIALS = ['platformer_terrain', 'platformer_player', 'platformer_staff'];
const MAX_GRIPS = 24;
const MAX_ANCHORS = 12;
const MAX_PATHS = 8;
const MAX_SWITCHES = 8;
const MAX_EXITS = 8;
const MAX_PLATES = 8;
const MAX_BREAKS = 4;
const MAX_WATER_LEVEL = 32;
const MAX_WATER_WAVES = 8;
const MAX_WATER_SHARES = 4;
const MAX_WATER_FLOWS = 8;
const MAX_FLOATERS = 8;

const requireValid = (ok: unknown): void => { if (!ok) throw new Error('Invalid platformer physics profile'); };
const isId = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(value);
const isNumber = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const readPoint = (raw: unknown, field: string): Vec2 => {
  const point = record(raw, ['x', 'y'], field);
  requireValid(isNumber(point['x'], -100, 100) && isNumber(point['y'], -100, 100));
  return { x: point['x'] as number, y: point['y'] as number };
};

export function isProfileV2(profile: PlatformerPhysicsProfile): profile is PlatformerPhysicsProfileV2 {
  return profile.version === 2;
}

export function platformerSpec(raw: unknown, level: Level): PhysicsSpec<2> {
  const p = record(raw, ['version','world','art','exit_sensors','contact_sounds'], 'platformer physics');
  requireValid(p['version'] === 1);
  const world = validatePhysicsSpec(p['world']);
  requireValid(world.gravity.x === 0 && world.gravity.y === 22);
  requireValid(level.tiles.every(row => row.every(t => t === 'air' || t === 'solid')));
  requireValid(level.critters.length === 0 && level.gates.length === 0);
  requireValid(world.bodies.every(b => b.kind !== 'kinematic' && ['circle','box'].includes(b.shape.kind) &&
    !b.id.startsWith('terrain_') && b.position.x >= 0 && b.position.x <= level.columns * TILE_METERS &&
    b.position.y >= 0 && b.position.y <= level.rows * TILE_METERS &&
    (!b.sensor || b.kind === 'static')));
  requireValid(!world.materials.some(m => m.id === 'platformer_terrain'));
  checkContactSounds(p['contact_sounds'], world, false);
  const art = checkArt(p['art'], world);
  const sensors = p['exit_sensors'];
  requireValid(Array.isArray(sensors) && sensors.length >= 1 && sensors.length <= 8 && new Set(sensors).size === sensors.length &&
    sensors.every(s => world.bodies.some(b => b.id === s && b.sensor && b.collision?.mask !== 0) && art.has(s)));
  requireValid(world.bodies.some(b => b.kind === 'dynamic'));
  const terrain = terrainBodies(level);
  return validatePhysicsSpec({...world, bodies:[...world.bodies,...terrain],
    materials:[...world.materials,{id:'platformer_terrain',density:1,friction:.8,restitution:0}]});
}

export interface PlatformerProfileV2Spec {
  readonly profile: PlatformerPhysicsProfileV2;
  readonly spec: PhysicsSpec<2>;
  /** Zugehöriger Körper und lokaler Punkt je Anker-ID; Marker haben ihren Ort als lokalen Nullpunkt. */
  readonly anchors: ReadonlyMap<string, { readonly body: string; readonly local: Vec2 }>;
  /** Alle Sensoren, auf die sich Ausgänge und ihre Alternativen beziehen. */
  readonly targetSensors: readonly string[];
}

/** Prüft Version 2 vollständig und liefert das angereicherte Physikprofil für die Laufzeit. */
export function platformerProfileV2(raw: unknown, level: Level): PlatformerProfileV2Spec {
  const p = record(raw, ['version','world','art','contact_sounds','movement','grips','anchors','paths','switches','exits','plates','breaks','fluid','one_way_bodies','rotating_rider_bodies','contact_breaks','motor_brakes'], 'platformer physics');
  requireValid(p['version'] === 2);
  const world = validatePhysicsSpec(p['world']);
  requireValid(world.gravity.x === 0 && world.gravity.y === 22);
  requireValid(level.tiles.every(row => row.every(t => t === 'air' || t === 'solid')));
  requireValid(level.critters.length === 0 && level.gates.length === 0);
  const width = level.columns * TILE_METERS;
  const height = level.rows * TILE_METERS;
  for (const body of world.bodies) {
    requireValid(['circle','box'].includes(body.shape.kind) && !RESERVED_PREFIXES.some(prefix => body.id.startsWith(prefix)) &&
      body.position.x >= 0 && body.position.x <= width && body.position.y >= 0 && body.position.y <= height &&
      (!body.sensor || body.kind === 'static'));
  }
  requireValid(!world.materials.some(m => RESERVED_MATERIALS.includes(m.id)));
  checkContactSounds(p['contact_sounds'], world, true);
  const art = checkArt(p['art'], world);
  const movement = readMovement(p['movement']);
  const bodyById = new Map(world.bodies.map(body => [body.id, body]));

  const oneWay=p['one_way_bodies'];
  if(oneWay!==undefined){
    requireValid(Array.isArray(oneWay)&&oneWay.length<=32&&new Set(oneWay).size===oneWay.length&&oneWay.every(id=>{
      const body=typeof id==='string'?bodyById.get(id):undefined;
      const slide=body&&world.joints.some(joint=>joint.kind==='slider'&&[joint.a,joint.b].includes(body.id)&&
        bodyById.get(joint.a===body.id?joint.b:joint.a)?.kind==='static');
      return body!==undefined&&(body.kind!=='dynamic'||slide)&&!body.sensor&&body.shape.kind==='box'&&Math.abs(body.rotation??0)<1e-6;
    }));
  }
  const rotatingRiders=p['rotating_rider_bodies'];
  if(rotatingRiders!==undefined)requireValid(Array.isArray(rotatingRiders)&&rotatingRiders.length<=16&&new Set(rotatingRiders).size===rotatingRiders.length&&rotatingRiders.every(id=>{
    const body=typeof id==='string'?bodyById.get(id):undefined;
    return body!==undefined&&body.kind!=='static'&&!body.sensor&&body.shape.kind==='box'&&!(oneWay as string[]|undefined)?.includes(body.id);
  }));
  const rawGrips = p['grips'];
  requireValid(Array.isArray(rawGrips) && rawGrips.length <= MAX_GRIPS);
  const grips = (rawGrips as unknown[]).map((item: unknown) => readGrip(item, bodyById, width, height));
  requireValid(new Set(grips.map(grip => grip.id)).size === grips.length);

  const rawAnchors = p['anchors'];
  requireValid(Array.isArray(rawAnchors) && rawAnchors.length <= MAX_ANCHORS);
  const anchors = (rawAnchors as unknown[]).map((item: unknown) => readAnchor(item, bodyById, width, height));
  requireValid(new Set(anchors.map(anchor => anchor.id)).size === anchors.length);
  const anchorById = new Map(anchors.map(anchor => [anchor.id, anchor]));

  const rawPaths = p['paths'];
  requireValid(Array.isArray(rawPaths) && rawPaths.length <= MAX_PATHS);

  const rawSwitches = p['switches'];
  requireValid(Array.isArray(rawSwitches) && rawSwitches.length <= MAX_SWITCHES);
  const switches = (rawSwitches as unknown[]).map((item: unknown) => {
    const entry = record(item, ['id','anchor','hold'], 'switch');
    requireValid(isId(entry['id']) && isId(entry['anchor']) && (entry['hold'] === 'hold' || entry['hold'] === 'toggle'));
    const anchor = anchorById.get(entry['anchor'] as string);
    requireValid(anchor !== undefined && anchor.mode === 'pull');
    return { id: entry['id'] as string, anchor: entry['anchor'] as string, hold: entry['hold'] as 'hold' | 'toggle' };
  });
  requireValid(new Set(switches.map(entry => entry.id)).size === switches.length);

  const rawPlates = p['plates'];
  const plates: PlateSpec[] = [];
  if (rawPlates !== undefined) {
    requireValid(Array.isArray(rawPlates) && rawPlates.length <= MAX_PLATES);
    for (const item of rawPlates as unknown[]) {
      const entry = record(item, ['id','sensor','hold'], 'plate');
      requireValid(isId(entry['id']) && typeof entry['sensor'] === 'string' && isId(entry['sensor']) &&
        (entry['hold'] === 'momentary' || entry['hold'] === 'latch'));
      const sensor = bodyById.get(entry['sensor'] as string);
      requireValid(sensor !== undefined && sensor.sensor === true && sensor.collision?.mask !== 0 && art.has(sensor.id));
      plates.push({ id: entry['id'] as string, sensor: entry['sensor'] as string, hold: entry['hold'] as 'momentary' | 'latch' });
    }
  }
  requireValid(new Set(plates.map(plate => plate.id)).size === plates.length && new Set(plates.map(plate => plate.sensor)).size === plates.length);

  const rawExits = p['exits'];
  requireValid(Array.isArray(rawExits) && rawExits.length >= 1 && rawExits.length <= MAX_EXITS);
  const switchIds = new Set(switches.map(entry => entry.id));
  for (const plate of plates) switchIds.add(plate.id);
  const targetSensors = new Set<string>();
  const condition=(raw:unknown):ExitAlternative=>{
    const entry=record(raw,['switches','targets'],'physics condition');
    const switches=entry['switches']??[],targets=entry['targets']??[];
    requireValid(Array.isArray(switches)&&switches.length<=8&&switches.every(value=>typeof value==='string'&&switchIds.has(value))&&
      Array.isArray(targets)&&targets.length<=8&&targets.every(value=>typeof value==='string'&&isId(value))&&switches.length+targets.length>=1&&
      new Set(switches).size===switches.length&&new Set(targets).size===targets.length);
    for(const target of targets as string[]){
      const body=bodyById.get(target);
      requireValid(body!==undefined&&body.sensor===true&&body.collision?.mask!==0&&art.has(target));
      targetSensors.add(target);
    }
    return {switches:[...switches as string[]],targets:[...targets as string[]]};
  };
  const paths=(rawPaths as unknown[]).map(item=>readPath(item,bodyById,width,height,condition));
  requireValid(new Set(paths.map(path=>path.id)).size===paths.length&&new Set(paths.map(path=>path.body)).size===paths.length);
  const exits = (rawExits as unknown[]).map((item: unknown) => {
    const entry = record(item, ['id','sensor','alternatives'], 'exit');
    requireValid(isId(entry['id']) && typeof entry['sensor'] === 'string' && isId(entry['sensor']));
    const sensor = bodyById.get(entry['sensor'] as string);
    if (sensor === undefined || sensor.sensor !== true || sensor.collision?.mask === 0 || !art.has(sensor.id)) throw new Error('Invalid platformer physics profile');
    targetSensors.add(sensor.id);
    let alternatives: ExitAlternative[] | undefined;
    if (entry['alternatives'] !== undefined) {
      requireValid(Array.isArray(entry['alternatives']) && entry['alternatives'].length >= 1 && entry['alternatives'].length <= 4);
      alternatives = (entry['alternatives'] as unknown[]).map((rawAlternative: unknown): ExitAlternative => {
        const alternative = record(rawAlternative, ['switches','targets'], 'exit alternative');
        const switches = alternative['switches'] ?? [];
        const targets = alternative['targets'] ?? [];
        requireValid(Array.isArray(switches) && switches.length <= 8 && switches.every(value => typeof value === 'string' && switchIds.has(value)) &&
          Array.isArray(targets) && targets.length <= 8 && targets.every(value => typeof value === 'string' && isId(value)) && switches.length + targets.length >= 1);
        for (const target of targets as string[]) {
          const targetBody = bodyById.get(target);
          if (targetBody === undefined || targetBody.sensor !== true || targetBody.collision?.mask === 0 || !art.has(targetBody.id)) throw new Error('Invalid platformer physics profile');
          targetSensors.add(targetBody.id);
        }
        return { switches: [...switches as string[]], targets: [...targets as string[]] };
      });
    }
    return { id: entry['id'] as string, sensor: entry['sensor'] as string, ...(alternatives ? { alternatives } : {}) };
  });
  requireValid(new Set(exits.map(entry => entry.id)).size === exits.length && new Set(exits.map(entry => entry.sensor)).size === exits.length);

  const rawBreaks = p['breaks'];
  const breaks: BreakSpec[] = [];
  if (rawBreaks !== undefined) {
    const jointIds = new Set(world.joints.map(joint => joint.id));
    requireValid(Array.isArray(rawBreaks) && rawBreaks.length <= MAX_BREAKS);
    for (const item of rawBreaks as unknown[]) {
      const entry = record(item, ['id','joint','at_tick'], 'break');
      requireValid(isId(entry['id']) && typeof entry['joint'] === 'string' && jointIds.has(entry['joint']) &&
        typeof entry['at_tick'] === 'number' && Number.isInteger(entry['at_tick']) && entry['at_tick'] >= 1 && entry['at_tick'] <= 54000);
      breaks.push({ id: entry['id'] as string, joint: entry['joint'] as string, at_tick: entry['at_tick'] as number });
    }
    requireValid(new Set(breaks.map(entry => entry.id)).size === breaks.length && new Set(breaks.map(entry => entry.joint)).size === breaks.length);
  }

  const contactBreaks:ContactBreakSpec[]=[];
  const rawContactBreaks=p['contact_breaks'];
  const jointsById=new Map(world.joints.map(joint=>[joint.id,joint]));
  if(rawContactBreaks!==undefined){
    requireValid(Array.isArray(rawContactBreaks)&&rawContactBreaks.length+breaks.length<=MAX_BREAKS);
    for(const raw of rawContactBreaks as unknown[]){
      const entry=record(raw,['id','joint','body','other','mode','threshold','min_speed','hold_ticks'],'contact break');
      const joint=jointsById.get(String(entry['joint'])),body=bodyById.get(String(entry['body']));
      requireValid(isId(entry['id'])&&joint!==undefined&&body?.kind==='dynamic'&&!body.sensor&&[joint.a,joint.b].includes(body.id)&&
        (entry['other']===undefined||isId(entry['other'])&&entry['other']!==body.id&&bodyById.has(entry['other'] as string)&&!bodyById.get(entry['other'] as string)?.sensor)&&
        (entry['mode']==='impact'&&isNumber(entry['threshold'],.01,2000)&&(entry['min_speed']===undefined||isNumber(entry['min_speed'],0,80))&&entry['hold_ticks']===undefined||
         entry['mode']==='load'&&isNumber(entry['threshold'],.01,100000)&&entry['min_speed']===undefined&&(entry['hold_ticks']===undefined||Number.isInteger(entry['hold_ticks'])&&isNumber(entry['hold_ticks'],1,120))));
      contactBreaks.push(entry as unknown as ContactBreakSpec);
    }
  }
  const allBreaks=[...breaks,...contactBreaks];
  requireValid(new Set(allBreaks.map(b=>b.id)).size===allBreaks.length&&new Set(allBreaks.map(b=>b.joint)).size===allBreaks.length);
  const motorBrakes:MotorBrakeSpec[]=[];
  const rawBrakes=p['motor_brakes'];
  if(rawBrakes!==undefined){
    requireValid(Array.isArray(rawBrakes)&&rawBrakes.length<=4);
    for(const raw of rawBrakes as unknown[]){
      const entry=record(raw,['id','joint','lever','engage_angle','release_angle','direction','max_force','factor'],'motor brake');
      const joint=jointsById.get(String(entry['joint'])),lever=bodyById.get(String(entry['lever']));
      requireValid(isId(entry['id'])&&joint?.kind==='hinge'&&joint.motor!==undefined&&lever?.kind==='dynamic'&&!lever.sensor&&
        ![joint.a,joint.b].includes(lever.id)&&world.joints.some(j=>j.kind==='hinge'&&[j.a,j.b].includes(lever.id)&&bodyById.get(j.a===lever.id?j.b:j.a)?.kind==='static')&&
        isNumber(entry['engage_angle'],-Math.PI,Math.PI)&&isNumber(entry['release_angle'],-Math.PI,Math.PI)&&
        (entry['direction']==='positive'&&Number(entry['engage_angle'])>Number(entry['release_angle'])||entry['direction']==='negative'&&Number(entry['engage_angle'])<Number(entry['release_angle']))&&
        isNumber(entry['max_force'],.01,1000)&&isNumber(entry['factor'],.01,100)&&!allBreaks.some(item=>item.joint===joint.id));
      motorBrakes.push(entry as unknown as MotorBrakeSpec);
    }
    requireValid(new Set(motorBrakes.map(b=>b.id)).size===motorBrakes.length&&new Set(motorBrakes.map(b=>b.joint)).size===motorBrakes.length);
  }

  const fluid = p['fluid'] === undefined ? undefined : readFluid(p['fluid'], bodyById);

  // Eingebaute Körper und Materialien: Figur, Marker, Stab.
  const startX = (level.start.column + 0.5) * TILE_METERS;
  const startFeet = (level.start.row + 1) * TILE_METERS;
  const injected: BodySpec<2>[] = [{
    id: PLAYER_BODY_ID, kind: 'dynamic', position: { x: startX, y: startFeet - 0.3 }, rotation: 0,
    shape: { kind: 'box', half: { x: 0.24, y: 0.3 } }, material: 'platformer_player', ccd: true,
    collision: { membership: 1, mask: 0xFFFD },
  }];
  const materials = [...world.materials, { id: 'platformer_player', density: 1, friction: 0.6, restitution: 0 },
    { id: 'platformer_terrain', density: 1, friction: 0.8, restitution: 0 }];
  const anchorMap = new Map<string, { readonly body: string; readonly local: Vec2 }>();
  for (const anchor of anchors) {
    if (anchor.body !== undefined && anchor.local !== undefined) {
      anchorMap.set(anchor.id, { body: anchor.body, local: anchor.local });
    } else if (anchor.position !== undefined) {
      const markerId = 'anchor_' + anchor.id;
      injected.push({
        id: markerId, kind: 'static', position: anchor.position, rotation: 0,
        shape: { kind: 'circle', radius: 0.05 }, material: 'platformer_player', sensor: true,
        collision: { membership: 1, mask: 0 },
      });
      anchorMap.set(anchor.id, { body: markerId, local: { x: 0, y: 0 } });
    }
  }
  for (const grip of grips) {
    if (grip.position !== undefined) {
      injected.push({
        id: 'grip_' + grip.id, kind: 'static', position: grip.position, rotation: 0,
        shape: { kind: 'circle', radius: 0.05 }, material: 'platformer_player', sensor: true,
        collision: { membership: 1, mask: 0 },
      });
    }
  }
  const joints = [...world.joints];
  if (movement.tool === 'staff' && movement.staff) {
    const staff = movement.staff;
    materials.push({ id: 'platformer_staff', density: 0.6, friction: 0.5, restitution: 0 });
    const topY = startFeet - 0.9;
    injected.push(
      { id: STAFF_TOP_ID, kind: 'dynamic', position: { x: startX, y: topY }, rotation: 0, shape: { kind: 'circle', radius: 0.06 }, material: 'platformer_staff', ccd: true, collision: { membership: 2, mask: 0xFFFE } },
      { id: STAFF_BOTTOM_ID, kind: 'dynamic', position: { x: startX, y: topY + 0.2 + staff.min_length }, rotation: 0, shape: { kind: 'circle', radius: 0.06 }, material: 'platformer_staff', ccd: true, collision: { membership: 2, mask: 0xFFFE } },
    );
    joints.push({
      id: STAFF_SLIDER_ID, kind: 'slider', a: STAFF_TOP_ID, b: STAFF_BOTTOM_ID, anchorA: { x: 0, y: 0.1 }, anchorB: { x: 0, y: -0.1 },
      axis: { x: 0, y: 1 }, limits: [staff.min_length, staff.max_length], collide: true,
      motor: { speed: 0, factor: staff.motor_factor, maxForce: 0 },
    });
  }
  const terrain = terrainBodies(level);
  requireValid(world.bodies.length + injected.length + terrain.length <= 96);
  const spec = validatePhysicsSpec({ ...world, materials, bodies: [...world.bodies, ...terrain, ...injected], joints });
  const profile: PlatformerPhysicsProfileV2 = {
    version: 2, world, art: p['art'] as PlatformerPhysicsProfileV1['art'], ...(p['contact_sounds'] !== undefined ? { contact_sounds: p['contact_sounds'] as PlatformerPhysicsProfileV1['contact_sounds'] } : {}),
    movement, grips, anchors, paths, switches, exits,
    ...(oneWay===undefined?{}:{one_way_bodies:oneWay as string[]}),
    ...(rotatingRiders===undefined?{}:{rotating_rider_bodies:rotatingRiders as string[]}),
    ...(rawContactBreaks===undefined?{}:{contact_breaks:contactBreaks}),
    ...(rawBrakes===undefined?{}:{motor_brakes:motorBrakes}),
    ...(rawPlates !== undefined ? { plates } : {}),
    ...(rawBreaks !== undefined ? { breaks } : {}),
    ...(fluid !== undefined ? { fluid } : {}),
  };
  return { profile, spec, anchors: anchorMap, targetSensors: [...targetSensors].sort() };
}

function readFluid(raw: unknown, bodies: ReadonlyMap<string, BodySpec<2>>): FluidSpec {
  const fluid = record(raw, ['water','swimmer','floaters'], 'fluid');
  const water = record(fluid['water'], ['baseline','level','waves','flows'], 'water');
  requireValid(isNumber(water['baseline'], -100, 100));
  const level: WaterLevelPoint[] = [];
  if (water['level'] !== undefined) {
    requireValid(Array.isArray(water['level']) && water['level'].length <= MAX_WATER_LEVEL);
    let previousTick = -1;
    for (const item of water['level'] as unknown[]) {
      const point = record(item, ['tick','height'], 'water level');
      requireValid(typeof point['tick'] === 'number' && Number.isInteger(point['tick']) && point['tick'] >= 0 && point['tick'] <= 54000 &&
        point['tick'] > previousTick && isNumber(point['height'], -100, 100));
      previousTick = point['tick'] as number;
      level.push({ tick: point['tick'] as number, height: point['height'] as number });
    }
  }
  const waves: WaterWaveTrain[] = [];
  if (water['waves'] !== undefined) {
    requireValid(Array.isArray(water['waves']) && water['waves'].length <= MAX_WATER_WAVES);
    for (const item of water['waves'] as unknown[]) {
      const train = record(item, ['id','physical','baseline','shares'], 'water wave');
      requireValid(isId(train['id']) && typeof train['physical'] === 'boolean' && isNumber(train['baseline'], -100, 100) &&
        Array.isArray(train['shares']) && train['shares'].length >= 1 && train['shares'].length <= MAX_WATER_SHARES);
      const shares: WaterWaveShare[] = (train['shares'] as unknown[]).map((rawShare: unknown) => {
        const share = record(rawShare, ['amplitude','wavelength','direction','period','phase'], 'water wave share');
        requireValid(isNumber(share['amplitude'], 0, 10) && isNumber(share['wavelength'], 0.5, 200) && isNumber(share['direction'], -1, 1) &&
          isNumber(share['period'], 0.2, 120) && (share['phase'] === undefined || isNumber(share['phase'], -6.2832, 6.2832)));
        return {
          amplitude: share['amplitude'] as number, wavelength: share['wavelength'] as number, direction: share['direction'] as number,
          period: share['period'] as number, ...(share['phase'] !== undefined ? { phase: share['phase'] as number } : {}),
        };
      });
      waves.push({ id: train['id'] as string, physical: train['physical'] as boolean, baseline: train['baseline'] as number, shares });
    }
    requireValid(new Set(waves.map(train => train.id)).size === waves.length && waves.some(train => train.physical));
  }
  const flows: WaterFlowSection[] = [];
  if (water['flows'] !== undefined) {
    requireValid(Array.isArray(water['flows']) && water['flows'].length <= MAX_WATER_FLOWS);
    let previousRight = -Infinity;
    for (const item of water['flows'] as unknown[]) {
      const section = record(item, ['id','from_x','to_x','vx','vy'], 'water flow');
      requireValid(isId(section['id']) && isNumber(section['from_x'], -100, 2000) && isNumber(section['to_x'], -100, 2000) &&
        (section['from_x'] as number) < (section['to_x'] as number) && (section['from_x'] as number) >= previousRight &&
        isNumber(section['vx'], -30, 30) && (section['vy'] === undefined || isNumber(section['vy'], -30, 30)));
      previousRight = section['to_x'] as number;
      flows.push({
        id: section['id'] as string, from_x: section['from_x'] as number, to_x: section['to_x'] as number,
        vx: section['vx'] as number, ...(section['vy'] !== undefined ? { vy: section['vy'] as number } : {}),
      });
    }
    requireValid(new Set(flows.map(section => section.id)).size === flows.length);
  }
  let swimmer: FluidSpec['swimmer'];
  if (fluid['swimmer'] !== undefined) {
    const entry = record(fluid['swimmer'], ['surface_band','stroke_speed','climb_out_speed'], 'swimmer');
    requireValid(isNumber(entry['surface_band'], 0.2, 4) && isNumber(entry['stroke_speed'], 0.5, 8) && isNumber(entry['climb_out_speed'], 0.5, 8));
    swimmer = { surface_band: entry['surface_band'] as number, stroke_speed: entry['stroke_speed'] as number, climb_out_speed: entry['climb_out_speed'] as number };
  }
  const floaters: FluidFloaterSpec[] = [];
  if (fluid['floaters'] !== undefined) {
    requireValid(Array.isArray(fluid['floaters']) && fluid['floaters'].length <= MAX_FLOATERS);
    for (const item of fluid['floaters'] as unknown[]) {
      const entry = record(item, ['body','mass','linear_drag','buoyancy_factor'], 'floater');
      const body = typeof entry['body'] === 'string' ? bodies.get(entry['body']) : undefined;
      requireValid(body !== undefined && body.kind === 'dynamic' && !body.sensor &&
        isNumber(entry['mass'], 0.1, 50) && isNumber(entry['linear_drag'], 0, 10) && isNumber(entry['buoyancy_factor'], 0.2, 3));
      floaters.push({ body: entry['body'] as string, mass: entry['mass'] as number, linear_drag: entry['linear_drag'] as number, buoyancy_factor: entry['buoyancy_factor'] as number });
    }
    requireValid(new Set(floaters.map(floater => floater.body)).size === floaters.length);
  }
  return {
    water: { baseline: water['baseline'] as number, ...(level.length ? { level } : {}), ...(waves.length ? { waves } : {}), ...(flows.length ? { flows } : {}) },
    ...(swimmer ? { swimmer } : {}), ...(floaters.length ? { floaters } : {}),
  };
}

function readMovement(raw: unknown): MovementSettings {
  const movement = record(raw, ['tool','actions','rope','staff'], 'movement');
  requireValid(MOVEMENT_TOOLS.includes(movement['tool'] as MovementTool));
  const tool = movement['tool'] as MovementTool;
  const actions = movement['actions'];
  requireValid(Array.isArray(actions) && actions.length >= 1 && actions.length <= MOVEMENT_ACTIONS.length &&
    actions.every(action => MOVEMENT_ACTIONS.includes(action as MovementAction)) && new Set(actions).size === actions.length);
  const actionList = actions as MovementAction[];
  requireValid(actionList.includes('move') && actionList.includes('jump'));
  requireValid((tool === 'none') === !actionList.includes('tool'));
  const rope = movement['rope'];
  const staff = movement['staff'];
  if (tool === 'rope') {
    requireValid(rope !== undefined && staff === undefined);
    const r = record(rope, ['graphic','reach','steer_force','reel_speed','reel_force','max_speed'], 'rope movement');
    requireValid(ROPE_GRAPHICS.includes(r['graphic'] as RopeGraphic) &&
      isNumber(r['reach'], 0.5, 10) && isNumber(r['steer_force'], 1, 60) && isNumber(r['reel_speed'], 0.2, 6) &&
      isNumber(r['reel_force'], 1, 60) && isNumber(r['max_speed'], 1, 20));
    return { tool, actions: actionList, rope: r as unknown as RopeSettings };
  }
  if (tool === 'staff') {
    requireValid(staff !== undefined && rope === undefined);
    const s = record(staff, ['min_length','max_length','extend_speed','motor_factor','motor_force','balance_factor','balance_torque','tilt_limit'], 'staff movement');
    requireValid(isNumber(s['min_length'], 0.1, 3) && isNumber(s['max_length'], 0.5, 6) && (s['min_length'] as number) <= (s['max_length'] as number) &&
      isNumber(s['extend_speed'], 0.2, 8) && isNumber(s['motor_factor'], 1, 80) && isNumber(s['motor_force'], 1, 400) &&
      isNumber(s['balance_factor'], 0, 20) && isNumber(s['balance_torque'], 0, 60) && isNumber(s['tilt_limit'], 0.05, 3.14159));
    return { tool, actions: actionList, staff: s as unknown as StaffSettings };
  }
  requireValid(rope === undefined && staff === undefined);
  return { tool, actions: actionList };
}

function readGrip(raw: unknown, bodies: ReadonlyMap<string, BodySpec<2>>, width: number, height: number): GripSpec {
  const entry = record(raw, ['id','kind','direction','reach','length','position','body','local'], 'grip');
  requireValid(isId(entry['id']) && ['ladder','surface','rope','moving'].includes(entry['kind'] as string) &&
    ['up','down','left','right','any'].includes(entry['direction'] as string) && isNumber(entry['reach'], 0.4, 4) &&
    (entry['length'] === undefined || isNumber(entry['length'], 0.5, 10)));
  return readLocalOrWorld(entry, bodies, width, height, 'grip') as unknown as GripSpec;
}

function readAnchor(raw: unknown, bodies: ReadonlyMap<string, BodySpec<2>>, width: number, height: number): AnchorSpec {
  const entry = record(raw, ['id','mode','reach','position','body','local','force','speed'], 'anchor');
  requireValid(isId(entry['id']) && ANCHOR_MODES.includes(entry['mode'] as AnchorMode) && isNumber(entry['reach'], 0.5, 8) &&
    (entry['force'] === undefined || isNumber(entry['force'], 1, 80)) && (entry['speed'] === undefined || isNumber(entry['speed'], 0.5, 12)));
  const anchor = readLocalOrWorld(entry, bodies, width, height, 'anchor') as unknown as AnchorSpec;
  const body = anchor.body !== undefined ? bodies.get(anchor.body) : undefined;
  if (anchor.mode === 'pull' || anchor.mode === 'push') requireValid(body !== undefined && body.kind === 'dynamic');
  if (anchor.mode === 'carry') requireValid(body !== undefined && body.kind !== 'static');
  return anchor;
}

function readLocalOrWorld(entry: Record<string, unknown>, bodies: ReadonlyMap<string, BodySpec<2>>, width: number, height: number, kind: string): Record<string, unknown> {
  const hasPosition = entry['position'] !== undefined;
  requireValid(entry['body'] !== undefined && entry['local'] !== undefined || hasPosition && entry['body'] === undefined && entry['local'] === undefined);
  if (hasPosition) {
    const position = readPoint(entry['position'], kind + ' position');
    requireValid(position.x >= 0 && position.x <= width && position.y >= 0 && position.y <= height);
    return { ...entry, position };
  }
  const local = readPoint(entry['local'], kind + ' local');
  const bodyId = entry['body'];
  requireValid(typeof bodyId === 'string' && bodies.has(bodyId));
  return { ...entry, body: bodyId, local };
}

function readPath(raw: unknown, bodies: ReadonlyMap<string, BodySpec<2>>, width: number, height: number,condition:(raw:unknown)=>ExitAlternative): PathSpec {
  const entry = record(raw, ['id','body','points','speed','loop','requires'], 'path');
  const id = entry['id'];
  const bodyId = typeof entry['body'] === 'string' ? entry['body'] : '';
  const speed = entry['speed'];
  const loop = entry['loop'];
  requireValid(isId(id) && bodyId !== '' && isNumber(speed, 0.2, 8) && typeof loop === 'boolean');
  const body = bodies.get(bodyId);
  const rawPoints = entry['points'];
  requireValid(Array.isArray(rawPoints) && rawPoints.length >= 2 && rawPoints.length <= 12);
  const points = (rawPoints as unknown[]).map((point: unknown) => readPoint(point, 'path point'));
  requireValid(points.every(point => point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= height));
  requireValid(body !== undefined && body.kind === 'kinematic' && body.position.x === points[0]?.x && body.position.y === points[0]?.y);
  for (let index = 1; index < points.length; index++) {
    const previous = points[index - 1];
    const current = points[index];
    requireValid(previous !== undefined && current !== undefined && Math.hypot(current.x - previous.x, current.y - previous.y) > 0.01);
  }
  return { id: id as string, body: bodyId, points, speed: speed as number, loop: loop as boolean,...(entry['requires']===undefined?{}:{requires:condition(entry['requires'])}) };
}

function checkArt(raw: unknown, world: PhysicsSpec<2>): Set<string> {
  if (!Array.isArray(raw) || raw.length > 96) throw new Error('Invalid physics art');
  const ids = new Set<string>();
  for (const rawArt of raw) {
    const a = record(rawArt, ['body','sprite','reaction'], 'physics art');
    const body = a['body'];
    if (typeof body !== 'string' || ids.has(body) || !world.bodies.some(b => b.id === body) ||
        typeof a['sprite'] !== 'string' || !a['sprite'] ||
        (a['reaction'] !== undefined && (typeof a['reaction'] !== 'string' || !a['reaction']))) throw new Error('Invalid art reference');
    ids.add(body);
  }
  requireValid(world.bodies.every(b => ids.has(b.id) || (b.kind === 'static' && b.sensor && b.collision?.mask === 0)));
  return ids;
}

function checkContactSounds(raw: unknown, world: PhysicsSpec<2>, allowReserved: boolean): void {
  if (raw === undefined) return;
  const sounds = raw;
  if (!Array.isArray(sounds) || sounds.length > 16) throw new Error('Invalid contact sounds');
  const seen = new Set<string>();
  const keys = ['impact_sound_asset_id','slide_sound_asset_id','joint_sound_asset_id'];
  for (const rawSound of sounds) {
    const a = record(rawSound, ['material', ...keys], 'contact sound');
    const material = a['material'];
    const reserved = allowReserved && (material === 'platformer_player' || material === 'platformer_staff');
    if (typeof material !== 'string' || seen.has(material) ||
        !(material === 'platformer_terrain' || reserved || world.materials.some(v => v.id === material)) ||
        !keys.some(k => a[k] !== undefined) ||
        !keys.every(k => a[k] === undefined || typeof a[k] === 'string' && /^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:mp3|wav|ogg|m4a)$/.test(a[k]) && (a[k] as string).length <= 200)) throw new Error('Invalid contact sound');
    seen.add(material);
  }
}

function terrainBodies(level: Level): BodySpec<2>[] {
  // Greedy rectangles follow the actual legacy tile collision geometry, not an image.
  const used = new Set<number>();
  const terrain: BodySpec<2>[] = [];
  const solid = (x: number, y: number) => level.tiles[y]?.[x] === 'solid' && !used.has(y * level.columns + x);
  for (let y = 0; y < level.rows; y++) for (let x = 0; x < level.columns; x++) {
    if (!solid(x, y)) continue;
    let w = 1, h = 1;
    while (w < 200 && solid(x + w, y)) w++;
    while (h < 200 && Array.from({ length: w }, (_unused: unknown, i: number) => solid(x + i, y + h)).every(Boolean)) h++;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) used.add((y + j) * level.columns + x + i);
    terrain.push({ id: 'terrain_' + x + '_' + y, kind: 'static', position: { x: (x + w / 2) * TILE_METERS, y: (y + h / 2) * TILE_METERS },
      rotation: 0, shape: { kind: 'box', half: { x: w * TILE_METERS / 2, y: h * TILE_METERS / 2 } }, material: 'platformer_terrain' });
  }
  return terrain;
}
