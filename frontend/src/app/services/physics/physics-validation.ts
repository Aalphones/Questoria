import type { BodySpec, JointSpec, PhysicsAction, PhysicsIdentity, PhysicsReplay, PhysicsSpec, Vec2 } from './physics-types';

export const PHYSICS_HZ = 60;
export const MAX_PHYSICS_TICKS = 54000;
export const MAX_PHYSICS_ACTIONS = 8192;
export const MAX_ACTIONS_PER_TICK = 64;
export const MAX_PHYSICS_BODIES = 96;
export const MAX_REPLAY_BYTES = 100000;
export const MAX_REPLAY_BATCH_BYTES = MAX_REPLAY_BYTES - 256;
export const RAPIER_VERSION = '0.21.0';
export const BACKEND_ID = 'rapier2d-deterministic-compat';
export const MAX_DYNAMIC_BODIES = 64;
export const MAX_PHYSICS_JOINTS = 32;

function fail(field: string): never { throw new Error('Physics: ' + field); }
export function record(value: unknown, keys: readonly string[], field: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) fail(field);
  const r = value as Record<string, unknown>;
  if (Object.keys(r).some(k => !keys.includes(k))) fail(field + ' unknown field');
  return r;
}
function num(v: unknown, min: number, max: number, field: string): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : fail(field);
}
function optnum(v: unknown, min: number, max: number, field: string): void {
  if (v !== undefined) num(v, min, max, field);
}
function id(v: unknown): string {
  return typeof v === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(v) ? v : fail('id');
}
function vec(v: unknown, limit: number, field: string): Vec2 {
  const r = record(v, ['x','y'], field);
  return {x:num(r['x'], -limit, limit, field), y:num(r['y'], -limit, limit, field)};
}
function flag(v: unknown, field: string): void {
  if(v !== undefined && typeof v !== 'boolean') fail(field);
}
function list<T>(v: unknown, max: number, min: number, field: string): T[] {
  return Array.isArray(v) && v.length >= min && v.length <= max ? v as T[] : fail(field);
}
function unique(ids: readonly string[], field: string): void {
  if(new Set(ids).size !== ids.length) fail('duplicate '+field);
}
function motor(v: unknown): void {
  const r=record(v,['speed','factor','maxForce'],'motor');
  num(r['speed'],-40,40,'motor speed');num(r['factor'],0,100,'motor factor');num(r['maxForce'],0,1000,'motor force');
}

