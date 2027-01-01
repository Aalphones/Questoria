import {RIGID_PROFILE,MAX_RIGID_TICKS,RIGID_SAVE_BYTES,startRigidRace,stepRigidRace,restoreRigidRace,restoreRigidRaceAsync,readRigidRallyReplay,type RigidRallyReplay} from './rally-physics';
import {isControlArt,type ControlArt} from '../../../services/control-art';
import {isVehicleSoundProfile,type VehicleSoundProfile} from '../../../services/vehicle-audio.rules';
/** Authored closed courses and the shared fixed-step, two-dimensional RC simulation. */
export const DT = 1 / 60;
export const TICK_MS = 1000 / 60;
export const MAX_TICKS = 60 * 900;
const RADIUS = .62;
// Physical car silhouette is shared with the top-down renderer. Legacy track/hazard
// bounds retain RADIUS; a saved car at a legal old road edge can still resume.
export const CAR_BODY_LENGTH = 2.42;
export const CAR_BODY_WIDTH = 1.5;
const CAR_CONTACT_RADIUS = CAR_BODY_WIDTH / 2;
const CAR_AXLE = (CAR_BODY_LENGTH - CAR_BODY_WIDTH) / 2;
const CHASSIS_OFFSETS = [-CAR_AXLE,0,CAR_AXLE] as const;
const CAR_RESTITUTION = .24;
const CAR_SKIN = .012;
const CAR_HEIGHT = .70;
const TAU = Math.PI * 2;
export type Mode = 'training' | 'time_trial' | 'race';
export interface Point { readonly x: number; readonly y: number }
export interface Vehicle {
  readonly id: string; readonly name: string; readonly speed: number; readonly acceleration: number;
  readonly brake: number; readonly steering: number; readonly grip: number; readonly mass: number;
  readonly rally_body_sprite?:string; readonly rally_tire_sprite?:string; readonly rally_suspension_sprite?:string;
  readonly color: string; readonly sprite?: string; readonly race_sprite?: string; readonly sound_profile?:VehicleSoundProfile;
}
export interface Obstacle extends Point {
  readonly radius: number; readonly height: number; readonly label: string;
  readonly period?: number; readonly active?: number; readonly phase?: number; readonly sprite?: string;
  readonly soft?:boolean;
}
export interface KnockedObstacle extends Point {readonly index:number;readonly tick:number}
export interface Ramp extends Point { readonly radius: number; readonly impulse: number; readonly sprite?: string }
/** Real round terrain elevation; art must register the same diameter. Only rigid profiles may author patches. */
export interface TerrainPatch extends Point {readonly radius:number;readonly height:number;readonly sprite:string}
export type SurfaceKind = 'mud'|'ice'|'boost';
export interface SurfaceZone extends Point { readonly radius:number; readonly kind:SurfaceKind }
export type ArcadeKind = 'boost'|'shield'|'slow';
/** Automatic arcade pickups use the existing course/simulation, no extra button. */
export interface ArcadePickup extends Point {readonly kind:ArcadeKind;readonly radius:number;readonly duration_ticks:number;readonly respawn_ticks:number;readonly sprite:string}
export interface ArcadeEffects {readonly boostUntil:number;readonly shieldUntil:number;readonly slowUntil:number}
export interface ArcadeState {readonly readyAt:readonly number[];readonly effects:readonly ArcadeEffects[]}
export interface Scenery extends Point { readonly sprite: string; readonly size: number }
/** Repeating seamless raster in world-space metres, presentation only. */
export interface RallyMaterial {readonly texture_asset_id:string;readonly meters:number;readonly role?:'texture'|'background'}
export interface RallyDetailTile {readonly asset_id:string;readonly rect:readonly [number,number,number,number]}
export interface RallyConfig {
  readonly physics_profile?:typeof RIGID_PROFILE;
  readonly control_art?:ControlArt;
  readonly id: string; readonly title: string; readonly mode: Mode; readonly width: number; readonly height: number;
  readonly road_width: number; readonly waypoints: readonly Point[]; readonly laps: number;
  readonly opponents: number; readonly time_limit: number; readonly vehicles: readonly Vehicle[];
  readonly obstacles?: readonly Obstacle[]; readonly ramps?: readonly Ramp[]; readonly scenery?: readonly Scenery[];
  readonly surface_zones?: readonly SurfaceZone[];
  readonly terrain_patches?: readonly TerrainPatch[];
  readonly suspension_profile?:'trail-v1';
  readonly pickups?:readonly ArcadePickup[];
  /** Continuous authored rails exactly on the geometric road edge. Legacy courses stay open. */
  readonly solid_edges?:boolean;
  readonly music_asset_id?:string; readonly background?: string;
  /** Full top-down artwork registered to this exact closed course; never changes physics. */
  readonly background_base_tiles?:readonly RallyDetailTile[];
  readonly background_detail_tiles?:readonly RallyDetailTile[];
  readonly background_mode?:'course'; readonly background_mirror_x?:boolean; readonly theme?: 'garden' | 'workbench' | 'courtyard';
  readonly ground_texture?:RallyMaterial;readonly road_texture?:RallyMaterial;readonly edge_texture?:RallyMaterial;readonly ramp_texture?:RallyMaterial;
  readonly edge_style?:'curbs'|'natural';readonly lane_markings?:'classic'|'subtle'|'none';
  readonly target_ms?: number; readonly ai_skill?: number;
}
export interface RallyInputBatch { readonly input: DriverInput; readonly count: number }
export type RallyLane = 0|1|2;
export const isRallyLane=(value:unknown):value is RallyLane=>value===0||value===1||value===2;
export interface DriverInput { readonly steer: number; readonly throttle: number; readonly brake: number; readonly drift: boolean; readonly assistLane?:RallyLane }
export interface Car {
  readonly x: number; readonly y: number; readonly angle: number; readonly vx: number; readonly vy: number;
  readonly z: number; readonly vz: number; readonly crossed: number; readonly lapStart: number;
  readonly bestLap: number; readonly finish: number; readonly collisions: number; readonly hit: number; readonly ramp: number;
}
export interface RaceState {
  readonly ticks: number; readonly vehicle: number; readonly cars: readonly Car[];
  readonly result: 'running' | 'finished' | 'timeout';
  /** Present only in a race started with automatic driving; old saves stay classic. */
  readonly assistLane?: RallyLane;
  readonly arcade?:ArcadeState;
  readonly knocked?:readonly KnockedObstacle[];
  readonly rigid?:RigidRallyReplay;
}
export interface Gate { readonly center: Point; readonly direction: Point }
export interface Track {
  readonly gates: readonly Gate[]; readonly points: readonly Point[];
  readonly length: number; readonly config: RallyConfig;
}
const finite = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const integer = (v: unknown, min: number, max: number): v is number => finite(v,min,max) && Number.isInteger(v);
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max = 120): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
/** Either tile layer partitions the same normalized full-course rectangle. */
export function isRallyDetailTiles(v:unknown):v is readonly RallyDetailTile[]{
  if(!Array.isArray(v)||v.length<1||v.length>16)return false;
  const seen=new Set<string>(),rects:number[][]=[];let area=0;
  for(const tile of v){
    if(!object(tile)||Object.keys(tile).length!==2||!text(tile['asset_id'],255)||
      !/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(png|webp|jpe?g)$/.test(tile['asset_id'])||seen.has(tile['asset_id']))return false;
    const rect=tile['rect'];
    if(!Array.isArray(rect)||rect.length!==4||!rect.every(n=>finite(n,0,1)))return false;
    const [x,y,w,h]=rect;
    if(w<=0||h<=0||x+w>1+1e-8||y+h>1+1e-8||
      rects.some(([a,b,c,d])=>Math.min(x+w,a+c)-Math.max(x,a)>1e-8&&Math.min(y+h,b+d)-Math.max(y,b)>1e-8))return false;
    seen.add(tile['asset_id']);rects.push(rect);area+=w*h;
  }
  return Math.abs(area-1)<=1e-8;
}
export function isRallyMaterial(v:unknown):v is RallyMaterial{
  return object(v)&&Object.keys(v).every(k=>['texture_asset_id','meters','role'].includes(k))&&text(v['texture_asset_id'],255)&&/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(png|webp|jpe?g)$/.test(v['texture_asset_id'])&&finite(v['meters'],.25,24)&&(v['role']===undefined||v['role']==='texture'||v['role']==='background');
}
const identifier = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,63}$/.test(v) && !['__proto__','constructor','prototype'].includes(v);
export const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));
const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const dot = (a: Point,b: Point): number => a.x*b.x+a.y*b.y;
const minus = (a: Point,b: Point): Point => ({x:a.x-b.x,y:a.y-b.y});
const cross = (a: Point,b: Point): number => a.x*b.y-a.y*b.x;
const plus = (a: Point,b: Point,s: number): Point => ({x:a.x+b.x*s,y:a.y+b.y*s});
const normalize = (a: Point): Point => { const length=Math.hypot(a.x,a.y)||1;return {x:a.x/length,y:a.y/length}; };
const angleDiff = (a: number,b: number): number => Math.atan2(Math.sin(a-b),Math.cos(a-b));
export const carVehicle = (c: RallyConfig, state: RaceState, i: number): Vehicle => c.vehicles[i === 0 ? state.vehicle : (state.vehicle+i)%c.vehicles.length];
/** Race opponents enter the same motor class as the chosen vehicle. The distinct
 * cars retain their braking, steering, grip and mass. No position- or time-based boosts. */
