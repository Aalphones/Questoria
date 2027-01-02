import type {PhysicsSample} from '../../../services/physics/contact-feedback';
import type { BodyPose, BodySpec, ContactEvent, JointState, PhysicsBackend, PhysicsWorld, PhysicsAction, Vec2 } from '../../../services/physics/physics-types';
import { physicsBackend2d } from '../../../services/physics/rapier-backend';
import {
  hasLineOfSight, localToWorld, quantizeAxis, selectAnchor, type AnchorCandidate,
} from '../../../services/physics/attachment';
import { isFree, type Body, type VerticalMove } from './body';
import type { Terrain } from './terrain';
import { JUMP_SPEED, MOVEMENT_MODES, startState, step, stepClassic, type MovementMode, type MovementState, type PlatformerEvent, type PlatformerInput, type PlatformerState, type StepResult } from './physics';
import { tileAt, type Cell, type Level } from './level';
import {
  isProfileV2, platformerProfileV2, platformerSpec, PlatformerPhysicsProfile, PlatformerPhysicsProfileV2,
  PlatformerProfileV2Spec, PLAYER_BODY_ID, ROPE_JOINT_ID, STAFF_BOTTOM_ID, STAFF_GROUND_ID, STAFF_GRIP_ID, STAFF_SLIDER_ID,
  STAFF_TOP_ID, TILE_METERS, type AnchorSpec, type RopeGraphic, type ContactBreakSpec,
} from './dynamic-profile';
import {
  decodePlatformerReplay, decodePlatformerReplayV2, MAX_PLATFORMER_TICKS, MAX_PUSHES, MAX_V2_INPUTS, type Push, type V2InputEvent,
} from './dynamic-replay';
import {
  handPoint, isRopeTaut, ropeAttachActions, ropeDriveActions, ropeReleaseActions, type RopeBinding,
} from './grapple';
import {
  STAFF_HALF, staffBalanceMotor, staffGripJoint, staffGroundJoint, staffMotorAction, staffPlacement, staffPoseActions,
  staffReleaseActions,
} from './staff';
import { FluidZone, entersSwimming, leavesSwimming } from './fluid-zone';
import type { WaterDefinition } from '../../../services/physics/water-surface';
import type { WaterSampleYDown } from '../../../services/physics/water-surface';

export interface DynamicView {
  readonly props: readonly { spec: BodySpec<2>; pose: BodyPose<2>; sprite?: string; active: boolean; highlighted:boolean }[];
  readonly joints: readonly JointState<2>[];
  readonly contacts: readonly ContactEvent<2>[];
  readonly canExit: boolean;
  readonly rope?: { readonly hand: Vec2; readonly anchor: Vec2; readonly taut: boolean; readonly graphic: RopeGraphic };
  readonly staff?: readonly { readonly top: Vec2; readonly bottom: Vec2; readonly rotation: number; readonly braced: boolean; readonly pushing: boolean }[];
  readonly candidate?: { readonly anchor: Vec2; readonly reach: number };
  readonly water?: { readonly definition: WaterDefinition; readonly tick: number };
  readonly exits?: readonly { readonly id: string; readonly satisfied: boolean }[];
  readonly plates?: Readonly<Record<string, boolean>>;
  readonly broken?: readonly string[];
  readonly swimming?: boolean;
}
interface Point { x:number; y:number }
const DT = 1 / 60;
const CLIMB_SPEED_TILES = 4;
const PLAYER_PARK: Vec2 = { x: 0.25, y: -1 };
const EDGE_JUMP = 1;
const EDGE_CONTEXT = 2;
const EDGE_DOWN = 4;

interface V2Runtime {
  readonly parsed: PlatformerProfileV2Spec;
  profile: PlatformerPhysicsProfileV2;
  inputs: V2InputEvent[];
  start: Cell;
  motion: MovementState | undefined;
  rope: RopeBinding | undefined;
  ropeAnchor: Vec2 | undefined;
  staffBraced: boolean;
  staffGroundBody: string | undefined;
  staffGroundLocal: Vec2 | undefined;
  staffRetracting: boolean;
  candidateId: string | null;
  climbGrip: { id: string; startFeetY: number; startX: number; length: number; body: string | undefined; startBody: Vec2 | undefined } | undefined;
  pathPhase: Map<string, number>;
  toggled: Set<string>;
  lastEvent: V2InputEvent | undefined;
  pendingRecord: { qx: number; qy: number; mode: number; flags: number } | undefined;
  observedMode: MovementMode;
  replaying: boolean;
  lastInput: PlatformerInput | undefined;
  previousContextHeld: boolean;
  staffTargetRotation: number;
  sensorTouches: Set<string>;
  platesLatched: Set<string>;
  broken: Set<string>;
  breakLoad:Map<string,number>;
  brakesActive:Set<string>;
  playerCenter: Vec2;
}
interface V2Saved {
  inputs: V2InputEvent[];
  start: Cell;
  motion: MovementState | undefined;
  rope: RopeBinding | undefined;
  ropeAnchor: Vec2 | undefined;
  staffBraced: boolean;
  staffGroundBody: string | undefined;
  staffGroundLocal: Vec2 | undefined;
  staffRetracting: boolean;
  candidateId: string | null;
  pathPhase: Map<string, number>;
  toggled: Set<string>;
  lastEvent: V2InputEvent | undefined;
  previousContextHeld: boolean;
  staffTargetRotation: number;
  sensorTouches: Set<string>;
  platesLatched: Set<string>;
  broken: Set<string>;
  breakLoad:Map<string,number>;
  brakesActive:Set<string>;
  playerCenter: Vec2;
}

function section(spec:BodySpec<2>,pose:BodyPose<2>, at:number, vertical:boolean):readonly [number,number] | null {
  const center=vertical?pose.position.x:pose.position.y;
  const other=vertical?pose.position.y:pose.position.x;
  if(spec.shape.kind==='circle'){
    const d=at-center,r=spec.shape.radius;
    if(Math.abs(d)>r)return null;
    const q=Math.sqrt(Math.max(0,r*r-d*d));
    return [other-q,other+q];
  }
  if(spec.shape.kind!=='box')return null;
  const h=spec.shape.half, c=Math.cos(pose.rotation), s=Math.sin(pose.rotation);
  const p=[[-h.x,-h.y],[h.x,-h.y],[h.x,h.y],[-h.x,h.y]].map(([x,y])=>({x:pose.position.x+x*c-y*s,y:pose.position.y+x*s+y*c}));
  const hits:number[]=[];
  for(let i=0;i<4;i++){
    const u=p[i],v=p[(i+1)%4];
    const a=vertical?u.x:u.y,b=vertical?v.x:v.y;
    if(at<Math.min(a,b)||at>Math.max(a,b))continue;
    const f=Math.abs(b-a)<1e-8?0:(at-a)/(b-a);
    hits.push(vertical?u.y+(v.y-u.y)*f:u.x+(v.x-u.x)*f);
  }
  return hits.length?[Math.min(...hits),Math.max(...hits)]:null;
}
/** Transform a contact into the body's frame so torque cannot be applied through a remote lever arm. */
function clampedContact(spec:BodySpec<2>, pose:BodyPose<2>, point:Point):Point {
  const x=point.x-pose.position.x,y=point.y-pose.position.y;
  if(spec.shape.kind==='circle'){
    const length=Math.hypot(x,y), factor=length>spec.shape.radius?spec.shape.radius/length:1;
    return {x:pose.position.x+x*factor,y:pose.position.y+y*factor};
  }
  if(spec.shape.kind!=='box')return pose.position;
  const c=Math.cos(pose.rotation),s=Math.sin(pose.rotation),h=spec.shape.half;
  const u=Math.max(-h.x,Math.min(h.x,x*c+y*s)),v=Math.max(-h.y,Math.min(h.y,-x*s+y*c));
  return {x:pose.position.x+u*c-v*s,y:pose.position.y+u*s+v*c};
}
function topAt(spec:BodySpec<2>, pose:BodyPose<2>, x:number,half:number):number {
  return Math.min(...[x-half*.85,x,x+half*.85].map(v=>section(spec,pose,v,true)?.[0]??Infinity));
}
/** Update the consecutive threshold counter from actual native solver contacts, not time alone. */
export function contactBreakCount(rule:ContactBreakSpec,contacts:readonly ContactEvent<2>[],prior:number):number {
  const matching=contacts.filter(c=>c.phase==='contact'&&!c.sensor&&c.pair.includes(rule.body)&&(!rule.other||c.pair.includes(rule.other)));
  if(rule.mode==='impact')return matching.some(c=>c.normalImpulse>=rule.threshold&&c.relativeSpeed>=(rule.min_speed??.5))?1:0;
  return matching.reduce((sum,c)=>sum+c.load,0)>=rule.threshold?prior+1:0;
}
function modeIndex(mode: MovementMode | undefined): number {
  if (!mode) return 0;
  const index = MOVEMENT_MODES.indexOf(mode);
  return index < 0 ? 0 : index;
}
function cellFrom(start: readonly [number, number]): Cell {
  return { column: start[0], row: start[1] };
}
function toTiles(point: Vec2): Vec2 {
  return { x: point.x / TILE_METERS, y: point.y / TILE_METERS };
}
function blockedAt(level: Level, point: Vec2): boolean {
  const tile = tileAt(level, Math.floor(point.x / TILE_METERS), Math.floor(point.y / TILE_METERS));
  return tile === 'solid' || tile === 'barrier';
}

export class PlatformerDynamicLayer {
  private pushes:Push[]=[];
  private pending:Push|undefined;
  private active=new Set<string>();
  private contacts:readonly ContactEvent<2>[]=[];
  private lit:Point[]=[];
  private hintUntil=0;
  private joints:readonly JointState<2>[]=[];
  private saved!: { token:object; pushes:Push[]; active:Set<string>; joints:readonly JointState<2>[]; v2: V2Saved | undefined };
  private readonly v2: V2Runtime | undefined;
  private pendingActions: PhysicsAction<2>[]=[];
  private readonly authoredBodies: readonly BodySpec<2>[];
  private readonly authoredJoints: ReadonlyMap<string, string>;
  private readonly exitSensors: readonly string[];
  private readonly targetSensors: readonly string[];
  private readonly artMap: ReadonlyMap<string, { sprite: string; reaction?: string }>;
  private readonly level: Level;
  private readonly fluid: FluidZone | undefined;