/** Closed, bounded 2D configuration. 3D must use its own validator/backend, not this decoder. */
export function validatePhysicsSpec(raw: unknown): PhysicsSpec<2> {
  const r=record(raw,['version','dimension','gravity','materials','bodies','joints'],'spec');
  if(r['version']!==1 || r['dimension']!==2) fail('unsupported version/dimension');
  vec(r['gravity'],30,'gravity');
  const materials=list<unknown>(r['materials'],32,1,'materials').map(v=>{
    const m=record(v,['id','density','friction','restitution'],'material');
    return {id:id(m['id']),density:num(m['density'],.01,100,'density'),friction:num(m['friction'],0,2,'friction'),restitution:num(m['restitution'],0,1,'restitution')};
  });
  unique(materials.map(m=>m.id),'material');
  const materialIds=new Set(materials.map(m=>m.id));
  const bodies=list<unknown>(r['bodies'],MAX_PHYSICS_BODIES,1,'bodies').map(v=>{
    const b=record(v,['id','kind','position','rotation','shape','material','velocity','angularVelocity','sensor','ccd','collision','gravityScale','linearDamping','angularDamping','mass'],'body');
    id(b['id']); if(!['static','dynamic','kinematic'].includes(String(b['kind'])))fail('body kind');
    if(!materialIds.has(id(b['material'])))fail('material reference');
    vec(b['position'],512,'position');num(b['rotation'],-Math.PI,Math.PI,'rotation');
    const s=record(b['shape'],['kind','radius','halfHeight','half','vertices','oneSided'],'shape');
    if(s['kind']==='circle'){record(s,['kind','radius'],'circle');num(s['radius'],.025,20,'radius')}
    else if(s['kind']==='capsule'){record(s,['kind','radius','halfHeight'],'capsule');num(s['radius'],.025,20,'radius');num(s['halfHeight'],.025,20,'halfHeight')}
    else if(s['kind']==='box'){record(s,['kind','half'],'box');const h=vec(s['half'],50,'half');num(h.x,.025,50,'half.x');num(h.y,.025,50,'half.y')}
    else if(s['kind']==='polyline'){
      record(s,['kind','vertices','oneSided'],'polyline');
      if(b['kind']!=='static'||b['sensor']===true)fail('polyline must be solid static');
      flag(s['oneSided'],'oneSided');const points=list<unknown>(s['vertices'],256,2,'polyline vertices').map(v=>vec(v,512,'polyline vertex'));
      for(let i=1;i<points.length;i++){const dx=points[i].x-points[i-1].x,dy=points[i].y-points[i-1].y;if(dx*dx+dy*dy<.000025)fail('polyline adjacent vertices');}
    }else fail('shape');
    if(b['velocity']!==undefined)vec(b['velocity'],80,'velocity');
    optnum(b['angularVelocity'],-40,40,'angularVelocity');optnum(b['gravityScale'],0,3,'gravityScale');
    optnum(b['linearDamping'],0,20,'linearDamping');optnum(b['angularDamping'],0,20,'angularDamping');flag(b['sensor'],'sensor');flag(b['ccd'],'ccd');
    if(b['collision']!==undefined){const c=record(b['collision'],['membership','mask'],'collision');
      if(!Number.isInteger(num(c['membership'],1,65535,'membership'))||!Number.isInteger(num(c['mask'],0,65535,'mask')))fail('collision bits');}
    if(b['mass']!==undefined){if(b['kind']!=='dynamic')fail('static/kinematic mass');const m=record(b['mass'],['value','center','inertia'],'mass');num(m['value'],.05,2000,'mass');vec(m['center'],20,'center');num(m['inertia'],.001,20000,'inertia')}
    return b as unknown as BodySpec<2>;
  });
  unique(bodies.map(b=>b.id),'body');
  if(bodies.filter(b=>b.kind!=='static').length>MAX_DYNAMIC_BODIES)fail('active body budget');
  const bodyMap=new Map(bodies.map(b=>[b.id,b]));
  const joints=list<unknown>(r['joints'],MAX_PHYSICS_JOINTS,0,'joints').map(v=>{
    const j=record(v,['id','a','b','kind','anchorA','anchorB','collide','axis','limits','motor','length','stiffness','damping'],'joint');
    id(j['id']);const a=bodyMap.get(id(j['a'])),b=bodyMap.get(id(j['b']));if(!a||!b||a===b||(a.kind!=='dynamic'&&b.kind!=='dynamic'))fail('joint bodies');
    vec(j['anchorA'],50,'anchorA');vec(j['anchorB'],50,'anchorB');flag(j['collide'],'collide');
    const base=['id','a','b','kind','anchorA','anchorB','collide'];
    if(j['kind']==='hinge'||j['kind']==='slider'){
      record(j,[...base,...(j['kind']==='slider'?['axis']:[]),'limits','motor'],'unit joint');
      if(j['kind']==='slider'){const axis=vec(j['axis'],1,'axis');if(Math.abs(axis.x*axis.x+axis.y*axis.y-1)>.0001)fail('axis must be unit')}
      if(j['limits']!==undefined){const lim=list<number>(j['limits'],2,2,'limits');const max=j['kind']==='hinge'?Math.PI:50;num(lim[0],-max,max,'limit');num(lim[1],-max,max,'limit');if(lim[0]>lim[1])fail('limit order')}
      if(j['motor']!==undefined)motor(j['motor']);
    }else if(j['kind']==='rope'||j['kind']==='spring'){
      record(j,[...base,'length',...(j['kind']==='spring'?['stiffness','damping']:[])],'length joint');num(j['length'],.025,50,'length');
      if(j['kind']==='spring'){num(j['stiffness'],.01,500,'stiffness');num(j['damping'],0,100,'damping')}
    }else fail('joint kind');
    return j as unknown as JointSpec<2>;
  });
  unique(joints.map(j=>j.id),'joint');
  // Own immutable-by-copy data; normalized order and vector/scalar values are stable.
  const sorted=<T extends {id:string}>(xs:T[])=>xs.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  return JSON.parse(canonical({version:1,dimension:2,gravity:r['gravity'],materials:sorted(materials),bodies:sorted(bodies),joints:sorted(joints)})) as PhysicsSpec<2>;
}