export function raceVehicle(c:RallyConfig,state:RaceState,i:number):Vehicle {
  const own=carVehicle(c,state,i),selected=c.vehicles[state.vehicle];
  return i>0&&c.mode==='race'?{...own,speed:selected.speed,acceleration:selected.acceleration}:own;
}
function closest(p: Point, a: Point, b: Point): Point {
  const d=minus(b,a), t=clamp(dot(minus(p,a),d)/dot(d,d),0,1);
  return plus(a,d,t);
}
const segDistance = (p: Point,a: Point,b: Point): number => distance(p,closest(p,a,b));
function intersects(a: Point,b: Point,c: Point,d: Point): boolean {
  const ab=minus(b,a),cd=minus(d,c),ac=minus(c,a),den=cross(ab,cd);
  if(Math.abs(den)<1e-8)return false;
  const t=cross(ac,cd)/den,u=cross(ac,ab)/den;
  return t>=0&&t<=1&&u>=0&&u<=1;
}
export function trackDistance(track:Track,p:Point):number {
  return Math.min(...track.points.map((a,i)=>segDistance(p,a,track.points[(i+1)%track.points.length])));
}
export function makeTrack(config:RallyConfig):Track {
  const points=config.waypoints;
  const gates=points.map((a,i)=>{
    const b=points[(i+1)%points.length];
    return {center:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},direction:normalize(minus(b,a))};
  });
  return {config,points,gates,length:points.reduce((sum,a,i)=>sum+distance(a,points[(i+1)%points.length]),0)};
}
function inCourse(raw:unknown,width:number,height:number,margin=0):raw is Point {
  return object(raw)&&finite(raw['x'],margin,width-margin)&&finite(raw['y'],margin,height-margin);
}
/** Reject degenerate, self-crossing and overlapping lanes; hazards cannot obstruct the gates. */
export function isRallyConfig(raw:unknown):raw is RallyConfig {
  if(!object(raw)||!isControlArt(raw['control_art'])||(raw['physics_profile']!==undefined&&raw['physics_profile']!==RIGID_PROFILE))return false;
  const {id,title,mode,width,height,road_width:road,waypoints,laps,opponents,time_limit:limit,vehicles,obstacles,ramps,scenery,theme,target_ms,ai_skill,background,surface_zones,music_asset_id}=raw;
  if(!identifier(id)||!text(title)||!['training','time_trial','race'].some(m=>m===mode)||!integer(width,30,240)||!integer(height,30,240)||
     !finite(road,6,14)||!integer(laps,1,9)||!integer(opponents,0,3)||((mode==='race')!==(opponents>0))||
     !integer(limit,30,raw['physics_profile']===RIGID_PROFILE?MAX_RIGID_TICKS/60:900)||!Array.isArray(waypoints)||waypoints.length<4||waypoints.length>24||
     !waypoints.every(p=>inCourse(p,width,height,road/2+3))||!Array.isArray(vehicles)||vehicles.length<1||vehicles.length>4||
     (music_asset_id!==undefined&&!text(music_asset_id,200))||
     (theme!==undefined&&!['garden','workbench','courtyard'].some(t=>t===theme))||
     (target_ms!==undefined&&!integer(target_ms,1000,limit*1000))||
     (ai_skill!==undefined&&!finite(ai_skill,.5,1))||(background!==undefined&&!text(background,255)))return false;
  if(raw['background_mode']!==undefined&&(raw['background_mode']!=='course'||!text(background,255))||
     raw['background_mirror_x']!==undefined&&(raw['background_mode']!=='course'||typeof raw['background_mirror_x']!=='boolean'))return false;
  for(const field of ['background_base_tiles','background_detail_tiles'] as const){
    const tiles=raw[field];
    if(tiles!==undefined&&(raw['background_mode']!=='course'||!isRallyDetailTiles(tiles)||tiles.some(t=>t.asset_id===background)))return false;
  }
  if(['ground_texture','road_texture','edge_texture','ramp_texture'].some(k=>raw[k]!==undefined&&!isRallyMaterial(raw[k]))||
     raw['edge_style']!==undefined&&!['curbs','natural'].includes(String(raw['edge_style']))||raw['lane_markings']!==undefined&&!['classic','subtle','none'].includes(String(raw['lane_markings'])))return false;
  const points=waypoints as Point[], n=points.length;
  for(let i=0;i<n;i++){
    const a=points[i],b=points[(i+1)%n],c=points[(i+2)%n];
    if(distance(a,b)<Math.max(14,road+6)||dot(normalize(minus(b,a)),normalize(minus(c,b)))<-.68)return false;
    for(let j=i+2;j<n;j++){
      if(i===0&&j===n-1)continue;
      const d=points[j],e=points[(j+1)%n];
      if(intersects(a,b,d,e)||Math.min(segDistance(a,d,e),segDistance(b,d,e),segDistance(d,a,b),segDistance(e,a,b))<road+2)return false;
    }
  }
  const track=makeTrack(raw as unknown as RallyConfig);
  if(track.length*laps/18>limit-3)return false;
  const ids=new Set<string>();
  for(const v of vehicles){
    if(!object(v)||!identifier(v['id'])||ids.has(v['id'])||!text(v['name'],60)||
      !finite(v['speed'],7,18)||!finite(v['acceleration'],3,12)||!finite(v['brake'],6,18)||
      !finite(v['steering'],1.4,3.8)||!finite(v['grip'],2,12)||!finite(v['mass'],.65,2)||
      typeof v['color']!=='string'||!/^#[0-9a-fA-F]{6}$/.test(v['color'])||
      (['rally_body_sprite','rally_tire_sprite','rally_suspension_sprite'].some(k=>v[k]!==undefined&&!text(v[k],255)))||
      ((v['rally_body_sprite']!==undefined)!==(v['rally_tire_sprite']!==undefined))||
      (v['sprite']!==undefined&&!text(v['sprite'],255))||(v['race_sprite']!==undefined&&!text(v['race_sprite'],255))||(v['sound_profile']!==undefined&&!isVehicleSoundProfile(v['sound_profile'])))return false;
    ids.add(v['id']);
  }
  if(track.length*laps/Math.min(...vehicles.map(v=>Number(v.speed)))>limit-3)return false;
  if(obstacles!==undefined&&(!Array.isArray(obstacles)||obstacles.length>30||obstacles.some(o=>
    !object(o)||!inCourse(o,width,height)||!finite(o['radius'],.6,Math.min(road/2-1.6,3))||!finite(o['height'],.4,4)||!text(o['label'],60)||
    (o['sprite']!==undefined&&!text(o['sprite'],255))||track.gates.some(g=>distance(g.center,o)<Number(o['radius'])+3.8)||
    // Soft small props may occupy the road; hard hazards keep the centre free.
    (o['soft']!==undefined&&typeof o['soft']!=='boolean')||
    (o['soft']===true?Number(o['radius'])>1.4||Number(o['height'])>1.5||o['period']!==undefined||
      !text(o['sprite'],255)||trackDistance(track,o)>road/2:
      trackDistance(track,o)<Number(o['radius'])+1.1)||
    (o['period']===undefined?(o['active']!==undefined||o['phase']!==undefined):
      !integer(o['period'],120,1800)||!integer(o['active'],30,Number(o['period'])-30)||
      (o['phase']!==undefined&&!integer(o['phase'],0,Number(o['period'])-1))))))return false;
  if(ramps!==undefined&&(!Array.isArray(ramps)||ramps.length>16||ramps.some(r=>
    !object(r)||!inCourse(r,width,height)||!finite(r['radius'],1,4)||!finite(r['impulse'],2,7)||(r['sprite']!==undefined&&!text(r['sprite'],255))||
    trackDistance(track,r)>road/2-1)))return false;
  if(raw['suspension_profile']!==undefined && (raw['physics_profile']!==RIGID_PROFILE || raw['suspension_profile']!=='trail-v1'))return false;
  if(raw['terrain_patches']!==undefined){
    const patches=raw['terrain_patches'];
    if(raw['physics_profile']!==RIGID_PROFILE||!Array.isArray(patches)||patches.length<1||patches.length>16)return false;
    const seen:TerrainPatch[]=[];
    for(const p of patches){
      if(!object(p)||Object.keys(p).length!==5||!inCourse(p,width,height)||!finite(p['radius'],1.2,3)||
        !finite(p['height'],-.12,.24)||Math.abs(Number(p['height']))<.05||
        !text(p['sprite'],255)||!/^[-A-Za-z0-9_][-A-Za-z0-9_.]*\.(png|webp)$/iu.test(String(p['sprite']))||
        trackDistance(track,p)+Number(p['radius'])>road/2-.15||
        seen.some(q=>distance(q,p)<q.radius+Number(p['radius']))||
        (ramps??[]).some(r=>distance(r,p)<r.radius+Number(p['radius']))||
        (obstacles??[]).some(o=>distance(o,p)<o.radius+Number(p['radius'])+.5))return false;
      seen.push(p as unknown as TerrainPatch);
    }
  }
  if(surface_zones!==undefined){
    if(!Array.isArray(surface_zones)||surface_zones.length>20)return false;
    const zones:SurfaceZone[]=[];
    for(const z of surface_zones){
      if(!object(z)||!inCourse(z,width,height)||!finite(z['radius'],1.2,Math.min(5,road/2))||
        !['mud','ice','boost'].some(k=>k===z['kind'])||trackDistance(track,z)>road/2-1)return false;
      const zone=z as unknown as SurfaceZone;
      if(zones.some(other=>distance(other,zone)<other.radius+zone.radius))return false;
      zones.push(zone);
    }
  }
  if(raw['solid_edges']!==undefined&&typeof raw['solid_edges']!=='boolean')return false;
  if(raw['pickups']!==undefined){
    const pickups=raw['pickups'];
    if(!Array.isArray(pickups)||pickups.length>16)return false;
    const previous:ArcadePickup[]=[];
    for(const p of pickups){
      if(!object(p)||Object.keys(p).some(k=>!['x','y','kind','radius','duration_ticks','respawn_ticks','sprite'].includes(k))||
        !inCourse(p,width,height)||!['boost','shield','slow'].includes(String(p['kind']))||!finite(p['radius'],.7,2)||
        !integer(p['duration_ticks'],30,300)||!integer(p['respawn_ticks'],120,1800)||!text(p['sprite'],255)||
        !/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:png|webp|jpe?g)$/.test(p['sprite'])||
        trackDistance(track,p)>road/2-1||track.gates.some(g=>distance(g.center,p)<2+Number(p['radius'])))return false;
      const pickup=p as unknown as ArcadePickup;
      if(previous.some(other=>distance(other,pickup)<other.radius+pickup.radius)||
        (Array.isArray(obstacles)&&obstacles.some(o=>distance(o,pickup)<o.radius+pickup.radius+RADIUS)))return false;
      previous.push(pickup);
    }
  }
  if(scenery!==undefined&&(!Array.isArray(scenery)||scenery.length>80||scenery.some(s=>
    !object(s)||!inCourse(s,width,height)||!text(s['sprite'],255)||!finite(s['size'],1,16))))return false;
  return true;
}
/** Authored surface zones feed the same driver physics for all cars. */
export function surfaceAt(track:Track,point:Point):SurfaceKind|undefined{
  const zone=track.config.surface_zones?.find(zone=>distance(zone,point)<=zone.radius);
  return zone&&trackDistance(track,point)<=track.config.road_width/2?zone.kind:undefined;
}
export function hazardActive(o:Obstacle,tick:number):boolean {
  return o.period===undefined||(tick+(o.phase??0))%o.period<(o.active??o.period);
}
export function startRace(track:Track,vehicle:number,assisted=false):RaceState {
  return track.config.physics_profile===RIGID_PROFILE?startRigidRace(track,vehicle,assisted):startRaceLegacy(track,vehicle,assisted);
}
export function startRaceLegacy(track:Track,vehicle:number,assisted=false):RaceState {
  const gate=track.gates[0], direction=gate.direction, side={x:-direction.y,y:direction.x};
  const cars=Array.from({length:track.config.opponents+1},(_,i):Car=>{
    const spawn=plus(plus(gate.center,direction,-3.3-Math.floor(i/2)*2.65),side,i===0?0:(i%2===0?-1.65:1.65));
    return {...spawn,angle:Math.atan2(direction.y,direction.x),vx:0,vy:0,z:0,vz:0,crossed:0,lapStart:0,bestLap:0,finish:0,collisions:0,hit:0,ramp:-1};
  });
  return {ticks:0,vehicle,cars,result:'running',...(assisted?{assistLane:1 as const}:{}),...(track.config.pickups?.length?{arcade:initialArcade(track,cars.length)}:{})};
}
export function forwardGate(before:Point,after:Point,gate:Gate,road:number):boolean {
  const a=dot(minus(before,gate.center),gate.direction), b=dot(minus(after,gate.center),gate.direction);
  if(a>=0||b<0||b-a<1e-9)return false;
  const at=plus(before,minus(after,before),-a/(b-a));
  return Math.abs(cross(minus(at,gate.center),gate.direction))<=road/2-.2;
}
export function lapsDone(track:Track,car:Car):number {return Math.max(0,Math.floor((car.crossed-1)/track.gates.length));}
export function rank(track:Track,state:RaceState,index=0):number {
  const me=state.cars[index], next=(c:Car)=>distance(c,track.gates[c.crossed%track.gates.length].center);
  return 1+state.cars.filter((c,i)=>i!==index&&
    (c.finish?(me.finish?c.finish<me.finish||(c.finish===me.finish&&i<index):true):
      !me.finish&&(c.crossed>me.crossed||(c.crossed===me.crossed&&next(c)<next(me))))).length;
}
export function aiInput(track:Track,c:Car,vehicle:Vehicle,index:number,assistLane?:RallyLane,traffic?:readonly Car[],tick=0):DriverInput {
  const n=track.gates.length, next=c.crossed%n, gate=track.gates[next], a=track.points[next],b=track.points[(next+1)%n];
  const toward=gate.direction, speed=Math.hypot(c.vx,c.vy), relative=dot(minus(c,gate.center),toward);
  const approach = relative > 1 || (relative>-.5&&Math.abs(cross(minus(c,gate.center),toward))>track.config.road_width/2-1);
  // Follow half of the previous segment, the bend, and the expected segment.
  // Pursuing a fixed waypoint at RC racing speed causes late 90-degree turns and
  // repeated impact/reverse loops. Look ahead on this local polyline instead.
  const previous=track.gates[(next+n-1)%n], incoming=previous.direction;
  const projected=closest(c,a,b), behind=c.crossed>0&&dot(minus(c,a),incoming)<-.3;
  const previousProjection=closest(c,previous.center,a);
  let target=approach?plus(gate.center,toward,-3):gate.center;
  let tangent=toward;
  if(!approach){
    const look=clamp(2.5+speed*.33,3,7);
    if(behind&&distance(c,previousProjection)<=distance(c,projected)+.6){
      const remaining=distance(previousProjection,a);
      if(look<remaining){target=plus(previousProjection,incoming,look);tangent=incoming;}
      else{target=plus(a,toward,Math.min(distance(a,gate.center),look-remaining));tangent=normalize({x:incoming.x+toward.x,y:incoming.y+toward.y});}
    }else{
      const ahead=dot(minus(projected,gate.center),toward)+look;
      target=plus(gate.center,toward,clamp(ahead,-distance(a,gate.center),Math.min(3,distance(gate.center,b))));
    }
  }
  const recovering=trackDistance(track,c)>track.config.road_width/2-.15;
  if(recovering){
    const from=track.points[(next+n-1)%n],nearPrevious=closest(c,from,a),nearCurrent=closest(c,a,b);
    target=distance(c,nearPrevious)<distance(c,nearCurrent)?nearPrevious:nearCurrent;
  }
  // Only the optional player-assist uses the three actual road-centred offsets.
  // Interpolate the corner-normal when aiming at a waypoint rather than teleporting.
  if(!recovering&&assistLane!==undefined&&assistLane!==1){
    const cornerFactor=clamp(Math.min(distance(c,a),distance(c,b))/8,.35,1);
    const lateral=track.config.road_width/3*(assistLane-1)*cornerFactor;
    target=plus(target,{x:-tangent.y,y:tangent.x},lateral);
  }
  // Bots may pass slow or stopped cars on a clear part of the authored road. This is
  // local traffic awareness, not rank-dependent acceleration or rubber-banding.
  let trafficPace=Infinity;
  if(traffic&&assistLane===undefined&&!approach&&!recovering&&distance(c,a)>2.0&&distance(c,b)>2.0){
    const normal={x:-toward.y,y:toward.x};
    const ahead=traffic.map((other,i)=>({other,i,along:dot(minus(other,c),toward),across:dot(minus(other,c),normal)}))
      .filter(o=>o.i!==index&&Math.abs(o.other.z-c.z)<CAR_HEIGHT&&o.along>-.65&&o.along<Math.max(4.5,speed*.65)&&Math.abs(o.across)<CAR_BODY_WIDTH+.45)
      .sort((a,b)=>a.along-b.along||a.i-b.i)[0];
    if(ahead){
      const preferred=ahead.across>.25?-1:ahead.across<-.25?1:index%2===0?-1:1;
      const candidates=[preferred,-preferred].map(side=>plus(target,normal,side*Math.min(2.15,track.config.road_width*.24)));
      const clear=candidates.find(p=>trackDistance(track,p)<=track.config.road_width/2-RADIUS&&
        !(track.config.obstacles??[]).some(o=>!o.soft&&distance(p,o)<o.radius+RADIUS+.2)&&
        !traffic.some((o,i)=>i!==index&&i!==ahead.i&&Math.abs(o.z-c.z)<CAR_HEIGHT&&distance(p,o)<2));
      if(clear)target=clear;
      else trafficPace=Math.max(2.5,Math.hypot(ahead.other.vx,ahead.other.vy)*.8);
      if(ahead.along<CAR_BODY_LENGTH&&Math.abs(ahead.across)<CAR_BODY_WIDTH*.75)trafficPace=Math.min(trafficPace,Math.max(2.8,Math.hypot(ahead.other.vx,ahead.other.vy)));
    }
  }
  // Route around an authored pylon/barrier before it becomes a repeated impact.
  // Local geometry, no teleporting off the road. Prefer the side toward its centre.
  const obstacle=(track.config.obstacles??[]).find(o=>!o.soft&&hazardActive(o,tick)&&c.z<o.height&&distance(c,o)<7&&
    segDistance(o,c,target)<o.radius+RADIUS+.48);
  if(obstacle){
    const normal={x:-toward.y,y:toward.x},clearance=obstacle.radius+RADIUS+.85;
    const side=dot(minus(obstacle,projected),normal)>0?-1:1;
    const choices=[side,-side].map(sign=>plus(plus(obstacle,normal,sign*clearance),toward,-clearance*.68));
    const route=choices.find(p=>trackDistance(track,p)<=track.config.road_width/2-RADIUS&&
      segDistance(obstacle,c,p)>=Math.min(distance(c,obstacle)-.02,obstacle.radius+RADIUS+.05));
    if(route){target=route;trafficPace=Math.min(trafficPace,Math.max(6,vehicle.speed*.64));}
  }
  const vector=minus(target,c), heading=Math.atan2(vector.y,vector.x), error=angleDiff(heading,c.angle);
  // Authored .5–1 maps to genuinely competitive beginner–expert pace. Player lane
  // assist follows the selected vehicle's full capabilities, independent of bot difficulty.
  const authored=track.config.ai_skill??.84;
  const skill=assistLane!==undefined?.99:(.85+.25*(authored-.5))*(1-((index-1)%3)*.015);
  const desired=clamp(vehicle.speed*skill*(1-Math.min(.60,Math.abs(error)*.20)),3.1,vehicle.speed);
  // Slow as the approaching bend comes into view. Same throttle/brakes as the player.
  const turn=clamp(dot(incoming,toward),-1,1);
  const bendDistance=behind?distance(c,a):Infinity;
  const bendPace=vehicle.speed*(.72+.28*Math.max(0,turn))*Math.min(1,.80+.023*vehicle.grip);
  const brakingPace=Math.sqrt(bendPace*bendPace+2*vehicle.brake*Math.max(0,bendDistance-2));
  const basePace=Math.min(desired,brakingPace);
  const surface=surfaceAt(track,c);
  const safePace=recovering?Math.min(basePace,5.5):assistLane!==undefined&&assistLane!==1&&distance(c,a)<5?Math.min(basePace,vehicle.speed*.76):basePace;
  const pace=Math.min(trafficPace,surface==='ice'?safePace*.65:surface==='mud'?Math.min(safePace,vehicle.speed*.57):safePace);
  const steer=clamp(error*1.6,-1,1);
  // When pinned facing a wall or an active obstacle, reverse while pointing
  // toward the road instead of continuing to push the same blocked face.
  const front=plus(c,{x:Math.cos(c.angle),y:Math.sin(c.angle)},.55);
  const blockedAhead=!legalCorrection(track,c,front,tick);
  if(c.hit>0&&speed<2&&blockedAhead)return {steer:Math.abs(steer)>.1?-steer:index%2===0?-.8:.8,throttle:0,brake:1,drift:false};
  return {steer,throttle:speed<pace?1:0,brake:speed>pace+1.5?.7:0,drift:false};
}
export function drive(track:Track,car:Car,v:Vehicle,input:DriverInput,tick:number,deferProgress=false,shielded=false):Car {
  if(car.finish&&!deferProgress)return car;
  const {crossed,lapStart,bestLap,finish}=car;
  let {x,y,angle,vx,vy,z,vz,collisions,hit,ramp}=car;
  let fx=Math.cos(angle),fy=Math.sin(angle);
  const long=vx*fx+vy*fy, lateral=-vx*fy+vy*fx;
  const onRoad=trackDistance(track,car)<=track.config.road_width/2;
  const air=z>.08;
  const surface=!air&&onRoad?surfaceAt(track,car):undefined;
  const throttle=clamp(input.throttle,0,1),brake=clamp(input.brake,0,1),steer=clamp(input.steer,-1,1);
  const traction=(air?.22:onRoad?1:.55)*(input.drift?.45:1)*(surface==='ice'?.34:surface==='mud'?.65:1);
  const steerFactor=clamp(Math.abs(long)/2.5,hit>0?.40:.22,1)*(long<-.1?-1:1);
  angle=(angle+steer*v.steering*steerFactor*DT*(air?.3:surface==='ice'?.78:1)+(TAU*2))%TAU;
  fx=Math.cos(angle);fy=Math.sin(angle);
  let speed=long + throttle*v.acceleration*DT*(air?.15:surface==='mud'?.65:surface==='boost'?1.5:1);
  if(surface==='boost'&&long>1&&brake===0)speed+=3*DT;
  if(brake>0)speed=speed>0?Math.max(0,speed-brake*v.brake*DT):Math.max(-3.5,speed-brake*v.acceleration*.45*DT);
  speed*=1-DT*(surface==='mud'?1.55:surface==='ice'?.32:surface==='boost'?.35:onRoad?.55:1.9);
  if(!throttle&&!brake)speed*=1-DT*.7;
  const cap=surface==='boost'?Math.min(18,v.speed*1.22):v.speed*(surface==='mud'?.57:onRoad?1:.44);
  speed=clamp(speed,-3.5,Math.max(cap,long-DT*v.brake));
  const slide=(lateral*Math.cos(angleDiff(angle,car.angle))-long*Math.sin(angleDiff(angle,car.angle)))*Math.max(0,1-v.grip*traction*DT);
  vx=fx*speed-fy*slide;vy=fy*speed+fx*slide;
  const magnitude=Math.hypot(vx,vy);
  if(magnitude>18){vx*=18/magnitude;vy*=18/magnitude;}
  const rampIndex=(track.config.ramps??[]).findIndex(r=>distance(car,r)<=r.radius);
  if(rampIndex>=0&&ramp!==rampIndex&&z<=.05&&speed>3){vz=track.config.ramps![rampIndex].impulse*(.9+.1/v.mass);}
  ramp=rampIndex;
  z=Math.max(0,z+vz*DT);vz=z>0?vz-12*DT:0;
  let next={x:x+vx*DT,y:y+vy*DT};
  const mapOutside=next.x<RADIUS||next.y<RADIUS||next.x>track.config.width-RADIUS||next.y>track.config.height-RADIUS;
  const roadOutside=trackDistance(track,next)>roadBound(track);
  let railSlide=false;
  if(track.config.solid_edges&&roadOutside&&!mapOutside){
    const near=track.points.map((a,i)=>closest(next,a,track.points[(i+1)%track.points.length]))
      .sort((a,b)=>distance(next,a)-distance(next,b))[0];
    const outward=normalize(minus(next,near)),safe=plus(near,outward,roadBound(track)-.005);
    if(legalCorrection(track,{...car,z},safe,tick)){
      const normalSpeed=dot({x:vx,y:vy},outward);
      if(normalSpeed>0){vx-=outward.x*normalSpeed*1.16;vy-=outward.y*normalSpeed*1.16;}
      next=safe;railSlide=true;
      if(normalSpeed>1&&hit===0&&!shielded){collisions++;hit=30;}
    }
  }
  const blocked=(track.config.obstacles??[]).some(o=>!o.soft&&hazardActive(o,tick)&&z<o.height&&distance(next,o)<o.radius+RADIUS&&distance(next,o)<distance(car,o));
  if(mapOutside||roadOutside&&!railSlide||blocked){
    next={x,y};vx*= -.24/v.mass;vy*= -.24/v.mass;
    if(hit===0&&!shielded){collisions++;hit=30;}
  }
  x=next.x;y=next.y;
  const moved={x,y,angle,vx,vy,z,vz,crossed,lapStart,bestLap,finish,collisions,hit:Math.max(0,hit-1),ramp};
  return deferProgress?moved:raceProgress(track,car,moved,tick);
}
/** Evaluate checkpoint and lap progress once, after accepted world and car contact motion. */
export function raceProgress(track:Track,before:Car,after:Car,tick:number):Car {
  if(before.finish)return after;
  let {crossed,lapStart,bestLap,finish}=before;
  const gate=track.gates[crossed%track.gates.length];
  if(forwardGate(before,after,gate,track.config.road_width)){
    crossed++;
    if(crossed===1)lapStart=tick;
    else if((crossed-1)%track.gates.length===0){
      const lap=tick-lapStart;bestLap=bestLap?Math.min(bestLap,lap):lap;lapStart=tick;
      if(lapsDone(track,{...before,crossed})>=track.config.laps)finish=tick;
    }
  }
  return {...after,crossed,lapStart,bestLap,finish};
}
function chassisPoint(c:Car,offset:number):Point{
  return {x:c.x+Math.cos(c.angle)*offset,y:c.y+Math.sin(c.angle)*offset};
}
function carAt(a:Car,b:Car,t:number):Car{
  const p=plus(a,minus(b,a),t);
  return {...b,...p,angle:(a.angle+angleDiff(b.angle,a.angle)*t+TAU)%TAU,z:a.z+(b.z-a.z)*t};
}
/** Earliest time of contact between any chassis circles. Swept relative movement
 * avoids tunnelling even when the cars approach head-on or pass on a shallow angle. */
