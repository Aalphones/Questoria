import {isControlArt,type ControlArt} from '../../../services/control-art';
import {isVehicleSoundProfile,type VehicleSoundProfile} from '../../../services/vehicle-audio.rules';
/** Authored closed courses and the shared fixed-step, two-dimensional RC simulation. */
export const DT = 1 / 60;
export const TICK_MS = 1000 / 60;
export const MAX_TICKS = 60 * 900;
const RADIUS = .62;
const TAU = Math.PI * 2;
export type Mode = 'training' | 'time_trial' | 'race';
export interface Point { readonly x: number; readonly y: number }
export interface Vehicle {
  readonly id: string; readonly name: string; readonly speed: number; readonly acceleration: number;
  readonly brake: number; readonly steering: number; readonly grip: number; readonly mass: number;
  readonly color: string; readonly sprite?: string; readonly sound_profile?:VehicleSoundProfile;
}
export interface Obstacle extends Point {
  readonly radius: number; readonly height: number; readonly label: string;
  readonly period?: number; readonly active?: number; readonly phase?: number; readonly sprite?: string;
}
export interface Ramp extends Point { readonly radius: number; readonly impulse: number }
export type SurfaceKind = 'mud'|'ice'|'boost';
export interface SurfaceZone extends Point { readonly radius:number; readonly kind:SurfaceKind }
export interface Scenery extends Point { readonly sprite: string; readonly size: number }
/** Repeating seamless raster in world-space metres, presentation only. */
export interface RallyMaterial {readonly texture_asset_id:string;readonly meters:number;readonly role?:'texture'|'background'}
export interface RallyConfig {
  readonly control_art?:ControlArt;
  readonly id: string; readonly title: string; readonly mode: Mode; readonly width: number; readonly height: number;
  readonly road_width: number; readonly waypoints: readonly Point[]; readonly laps: number;
  readonly opponents: number; readonly time_limit: number; readonly vehicles: readonly Vehicle[];
  readonly obstacles?: readonly Obstacle[]; readonly ramps?: readonly Ramp[]; readonly scenery?: readonly Scenery[];
  readonly surface_zones?: readonly SurfaceZone[];
  readonly music_asset_id?:string; readonly background?: string; readonly theme?: 'garden' | 'workbench' | 'courtyard';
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
  if(!object(raw)||!isControlArt(raw['control_art']))return false;
  const {id,title,mode,width,height,road_width:road,waypoints,laps,opponents,time_limit:limit,vehicles,obstacles,ramps,scenery,theme,target_ms,ai_skill,background,surface_zones,music_asset_id}=raw;
  if(!identifier(id)||!text(title)||!['training','time_trial','race'].some(m=>m===mode)||!integer(width,30,240)||!integer(height,30,240)||
     !finite(road,6,14)||!integer(laps,1,9)||!integer(opponents,0,3)||((mode==='race')!==(opponents>0))||
     !integer(limit,30,900)||!Array.isArray(waypoints)||waypoints.length<4||waypoints.length>24||
     !waypoints.every(p=>inCourse(p,width,height,road/2+3))||!Array.isArray(vehicles)||vehicles.length<1||vehicles.length>4||
     (music_asset_id!==undefined&&!text(music_asset_id,200))||
     (theme!==undefined&&!['garden','workbench','courtyard'].some(t=>t===theme))||
     (target_ms!==undefined&&!integer(target_ms,1000,limit*1000))||
     (ai_skill!==undefined&&!finite(ai_skill,.5,1))||(background!==undefined&&!text(background,255)))return false;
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
      (v['sprite']!==undefined&&!text(v['sprite'],255))||(v['sound_profile']!==undefined&&!isVehicleSoundProfile(v['sound_profile'])))return false;
    ids.add(v['id']);
  }
  if(track.length*laps/Math.min(...vehicles.map(v=>Number(v.speed)))>limit-3)return false;
  if(obstacles!==undefined&&(!Array.isArray(obstacles)||obstacles.length>30||obstacles.some(o=>
    !object(o)||!inCourse(o,width,height)||!finite(o['radius'],.6,Math.min(road/2-1.6,3))||!finite(o['height'],.4,4)||!text(o['label'],60)||
    (o['sprite']!==undefined&&!text(o['sprite'],255))||track.gates.some(g=>distance(g.center,o)<Number(o['radius'])+3.8)||
    // Keep an unobstructed center line for the AI and a fair recovery route.
    trackDistance(track,o)<Number(o['radius'])+1.1||
    (o['period']===undefined?(o['active']!==undefined||o['phase']!==undefined):
      !integer(o['period'],120,1800)||!integer(o['active'],30,Number(o['period'])-30)||
      (o['phase']!==undefined&&!integer(o['phase'],0,Number(o['period'])-1))))))return false;
  if(ramps!==undefined&&(!Array.isArray(ramps)||ramps.length>16||ramps.some(r=>
    !object(r)||!inCourse(r,width,height)||!finite(r['radius'],1,4)||!finite(r['impulse'],2,7)||
    trackDistance(track,r)>road/2-1)))return false;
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
  const gate=track.gates[0], direction=gate.direction, side={x:-direction.y,y:direction.x};
  const cars=Array.from({length:track.config.opponents+1},(_,i):Car=>{
    const spawn=plus(plus(gate.center,direction,-3.3-Math.floor(i/2)*2),side,i===0?0:(i%2===0?-1.35:1.35));
    return {...spawn,angle:Math.atan2(direction.y,direction.x),vx:0,vy:0,z:0,vz:0,crossed:0,lapStart:0,bestLap:0,finish:0,collisions:0,hit:0,ramp:-1};
  });
  return {ticks:0,vehicle,cars,result:'running',...(assisted?{assistLane:1 as const}:{})};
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
export function aiInput(track:Track,c:Car,vehicle:Vehicle,index:number,assistLane?:RallyLane):DriverInput {
  const n=track.gates.length, next=c.crossed%n, gate=track.gates[next], a=track.points[next],b=track.points[(next+1)%n];
  const toward=gate.direction, speed=Math.hypot(c.vx,c.vy), relative=dot(minus(c,gate.center),toward);
  const approach = relative > 1 || (relative>-.5&&Math.abs(cross(minus(c,gate.center),toward))>track.config.road_width/2-1);
  let target=approach?plus(gate.center,toward,-3):gate.center;
  // Look ahead through the middle of the expected segment, then around its next corner.
  const projected=closest(c,a,b);
  if(!approach&&relative<0&&distance(c,gate.center)>4)target=plus(projected,toward,Math.min(5,distance(projected,gate.center)));
  if(!approach&&relative>=-.5&&distance(c,gate.center)<2.8)target=plus(gate.center,toward,4);
  // Between gates, follow the shared waypoint rather than cutting across the infield.
  if(c.crossed>0&&!approach){
    const previous=track.gates[(next+n-1)%n], bend=a;
    const past=dot(minus(c,bend),previous.direction), aligned=dot(minus(c,bend),toward);
    if(past<-.8&&aligned<(assistLane===undefined?2:track.config.road_width/2+2)&&distance(c,bend)>2.0)target=bend;
  }
  const recovering=assistLane!==undefined&&trackDistance(track,c)>track.config.road_width/2-.15;
  if(recovering){
    const from=track.points[(next+n-1)%n],nearPrevious=closest(c,from,a),nearCurrent=closest(c,a,b);
    target=distance(c,nearPrevious)<distance(c,nearCurrent)?nearPrevious:nearCurrent;
  }
  // Only the optional player-assist uses the three actual road-centred offsets.
  // Interpolate the corner-normal when aiming at a waypoint rather than teleporting.
  if(!recovering&&assistLane!==undefined&&assistLane!==1){
    const cornerFactor=clamp(Math.min(distance(c,a),distance(c,b))/7,.48,1);
    const lateral=track.config.road_width/3*(assistLane-1)*cornerFactor;
    let tangent=toward;
    if(target===a){
      const before=track.gates[(next+n-1)%n].direction;
      tangent=normalize({x:before.x+toward.x,y:before.y+toward.y});
    }
    target=plus(target,{x:-tangent.y,y:tangent.x},lateral);
  }
  const vector=minus(target,c), heading=Math.atan2(vector.y,vector.x), error=angleDiff(heading,c.angle);
  const skill=(track.config.ai_skill??.84)*(1-((index-1)%3)*.035);
  const desired=clamp(vehicle.speed*skill*(1-Math.min(.67,Math.abs(error)*.38)),3.1,vehicle.speed);
  // Slow as the approaching bend comes into view. Same throttle/brakes as the player.
  const turn=dot(toward,track.gates[(next+1)%n].direction);
  const bendDistance=distance(c,b);
  const corner=turn<.9&&relative>0&&bendDistance<7;
  const basePace=corner?Math.min(desired,5.5+2.2*Math.max(0,turn)):desired;
  const surface=surfaceAt(track,c);
  const safePace=recovering?Math.min(basePace,3.8):assistLane!==undefined&&assistLane!==1&&Math.min(distance(c,a),distance(c,b))<5?Math.min(basePace,7):basePace;
  const pace=surface==='ice'?safePace*.65:surface==='mud'?Math.min(safePace,vehicle.speed*.57):safePace;
  const steer=clamp(error*1.6,-1,1);
  return {steer,throttle:speed<pace?1:0,brake:speed>pace+1.5?.7:0,drift:false};
}
export function drive(track:Track,car:Car,v:Vehicle,input:DriverInput,tick:number):Car {
  if(car.finish)return car;
  let {x,y,angle,vx,vy,z,vz,crossed,lapStart,bestLap,finish,collisions,hit,ramp}=car;
  let fx=Math.cos(angle),fy=Math.sin(angle);
  const long=vx*fx+vy*fy, lateral=-vx*fy+vy*fx;
  const onRoad=trackDistance(track,car)<=track.config.road_width/2;
  const air=z>.08;
  const surface=!air&&onRoad?surfaceAt(track,car):undefined;
  const throttle=clamp(input.throttle,0,1),brake=clamp(input.brake,0,1),steer=clamp(input.steer,-1,1);
  const traction=(air?.22:onRoad?1:.55)*(input.drift?.45:1)*(surface==='ice'?.34:surface==='mud'?.65:1);
  const steerFactor=clamp(Math.abs(long)/2.5,.18,1)*(long<-.1?-1:1);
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
  const outside=trackDistance(track,next)>track.config.road_width/2+1.7-RADIUS||
    next.x<RADIUS||next.y<RADIUS||next.x>track.config.width-RADIUS||next.y>track.config.height-RADIUS;
  const blocked=(track.config.obstacles??[]).some(o=>hazardActive(o,tick)&&z<o.height&&distance(next,o)<o.radius+RADIUS&&distance(next,o)<distance(car,o));
  if(outside||blocked){
    next={x,y};vx*= -.24/v.mass;vy*= -.24/v.mass;
    if(hit===0){collisions++;hit=30;}
  }
  x=next.x;y=next.y;
  // Only accepted swept movement may cross one expected forward gate; blocked motion cannot advance.
  const gate=track.gates[crossed%track.gates.length];
  if(forwardGate(car,next,gate,track.config.road_width)){
    crossed++;
    if(crossed===1)lapStart=tick;
    else if((crossed-1)%track.gates.length===0){
      const lap=tick-lapStart;bestLap=bestLap?Math.min(bestLap,lap):lap;lapStart=tick;
      if(lapsDone(track,{...car,crossed})>=track.config.laps)finish=tick;
    }
  }
  return {x,y,angle,vx,vy,z,vz,crossed,lapStart,bestLap,finish,collisions,hit:Math.max(0,hit-1),ramp};
}
export function stepRace(track:Track,state:RaceState,input:DriverInput):RaceState {
  if(state.result!=='running')return state;
  const tick=state.ticks+1;
  const lane=state.assistLane!==undefined?(isRallyLane(input.assistLane)?input.assistLane:state.assistLane):undefined;
  const cars=state.cars.map((c,i)=>{
    const v=carVehicle(track.config,state,i);
    return drive(track,c,v,i===0?(lane===undefined?input:aiInput(track,c,v,1,lane)):aiInput(track,c,v,i),tick);
  });
  return {...state,ticks:tick,cars,...(lane!==undefined?{assistLane:lane}:{}),result:cars[0].finish?'finished':tick>=track.config.time_limit*60?'timeout':'running'};
}
/** Strict, bounded shared resume codec; never interpret arbitrary save fields. */
export function readRallySave(raw:string):RaceState|null {
  if(raw.length<2||raw.length>5000)return null;
  try{
    const s:unknown=JSON.parse(raw);
    if(!object(s)||!integer(s['ticks'],0,MAX_TICKS)||!integer(s['vehicle'],0,3)||
      !['running','finished','timeout'].some(r=>r===s['result'])||!Array.isArray(s['cars'])||s['cars'].length<1||s['cars'].length>4)return null;
    const keys=['x','y','angle','vx','vy','z','vz','crossed','lapStart','bestLap','finish','collisions','hit','ramp'];
    for(const c of s['cars']){
      if(!object(c)||Object.keys(c).length!==keys.length||keys.some(k=>!Object.hasOwn(c,k))||
        !finite(c['x'],0,240)||!finite(c['y'],0,240)||!finite(c['angle'],-Math.PI,TAU)||
        !finite(c['vx'],-18,18)||!finite(c['vy'],-18,18)||!finite(c['z'],0,7)||!finite(c['vz'],-15,10)||
        !integer(c['crossed'],0,217)||!integer(c['lapStart'],0,s['ticks'])||!integer(c['bestLap'],0,s['ticks'])||
        !integer(c['finish'],0,s['ticks'])||!integer(c['collisions'],0,s['ticks'])||!integer(c['hit'],0,30)||!integer(c['ramp'],-1,15))return null;
    }
    if(Object.keys(s).some(k=>!['ticks','vehicle','cars','result','assistLane'].includes(k))||
      (Object.hasOwn(s,'assistLane')&&!isRallyLane(s['assistLane'])))return null;
    const state=s as unknown as RaceState;
    if((state.result==='finished')!==!!state.cars[0].finish)return null;
    return state;
  }catch{return null;}
}
export function restoreRace(track:Track,raw:string):RaceState|null {
  const s=readRallySave(raw),c=track.config;
  if(!s||s.vehicle>=c.vehicles.length||s.cars.length!==c.opponents+1||s.ticks>c.time_limit*60||
    (s.result==='timeout')!==(s.ticks===c.time_limit*60&&!s.cars[0].finish))return null;
  for(const car of s.cars){
    if(car.x>c.width||car.y>c.height||trackDistance(track,car)>c.road_width/2+1.7||
      car.crossed>c.laps*track.gates.length+1||(lapsDone(track,car)===c.laps)!==!!car.finish||
      car.ramp>=(c.ramps??[]).length||car.bestLap>0&&car.crossed<=track.gates.length)return null;
  }
  return s;
}