export function canonical(v: unknown): string {
  if (Array.isArray(v)) return '['+v.map(canonical).join(',')+']';
  if(v!==null && typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical((v as Record<string,unknown>)[k])).join(',')+'}';
  return JSON.stringify(v) ?? fail('non-JSON value');
}

export function validateActions(raw: unknown,spec?: PhysicsSpec<2>,activeJoints?: readonly JointSpec<2>[]): PhysicsAction<2>[] {
  const batch=list<unknown>(raw,MAX_ACTIONS_PER_TICK,0,'actions');
  if(!batch.length)return [];
  const bodies=spec?new Map(spec.bodies.map(b=>[b.id,b])):undefined;const joints=spec?new Map([...spec.joints,...(activeJoints??[])].map(j=>[j.id,j])):undefined;
  return batch.map(v=>{
    const a=record(v,['kind','body','vector','point','value','joint','speed','factor','maxForce','position','rotation','velocity','angularVelocity'],'action');
    if(a['kind']==='motor'){
      record(a,['kind','joint','speed','factor','maxForce'],'motor action');
      const jointId=id(a['joint']),j=joints?.get(jointId);
      const added=batch.some(entry=>entry&&typeof entry==='object'&&(entry as Record<string,unknown>)['kind']==='jointAdd'&&((entry as Record<string,unknown>)['joint'] as Record<string,unknown>|undefined)?.['id']===jointId);
      if(joints&&!added&&(!j||!['hinge','slider'].includes(j.kind)))fail('motor joint');
      motor({speed:a['speed'],factor:a['factor'],maxForce:a['maxForce']});
      return {kind:'motor',joint:jointId,speed:a['speed'] as number,factor:a['factor'] as number,maxForce:a['maxForce'] as number} satisfies PhysicsAction<2>;
    }
    if(a['kind']==='jointAdd'){
      record(a,['kind','joint'],'joint action');
      const joint=readJoint(a['joint'],bodies);
      return {kind:'jointAdd',joint} satisfies PhysicsAction<2>;
    }
    if(a['kind']==='jointRemove'){
      record(a,['kind','joint'],'joint remove');
      return {kind:'jointRemove',joint:id(a['joint'])} satisfies PhysicsAction<2>;
    }
    if(a['kind']==='jointBreak'){
      record(a,['kind','joint'],'joint break');
      const jointId=id(a['joint']);
      if(joints&&!joints.has(jointId))fail('break joint');
      return {kind:'jointBreak',joint:jointId} satisfies PhysicsAction<2>;
    }
    if(a['kind']==='pose'){
      record(a,['kind','body','position','rotation','velocity','angularVelocity'],'pose action');
      const bodyId=id(a['body']),body=bodies?.get(bodyId);if(bodies&&body?.kind!=='dynamic')fail('pose body');
      const pose={kind:'pose' as const,body:bodyId,position:vec(a['position'],512,'target position'),rotation:num(a['rotation'],-Math.PI,Math.PI,'rotation'),
        ...(a['velocity']!==undefined?{velocity:vec(a['velocity'],80,'velocity')}:{}),
        ...(a['angularVelocity']!==undefined?{angularVelocity:num(a['angularVelocity'],-40,40,'angularVelocity')}:{})};
      return pose;
    }
    const bodyId=id(a['body']),body=bodies?.get(bodyId);if(bodies&&!body)fail('body reference');
    if(a['kind']==='kinematicTarget'){
      record(a,['kind','body','position','rotation'],'kinematic');if(bodies&&body?.kind!=='kinematic')fail('kinematic body');
      const position=vec(a['position'],512,'target position'),rotation=num(a['rotation'],-Math.PI,Math.PI,'rotation');
      return {kind:'kinematicTarget',body:bodyId,position,rotation};
    }
    if(a['kind']==='angularImpulse'){
      record(a,['kind','body','value'],'angular impulse');if(bodies&&body?.kind!=='dynamic')fail('dynamic body');
      return {kind:'angularImpulse',body:bodyId,value:num(a['value'],-100,100,'angular impulse')};
    }
    if(a['kind']==='force'||a['kind']==='impulse'){
      record(a,['kind','body','vector','point'],'force/impulse');if(bodies&&body?.kind!=='dynamic')fail('dynamic body');
      const vector=vec(a['vector'],a['kind']==='force'?1000:100,'force/impulse');
      if(a['point']!==undefined){const point=vec(a['point'],512,'world point');return {kind:a['kind'],body:bodyId,vector,point};}
      return {kind:a['kind'],body:bodyId,vector};
    }
    return fail('action kind');
  });
}