function sweptContact(a0:Car,a1:Car,b0:Car,b1:Car):number{
  let earliest=Infinity;
  for(const ao of CHASSIS_OFFSETS)for(const bo of CHASSIS_OFFSETS){
    const from=minus(chassisPoint(b0,bo),chassisPoint(a0,ao));
    const to=minus(chassisPoint(b1,bo),chassisPoint(a1,ao));
    const delta=minus(to,from),c=dot(from,from)-4*CAR_CONTACT_RADIUS*CAR_CONTACT_RADIUS;
    const h=dot(delta,delta),g=dot(from,delta);
    if(c<=0){if(g<0&&Math.abs(a0.z-b0.z)<CAR_HEIGHT)earliest=0;continue;}
    const disc=g*g-h*c;
    if(h<1e-12||g>=0||disc<0)continue;
    const t=(-g-Math.sqrt(disc))/h;
    if(t>=0&&t<=1&&Math.abs((a0.z+(a1.z-a0.z)*t)-(b0.z+(b1.z-b0.z)*t))<CAR_HEIGHT)earliest=Math.min(earliest,t);
  }
  return earliest;
}
function contact(a:Car,b:Car,i:number,j:number):{normal:Point;depth:number}|null{
  if(Math.abs(a.z-b.z)>=CAR_HEIGHT)return null;
  let best:{normal:Point;depth:number}|null=null;
  for(const ao of CHASSIS_OFFSETS)for(const bo of CHASSIS_OFFSETS){
    const delta=minus(chassisPoint(b,bo),chassisPoint(a,ao)),d=Math.hypot(delta.x,delta.y);
    const depth=2*CAR_CONTACT_RADIUS-d;
    if(depth<-CAR_SKIN||best&&depth<=best.depth)continue;
    // Coincident legacy/restored positions: choose deterministic lateral separation,
    // never randomness or a direction derived from the camera.
    const normal=d>1e-7?{x:delta.x/d,y:delta.y/d}:{x:-Math.sin(a.angle)*(i<j?1:-1),y:Math.cos(a.angle)*(i<j?1:-1)};
    best={normal,depth};
  }
  return best;
}
function roadBound(track:Track):number{return track.config.road_width/2+(track.config.solid_edges?0:1.7)-RADIUS;}
function legalCorrection(track:Track,c:Car,p:Point,tick:number):boolean{
  return p.x>=RADIUS&&p.y>=RADIUS&&p.x<=track.config.width-RADIUS&&p.y<=track.config.height-RADIUS&&
    trackDistance(track,p)<=roadBound(track)+1e-7&&
    !(track.config.obstacles??[]).some(o=>!o.soft&&hazardActive(o,tick)&&c.z<o.height&&distance(p,o)<o.radius+RADIUS&&distance(p,o)<distance(c,o));
}
function movedWithinBounds(track:Track,c:Car,normal:Point,amount:number,tick:number):Car{
  if(!amount)return c;
  const desired=plus(c,normal,amount);
  if(legalCorrection(track,c,desired,tick))return {...c,...desired};
  // If a wall/hazard blocks separation, keep the maximum legal displacement.
  let lo=0,hi=1;
  for(let n=0;n<8;n++){const m=(lo+hi)/2;if(legalCorrection(track,c,plus(c,normal,amount*m),tick))lo=m;else hi=m;}
  return {...c,...plus(c,normal,amount*lo)};
}
function boundedVelocity(c:Car,vx:number,vy:number):Car{
  const speed=Math.hypot(vx,vy),factor=speed>18?18/speed:1;
  return {...c,vx:vx*factor,vy:vy*factor};
}
function impact(c:Car):Car{
  return c.hit>0||c.finish?c:{...c,hit:29,collisions:c.collisions+1};
}
/** Resolve only the normal approach and modest tangential friction. Keep common
 * forward momentum, especially when two cars are already rubbing side-by-side. */