  private constructor(private readonly world:PhysicsWorld<2>, private readonly profile:PlatformerPhysicsProfile, private readonly art:(id:string)=>string|null, private readonly hash:string, parsed: PlatformerProfileV2Spec | undefined, level: Level, startCell: Cell, private readonly legacyV2Contacts = false, private readonly legacyPlateContacts = false) {
    this.level = level;
    if (parsed) {
      this.authoredBodies = parsed.profile.world.bodies;
      this.authoredJoints = new Map(parsed.profile.world.joints.map(joint => [joint.id, parsed.profile.world.bodies.find(body => body.id === joint.b)?.material ?? 'neutral']));
      this.exitSensors = parsed.profile.exits.map(exit => exit.sensor);
      this.targetSensors = parsed.targetSensors;
      this.artMap = new Map(parsed.profile.art.map(entry => [entry.body, entry]));
      this.fluid = parsed.profile.fluid ? new FluidZone(parsed.profile.fluid) : undefined;
      this.v2 = {
        parsed, profile: parsed.profile, inputs: [], start: startCell, motion: undefined, rope: undefined, ropeAnchor: undefined,
        staffBraced: false, staffGroundBody: undefined, staffGroundLocal: undefined, staffRetracting: false, candidateId: null,
        climbGrip: undefined, pathPhase: new Map(parsed.profile.paths.map(path => [path.id, 0])), toggled: new Set(),
        lastEvent: undefined, pendingRecord: undefined, observedMode: 'ground', replaying: false, lastInput: undefined, previousContextHeld: false, staffTargetRotation: 0,
        sensorTouches: new Set(), platesLatched: new Set(), broken: new Set(), breakLoad:new Map(), brakesActive:new Set(), playerCenter: { x: (startCell.column + 0.5) * TILE_METERS, y: (startCell.row + 1 - 0.6) * TILE_METERS },
      };
    } else {
      const v1 = profile as PlatformerPhysicsProfile & { version: 1 };
      this.authoredBodies = v1.world.bodies;
      this.authoredJoints = new Map(v1.world.joints.map(joint => [joint.id, v1.world.bodies.find(body => body.id === joint.b)?.material ?? 'neutral']));
      this.exitSensors = v1.exit_sensors;
      this.targetSensors = v1.exit_sensors;
      this.artMap = new Map(v1.art.map(entry => [entry.body, { sprite: entry.sprite, ...(entry.reaction !== undefined ? { reaction: entry.reaction } : {}) }]));
      this.v2 = undefined;
      this.fluid = undefined;
    }
    this.checkpoint();
  }
  get handlesMovement(): boolean { return this.v2 !== undefined; }
  static async create(profile:PlatformerPhysicsProfile,level:Level,art:(id:string)=>string|null,replay?:unknown,backend:PhysicsBackend<2>=physicsBackend2d,startCell?:Cell):Promise<PlatformerDynamicLayer>{
    const parsed = isProfileV2(profile) ? platformerProfileV2(profile, level) : undefined;
    const world=await backend.create(parsed ? parsed.spec : platformerSpec(profile,level),'profile');
    let hash:string, legacyV2Contacts=false,legacyPlateContacts=false;
    try{
      const data=parsed
        ? JSON.stringify([world.identity,profile,level.tiles,level.start,level.doors,level.checkpoints])
        : JSON.stringify([world.identity,profile.version,[...(profile as PlatformerPhysicsProfile & {version:1}).exit_sensors].sort(),level.start,level.doors,level.checkpoints]);
      const digest=async(value:string):Promise<string>=>Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),n=>n.toString(16).padStart(2,'0')).join('');
      // Existing deterministic v2 journals keep their original contact semantics.
      // New runs use the corrected contact/exit controller and a distinct hash.
      const legacyHash=await digest(data);
      const contactsHash=parsed?await digest(data+'|contacts-2'):legacyHash;
      const hasPlates=(parsed?.profile.plates?.length??0)>0;
      // Preserve exact historical replay behaviour; new plate runs use real persistent overlaps.
      hash=hasPlates?await digest(data+'|contacts-3'):contactsHash;
      if(parsed&&replay!==undefined){
        const raw=typeof replay==='string'?JSON.parse(replay) as unknown:replay;
        const recorded=decodePlatformerReplayV2(raw).hash;
        legacyV2Contacts=recorded===legacyHash;
        legacyPlateContacts=hasPlates&&(legacyV2Contacts||recorded===contactsHash);
        if(legacyV2Contacts)hash=legacyHash;
        else if(legacyPlateContacts)hash=contactsHash;
      }
    }catch(error){world.dispose();throw error;}
    const layer=new PlatformerDynamicLayer(world,profile,art,hash,parsed,level,startCell??level.start,legacyV2Contacts,legacyPlateContacts);
    try {
      if(replay!==undefined){
        if (parsed) {
          const raw = typeof replay === 'string' ? JSON.parse(replay) as unknown : replay;
          const r = decodePlatformerReplayV2(raw);
          if (r.hash !== layer.hash) throw new Error('Physics checkpoint belongs to another configuration');
          layer.replayV2(r, level);
          layer.checkpoint();
        } else {
          const r=decodePlatformerReplay(replay);
          if (r.version !== 1) throw new Error('Invalid platformer replay');
          if(r.hash!==layer.hash)throw new Error('Physics checkpoint belongs to another configuration');
          let i=0;
          for(let tick=0;tick<r.ticks;tick++){
            const push=r.pushes[i]?.[0]===tick?r.pushes[i++]:undefined;
            layer.advance(push);
          }
          layer.checkpoint();
        }
      }
      return layer;
    } catch(e){layer.dispose();throw e;}
  }
  get canExit():boolean{
    if (!this.v2) return this.exitSensors.every(id=>this.active.has(id));
    return this.v2.profile.exits.every(exit => this.exitSatisfied(exit));
  }
  private switchActive(id: string): boolean {
    const runtime = this.v2;
    if (!runtime) return false;
    const plate = runtime.profile.plates?.find(entry => entry.id === id);
    if (plate) {
      const touched = runtime.sensorTouches.has(plate.sensor);
      return plate.hold === 'latch' ? runtime.platesLatched.has(plate.id) : touched;
    }
    const entry = runtime.profile.switches.find(candidate => candidate.id === id);
    if (!entry) return false;
    if (entry.hold === 'toggle') return runtime.toggled.has(entry.id);
    return runtime.rope?.anchorId === entry.anchor;
  }
  private exitSatisfied(exit: PlatformerPhysicsProfileV2['exits'][number]): boolean {
    if (exit.alternatives && exit.alternatives.length > 0) {
      return exit.alternatives.some(alternative =>
        alternative.switches.every(id => this.switchActive(id)) && alternative.targets.every(id => this.active.has(id)));
    }
    return this.active.has(exit.sensor);
  }
  get exhausted():boolean{return this.world.tick>=MAX_PLATFORMER_TICKS||(this.v2 ? this.v2.inputs.length>=MAX_V2_INPUTS : this.pushes.length>=MAX_PUSHES);}
  get newlyLit():readonly Point[]{return this.lit;}
  hintPoints():readonly Point[]{
    this.hintUntil=this.world.tick+180;
    const wanted = new Set(this.targetSensors);
    return this.world.poses().filter(p=>wanted.has(p.id)&&!this.active.has(p.id))
      .map(p=>({x:p.position.x/TILE_METERS,y:p.position.y/TILE_METERS}));
  }
  /** Schalter- und Plattenzustände für Prüfung und Darstellung. */
  switchStates(): Record<string, boolean> {
    const result: Record<string, boolean> = {};
    const runtime = this.v2;
    if (!runtime) return result;
    for (const entry of runtime.profile.switches) result[entry.id] = this.switchActive(entry.id);
    for (const plate of runtime.profile.plates ?? []) result[plate.id] = this.switchActive(plate.id);
    return result;
  }
  /** Wasserabfrage in Meter-Achsen des Kletterlevels (y nach unten) zum aktuellen Tick. */
  waterSample(xMeters: number, tick = this.world.tick): WaterSampleYDown | null {
    if (!this.fluid) return null;
    return this.fluid.sample(xMeters, tick);
  }
  activeJointIds(): readonly string[] {
    return this.joints.map(joint => joint.id);
  }
  brokenJointIds(): readonly string[] {
    return this.v2 ? [...this.v2.broken] : [];
  }
  pathPhases(): Record<string, number> {
    const result: Record<string, number> = {};
    if (!this.v2) return result;
    for (const [id, phase] of this.v2.pathPhase) result[id] = phase;
    return result;
  }
  private request(spec:BodySpec<2>,pose:BodyPose<2>,axis:-1|1|2,strength:number,point:Point):void{
    if(this.v2){
      if(this.legacyV2Contacts||spec.kind!=='dynamic'||this.world.tick%3!==0||this.exhausted||
        this.pendingActions.some(action=>action.kind==='impulse'&&action.body===spec.id))return;
      point=clampedContact(spec,pose,point);
      const boost=axis!==2&&this.v2.lastInput?.contextHeld?1.5:1;
      const amount=Math.max(.01,Math.min(1,strength/100))*1.1*boost;
      this.pendingActions.push({kind:'impulse',body:spec.id,vector:{x:axis===2?0:axis*amount,y:axis===2?amount:0},point});
      return;
    }
    if(spec.kind!=='dynamic'||this.pending||this.world.tick%3!==0||this.exhausted)return;
    point=clampedContact(spec,pose,point);
    this.pending=[this.world.tick,spec.id,axis,Math.round(Math.max(1,Math.min(100,strength))),Math.round(point.x*1000),Math.round(point.y*1000)];
  }
  contextAvailable(state:PlatformerState):boolean {
    const runtime=this.v2;
    if(!runtime||state.door||state.fallSteps>0)return false;
    const {tool,actions}=runtime.profile.movement;
    if(tool==='staff')return true;
    if(tool==='rope')return !!runtime.rope||runtime.candidateId!==null;
    return actions.includes('grip')&&state.motion?.mode!=='climb'&&!!this.findGrip(this.level,state,point=>blockedAt(this.level,point));
  }
  private oneWay(id:string):boolean{return this.v2?.profile.one_way_bodies?.includes(id)??false;}
  /** Preserve the character controller and adapt only its solid contact with actual prop geometry. */
  resolve(previous:PlatformerState,body:Body,vertical:VerticalMove,terrain:Terrain):VerticalMove{
    const scale=TILE_METERS, half=body.shape.halfWidth*scale, height=body.shape.height*scale;
    const poses=this.world.poses();
    const oldPoses=this.world.poses(0);
    let supportedBy:string|undefined;
    if(previous.isGrounded&&body.velocityY>=0){
      for(const pose of poses){
        const spec=this.authoredBodies.find(b=>b.id===pose.id&&!b.sensor);
        const old=oldPoses.find(p=>p.id===pose.id);
        if(!spec||!old)continue;
        if(Math.abs(topAt(spec,old,previous.x*scale,half)-previous.y*scale)>.045)continue;
        let carry=(pose.position.x-old.position.x)/scale;
        let lift=this.v2&&!this.legacyV2Contacts?(pose.position.y-old.position.y)/scale:0;
        if(this.v2?.profile.rotating_rider_bodies?.includes(pose.id)){
          const dx=previous.x*scale-old.position.x,dy=previous.y*scale-old.position.y;
          const co=Math.cos(old.rotation),si=Math.sin(old.rotation);
          const local={x:dx*co+dy*si,y:-dx*si+dy*co},world=localToWorld(pose,local);
          carry=world.x/scale-previous.x;lift=world.y/scale-previous.y;
        }
        if(Math.hypot(carry,lift)<.3&&isFree(terrain,body.x+carry,body.y+lift,body.shape)){
          body.x+=carry;body.y+=lift;supportedBy=pose.id;
        }
        break;
      }
    }
    for(const pose of poses){
      const spec=this.authoredBodies.find(b=>b.id===pose.id);
      if(!spec||spec.sensor)continue;
      const feet=body.y*scale, oldFeet=previous.y*scale, x=body.x*scale, oldX=previous.x*scale;
      const sample=[x-half*.85,x,x+half*.85];
      const spans=sample.map(v=>section(spec,pose,v,true)).filter((v):v is readonly [number,number]=>v!==null);
      const top=Math.min(...spans.map(v=>v[0])), bottom=Math.max(...spans.map(v=>v[1]));
      const oneWay=this.oneWay(pose.id),oldPose=oldPoses.find(p=>p.id===pose.id);
      if(oneWay){
        const oldTop=oldPose?topAt(spec,oldPose,oldX,half):undefined;
        const relativeTop=Number.isFinite(oldTop)?oldTop!:top;
        const crossing=oldFeet<=relativeTop+.035&&feet>=top-.025&&feet-oldFeet>=top-relativeTop-.025;
        if(spans.length&&(crossing||supportedBy===pose.id)&&isFree(terrain,body.x,top/scale,body.shape)){
          const speed=Math.max(0,body.velocityY,vertical.landingSpeed??0);
          body.y=top/scale;body.velocityY=0;body.isGrounded=true;
          vertical={landingSpeed:speed,isOnAwning:false,headRow:null};
        }
        continue;
      }
      if(spans.length&&body.velocityY>=0&&((oldFeet<=top+.05&&feet>=top-.025)||(supportedBy===pose.id&&Math.abs(oldFeet-top)<.18))&&isFree(terrain,body.x,top/scale,body.shape)){
        const speed=Math.max(body.velocityY,vertical.landingSpeed??0);
        body.y=top/scale;body.velocityY=0;body.isGrounded=true;
        this.request(spec,pose,2,Math.min(80,10+speed*2),{x:Math.max(pose.position.x-.4,Math.min(pose.position.x+.4,x)),y:top});
        vertical={landingSpeed:speed,isOnAwning:false,headRow:null};
        continue;
      }
      if(spans.length&&body.velocityY<0&&oldFeet-height>=bottom-.025&&feet-height<=bottom){
        body.y=(bottom+height)/scale;body.velocityY=0;
      }
      const ys=[feet-height+.04,feet-height*.6,feet-height*.25,feet-.04];
      const sides=ys.map(v=>section(spec,pose,v,false)).filter((v):v is readonly [number,number]=>v!==null);
      if(!sides.length)continue;
      const left=Math.min(...sides.map(v=>v[0])),right=Math.max(...sides.map(v=>v[1]));
      const dir=Math.sign(x-oldX);
      if(dir===1&&oldX+half<=left+.06&&x+half>=left-.02){
        if(isFree(terrain,(left-half)/scale,body.y,body.shape))body.x=(left-half)/scale;
        body.velocityX=0;this.request(spec,pose,1,35,{x:left,y:Math.max(feet-height,Math.min(feet,pose.position.y))});
      }else if(dir===-1&&oldX-half>=right-.06&&x-half<=right+.02){
        if(isFree(terrain,(right+half)/scale,body.y,body.shape))body.x=(right+half)/scale;
        body.velocityX=0;this.request(spec,pose,-1,35,{x:right,y:Math.max(feet-height,Math.min(feet,pose.position.y))});
      }else if(x+half>left+.005&&x-half<right-.005){
        // A prop may move into the hero even while the player stands still.
        // Resolve to a free side without generating a phantom player impulse.
        const candidates=oldX<=pose.position.x?[(left-half)/scale,(right+half)/scale]:[(right+half)/scale,(left-half)/scale];
        const safe=candidates.find(v=>Math.abs(v-body.x)<1.5&&isFree(terrain,v,body.y,body.shape));
        if(safe!==undefined){body.x=safe;body.velocityX=0;}
      }
    }
    return vertical;
  }

  /** Einziger Bewegungsschritt für Profile ab Version 2; Eingaben wirken im selben Takt wie die Physik. */
  controlStep(state: PlatformerState, input: PlatformerInput, level: Level): StepResult {
    const runtime = this.v2;
    if (!runtime) return step(state, input, level, undefined);
    this.pendingActions = [];
    const stickX = input.aimX !== undefined ? input.aimX : input.run * (input.runStrength ?? (input.run === 0 ? 0 : 1));
    const stickY = input.aimY ?? 0;
    const qx = quantizeAxis(stickX);
    const qy = quantizeAxis(stickY);
    const x = qx / 8;
    const y = qy / 8;
    const held = input.contextHeld === true || (!this.legacyV2Contacts && input.contextPressed === true);
    const flags = (input.isJumpHeld ? EDGE_JUMP : 0) | (held ? EDGE_CONTEXT : 0) | (input.downHeld ? EDGE_DOWN : 0);
    const pressed = held && !runtime.previousContextHeld;
    runtime.previousContextHeld = held;
    const effectiveInput: PlatformerInput = { ...input, contextHeld: held, contextPressed: pressed };
    runtime.lastInput = effectiveInput;
    runtime.playerCenter = this.figureCenter(state);
    const result = this.movementStep(state, effectiveInput, level, x, y);
    if(!this.legacyV2Contacts)runtime.playerCenter=this.figureCenter(result.state);
    runtime.observedMode = result.state.motion?.mode ?? (result.state.isGrounded ? 'ground' : 'air');
    runtime.pendingRecord = { qx, qy, mode: modeIndex(runtime.observedMode), flags };
    return result;
  }

  private movementStep(state: PlatformerState, input: PlatformerInput, level: Level, stickX: number, stickY: number): StepResult {
    const runtime = this.v2;
    if (!runtime) return { state, events: [] };
    const mode = state.motion?.mode ?? (state.isGrounded ? 'ground' : 'air');
    const events: PlatformerEvent[] = [];
    if (mode === 'swing' || mode === 'pull') return this.ropeStep(state, input, level, stickX, stickY);
    if (mode === 'staff_brace') return this.staffBraceStep(state, input);
    if (mode === 'staff_push') return this.staffPushStep(state, input);
    if (mode === 'climb') return this.climbStep(state, input);
    if (mode === 'swim') return this.swimStep(state, input, level, stickX, stickY);
    return this.classicStep(state, input, level, events, stickX, stickY);
  }

  private poseOf(id: string): BodyPose<2> | undefined {
    return this.world.poses(1).find(pose => pose.id === id);
  }
  private anchorWorldOf(anchorId: string): { anchorPose: BodyPose<2>; anchorSpec: AnchorSpec; anchorWorld: Vec2; anchorLocal: Vec2 } | undefined {
    const runtime = this.v2;
    if (!runtime) return undefined;
    const spec = runtime.profile.anchors.find(anchor => anchor.id === anchorId);
    const anchor = runtime.parsed.anchors.get(anchorId);
    if (!spec || !anchor) return undefined;
    const pose = this.poseOf(anchor.body);
    if (!pose) return undefined;
    return { anchorPose: pose, anchorSpec: spec, anchorWorld: localToWorld(pose, anchor.local), anchorLocal: anchor.local };
  }

  private classicStep(state: PlatformerState, input: PlatformerInput, level: Level, events: PlatformerEvent[], stickX: number, stickY: number): StepResult {
    const runtime = this.v2;
    if (!runtime) return { state, events };
    const normalizedInput: PlatformerInput = {
      run: stickX < -0.05 ? -1 : stickX > 0.05 ? 1 : 0,
      runStrength: Math.abs(stickX),
      isJumpHeld: input.isJumpHeld,
      ...(input.aimX !== undefined ? { aimX: input.aimX } : {}),
      ...(input.aimY !== undefined ? { aimY: input.aimY } : {}),
      ...(input.contextHeld !== undefined ? { contextHeld: input.contextHeld } : {}),
      ...(input.contextPressed !== undefined ? { contextPressed: input.contextPressed } : {}),
      ...(input.downHeld !== undefined ? { downHeld: input.downHeld } : {}),
    };
    const stepResult = stepClassic(state, normalizedInput, level, this.legacyV2Contacts ? undefined : this);
    let next = stepResult.state;
    events.push(...stepResult.events);
    const tool = runtime.profile.movement.tool;
    const actions = runtime.profile.movement.actions;
    const blocked = (point: Vec2): boolean => blockedAt(level, point);

    if (actions.includes('tool') && input.contextPressed) {
      if (tool === 'rope' && runtime.profile.movement.rope) {
        const choice = this.selectCourse(level, state, (anchor: AnchorSpec) => anchor.mode === 'pivot' || anchor.mode === 'carry' || anchor.mode === 'pull', stickX, stickY);
        const selected = choice.candidateId;
        if (selected) {
          const binding = this.attachRope(state, selected, level);
          if (binding) {
            next = { ...next, motion: { mode: binding.binding.mode === 'pull' ? 'pull' : 'swing', anchorId: selected, tool: 'rope' } };
            runtime.motion = next.motion;
            runtime.rope = binding.binding;
            runtime.ropeAnchor = binding.anchorWorld;
            runtime.climbGrip = undefined;
            runtime.candidateId = null;
            return { state: next, events };
          }
        }
      } else if (tool === 'staff' && runtime.profile.movement.staff) {
        if (this.tryBraceStaff(next, level, stickX, stickY)) {
          next = { ...next, motion: { mode: 'staff_brace', anchorId: runtime.motion?.anchorId ?? null, tool: 'staff' } };
          runtime.motion = next.motion;
          runtime.climbGrip = undefined;
          return { state: next, events };
        }
        this.startStaffPush(next, stickX, stickY);
        next = { ...next, motion: { mode: 'staff_push', anchorId: null, tool: 'staff' } };
        runtime.motion = next.motion;
        runtime.climbGrip = undefined;
        return { state: next, events };
      }
    }
    if (actions.includes('grip') && (stickY <= -0.3 || !this.legacyV2Contacts && tool==='none' && input.contextPressed)) {
      const grip = this.findGrip(level, next, blocked);
      if (grip) {
        const bodyPose = grip.body ? this.poseOf(grip.body) : undefined;
        runtime.climbGrip = { id: grip.id, startFeetY: next.y, startX: next.x, length: grip.length ?? 2, body: grip.body, startBody: bodyPose ? { x: bodyPose.position.x, y: bodyPose.position.y } : undefined };
        const nextMotion: MovementState = { mode: 'climb', anchorId: grip.id, tool: tool === 'staff' ? 'staff' : 'rope' };
        runtime.motion = nextMotion;
        return { state: { ...next, motion: nextMotion, isGrounded: false, velocityX: 0, velocityY: 0 }, events };
      }
    }
    if (tool === 'staff' && runtime.profile.movement.staff) {
      const bracket = this.selectCourse(level, next, (anchor: AnchorSpec) => anchor.mode === 'pivot', 0, 0);
      runtime.candidateId = bracket.candidateId;
    } else if (tool === 'rope' && runtime.profile.movement.rope) {
      const choice = this.selectCourse(level, next, (anchor: AnchorSpec) => anchor.mode === 'pivot' || anchor.mode === 'carry' || anchor.mode === 'pull', stickX, stickY);
      runtime.candidateId = choice.candidateId;
    } else {
      runtime.candidateId = null;
    }
    const swimmer = runtime.profile.fluid?.swimmer;
    if (swimmer && this.fluid && !next.door) {
      const sample = this.fluid.sample(next.x * TILE_METERS, this.world.tick + 1);
      if (entersSwimming(next.y * TILE_METERS, sample.height, swimmer.surface_band)) {
        const motion: MovementState = { mode: 'swim', anchorId: null, tool: 'none' };
        runtime.motion = motion;
        return { state: { ...next, motion, isGrounded: false, velocityX: sample.flow.x / TILE_METERS, velocityY: 0, fallSteps: 0, wasJumpHeld: input.isJumpHeld, jumpSteps: null }, events };
      }
    }
    runtime.motion = next.motion;
    return { state: next, events };
  }

  private swimStep(state: PlatformerState, input: PlatformerInput, level: Level, stickX: number, stickY: number): StepResult {
    const runtime = this.v2;
    const swimmer = runtime?.profile.fluid?.swimmer;
    if (!runtime || !this.fluid || !swimmer) return this.releaseSwimToClassic(state, false);
    const tick = this.world.tick + 1;
    const sample = this.fluid.sample(state.x * TILE_METERS, tick);
    const strokeTiles = swimmer.stroke_speed / TILE_METERS;
    const flowTiles = sample.flow.x / TILE_METERS;
    const nextX = state.x + (stickX * strokeTiles + flowTiles) * DT;
    const direction = stickX < -0.05 ? -1 : stickX > 0.05 ? 1 : 0;
    if (direction !== 0) {
      const shoreX = state.x + direction * 0.7;
      const row = Math.floor(state.y);
      for (const candidateRow of [row, row - 1, row - 2]) {
        const belowSolid = blockedAt(level, { x: shoreX * TILE_METERS, y: (candidateRow + 1.1) * TILE_METERS });
        const spaceFree = !blockedAt(level, { x: shoreX * TILE_METERS, y: (candidateRow + 0.5) * TILE_METERS });
        const feetDry = (candidateRow + 1) * TILE_METERS <= sample.height - 0.02;
        if (belowSolid && spaceFree && feetDry) {
          runtime.motion = undefined;
          return {
            state: { ...state, x: shoreX, y: candidateRow + 1, motion: undefined, isGrounded: true, velocityX: 0, velocityY: 0, wasJumpHeld: input.isJumpHeld, fallSteps: 0 },
            events: [],
          };
        }
      }
    }
    const x = blockedAt(level, { x: nextX * TILE_METERS, y: (state.y - 0.4) * TILE_METERS }) ? state.x : nextX;
    const surface = this.fluid.sample(x * TILE_METERS, tick);
    const targetFeet = (surface.height + 0.42) / TILE_METERS + stickY * 0.5 * DT;
    const y = state.y + (targetFeet - state.y) * Math.min(1, 5 * DT);
    const groundBelow = blockedAt(level, { x: x * TILE_METERS, y: (y + 0.05) * TILE_METERS });
    if (leavesSwimming(y * TILE_METERS, surface.height, swimmer.surface_band, groundBelow) || (groundBelow && stickY > 0.2)) {
      runtime.motion = undefined;
      const grounded = groundBelow || surface.height > y * TILE_METERS + swimmer.surface_band;
      return {
        state: { ...state, x, y, motion: undefined, isGrounded: grounded, velocityX: 0, velocityY: 0, wasJumpHeld: input.isJumpHeld, fallSteps: 0 },
        events: [],
      };
    }
    const next: PlatformerState = {
      ...state, x, y, velocityX: stickX * strokeTiles + flowTiles, velocityY: 0,
      isGrounded: false, fallSteps: 0, wasJumpHeld: input.isJumpHeld, jumpSteps: null,
      motion: { mode: 'swim', anchorId: null, tool: 'none' },
    };
    runtime.motion = next.motion;
    return { state: next, events: [] };
  }

  private releaseSwimToClassic(state: PlatformerState, grounded: boolean): StepResult {
    const runtime = this.v2;
    if (runtime) runtime.motion = undefined;
    return {
      state: { ...state, motion: undefined, isGrounded: grounded, velocityX: 0, velocityY: 0, jumpSteps: null },
      events: [],
    };
  }

  private selectCourse(level: Level, state: PlatformerState, filter: (anchor: AnchorSpec) => boolean, stickX: number, stickY: number): { candidateId: string | null } {
    const runtime = this.v2;
    if (!runtime) return { candidateId: null };
    const poses = this.world.poses(1);
    const poseMap = new Map(poses.map(pose => [pose.id, pose]));
    const position = this.figureCenter(state);
    const candidates: (AnchorCandidate & { position: Vec2 })[] = [];
    for (const anchor of runtime.profile.anchors) {
      if (!filter(anchor)) continue;
      const target = runtime.parsed.anchors.get(anchor.id);
      const pose = target ? poseMap.get(target.body) : undefined;
      if (!target || !pose) continue;
      candidates.push({ id: anchor.id, mode: anchor.mode, body: target.body, local: target.local, reach: anchor.reach, position: localToWorld(pose, target.local) });
    }
    const direction = { x: stickX, y: stickY };
    const candidateId = selectAnchor(candidates, runtime.candidateId, {
      position, direction, lineFree: (anchorWorld: Vec2) => hasLineOfSight(position, anchorWorld, (point: Vec2) => blockedAt(level, point)),
    });
    runtime.candidateId = candidateId;
    return { candidateId };
  }

  private figureCenter(state: PlatformerState): Vec2 {
    return { x: state.x * TILE_METERS, y: state.y * TILE_METERS - 0.3 };
  }

  private attachRope(state: PlatformerState, anchorId: string, level: Level): { binding: RopeBinding; anchorWorld: Vec2 } | undefined {
    const runtime = this.v2;
    if (!runtime) return undefined;
    const found = this.anchorWorldOf(anchorId);
    if (!found) return undefined;
    const playerPose: BodyPose<2> = {
      id: PLAYER_BODY_ID, position: this.figureCenter(state), rotation: 0,
      velocity: { x: state.velocityX * TILE_METERS, y: state.velocityY * TILE_METERS }, angularVelocity: 0, sleeping: false,
    };
    if (!hasLineOfSight(playerPose.position, found.anchorWorld, (point: Vec2) => blockedAt(level, point))) return undefined;
    const binding: RopeBinding = { anchorId, anchorBody: runtime.parsed.anchors.get(anchorId)?.body ?? '', anchorLocal: found.anchorLocal, mode: found.anchorSpec.mode, length: 0 };
    const hand = handPoint(playerPose);
    const length = Math.max(0.1, Math.hypot(found.anchorWorld.x - hand.x, found.anchorWorld.y - hand.y) - 0.02);
    const bound: RopeBinding = { ...binding, length };
    this.pendingActions.push(...ropeAttachActions(bound, found.anchorPose, playerPose.position, playerPose.velocity));
    for (const entry of runtime.profile.switches) {
      if (entry.anchor !== anchorId || entry.hold !== 'toggle') continue;
      if (runtime.toggled.has(entry.id)) runtime.toggled.delete(entry.id);
      else runtime.toggled.add(entry.id);
    }
    return { binding: bound, anchorWorld: found.anchorWorld };
  }

  private ropeStep(state: PlatformerState, input: PlatformerInput, level: Level, stickX: number, stickY: number): StepResult {
    const runtime = this.v2;
    const binding = runtime?.rope;
    const playerPose = this.poseOf(PLAYER_BODY_ID);
    if (!runtime || !binding || !playerPose) return this.releaseToClassic(state, 'air');
    const found = this.anchorWorldOf(binding.anchorId);
    const hand = handPoint(playerPose);
    const blocked = found ? !hasLineOfSight(found.anchorWorld, hand, (point: Vec2) => blockedAt(level, point)) : true;
    const anchorLost = !found || Math.hypot(found.anchorWorld.x - hand.x, found.anchorWorld.y - hand.y) > binding.length + 0.75;
    if (input.contextPressed || blocked || anchorLost) {
      this.pendingActions.push(...ropeReleaseActions());
      return this.releaseToClassic(state, 'air');
    }
    if (found && runtime.profile.movement.rope) {
      const toggled = runtime.profile.switches.some(entry => entry.anchor === binding.anchorId && entry.hold === 'toggle' && runtime.toggled.has(entry.id));
      this.pendingActions.push(...ropeDriveActions(binding, found.anchorPose, playerPose, {
        settings: runtime.profile.movement.rope, stick: { x: stickX, y: stickY }, anchorForce: found.anchorSpec.force,
        anchorSpeed: found.anchorSpec.speed, contextHeld: input.contextHeld === true || toggled,
      }));
    }
    const next: PlatformerState = {
      ...state,
      x: playerPose.position.x / TILE_METERS,
      y: (playerPose.position.y + 0.3) / TILE_METERS,
      velocityX: playerPose.velocity.x / TILE_METERS,
      velocityY: playerPose.velocity.y / TILE_METERS,
      isGrounded: false, fallSteps: 0, door: state.door,
      wasJumpHeld: input.isJumpHeld, coyoteSteps: 0, jumpSteps: null,
    };
    return { state: next, events: [] };
  }

  private releaseToClassic(state: PlatformerState, mode: 'air'): StepResult {
    const runtime = this.v2;
    const playerPose = this.poseOf(PLAYER_BODY_ID);
    runtime!.rope = undefined;
    runtime!.ropeAnchor = undefined;
    runtime!.motion = undefined;
    runtime!.candidateId = null;
    if (!playerPose) return { state: { ...state, motion: undefined, isGrounded: mode === 'air' ? false : state.isGrounded }, events: [] };
    const next: PlatformerState = {
      ...state,
      x: playerPose.position.x / TILE_METERS,
      y: (playerPose.position.y + 0.3) / TILE_METERS,
      velocityX: playerPose.velocity.x / TILE_METERS,
      velocityY: playerPose.velocity.y / TILE_METERS,
      isGrounded: false, motion: undefined, jumpSteps: null,
    };
    return { state: next, events: [] };
  }

  private tryBraceStaff(state: PlatformerState, level: Level, stickX: number, stickY: number): boolean {
    const runtime = this.v2;
    const settings = runtime?.profile.movement.staff;
    if (!runtime || !settings || !state.isGrounded) return false;
    const choice = this.selectCourse(level, state, (anchor: AnchorSpec) => anchor.mode === 'pivot', 0, 0);
    const anchorId = choice.candidateId;
    if (!anchorId) return false;
    const found = this.anchorWorldOf(anchorId);
    if (!found) return false;
    const hand = { x: state.x * TILE_METERS, y: state.y * TILE_METERS - 0.5 };
    const ground = found.anchorWorld;
    const span = Math.hypot(ground.x - hand.x, ground.y - hand.y);
    if (span > settings.max_length + 0.4 + 0.02 || span < settings.min_length + 0.4 - 0.02) return false;
    if (!hasLineOfSight(hand, ground, (point: Vec2) => blockedAt(level, point))) return false;
    const playerPose = this.poseOf(PLAYER_BODY_ID);
    if (!playerPose) return false;
    const placement = staffPlacement(hand, { x: ground.x - hand.x, y: ground.y - hand.y }, settings, span);
    const center = this.figureCenter(state);
    this.pendingActions.push(
      { kind: 'pose', body: PLAYER_BODY_ID, position: center, rotation: 0, velocity: { x: state.velocityX * TILE_METERS, y: state.velocityY * TILE_METERS }, angularVelocity: 0 },
      ...staffPoseActions(placement),
      { kind: 'jointAdd', joint: staffGripJoint() },
      { kind: 'jointAdd', joint: staffGroundJoint(found.anchorPose.id, found.anchorLocal) },
    );
    runtime.staffBraced = true;
    runtime.staffGroundBody = found.anchorPose.id;
    runtime.staffGroundLocal = found.anchorLocal;
    runtime.staffRetracting = false;
    runtime.motion = { mode: 'staff_brace', anchorId, tool: 'staff' };
    void stickX; void stickY;
    return true;
  }

  private startStaffPush(state: PlatformerState, stickX: number, stickY: number): void {
    const runtime = this.v2;
    const settings = runtime?.profile.movement.staff;
    if (!runtime || !settings) return;
    const center = this.figureCenter(state);
    const hand = { x: center.x, y: center.y - 0.2 };
    const direction = Math.hypot(stickX, stickY) > 0.15 ? { x: stickX, y: stickY } : { x: 0, y: 1 };
    const placement = staffPlacement(hand, direction, settings);
    runtime.staffTargetRotation = placement.rotation;
    this.pendingActions.push(
      { kind: 'pose', body: PLAYER_BODY_ID, position: center, rotation: 0, velocity: { x: state.velocityX * TILE_METERS, y: state.velocityY * TILE_METERS }, angularVelocity: 0 },
      ...staffPoseActions(placement),
      { kind: 'jointAdd', joint: staffGripJoint() },
      staffMotorAction(0, settings, false),
    );
    runtime.staffBraced = false;
    runtime.staffRetracting = false;
    runtime.motion = { mode: 'staff_push', anchorId: null, tool: 'staff' };
  }

  private staffBraceStep(state: PlatformerState, input: PlatformerInput): StepResult {
    const runtime = this.v2;
    const settings = runtime?.profile.movement.staff;
    const playerPose = this.poseOf(PLAYER_BODY_ID);
    const staffPose = this.poseOf(STAFF_TOP_ID);
    if (!runtime || !settings || !playerPose || !staffPose) return this.releaseStaffToClassic(state, false);
    const tilt = staffPose.rotation;
    const jump = input.isJumpHeld && !state.wasJumpHeld;
    if (input.contextPressed || Math.abs(tilt) > settings.tilt_limit) {
      this.pendingActions.push(...staffReleaseActions(true));
      return this.releaseStaffToClassic(state, false);
    }
    if (jump) {
      this.pendingActions.push(...staffReleaseActions(true));
      return this.releaseStaffToClassic(state, true);
    }
    const stickY = input.aimY ?? 0;
    const stickX = input.aimX ?? 0;
    const speed = stickY < -0.2 ? settings.extend_speed : stickY > 0.2 ? -settings.extend_speed : 0;
    this.pendingActions.push(staffMotorAction(speed, settings, speed !== 0));
    this.pendingActions.push(...staffBalanceMotor(STAFF_GROUND_ID, tilt, 0, stickX, settings));
    const next = this.stateFromPlayerPose(state, playerPose, { mode: 'staff_brace', anchorId: runtime.motion?.anchorId ?? null, tool: 'staff' }, input);
    return { state: next, events: [] };
  }

  private staffPushStep(state: PlatformerState, input: PlatformerInput): StepResult {
    const runtime = this.v2;
    const settings = runtime?.profile.movement.staff;
    const playerPose = this.poseOf(PLAYER_BODY_ID);
    const topPose = this.poseOf(STAFF_TOP_ID);
    const bottomPose = this.poseOf(STAFF_BOTTOM_ID);
    if (!runtime || !settings || !playerPose || !topPose || !bottomPose) return this.releaseStaffToClassic(state, false);
    const jump = input.isJumpHeld && !state.wasJumpHeld;
    if (jump) {
      this.pendingActions.push(...staffReleaseActions(false));
      return this.releaseStaffToClassic(state, true);
    }
    const separation = Math.max(0, Math.hypot(bottomPose.position.x - topPose.position.x, bottomPose.position.y - topPose.position.y) - 2 * STAFF_HALF);
    const relativeRotation = Math.atan2(Math.sin(topPose.rotation - playerPose.rotation), Math.cos(topPose.rotation - playerPose.rotation));
    this.pendingActions.push(...staffBalanceMotor(STAFF_GRIP_ID, relativeRotation, runtime.staffTargetRotation, 0, settings));
    if (input.contextHeld) {
      runtime.staffRetracting = false;
      this.pendingActions.push(staffMotorAction(settings.extend_speed, settings, true));
    } else {
      if (!runtime.staffRetracting) runtime.staffRetracting = true;
      if (separation <= settings.min_length + 0.012) {
        this.pendingActions.push(...staffReleaseActions(false));
        return this.releaseStaffToClassic(state, false);
      }
      this.pendingActions.push(staffMotorAction(-settings.extend_speed, settings, true));
    }
    const next = this.stateFromPlayerPose(state, playerPose, { mode: 'staff_push', anchorId: null, tool: 'staff' }, input);
    return { state: next, events: [] };
  }

  private stateFromPlayerPose(state: PlatformerState, playerPose: BodyPose<2>, motion: MovementState, input: PlatformerInput): PlatformerState {
    return {
      ...state,
      x: playerPose.position.x / TILE_METERS,
      y: (playerPose.position.y + 0.3) / TILE_METERS,
      velocityX: playerPose.velocity.x / TILE_METERS,
      velocityY: playerPose.velocity.y / TILE_METERS,
      isGrounded: false, fallSteps: 0, motion, wasJumpHeld: input.isJumpHeld,
    };
  }

  private releaseStaffToClassic(state: PlatformerState, jumped: boolean): StepResult {
    const runtime = this.v2;
    const playerPose = this.poseOf(PLAYER_BODY_ID);
    runtime!.staffBraced = false;
    runtime!.staffGroundBody = undefined;
    runtime!.staffGroundLocal = undefined;
    runtime!.staffRetracting = false;
    runtime!.motion = undefined;
    if (!playerPose) return { state: { ...state, motion: undefined }, events: [] };
    const velocityY = playerPose.velocity.y / TILE_METERS;
    const next: PlatformerState = {
      ...state,
      x: playerPose.position.x / TILE_METERS,
      y: (playerPose.position.y + 0.3) / TILE_METERS,
      velocityX: playerPose.velocity.x / TILE_METERS,
      velocityY: jumped ? Math.min(velocityY, -JUMP_SPEED) : velocityY,
      isGrounded: false, motion: undefined, wasJumpHeld: jumped, coyoteSteps: 0, jumpSteps: null,
    };
    return { state: next, events: [] };
  }

  private findGrip(level: Level, state: PlatformerState, blocked: (point: Vec2) => boolean) {
    const runtime = this.v2;
    if (!runtime) return undefined;
    const poses = this.world.poses(1);
    const poseMap = new Map(poses.map(pose => [pose.id, pose]));
    const center = this.figureCenter(state);
    for (const grip of runtime.profile.grips) {
      if (grip.direction !== 'up' && grip.direction !== 'any') continue;
      let position: Vec2 | undefined;
      if (grip.position) position = grip.position;
      else if (grip.body && grip.local) {
        const pose = poseMap.get(grip.body);
        if (pose) position = localToWorld(pose, grip.local);
      }
      if (!position) continue;
      if (Math.hypot(position.x - center.x, position.y - center.y) > grip.reach + 0.45) continue;
      if (!hasLineOfSight(center, position, blocked)) continue;
      return grip;
    }
    return undefined;
  }

  private climbStep(state: PlatformerState, input: PlatformerInput): StepResult {
    const runtime = this.v2;
    const grip = runtime?.climbGrip;
    if (!runtime || !grip) return { state: { ...state, motion: undefined }, events: [] };
    const stickY = input.aimY ?? 0;
    const jump = input.isJumpHeld && !state.wasJumpHeld;
    if (input.contextPressed) return this.leaveClimb(state, false, 0, 0);
    if (jump) {
      const carrier = grip.body ? this.poseOf(grip.body) : undefined;
      const carrierX = carrier ? carrier.velocity.x / TILE_METERS : 0;
      const carrierY = carrier ? carrier.velocity.y / TILE_METERS : 0;
      return this.leaveClimb(state, true, carrierX, carrierY);
    }
    let x = state.x;
    let y = state.y;
    if (grip.body && grip.startBody) {
      const pose = this.poseOf(grip.body);
      if (pose) {
        x += (pose.position.x - grip.startBody.x) / TILE_METERS;
        y += (pose.position.y - grip.startBody.y) / TILE_METERS;
      }
    }
    if (stickY < 0) y -= -stickY * CLIMB_SPEED_TILES * DT;
    else if (stickY > 0) y += stickY * CLIMB_SPEED_TILES * DT;
    const top = grip.startFeetY - grip.length / TILE_METERS;
    if (y < top) y = top;
    if (y >= grip.startFeetY - 0.01 && stickY > 0.2) {
      runtime.motion = undefined;
      runtime.climbGrip = undefined;
      return { state: { ...state, y: grip.startFeetY, isGrounded: true, velocityX: 0, velocityY: 0, motion: undefined }, events: [] };
    }
    const next: PlatformerState = { ...state, x, y, velocityX: 0, velocityY: 0, isGrounded: false, wasJumpHeld: input.isJumpHeld };
    return { state: next, events: [] };
  }

  private leaveClimb(state: PlatformerState, jumped: boolean, carrierX: number, carrierY: number): StepResult {
    const runtime = this.v2;
    runtime!.motion = undefined;
    runtime!.climbGrip = undefined;
    const next: PlatformerState = {
      ...state, motion: undefined, isGrounded: false,
      velocityX: jumped ? carrierX : 0, velocityY: jumped ? -JUMP_SPEED + carrierY : 0,
      wasJumpHeld: jumped, jumpSteps: null, coyoteSteps: 0,
    };
    return { state: next, events: [] };
  }

  advance(replayed?:Push):void{
    if (this.v2) {
      this.advanceV2();
      return;
    }
    const push=replayed??this.pending;this.pending=undefined;this.lit=[];
    if(this.exhausted)return;
    const actions:PhysicsAction<2>[]=[];
    if(push){
      const [,id,axis,strength,x,y]=push;
      const pose=this.world.poses().find(p=>p.id===id);
      const spec=this.profile.world.bodies.find(b=>b.id===id&&b.kind==='dynamic');
      if(!pose||!spec||push[0]!==this.world.tick||this.world.tick%3!==0)throw new Error('Invalid platformer contact replay');
      const contact={x:x/1000,y:y/1000}, clamped=clampedContact(spec,pose,contact);
      if(Math.hypot(contact.x-clamped.x,contact.y-clamped.y)>.002)throw new Error('Contact outside collider');
      const amount=strength/100*1.1;
      actions.push({kind:'impulse',body:id,vector:{x:axis===2?0:axis*amount,y:axis===2?amount:0},point:{x:x/1000,y:y/1000}});
      this.pushes.push(push);
    }
    const frame=this.world.step(actions);this.contacts=frame.contacts;this.joints=frame.joints;
    for(const e of frame.contacts)if(e.sensor&&(e.phase==='begin'||e.phase==='contact')){
      const other=e.pair.find(id=>this.profile.world.bodies.some(b=>b.id===id&&b.kind==='dynamic'));
      if(other)for(const id of e.pair)if(this.exitSensors.includes(id)&&!this.active.has(id)){
        this.active.add(id);
        const pose=frame.poses.find(p=>p.id===id);
        if(pose)this.lit.push({x:pose.position.x/TILE_METERS,y:pose.position.y/TILE_METERS});
      }
    }
  }

  private isDynamicActor(id: string): boolean {
    return id === PLAYER_BODY_ID || this.authoredBodies.some(body => body.id === id && body.kind === 'dynamic' && !body.sensor);
  }

  /** Trifft die klassische Figur (AABB) diesen statischen Sensor? */
  private playerTouchesSensor(sensorId: string): boolean {
    const runtime = this.v2;
    if (!runtime) return false;
    const spec = this.authoredBodies.find(body => body.id === sensorId);
    const pose = this.world.poses(1).find(candidate => candidate.id === sensorId);
    if (!spec || !pose) return false;
    const half = spec.shape.kind === 'box' ? spec.shape.half : spec.shape.kind === 'circle' ? { x: spec.shape.radius, y: spec.shape.radius } : undefined;
    if (!half) return false;
    const cosine = Math.cos(pose.rotation);
    const sine = Math.sin(pose.rotation);
    const ex = Math.abs(cosine) * half.x + Math.abs(sine) * half.y;
    const ey = Math.abs(sine) * half.x + Math.abs(cosine) * half.y;
    const overlapX = Math.min(pose.position.x + ex, runtime.playerCenter.x + 0.24) - Math.max(pose.position.x - ex, runtime.playerCenter.x - 0.24);
    const overlapY = Math.min(pose.position.y + ey, runtime.playerCenter.y + 0.3) - Math.max(pose.position.y - ey, runtime.playerCenter.y - 0.3);
    return overlapX > 0.001 && overlapY > 0.001;
  }

  /** Hält eine bewegte Plattform oder Tür an, bevor sie einen dynamischen Körper einklemmt. */
  private pathWouldPinch(bodyId: string, target: Vec2): boolean {
    const runtime = this.v2;
    if (!runtime) return false;
    const spec = runtime.parsed.spec.bodies.find(body => body.id === bodyId);
    if (!spec) return false;
    const half = spec.shape.kind === 'box' ? spec.shape.half : spec.shape.kind === 'circle' ? { x: spec.shape.radius, y: spec.shape.radius } : undefined;
    if (!half) return false;
    const playerOverlapX = Math.min(target.x + half.x, runtime.playerCenter.x + 0.24) - Math.max(target.x - half.x, runtime.playerCenter.x - 0.24);
    const playerOverlapY = Math.min(target.y + half.y, runtime.playerCenter.y + 0.3) - Math.max(target.y - half.y, runtime.playerCenter.y - 0.3);
    const previousPose=this.poseOf(bodyId);
    const belowOneWay=this.oneWay(bodyId)&&previousPose&&runtime.playerCenter.y+.3>previousPose.position.y-half.y+.08;
    if (playerOverlapX > 0.02 && playerOverlapY > 0.02 && !belowOneWay) {
      // A platform may lift its rider, but never pin the rider against terrain.
      const current=this.poseOf(bodyId);
      const riding=!this.legacyV2Contacts&&current&&
        Math.abs(runtime.playerCenter.y+.3-(current.position.y-half.y))<=.08&&
        Math.abs(runtime.playerCenter.x-current.position.x)<half.x+.24;
      if(!riding||!current)return true;
      const carried={x:runtime.playerCenter.x+target.x-current.position.x,y:runtime.playerCenter.y+target.y-current.position.y};
      if([-.23,0,.23].some(x=>[-.29,0,.29].some(y=>blockedAt(this.level,{x:carried.x+x,y:carried.y+y}))))return true;
    }
    for (const pose of this.world.poses(1)) {
      if (pose.id === bodyId) continue;
      const other = runtime.parsed.spec.bodies.find(body => body.id === pose.id);
      if (!other || other.id === PLAYER_BODY_ID || other.kind !== 'dynamic' || other.sensor) continue;
      const otherHalf = other.shape.kind === 'box' ? other.shape.half : other.shape.kind === 'circle' ? { x: other.shape.radius, y: other.shape.radius } : undefined;
      if (!otherHalf) continue;
      const cosine = Math.cos(pose.rotation);
      const sine = Math.sin(pose.rotation);
      const ex = Math.abs(cosine) * otherHalf.x + Math.abs(sine) * otherHalf.y;
      const ey = Math.abs(sine) * otherHalf.x + Math.abs(cosine) * otherHalf.y;
      const overlapX = Math.min(target.x + half.x, pose.position.x + ex) - Math.max(target.x - half.x, pose.position.x - ex);
      const overlapY = Math.min(target.y + half.y, pose.position.y + ey) - Math.max(target.y - half.y, pose.position.y - ey);
      if (overlapX > 0.02 && overlapY > 0.02) return true;
    }
    return false;
  }

  private advanceV2(): void {
    const runtime = this.v2;
    if (!runtime || this.exhausted) { this.pendingActions = []; return; }
    const tick = this.world.tick + 1;
    const actions: PhysicsAction<2>[] = [...this.pendingActions];
    this.pendingActions = [];
    for(const entry of runtime.profile.contact_breaks??[]){
      if(!runtime.broken.has(entry.id)&&(runtime.breakLoad.get(entry.id)??0)>=(entry.mode==='impact'?1:entry.hold_ticks??30)){
        actions.push({kind:'jointBreak',joint:entry.joint});runtime.broken.add(entry.id);
      }
    }
    for(const brake of runtime.profile.motor_brakes??[]){
      const angle=this.poseOf(brake.lever)?.rotation;
      if(angle===undefined)continue;
      const was=runtime.brakesActive.has(brake.id);
      const active=brake.direction==='positive'?(was?angle>brake.release_angle:angle>=brake.engage_angle):(was?angle<brake.release_angle:angle<=brake.engage_angle);
      if(active===was)continue;
      const joint=runtime.profile.world.joints.find(j=>j.id===brake.joint);
      if(joint?.kind!=='hinge'||!joint.motor)continue;
      if(active){runtime.brakesActive.add(brake.id);actions.push({kind:'motor',joint:brake.joint,speed:0,factor:brake.factor,maxForce:brake.max_force});}
      else{runtime.brakesActive.delete(brake.id);actions.push({kind:'motor',joint:brake.joint,...joint.motor});}
    }
    for (const path of runtime.profile.paths) {
      const phase = runtime.pathPhase.get(path.id) ?? 0;
      const total = pathLength(path.points);
      const enabled=!path.requires||(path.requires.switches.every(id=>this.switchActive(id))&&path.requires.targets.every(id=>this.active.has(id)));
      let nextPhase = phase + (enabled?1:path.loop?0:-1)*path.speed*DT;
      if (path.loop) nextPhase = total > 0 ? nextPhase % total : 0;
      else nextPhase = Math.max(0,Math.min(total, nextPhase));
      const target = pointOnPath(path.points, nextPhase);
      if (this.pathWouldPinch(path.body, target)) {
        const current = pointOnPath(path.points, phase);
        actions.push({ kind: 'kinematicTarget', body: path.body, position: current, rotation: 0 });
        continue;
      }
      runtime.pathPhase.set(path.id, nextPhase);
      actions.push({ kind: 'kinematicTarget', body: path.body, position: target, rotation: 0 });
    }
    for (const entry of runtime.profile.breaks ?? []) {
      if (!runtime.broken.has(entry.id) && tick === entry.at_tick) {
        actions.push({ kind: 'jointBreak', joint: entry.joint });
        runtime.broken.add(entry.id);
      }
    }
    if (this.fluid && runtime.profile.fluid?.floaters) {
      for (const floater of runtime.profile.fluid.floaters) {
        const spec = runtime.parsed.spec.bodies.find(body => body.id === floater.body);
        const pose = this.world.poses(1).find(candidate => candidate.id === floater.body);
        if (!spec || !pose) continue;
        const half = spec.shape.kind === 'box' ? spec.shape.half : spec.shape.kind === 'circle' ? { x: spec.shape.radius, y: spec.shape.radius } : { x: 0.2, y: 0.2 };
        const { impulse } = this.fluid.floaterImpulse(floater, pose.position, half, pose.velocity, tick);
        if (Math.hypot(impulse.x, impulse.y) > 1e-4) {
          actions.push({ kind: 'impulse', body: floater.body, vector: { x: impulse.x, y: impulse.y }, point: pose.position });
        }
      }
    }
    const hasPlayerPose = actions.some(action => (action.kind === 'pose' && action.body === PLAYER_BODY_ID));
    if (!runtime.motion && !hasPlayerPose) {
      actions.push({ kind: 'pose', body: PLAYER_BODY_ID, position: PLAYER_PARK, rotation: 0, velocity: { x: 0, y: 0 }, angularVelocity: 0 });
    }
    if (runtime.pendingRecord && !runtime.replaying) {
      const record = runtime.pendingRecord;
      runtime.pendingRecord = undefined;
      const previous = runtime.lastEvent;
      if (!previous || previous[1] !== record.qx || previous[2] !== record.qy || previous[3] !== record.mode || previous[4] !== record.flags) {
        const event: V2InputEvent = [tick, record.qx, record.qy, record.mode, record.flags];
        runtime.inputs.push(event);
        runtime.lastEvent = event;
      }
    }
    const frame = this.world.step(actions);
    this.contacts = frame.contacts;
    for(const entry of runtime.profile.contact_breaks??[]){
      if(!runtime.broken.has(entry.id))runtime.breakLoad.set(entry.id,contactBreakCount(entry,frame.contacts,runtime.breakLoad.get(entry.id)??0));
    }
    this.joints = frame.joints;
    this.lit = [];
    const targetSet = new Set(this.targetSensors);
    const plates = runtime.profile.plates ?? [];
    for (const event of frame.contacts) {
      if (!event.sensor) continue;
      const touches = event.phase === 'begin' || event.phase === 'contact';
      for (const id of event.pair) {
        const other = event.pair.find(candidate => candidate !== id);
        if (other === undefined || !this.isDynamicActor(other)) continue;
        if (touches) runtime.sensorTouches.add(id);
        else if (event.phase === 'end') runtime.sensorTouches.delete(id);
        const plate = plates.find(entry => entry.sensor === id);
        if (this.legacyPlateContacts && plate && touches && plate.hold === 'latch') runtime.platesLatched.add(plate.id);
        if (touches && targetSet.has(id) && !this.active.has(id)) {
          this.active.add(id);
          const pose = frame.poses.find(candidate => candidate.id === id);
          if (pose) this.lit.push({ x: pose.position.x / TILE_METERS, y: pose.position.y / TILE_METERS });
        }
      }
    }
    const eventPlateTouches = new Set<string>();
    if(this.legacyPlateContacts)for (const event of frame.contacts) {
      if (!event.sensor || (event.phase !== 'begin' && event.phase !== 'contact')) continue;
      for (const plate of plates) {
        if (event.pair.includes(plate.sensor) && event.pair.some(actor => actor !== plate.sensor && this.isDynamicActor(actor))) eventPlateTouches.add(plate.sensor);
      }
    }
    for (const plate of plates) {
      const cargo = this.legacyPlateContacts?eventPlateTouches.has(plate.sensor):this.world.sensorOverlaps(plate.sensor)
        .some(actor=>this.isDynamicActor(actor)&&(actor!==PLAYER_BODY_ID||runtime.motion!==undefined));
      const touched = this.playerTouchesSensor(plate.sensor) || cargo;
      if (touched) {
        runtime.sensorTouches.add(plate.sensor);
        if (plate.hold === 'latch') runtime.platesLatched.add(plate.id);
      } else {
        runtime.sensorTouches.delete(plate.sensor);
      }
    }
    for (const id of targetSet) {
      if (!this.playerTouchesSensor(id) || this.active.has(id)) continue;
      this.active.add(id);
      this.lit.push({ x: (runtime.playerCenter.x) / TILE_METERS, y: (runtime.playerCenter.y) / TILE_METERS });
    }
  }

  private replayV2(replay: { ticks: number; start: readonly [number, number]; inputs: readonly V2InputEvent[] }, level: Level): void {
    const runtime = this.v2;
    if (!runtime) throw new Error('Invalid platformer replay');
    const start = cellFrom(replay.start);
    const isKnownStart = start.column === level.start.column && start.row === level.start.row ||
      level.checkpoints.some(cell => cell.column === start.column && cell.row === start.row) ||
      (start.column === 0 && start.row === 0);
    if (!isKnownStart) throw new Error('Physics checkpoint belongs to another configuration');
    runtime.start = start;
    runtime.replaying = true;
    let state = startState(level, { respawn: start });
    let index = 0;
    let previousFlags = 0;
    let currentInput: PlatformerInput = { run: 0, isJumpHeld: false };
    try {
      for (let tick = 1; tick <= replay.ticks; tick++) {
        const event = replay.inputs[index];
        if (event && event[0] === tick) {
          const [, qx, qy, mode, flags] = event;
          const jumpHeld = (flags & EDGE_JUMP) !== 0;
          const contextHeld = (flags & EDGE_CONTEXT) !== 0;
          const downHeld = (flags & EDGE_DOWN) !== 0;
          currentInput = {
            run: qx < 0 ? -1 : qx > 0 ? 1 : 0,
            runStrength: Math.abs(qx) / 8,
            isJumpHeld: jumpHeld,
            aimX: qx / 8, aimY: qy / 8,
            contextHeld, contextPressed: contextHeld && (previousFlags & EDGE_CONTEXT) === 0,
            downHeld,
          };
          previousFlags = flags;
          index++;
          const result = this.controlStep(state, currentInput, level);
          this.advanceV2();
          const observed = modeIndex(result.state.motion?.mode ?? (result.state.isGrounded ? 'ground' : 'air'));
          if (observed !== mode) throw new Error('Physics replay diverged from recorded mode at tick ' + tick + ': ' + observed + ' != ' + mode);
          state = result.state;
        } else {
          const result = this.controlStep(state, { ...currentInput, contextPressed: false }, level);
          this.advanceV2();
          state = result.state;
        }
      }
    } finally {
      runtime.replaying = false;
    }
    runtime.inputs = replay.inputs.map(event => [...event] as unknown as V2InputEvent);
    runtime.lastEvent = replay.inputs.at(-1);
    runtime.pendingRecord = undefined;
    void state;
  }

  checkpoint():void{this.saved={token:this.world.checkpoint(),pushes:[...this.pushes],active:new Set(this.active),joints:this.joints,v2:this.v2 ? {
      inputs:this.v2.inputs.map(event=>[...event] as unknown as V2InputEvent),start:this.v2.start,motion:this.v2.motion,rope:this.v2.rope,ropeAnchor:this.v2.ropeAnchor,
      staffBraced:this.v2.staffBraced,staffGroundBody:this.v2.staffGroundBody,staffGroundLocal:this.v2.staffGroundLocal,staffRetracting:this.v2.staffRetracting,
      candidateId:this.v2.candidateId,pathPhase:new Map(this.v2.pathPhase),toggled:new Set(this.v2.toggled),lastEvent:this.v2.lastEvent,previousContextHeld:this.v2.previousContextHeld,staffTargetRotation:this.v2.staffTargetRotation,
      sensorTouches:new Set(this.v2.sensorTouches),platesLatched:new Set(this.v2.platesLatched),broken:new Set(this.v2.broken),breakLoad:new Map(this.v2.breakLoad),brakesActive:new Set(this.v2.brakesActive),playerCenter:{...this.v2.playerCenter},
    } : undefined};}
  restore():void{this.world.restoreCheckpoint(this.saved.token);this.pushes=[...this.saved.pushes];this.active=new Set(this.saved.active);this.joints=this.saved.joints;this.contacts=[];this.lit=[];this.hintUntil=0;this.pending=undefined;this.pendingActions=[];
    if(this.v2&&this.saved.v2){const s=this.saved.v2;this.v2.inputs=s.inputs.map(event=>[...event] as unknown as V2InputEvent);this.v2.start=s.start;this.v2.motion=s.motion;this.v2.rope=s.rope;this.v2.ropeAnchor=s.ropeAnchor;
      this.v2.staffBraced=s.staffBraced;this.v2.staffGroundBody=s.staffGroundBody;this.v2.staffGroundLocal=s.staffGroundLocal;this.v2.staffRetracting=s.staffRetracting;this.v2.candidateId=s.candidateId;
      this.v2.pathPhase=new Map(s.pathPhase);this.v2.toggled=new Set(s.toggled);this.v2.lastEvent=s.lastEvent;this.v2.previousContextHeld=s.previousContextHeld;this.v2.staffTargetRotation=s.staffTargetRotation;
      this.v2.sensorTouches=new Set(s.sensorTouches);this.v2.platesLatched=new Set(s.platesLatched);this.v2.broken=new Set(s.broken);this.v2.breakLoad=new Map(s.breakLoad);this.v2.brakesActive=new Set(s.brakesActive);this.v2.playerCenter={...s.playerCenter};this.v2.pendingRecord=undefined;this.v2.climbGrip=undefined;}}
  reset():void{this.world.reset();this.pushes=[];this.active.clear();this.contacts=[];this.lit=[];this.hintUntil=0;this.joints=[];this.pending=undefined;this.pendingActions=[];
    if(this.v2){this.v2.inputs=[];this.v2.start=this.level.start;this.v2.motion=undefined;this.v2.rope=undefined;this.v2.ropeAnchor=undefined;this.v2.staffBraced=false;this.v2.staffGroundBody=undefined;this.v2.staffGroundLocal=undefined;this.v2.staffRetracting=false;this.v2.candidateId=null;this.v2.climbGrip=undefined;this.v2.pathPhase=new Map(this.v2.profile.paths.map(path=>[path.id,0]));this.v2.toggled.clear();this.v2.lastEvent=undefined;this.v2.previousContextHeld=false;this.v2.staffTargetRotation=0;this.v2.pendingRecord=undefined;this.v2.replaying=false;this.v2.sensorTouches.clear();this.v2.platesLatched.clear();this.v2.broken.clear();this.v2.breakLoad.clear();this.v2.brakesActive.clear();this.v2.playerCenter={x:(this.level.start.column+0.5)*TILE_METERS,y:(this.level.start.row+1-0.6)*TILE_METERS};}
    this.checkpoint();}
  save():string{
    if(this.v2)return JSON.stringify({version:2,hash:this.hash,ticks:this.world.tick,start:[this.v2.start.column,this.v2.start.row],inputs:this.v2.inputs});
    return JSON.stringify({version:1,hash:this.hash,ticks:this.world.tick,pushes:this.pushes});
  }
  rollingSamples():PhysicsSample[]{
    const poses=this.world.poses(),result:PhysicsSample[]=[];
    for(const c of this.contacts){
      if(c.sensor||c.phase!=='contact'||c.load<3)continue;
      for(const id of c.pair){
        const body=this.authoredBodies.find(b=>b.id===id&&b.kind==='dynamic');
        const pose=poses.find(p=>p.id===id&&!p.sleeping);
        if(!body||!pose)continue;
        if(c.slip>.7)result.push({key:'slip/'+id,kind:'slide',material:body.material,speed:Math.hypot(pose.velocity.x,pose.velocity.y),load:c.load,slip:c.slip,point:c.point});
        if(body.shape.kind==='circle')result.push({key:'roll/'+id,kind:'roll',material:body.material,speed:Math.min(Math.hypot(pose.velocity.x,pose.velocity.y),Math.abs(pose.angularVelocity)*body.shape.radius),load:c.load,point:c.point});
      }
    }
    return result;
  }
  jointMaterial(id:string):string{
    if(!this.v2)return this.authoredJoints.get(id)??'neutral';
    if(id===ROPE_JOINT_ID||id===STAFF_GRIP_ID)return 'platformer_player';
    if(id===STAFF_GROUND_ID||id===STAFF_SLIDER_ID)return 'platformer_staff';
    return this.authoredJoints.get(id)??'neutral';
  }
  contactFrame():{tick:number;contacts:readonly ContactEvent<2>[];joints:readonly JointState<2>[]}{return {tick:this.world.tick,contacts:this.contacts,joints:this.joints};}
  frame(alpha:number):DynamicView{
    const poses=this.world.poses(alpha);
    const props=poses.flatMap(pose=>{
      const spec=this.authoredBodies.find(b=>b.id===pose.id),a=this.artMap.get(pose.id);
      if(!spec||!a)return [];
      const plate=this.v2?.profile.plates?.find(entry=>entry.sensor===pose.id);
      const broken=this.v2?.profile.contact_breaks?.some(entry=>entry.body===pose.id&&this.v2?.broken.has(entry.id));
      const braking=this.v2?.profile.motor_brakes?.some(entry=>entry.lever===pose.id&&this.v2?.brakesActive.has(entry.id));
      const active=this.active.has(pose.id)||!!plate&&this.switchActive(plate.id)||!!broken||!!braking;
      return [{spec,pose,active,highlighted:!active&&this.hintUntil>this.world.tick&&this.targetSensors.includes(pose.id),sprite:this.art(active&&a.reaction?a.reaction:a.sprite)??undefined}];
    });
    const view: DynamicView = {props,joints:this.joints,contacts:this.contacts,canExit:this.canExit};
    const runtime=this.v2;
    if(!runtime)return view;
    const fluid = runtime.profile.fluid;
    const extras: Pick<DynamicView, 'water' | 'exits' | 'plates' | 'broken' | 'swimming'> = {
      ...(this.fluid && fluid ? { water: { definition: fluid.water, tick: this.world.tick } } : {}),
      exits: runtime.profile.exits.map(exit => ({ id: exit.id, satisfied: this.exitSatisfied(exit) })),
      plates: Object.fromEntries((runtime.profile.plates ?? []).map(plate => [plate.id, this.switchActive(plate.id)])),
      broken: [...runtime.broken],
      swimming: runtime.motion?.mode === 'swim',
    };
    const poseMap=new Map(poses.map(pose=>[pose.id,pose]));
    const result:{rope?:DynamicView['rope'];staff?:NonNullable<DynamicView['staff']>;candidate?:DynamicView['candidate']}={};
    if(runtime.rope){
      const anchor=runtime.parsed.anchors.get(runtime.rope.anchorId);const anchorPose=anchor?poseMap.get(anchor.body):undefined;const playerPose=poseMap.get(PLAYER_BODY_ID);
      if(anchor&&anchorPose&&playerPose){const anchorWorld=localToWorld(anchorPose,anchor.local);const handView=handPoint(playerPose);result.rope={hand:toTiles(handView),anchor:toTiles(anchorWorld),taut:isRopeTaut(anchorWorld,handView,runtime.rope.length),graphic:runtime.profile.movement.rope?.graphic??'strand'};}
    }
    if(runtime.motion?.tool==='staff'){
      const topPose=poseMap.get(STAFF_TOP_ID),bottomPose=poseMap.get(STAFF_BOTTOM_ID);
      if(topPose&&bottomPose){const topLocal={x:0,y:-STAFF_HALF},bottomLocal={x:0,y:STAFF_HALF};
        result.staff=[{top:toTiles(localToWorld(topPose,topLocal)),bottom:toTiles(localToWorld(bottomPose,bottomLocal)),rotation:topPose.rotation,braced:runtime.staffBraced,pushing:runtime.motion.mode==='staff_push'}];}
    }
    if(!runtime.rope&&runtime.candidateId){
      const found=this.anchorWorldOf(runtime.candidateId);
      const spec=runtime.profile.anchors.find(anchor=>anchor.id===runtime.candidateId);
      if(found&&spec)result.candidate={anchor:toTiles(found.anchorWorld),reach:spec.reach/TILE_METERS};
    }
    return {...view,...extras,...(result.rope?{rope:result.rope}:{}),...(result.staff?{staff:result.staff}:{}),...(result.candidate?{candidate:result.candidate}:{})};
  }
  dispose():void{this.world.dispose();}
}

function pathLength(points: readonly Vec2[]): number {
  let total = 0;
  for (let index = 1; index < points.length; index++) {
    const previous = points[index - 1];
    const current = points[index];
    if (previous && current) total += Math.hypot(current.x - previous.x, current.y - previous.y);
  }
  return total;
}

function pointOnPath(points: readonly Vec2[], phase: number): Vec2 {
  let remaining = phase;
  for (let index = 1; index < points.length; index++) {
    const previous = points[index - 1];
    const current = points[index];
    if (!previous || !current) continue;
    const segment = Math.hypot(current.x - previous.x, current.y - previous.y);
    if (remaining <= segment || index === points.length - 1) {
      const share = segment > 0 ? Math.min(1, remaining / segment) : 0;
      return { x: previous.x + (current.x - previous.x) * share, y: previous.y + (current.y - previous.y) * share };
    }
    remaining -= segment;
  }
  return points[0] ?? { x: 0, y: 0 };
}