/** Shared decoder for authored joints and joints created during a step. */
function readJoint(raw: unknown, bodies?: ReadonlyMap<string, BodySpec<2>>): JointSpec<2> {
  const j=record(raw,['id','a','b','kind','anchorA','anchorB','collide','axis','limits','motor','length','stiffness','damping'],'joint');
  id(j['id']);const a=bodies?.get(id(j['a'])),b=bodies?.get(id(j['b']));if(bodies&&(!a||!b||a===b||(a.kind!=='dynamic'&&b.kind!=='dynamic')))fail('joint bodies');
  if(!bodies&&id(j['a'])===id(j['b']))fail('joint bodies');
  vec(j['anchorA'],50,'anchorA');vec(j['anchorB'],50,'anchorB');flag(j['collide'],'collide');
  const base=['id','a','b','kind','anchorA','anchorB','collide'];
  if(j['kind']==='hinge'||j['kind']==='slider'){
    record(j,[...base,...(j['kind']==='slider'?['axis']:[]),'limits','motor'],'unit joint');
    if(j['kind']==='slider'){const axis=vec(j['axis'],1,'axis');if(Math.abs(axis.x*axis.x+axis.y*axis.y-1)>.0001)fail('axis must be unit')}
    if(j['limits']!==undefined){const lim=list<number>(j['limits'],2,2,'limits');const max=j['kind']==='hinge'?Math.PI:50;num(lim[0],-max,max,'limit');num(lim[1],-max,max,'limit');if(lim[0]>lim[1])fail('limit order')}
    if(j['motor']!==undefined)motor(j['motor']);
  }else if(j['kind']==='rope'||j['kind']==='spring'){
    record(j,[...base,'length',...(j['kind']==='spring'?['stiffness','damping']:[])],'length joint');num(j['length'],.025,50,'length');
    if(j['kind']==='spring'){num(j['stiffness'],.01,500,'stiffness');num(j['damping'],0,100,'damping')}
  }else fail('joint kind');
  return JSON.parse(canonical(j)) as JointSpec<2>;
}

/** Shape/size-only parser for generic saves; actual reference and config identity checks happen on restore. */
export function readPhysicsReplay(raw: unknown, spec?:PhysicsSpec<2>): PhysicsReplay<2> {
  const r=record(raw,['identity','ticks','batches'],'replay');
  const i=record(r['identity'],['version','dimension','backend','solverVersion','configHash'],'identity');
  if(i['version']!==1||i['dimension']!==2||i['backend']!==BACKEND_ID||i['solverVersion']!==RAPIER_VERSION||
    typeof i['configHash']!=='string'||!/^[a-f0-9]{64}$/.test(i['configHash']))fail('replay identity');
  const ticks=num(r['ticks'],0,MAX_PHYSICS_TICKS,'replay ticks');
  if(!Number.isInteger(ticks))fail('replay ticks');
  let previous=0,count=0,bytes=0;
  const batches=list<unknown>(r['batches'],Math.min(ticks,MAX_PHYSICS_ACTIONS),0,'replay batches').map(v=>{
    const b=record(v,['tick','actions'],'batch'),tick=num(b['tick'],1,ticks,'batch tick');
    if(!Number.isInteger(tick)||tick<=previous)fail('batch order');
    const actions=validateActions(b['actions'],spec);
    if(!actions.length)fail('empty batch');
    count+=actions.length;bytes+=canonical({tick,actions}).length+1;
    if(count>MAX_PHYSICS_ACTIONS||bytes>MAX_REPLAY_BATCH_BYTES)fail('replay budget');
    previous=tick;return {tick,actions};
  });
  const result={identity:i as unknown as PhysicsIdentity<2>,ticks,batches};
  if(canonical(result).length>MAX_REPLAY_BYTES)fail('replay size');
  return result;
}
export function encodePhysicsReplay(replay:PhysicsReplay<2>):string{return canonical(readPhysicsReplay(replay));}
export function decodePhysicsReplay(raw:unknown):PhysicsReplay<2>|null{
  if(typeof raw!=='string'||raw.length>MAX_REPLAY_BYTES)return null;
  try{return readPhysicsReplay(JSON.parse(raw));}catch{return null;}
}