function contactImpulse(track:Track,previous:RaceState,a:Car,b:Car,normal:Point,i:number,j:number,tick:number):[Car,Car,number,number] {
  const shieldA=arcadeActive(previous,i,'shield',tick),shieldB=arcadeActive(previous,j,'shield',tick);
  const wa=1/(carVehicle(track.config,previous,i).mass*(shieldA?1.6:1)),wb=1/(carVehicle(track.config,previous,j).mass*(shieldB?1.6:1));
  const denom=wa+wb,relative=minus({x:b.vx,y:b.vy},{x:a.vx,y:a.vy}),normalSpeed=dot(relative,normal);
  if(normalSpeed<-.01){
    const impulse=-(1+CAR_RESTITUTION)*normalSpeed/denom,tangent={x:-normal.y,y:normal.x};
    const friction=clamp(-dot(relative,tangent)/denom,-impulse*.18,impulse*.18);
    const ix=normal.x*impulse+tangent.x*friction,iy=normal.y*impulse+tangent.y*friction;
    a=boundedVelocity(a,a.vx-ix*wa,a.vy-iy*wa);b=boundedVelocity(b,b.vx+ix*wb,b.vy+iy*wb);
    if(normalSpeed<-1){if(!shieldA)a=impact(a);if(!shieldB)b=impact(b);}
  }
  return [a,b,wa,wb];
}
function advanceContactRemainder(track:Track,c:Car,t:number,tick:number):Car {
  const speed=Math.hypot(c.vx,c.vy);
  return speed>1e-8?movedWithinBounds(track,c,{x:c.vx/speed,y:c.vy/speed},speed*DT*(1-t),tick):c;
}
/** Resolve symmetric player/bot and bot/bot contact with ordinary masses and
 * small restitution. Finished cars clear the finish line under normal physics. No rank boosts. */
export function resolveVehicleCollisions(track:Track,previous:RaceState,predicted:readonly Car[],tick:number):Car[]{
  const cars=[...predicted];
  if(cars.length<2)return cars;
  // Ordinary endpoint contact is solved below without throwing away common
  // motion. A zero-time sweep used to rewind both rubbing cars to their previous
  // positions forever even at 12 m/s. Only a genuine between-tick contact that
  // would otherwise end separated needs the time-of-impact path; integrate the
  // remaining fraction after applying the impulse, rather than freezing both.
  const swept:{i:number;j:number;t:number}[]=[];
  for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){
    if(contact(cars[i],cars[j],i,j))continue;
    const t=sweptContact(previous.cars[i],cars[i],previous.cars[j],cars[j]);
    if(Number.isFinite(t))swept.push({i,j,t});
  }
  swept.sort((a,b)=>a.t-b.t||a.i-b.i||a.j-b.j);
  for(const {i,j,t} of swept){
    const a=carAt(previous.cars[i],cars[i],t),b=carAt(previous.cars[j],cars[j],t),hit=contact(a,b,i,j);
    if(!hit)continue;
    const relative=dot(minus({x:b.vx,y:b.vy},{x:a.vx,y:a.vy}),hit.normal);
    if(relative>=-.01)continue;
    const [ra,rb]=contactImpulse(track,previous,a,b,hit.normal,i,j,tick);
    cars[i]=advanceContactRemainder(track,ra,t,tick);cars[j]=advanceContactRemainder(track,rb,t,tick);
  }
  // Iterating the small (max four cars) contact set also separates overlapping
  // older savegames, and redistributes a correction when one chassis hits a wall.
  for(let pass=0;pass<6;pass++){
    let adjusted=false;
    for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){
      let a=cars[i],b=cars[j];
      const hit=contact(a,b,i,j);if(!hit)continue;
      const {normal,depth}=hit;
      const [ra,rb,wa,wb]=contactImpulse(track,previous,a,b,normal,i,j,tick);
      a=ra;b=rb;const denom=wa+wb;
      if(depth>0){
        const amount=depth+CAR_SKIN;
        const a0=a,b0=b;
        a=movedWithinBounds(track,a,normal,-amount*wa/denom,tick);
        b=movedWithinBounds(track,b,normal,amount*wb/denom,tick);
        const remaining=amount-distance(a,a0)-distance(b,b0);
        if(remaining>1e-5){
          a=movedWithinBounds(track,a,normal,-remaining,tick);
          const rest=Math.max(0,amount-distance(a,a0)-distance(b,b0));
          b=movedWithinBounds(track,b,normal,rest,tick);
        }
        adjusted=adjusted||distance(a,a0)+distance(b,b0)>1e-6;
      }
      cars[i]=a;cars[j]=b;
    }
    if(!adjusted)break;
  }
  return cars;
}
function initialArcade(track:Track,cars:number):ArcadeState{
  return {readyAt:(track.config.pickups??[]).map(()=>0),effects:Array.from({length:cars},()=>({boostUntil:0,shieldUntil:0,slowUntil:0}))};
}
export function pickupReady(state:RaceState,index:number):boolean{return (state.arcade?.readyAt[index]??0)<=state.ticks}
export function arcadeActive(state:RaceState,index:number,kind:ArcadeKind,tick=state.ticks):boolean{
  const e=state.arcade?.effects[index];return !!e&&e[kind==='boost'?'boostUntil':kind==='shield'?'shieldUntil':'slowUntil']>tick;
}
export function arcadeVehicle(state:RaceState,vehicle:Vehicle,index:number,tick:number):Vehicle{
  if(arcadeActive(state,index,'slow',tick))return {...vehicle,speed:Math.max(3,vehicle.speed*.65),acceleration:vehicle.acceleration*.76};
  if(arcadeActive(state,index,'boost',tick))return {...vehicle,speed:Math.min(18,vehicle.speed*1.22),acceleration:vehicle.acceleration*1.33};
  return vehicle;
}
/** Collect after accepted movement; ties resolve by closest swept distance then car index.
 * A slow pickup temporarily slows nearby rivals, unless their shield is active. */
export function collectArcade(track:Track,state:RaceState,cars:readonly Car[],tick:number):ArcadeState | undefined{
  const pickups=track.config.pickups;if(!pickups?.length)return undefined;
  const before=state.arcade??initialArcade(track,cars.length),readyAt=[...before.readyAt],effects=before.effects.map(e=>({...e}));
  pickups.forEach((p,index)=>{
    if(readyAt[index]>tick)return;
    const winner=cars.map((car,i)=>({car,i,d:distance(state.cars[i],car)<1e-8?distance(p,car):segDistance(p,state.cars[i],car)}))
      .filter(x=>!x.car.finish&&x.car.z<CAR_HEIGHT&&x.d<=p.radius+RADIUS)
      .sort((a,b)=>a.d-b.d||a.i-b.i)[0];
    if(!winner)return;
    readyAt[index]=tick+p.respawn_ticks;
    const e=effects[winner.i],until=tick+p.duration_ticks;
    if(p.kind==='boost')e.boostUntil=Math.max(e.boostUntil,until);
    if(p.kind==='shield'){e.shieldUntil=Math.max(e.shieldUntil,until);e.slowUntil=0;}
    if(p.kind==='slow')cars.forEach((rival,i)=>{
      if(i!==winner.i&&!rival.finish&&distance(rival,winner.car)<=10&&effects[i].shieldUntil<=tick)
        effects[i].slowUntil=Math.max(effects[i].slowUntil,until);
    });
  });
  return {readyAt,effects};
}
/** A lightweight cone reacts once, then becomes scenery until restart. The
 * winner uses swept chassis contact, not a second hard-obstacle physics system. */
function knockSoftObstacles(track:Track,state:RaceState,cars:Car[],tick:number):readonly KnockedObstacle[]|undefined{
  const obstacles=track.config.obstacles;if(!obstacles?.some(o=>o.soft))return undefined;
  const knocked=[...(state.knocked??[])],seen=new Set(knocked.map(o=>o.index)),slowed=new Set<number>();
  obstacles.forEach((o,index)=>{
    if(!o.soft||seen.has(index))return;
    const winner=cars.map((car,i)=>{
      const before=state.cars[i],moving=distance(before,car)>1e-7;
      const d=Math.min(...CHASSIS_OFFSETS.map(offset=>{
        const a={x:before.x+Math.cos(before.angle)*offset,y:before.y+Math.sin(before.angle)*offset};
        const b={x:car.x+Math.cos(car.angle)*offset,y:car.y+Math.sin(car.angle)*offset};
        return distance(a,b)>1e-8?segDistance(o,a,b):distance(o,b);
      }));
      return {car,i,d,moving};
    }).filter(x=>x.moving&&x.car.z<o.height&&x.d<=o.radius+RADIUS).sort((a,b)=>a.d-b.d||a.i-b.i)[0];
    if(!winner)return;
    const heading={x:Math.cos(winner.car.angle),y:Math.sin(winner.car.angle)},side={x:-heading.y,y:heading.x};
    const sign=dot(minus(o,winner.car),side)<0?-1:1;
    const shift=Math.min(2.4,1.35+o.radius*.5),margin=o.radius;
    const target=plus(plus(o,side,sign*shift),heading,.45);
    const round=(n:number)=>Math.round(n*1000)/1000;
    knocked.push({index,tick,x:round(clamp(target.x,Math.min(margin,o.x),Math.max(track.config.width-margin,o.x))),
      y:round(clamp(target.y,Math.min(margin,o.y),Math.max(track.config.height-margin,o.y)))});
    if(!slowed.has(winner.i)){cars[winner.i]={...winner.car,vx:winner.car.vx*.88,vy:winner.car.vy*.88};slowed.add(winner.i);}
    seen.add(index);
  });
  return knocked.length?knocked:undefined;
}
/** Finished opponents drive clear of the finish line and slow to a safe stop.
 * They retain their true finish tick/rank, and stay solid even after parking. */
export function finishInput(track:Track,c:Car,index:number):DriverInput{
  const gate=track.gates[0],d=gate.direction,n={x:-d.y,y:d.x};
  const park=plus(plus(gate.center,d,5.5+Math.floor(index/2)*2),n,(index%2===0?-1:1)*(track.config.road_width/2-1.25));
  const dist=distance(c,park),speed=Math.hypot(c.vx,c.vy),error=angleDiff(Math.atan2(park.y-c.y,park.x-c.x),c.angle);
  if(dist<1.25)return {steer:0,throttle:0,brake:speed>1?.8:0,drift:false};
  const pace=dist<2.8?2.1:Math.min(5.2,Math.max(1.7,4.2*(1-Math.abs(error)*.25)));
  return {steer:clamp(error*1.6,-1,1),throttle:speed<pace?1:0,brake:speed>pace+1?.75:0,drift:false};
}
export function stepRace(track:Track,state:RaceState,input:DriverInput):RaceState {
  if(state.result!=='running')return state;
  if(track.config.physics_profile===RIGID_PROFILE)return stepRigidRace(track,state,input);
  const tick=state.ticks+1;
  const lane=state.assistLane!==undefined?(isRallyLane(input.assistLane)?input.assistLane:state.assistLane):undefined;
  const predicted=state.cars.map((c,i)=>{
    const v=arcadeVehicle(state,raceVehicle(track.config,state,i),i,tick);
    return drive(track,c,v,c.finish?finishInput(track,c,i):i===0?(lane===undefined?input:aiInput(track,c,v,0,lane,state.cars,tick)):aiInput(track,c,v,i,undefined,state.cars,tick),tick,true,arcadeActive(state,i,'shield',tick));
  });
  const cars=resolveVehicleCollisions(track,state,predicted,tick).map((c,i)=>raceProgress(track,state.cars[i],c,tick));
  const knocked=knockSoftObstacles(track,state,cars,tick);
  const arcade=collectArcade(track,state,cars,tick);
  return {...state,ticks:tick,cars,...(lane!==undefined?{assistLane:lane}:{}),...(arcade?{arcade}:{}),...(knocked?{knocked}:{}),result:cars[0].finish?'finished':tick>=track.config.time_limit*60?'timeout':'running'};
}
/** Strict, bounded shared resume codec; never interpret arbitrary save fields. */
export function readRallySave(raw:string):RaceState|null {
  if(raw.length<2||raw.length>RIGID_SAVE_BYTES)return null;
  try{
    const s:unknown=JSON.parse(raw);
    if(!object(s)||!integer(s['ticks'],0,MAX_TICKS)||!integer(s['vehicle'],0,3)||
      !['running','finished','timeout'].some(r=>r===s['result'])||!Array.isArray(s['cars'])||s['cars'].length<1||s['cars'].length>4)return null;
    const rigid=Object.hasOwn(s,'rigid');
    if(rigid?!readRigidRallyReplay(s['rigid'],Number(s['ticks']),Object.hasOwn(s,'assistLane'))||Object.hasOwn(s,'knocked'):raw.length>5000)return null;
    const vmax=rigid?35:18;
    const keys=['x','y','angle','vx','vy','z','vz','crossed','lapStart','bestLap','finish','collisions','hit','ramp'];
    for(const c of s['cars']){
      if(!object(c)||Object.keys(c).length!==keys.length||keys.some(k=>!Object.hasOwn(c,k))||
        !finite(c['x'],0,240)||!finite(c['y'],0,240)||!finite(c['angle'],-Math.PI,TAU)||
        !finite(c['vx'],-vmax,vmax)||!finite(c['vy'],-vmax,vmax)||!finite(c['z'],0,7)||!finite(c['vz'],-15,10)||
        !integer(c['crossed'],0,217)||!integer(c['lapStart'],0,s['ticks'])||!integer(c['bestLap'],0,s['ticks'])||
        !integer(c['finish'],0,s['ticks'])||!integer(c['collisions'],0,s['ticks'])||!integer(c['hit'],0,30)||!integer(c['ramp'],-1,15))return null;
    }
    if(Object.hasOwn(s,'arcade')){
      const a=s['arcade'];if(!object(a)||Object.keys(a).length!==2||!Array.isArray(a['readyAt'])||a['readyAt'].length>16||
        !a['readyAt'].every(n=>integer(n,0,MAX_TICKS+1800))||!Array.isArray(a['effects'])||a['effects'].length!==s['cars'].length||
        !a['effects'].every(e=>object(e)&&Object.keys(e).length===3&&['boostUntil','shieldUntil','slowUntil'].every(k=>integer(e[k],0,MAX_TICKS+300))))return null;
    }
    if(Object.hasOwn(s,'knocked')){
      const knocked=s['knocked'],seen=new Set<number>();
      if(!Array.isArray(knocked)||knocked.length>30||!knocked.every(o=>{
        if(!object(o)||Object.keys(o).length!==4||!integer(o['index'],0,29)||seen.has(o['index'])||
          !integer(o['tick'],1,Number(s['ticks']))||!finite(o['x'],0,240)||!finite(o['y'],0,240))return false;
        seen.add(o['index']);return true;
      }))return null;
    }
    if(Object.keys(s).some(k=>!['ticks','vehicle','cars','result','assistLane','arcade','knocked','rigid'].includes(k))||
      (Object.hasOwn(s,'assistLane')&&!isRallyLane(s['assistLane'])))return null;
    const state=s as unknown as RaceState;
    if((state.result==='finished')!==!!state.cars[0].finish)return null;
    return state;
  }catch{return null;}
}
function raceEnvelope(track:Track,raw:string):RaceState|null {
  const s=readRallySave(raw),c=track.config;
  if(!s||s.vehicle>=c.vehicles.length||s.cars.length!==c.opponents+1||s.ticks>c.time_limit*60||
    (s.result==='timeout')!==(s.ticks===c.time_limit*60&&!s.cars[0].finish)||
    (s.arcade!==undefined&&s.arcade.readyAt.length!==(c.pickups?.length??0)))return null;
  return s;
}
export async function restoreRaceAsync(track:Track,raw:string,signal?:AbortSignal):Promise<RaceState|null>{
  if(track.config.physics_profile!==RIGID_PROFILE)return restoreRace(track,raw);
  const state=raceEnvelope(track,raw);
  return state?restoreRigidRaceAsync(track,state,signal):null;
}
export function restoreRace(track:Track,raw:string):RaceState|null {
  const s=raceEnvelope(track,raw),c=track.config;
  if(!s)return null;
  if(c.physics_profile===RIGID_PROFILE)return restoreRigidRace(track,s);
  if(s.rigid)return null;
  for(const hit of s.knocked??[]){
    const o=c.obstacles?.[hit.index];
    if(!o?.soft||hit.x>c.width||hit.y>c.height||distance(o,hit)>2.5)return null;
  }
  for(const car of s.cars){
    if(car.x>c.width||car.y>c.height||trackDistance(track,car)>(c.solid_edges?roadBound(track)+.02:c.road_width/2+1.7)||
      car.crossed>c.laps*track.gates.length+1||(lapsDone(track,car)===c.laps)!==!!car.finish||
      car.ramp>=(c.ramps??[]).length||car.bestLap>0&&car.crossed<=track.gates.length)return null;
  }
  return s;
}
