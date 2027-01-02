import type * as Rapier from '@dimforge/rapier2d-deterministic-compat';
import type {
  BodyPose, ContactEvent, JointState, PhysicsAction, PhysicsBackend,
  PhysicsFrame, PhysicsIdentity, PhysicsReplay, PhysicsSpec, PhysicsWorld, Vec2,
} from './physics-types';
import {
  canonical, MAX_PHYSICS_ACTIONS, MAX_PHYSICS_TICKS, PHYSICS_HZ,
  BACKEND_ID, RAPIER_VERSION, MAX_REPLAY_BATCH_BYTES, MAX_PHYSICS_JOINTS, MAX_PULLEYS, readPhysicsReplay, validateActions, validatePhysicsSpec,
} from './physics-validation';

type Module = typeof Rapier;
type UnitJoint = Rapier.RevoluteImpulseJoint | Rapier.PrismaticImpulseJoint;
const dt=1/PHYSICS_HZ;
const copy=<T>(x:T):T=>JSON.parse(JSON.stringify(x)) as T;
const clonePose=(p:BodyPose<2>):BodyPose<2>=>({...p,position:{...p.position},velocity:{...p.velocity}});
const magnitude=(v:Vec2)=>Math.sqrt(v.x*v.x+v.y*v.y);
const minus=(a:Vec2,b:Vec2):Vec2=>({x:a.x-b.x,y:a.y-b.y});
const dot=(a:Vec2,b:Vec2)=>a.x*b.x+a.y*b.y;
const order=(a:string,b:string)=>a<b?-1:a>b?1:0;
const adjustAngle=(v:number)=>((v+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
const requireOpen=(valid:boolean)=>{if(!valid)throw new Error('Physics: disposed or invalid world')};
interface Batch {tick:number;actions:readonly PhysicsAction<2>[]}
interface Checkpoint {snapshot:Uint8Array;tick:number;batches:Batch[];previous:BodyPose<2>[];current:BodyPose<2>[];actionCount:number;replayBytes:number;forces:string[];
  jointSpecs:RapierJointSpec[];jointHandles:[string,number][]}
type RapierJointSpec = PhysicsSpec<2>['joints'][number];

async function configHash(spec:PhysicsSpec<2>):Promise<string>{
  const bytes=new TextEncoder().encode(canonical(spec));
  const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('');
}

/** Same-origin, versioned static module. A variable import is intentionally kept out of the eager Angular/NGSW JS chunks. */
async function browserModule():Promise<Module>{
  const url=new URL('physics/rapier2d-0.21.0/rapier.mjs',document.baseURI);
  if(url.origin!==location.origin)throw new Error('Physics: invalid runtime origin');
  return await import(/* @vite-ignore */ url.href) as Module;
}

/** Tests inject the exact same npm module instead of requiring a browser document. */
export function createRapier2dBackend(loader:()=>Promise<Module>=browserModule):PhysicsBackend<2>{
  let initializing:Promise<Module>|undefined;
  const get=()=>initializing??=(async()=>{
    const m=await loader();await m.init();
    if(m.version()!==RAPIER_VERSION)throw new Error('Physics: incompatible solver version');
    return m;
  })().catch(e=>{initializing=undefined;throw e;});
  const prepare=async(raw:PhysicsSpec<2>,recording:'direct'|'profile'='direct',options?:{pairFiltering?:boolean})=>{
    if(options?.pairFiltering&&recording!=='profile')throw new Error('Physics: pair filtering requires profile replay');
    const spec=validatePhysicsSpec(raw);
    const identity:PhysicsIdentity<2>={version:1,dimension:2,backend:BACKEND_ID,solverVersion:RAPIER_VERSION,configHash:await configHash(spec)};
    const m=await get(),filter=options?.pairFiltering??false;
    return ()=>new RapierPhysicsWorld(m,spec,identity,recording,filter);
  };
  const create=async(raw:PhysicsSpec<2>,recording:'direct'|'profile'='direct',options?:{pairFiltering?:boolean})=>(await prepare(raw,recording,options))();
  return {
    id:BACKEND_ID,dimension:2,create,prepare,
    async fromReplay(raw:PhysicsSpec<2>,replay:unknown,signal?:AbortSignal){
      signal?.throwIfAborted();
      const world=await create(raw);
      try{
        signal?.throwIfAborted();
        const r=readPhysicsReplay(replay,world.spec);
        if(canonical(r.identity)!==canonical(world.identity))throw new Error('Physics: replay identity mismatch');
        const byTick=new Map(r.batches.map(b=>[b.tick,b.actions]));
        // No untrusted WASM snapshot, no hidden reward/collect claims.
        for(let t=1;t<=r.ticks;t++){
          world.step(byTick.get(t));
          // Long deterministic reconstruction must not monopolize the main event loop.
          if(t%120===0){await new Promise<void>(resolve=>setTimeout(resolve,0));signal?.throwIfAborted();}
        }
        return world;
      }catch(e){world.dispose();throw e;}
    },
  };
}

class RapierPhysicsWorld implements PhysicsWorld<2>{
  private world:Rapier.World;
  private queue:Rapier.EventQueue;
  private readonly bodyHandles=new Map<string,number>();
  private readonly bodyPoseIndex=new Map<string,number>();
  private readonly colliderHandles=new Map<string,number>();
  private readonly colliderIds=new Map<number,string>();
  private readonly jointHandles=new Map<string,number>();
  private jointSpecs:RapierJointSpec[]=[];
  private readonly specs=new Map<string,PhysicsSpec<2>['bodies'][number]>();
  private readonly checkpoints=new Map<object,Checkpoint>();
  private readonly initial:Checkpoint;
  private batches:Batch[]=[];
  private actionCount=0;
  private replayBytes=0;
  private readonly forceBodies=new Set<string>();
  private previous:BodyPose<2>[]=[];
  private current:BodyPose<2>[]=[];
  private ticks=0;
  private disposed=false;
  private invalid=false;
  private readonly ident:PhysicsIdentity<2>;

  constructor(private readonly m:Module,readonly spec:PhysicsSpec<2>,identity:PhysicsIdentity<2>,private readonly recording:'direct'|'profile',private readonly pairFiltering:boolean){
    this.ident=copy(identity);
    const w=new m.World(spec.gravity);this.world=w;this.queue=new m.EventQueue(true);
    w.timestep=dt;w.numSolverIterations=6;w.maxCcdSubsteps=4;
    try{
      const materials=new Map(spec.materials.map(v=>[v.id,v]));
      for(const b of spec.bodies){
        this.bodyPoseIndex.set(b.id,this.bodyPoseIndex.size);this.specs.set(b.id,b);
        const desc=(b.kind==='static'?m.RigidBodyDesc.fixed():b.kind==='dynamic'?m.RigidBodyDesc.dynamic():m.RigidBodyDesc.kinematicPositionBased())
          .setTranslation(b.position.x,b.position.y).setRotation(b.rotation)
          .setGravityScale(b.gravityScale??1).setLinearDamping(b.linearDamping??0)
          .setAngularDamping(b.angularDamping??0).setCcdEnabled(b.ccd??b.kind==='dynamic');
        if(b.velocity)desc.setLinvel(b.velocity.x,b.velocity.y);
        if(b.angularVelocity!==undefined)desc.setAngvel(b.angularVelocity);
        const body=w.createRigidBody(desc);this.bodyHandles.set(b.id,body.handle);
        const shape=b.shape,mat=materials.get(b.material)!;
        const c=(shape.kind==='circle'?m.ColliderDesc.ball(shape.radius):shape.kind==='box'?m.ColliderDesc.cuboid(shape.half.x,shape.half.y):shape.kind==='capsule'?m.ColliderDesc.capsule(shape.halfHeight,shape.radius):m.ColliderDesc.polyline(Float32Array.from(shape.vertices.flatMap(p=>[p.x,p.y])),undefined,shape.oneSided?m.PolylineFlags.ORIENTED:undefined))
          .setSensor(b.sensor??false).setDensity(mat.density)
          .setFriction(mat.friction).setRestitution(mat.restitution)
          .setFrictionCombineRule(m.CoefficientCombineRule.Average).setRestitutionCombineRule(m.CoefficientCombineRule.Min)
          .setActiveEvents(m.ActiveEvents.COLLISION_EVENTS|m.ActiveEvents.CONTACT_FORCE_EVENTS)
          .setContactForceEventThreshold(0);
        if(b.collision)c.setCollisionGroups(((b.collision.membership<<16)|b.collision.mask)>>>0);
        if(this.pairFiltering)c.setActiveHooks(m.ActiveHooks.FILTER_CONTACT_PAIRS|m.ActiveHooks.FILTER_INTERSECTION_PAIRS);
        if(b.mass)c.setMassProperties(b.mass.value,b.mass.center,b.mass.inertia);
        const collider=w.createCollider(c,body);this.colliderHandles.set(b.id,collider.handle);this.colliderIds.set(collider.handle,b.id);
      }
      for(const j of spec.joints)this.addJoint(j);
      this.previous=this.current=this.capturePoses();this.initial=this.captureCheckpoint();
    }catch(e){this.queue.free();w.free();throw e;}
  }
  private addJoint(j:RapierJointSpec):void{
    if(this.jointSpecs.some(existing=>existing.id===j.id))throw new Error('Physics: duplicate joint');
    if(this.jointSpecs.length>=MAX_PHYSICS_JOINTS)throw new Error('Physics: joint budget');
    if(j.kind==='pulley'){
      if(this.jointSpecs.filter(existing=>existing.kind==='pulley').length>=MAX_PULLEYS)throw new Error('Physics: pulley budget');
      this.jointSpecs.push(copy(j));return;
    }
    const d=j.kind==='hinge'?this.m.JointData.revolute(j.anchorA,j.anchorB):
      j.kind==='slider'?this.m.JointData.prismatic(j.anchorA,j.anchorB,j.axis):
      j.kind==='rope'?this.m.JointData.rope(j.length,j.anchorA,j.anchorB):
      this.m.JointData.spring(j.length,j.stiffness,j.damping,j.anchorA,j.anchorB);
    const joint=this.world.createImpulseJoint(d,this.body(j.a),this.body(j.b),true);
    joint.setContactsEnabled(j.collide??false);this.jointHandles.set(j.id,joint.handle);
    if(j.kind==='hinge'||j.kind==='slider'){
      const u=joint as UnitJoint;
      if(j.limits)u.setLimits(j.limits[0],j.limits[1]);
      if(j.motor)this.motor(u,j.motor.speed,j.motor.factor,j.motor.maxForce);
    }
    this.jointSpecs.push(copy(j));
  }
  private removeJoint(id:string):void{
    const spec=this.jointSpecs.find(j=>j.id===id);
    if(!spec)throw new Error('Physics: unknown joint');
    if(spec.kind==='pulley'){
      this.jointSpecs=this.jointSpecs.filter(j=>j.id!==id);return;
    }
    const handle=this.jointHandles.get(id);
    if(handle===undefined)throw new Error('Physics: unknown joint');
    const joint=this.world.getImpulseJoint(handle);
    if(!joint)throw new Error('Physics: unknown joint');
    this.world.removeImpulseJoint(joint,true);this.jointHandles.delete(id);
    this.jointSpecs=this.jointSpecs.filter((j:RapierJointSpec)=>j.id!==id);
  }
  get identity():PhysicsIdentity<2>{return copy(this.ident);}
  get tick(){return this.ticks;}
  private body(id:string){return this.world.getRigidBody(this.bodyHandles.get(id)!);}
  private collider(id:string){return this.world.getCollider(this.colliderHandles.get(id)!);}
  private motor(j:UnitJoint,speed:number,factor:number,maxForce:number){j.configureMotorVelocity(speed,factor);j.setMotorMaxForce(maxForce);}
  private capturePoses():BodyPose<2>[] {
    return this.spec.bodies.map(s=>{const b=this.body(s.id);return {
      id:s.id,position:b.translation(),rotation:b.rotation(),velocity:b.linvel(),angularVelocity:b.angvel(),sleeping:b.isSleeping(),
    }});
  }
  private checkBatch(actions:PhysicsAction<2>[]):void{
    const budget=new Map<string,number>(),targets=new Set<string>();
    let structural=0;
    for(const a of actions){
      if(a.kind==='motor')continue;
      if(a.kind==='jointAdd'||a.kind==='jointRemove'||a.kind==='jointBreak'){structural++;if(structural>8)throw new Error('Physics: joint action budget');continue;}
      if(a.kind==='pose'){
        if(!this.bodyHandles.has(a.body)||this.specs.get(a.body)?.kind!=='dynamic')throw new Error('Physics: pose body');
        structural++;if(structural>8)throw new Error('Physics: pose action budget');continue;
      }
      if(a.kind==='kinematicTarget'){
        const b=this.body(a.body);
        if(targets.has(a.body)||magnitude(minus(a.position,b.translation()))>80*dt||Math.abs(adjustAngle(a.rotation-b.rotation()))>40*dt)throw new Error('Physics: kinematic target delta');
        targets.add(a.body);
      }else{
        const normalized=a.kind==='angularImpulse'?Math.abs(a.value)/100:magnitude(a.vector)/(a.kind==='force'?1000:100);
        const used=(budget.get(a.body)??0)+normalized;
        if(used>2)throw new Error('Physics: cumulative body input budget');budget.set(a.body,used);
      }
    }
  }
  private apply(a:PhysicsAction<2>):void{
    if(a.kind==='motor'){
      for(const [id,handle] of this.bodyHandles)if(this.specs.get(id)?.kind==='dynamic')this.world.getRigidBody(handle).wakeUp();
      const spec=this.jointSpecs.find(j=>j.id===a.joint);
      if(!spec||(spec.kind!=='slider'&&spec.kind!=='hinge'))throw new Error('Physics: motor joint');
      const unit=this.world.getImpulseJoint(this.jointHandles.get(a.joint)!) as UnitJoint;
      if(a.joint.startsWith('staff_'))unit.configureMotorModel(this.m.MotorModel.ForceBased);
      this.motor(unit,a.speed,a.factor,a.maxForce);return;
    }
    if(a.kind==='jointAdd'){this.addJoint(a.joint);return;}
    if(a.kind==='jointRemove'){this.removeJoint(a.joint);return;}
    if(a.kind==='jointBreak'){
      if(this.jointSpecs.some(j=>j.id===a.joint))this.removeJoint(a.joint);
      return;
    }
    const b=this.body(a.body);
    if(a.kind==='pose'){
      b.setTranslation({x:a.position.x,y:a.position.y},true);b.setRotation(a.rotation,true);
      if(a.velocity)b.setLinvel({x:a.velocity.x,y:a.velocity.y},true);
      if(a.angularVelocity!==undefined)b.setAngvel(a.angularVelocity,true);
      return;
    }
    if(a.kind==='angularImpulse')b.applyTorqueImpulse(a.value,true);
    else if(a.kind==='kinematicTarget'){b.setNextKinematicTranslation(a.position);b.setNextKinematicRotation(a.rotation);}
    else if(a.kind==='impulse'){if(a.point)b.applyImpulseAtPoint(a.vector,a.point,true);else b.applyImpulse(a.vector,true);}
    else if(a.kind==='force'){this.forceBodies.add(a.body);if(a.point)b.addForceAtPoint(a.vector,a.point,true);else b.addForce(a.vector,true);}
  }
  private baseContact(a:string,b:string,phase:ContactEvent<2>['phase']):ContactEvent<2>{
    const sa=this.specs.get(a)!,sb=this.specs.get(b)!;
    return {id:[this.ticks,a,b,phase].join('/'),tick:this.ticks,pair:[a,b],materials:[sa.material,sb.material],phase,sensor:!!(sa.sensor||sb.sensor),normalImpulse:0,tangentImpulse:0,relativeSpeed:0,slip:0,load:0};
  }
  private contacts(preStep:ReadonlyMap<string,BodyPose<2>>):ContactEvent<2>[]{
    const events:ContactEvent<2>[]=[];
    this.queue.drainCollisionEvents((ha,hb,started)=>{
      const x=this.colliderIds.get(ha),y=this.colliderIds.get(hb);if(x===undefined||y===undefined)return;
      const [a,b]=order(x,y)<0?[x,y]:[y,x];events.push(this.baseContact(a,b,started?'begin':'end'));
    });
    const pairs=new Map<string,readonly [string,string]>();
    this.queue.drainContactForceEvents(event=>{
      const x=this.colliderIds.get(event.collider1()),y=this.colliderIds.get(event.collider2());
      if(x===undefined||y===undefined)return;
      const [a,b]=order(x,y)<0?[x,y]:[y,x];pairs.set(a+'/'+b,[a,b]);
    });
    for(const [a,b] of pairs.values()){
        const ca=this.collider(a),cb=this.collider(b);
        const result=this.baseContact(a,b,'contact');if(result.sensor)continue;
        let strongest=0;
        this.world.contactPair(ca,cb,(manifold,flipped)=>{
          const n=manifold.normal(),normal=flipped?{x:-n.x,y:-n.y}:n;
          let total=0,tangent=0;
          for(let i=0;i<manifold.numContacts();i++){total+=Math.max(0,manifold.contactImpulse(i));tangent+=Math.abs(manifold.contactTangentImpulse(i));}
          result.normalImpulse+=total;result.tangentImpulse+=tangent;
          if(total>strongest){
            strongest=total;const point=manifold.numSolverContacts()?manifold.solverContactPoint(0):null;
            const velocity=(id:string):Vec2=>{
              const p=preStep.get(id)!;
              if(!point)return p.velocity;
              const center=this.body(id).worldCom();
              return {x:p.velocity.x-p.angularVelocity*(point.y-center.y),y:p.velocity.y+p.angularVelocity*(point.x-center.x)};
            };
            const relative=minus(velocity(b),velocity(a));
            result.point=point??undefined;result.normal=normal;result.relativeSpeed=magnitude(relative);result.slip=Math.abs(dot(relative,{x:-normal.y,y:normal.x}));
          }
        });
        if(result.normalImpulse>0){result.load=result.normalImpulse/dt;events.push(result);}
    }
    return [...new Map(events.map(e=>[e.id,e])).values()].sort((a,b)=>order(a.pair[0],b.pair[0])||order(a.pair[1],b.pair[1])||order(a.phase,b.phase));
  }
  /** Unilateral inextensible pulley. Actual masses, COM velocities and inverse
   * inertia come from Rapier after its contact/slider solve. A shared scalar rope
   * impulse pulls both anchors toward their guides, never pushes. Bounded velocity
   * bias corrects length drift on the next step rather than teleporting bodies.
   * No stored warm-start state is required.
   */
  private solvePulleys():void{
    const pulleys=this.jointSpecs.filter(j=>j.kind==='pulley');
    const endpoint=(id:string,local:Vec2,guide:Vec2)=>{
      const body=this.body(id),p=body.translation(),r=body.rotation();
      const point={x:p.x+local.x*Math.cos(r)-local.y*Math.sin(r),y:p.y+local.x*Math.sin(r)+local.y*Math.cos(r)};
      const delta=minus(point,guide),length=magnitude(delta);
      const n=length>1e-6?{x:delta.x/length,y:delta.y/length}:{x:0,y:0};
      const lever=minus(point,body.worldCom()),cross=lever.x*n.y-lever.y*n.x;
      const inverseMass=body.effectiveInvMass();
      const effective=n.x*n.x*inverseMass.x+n.y*n.y*inverseMass.y+cross*cross*body.effectiveWorldInvInertia();
      return {body,point,length,n,effective,speed:dot(body.velocityAtPoint(point),n)};
    };
    for(let i=0;i<6;i++)for(const j of pulleys){
      const a=endpoint(j.a,j.anchorA,j.guideA),b=endpoint(j.b,j.anchorB,j.guideB);
      const error=a.length+b.length-j.length,speed=a.speed+b.speed;
      // Slack may be taken up within one fixed step, but never produces compression.
      const bias=error>0?Math.min(12,error*.4/dt):error/dt;
      const effective=a.effective+b.effective;
      if(effective<1e-9||speed+bias<=1e-6)continue;
      const impulse=(speed+bias)/effective;
      a.body.applyImpulseAtPoint({x:-a.n.x*impulse,y:-a.n.y*impulse},a.point,true);
      b.body.applyImpulseAtPoint({x:-b.n.x*impulse,y:-b.n.y*impulse},b.point,true);
    }
  }
  private joints():JointState<2>[]{
    return this.jointSpecs.map(j=>{
      const a=this.current[this.bodyPoseIndex.get(j.a)!],b=this.current[this.bodyPoseIndex.get(j.b)!];
      const project=(p:Vec2,r:number,t:Vec2)=>({x:t.x+p.x*Math.cos(r)-p.y*Math.sin(r),y:t.y+p.x*Math.sin(r)+p.y*Math.cos(r)});
      // These derived read-only render measurements are not fed back into the solver or replay.
      const anchorA=project(j.anchorA,a.rotation,a.position),anchorB=project(j.anchorB,b.rotation,b.position);
      if(j.kind==='pulley')return {id:j.id,anchorA,anchorB,guides:[{...j.guideA},{...j.guideB}],distance:magnitude(minus(anchorA,j.guideA))+magnitude(minus(anchorB,j.guideB))};
      return {id:j.id,anchorA,anchorB,distance:magnitude(minus(anchorA,anchorB))};
    });
  }
  step(raw:readonly PhysicsAction<2>[]=[], excludedPairs:readonly (readonly [string,string])[]=[]):PhysicsFrame<2>{
    requireOpen(!this.disposed&&!this.invalid);
    const actions=validateActions(raw,this.spec,this.jointSpecs),tick=this.ticks+1;
    const direct=this.recording==='direct';
    if(excludedPairs.length>512||(!this.pairFiltering&&excludedPairs.length))throw new Error('Physics: exclusions require bounded profile replay');
    const exclusions=new Set<string>();
    for(const pair of excludedPairs){
      if(!Array.isArray(pair)||pair.length!==2||pair[0]===pair[1]||!this.bodyHandles.has(pair[0])||!this.bodyHandles.has(pair[1]))throw new Error('Physics: unknown exclusion pair');
      const [a,b]=order(pair[0],pair[1])<0?pair:[pair[1],pair[0]];exclusions.add(a+'/'+b);
    }
    const blocked=(one:number,two:number)=>{
      const x=this.colliderIds.get(one),y=this.colliderIds.get(two);
      if(x===undefined||y===undefined)return true;
      return exclusions.has(order(x,y)<0?x+'/'+y:y+'/'+x);
    };
    const bytes=direct&&actions.length?canonical({tick,actions}).length+1:0;
    if(tick>MAX_PHYSICS_TICKS||(direct&&(this.actionCount+actions.length>MAX_PHYSICS_ACTIONS||this.replayBytes+bytes>MAX_REPLAY_BATCH_BYTES)))throw new Error('Physics: run budget');
    this.checkBatch(actions);
    for(const id of this.forceBodies){this.body(id).resetForces(false);this.body(id).resetTorques(false);}
    this.forceBodies.clear();
    try{
      for(const a of actions)this.apply(a);
      const preStep=new Map(this.current.map(p=>[p.id,p]));
      for(const a of actions){
        if(a.kind==='motor'||a.kind==='force'||a.kind==='jointAdd'||a.kind==='jointRemove'||a.kind==='jointBreak')continue;
        if(a.kind==='pose'){
          const p=preStep.get(a.body)!;
          preStep.set(a.body,{...p,position:{...a.position},rotation:a.rotation,velocity:a.velocity?{...a.velocity}:p.velocity,angularVelocity:a.angularVelocity??p.angularVelocity});
          continue;
        }
        const p=preStep.get(a.body)!,body=this.body(a.body);
        preStep.set(a.body,{...p,velocity:a.kind==='kinematicTarget'?{x:(a.position.x-p.position.x)/dt,y:(a.position.y-p.position.y)/dt}:body.linvel(),angularVelocity:a.kind==='kinematicTarget'?adjustAngle(a.rotation-p.rotation)/dt:body.angvel()});
      }
      this.world.step(this.queue,this.pairFiltering?{
        filterContactPair:(a,b)=>blocked(a,b)?null:this.m.SolverFlags.COMPUTE_IMPULSE,
        filterIntersectionPair:(a,b)=>!blocked(a,b),
      }:undefined);this.solvePulleys();this.ticks=tick;
      this.previous=this.current;this.current=this.capturePoses();
      if(this.current.some(p=>![p.position.x,p.position.y,p.rotation,p.velocity.x,p.velocity.y,p.angularVelocity].every(Number.isFinite)||magnitude(p.position)>1024||magnitude(p.velocity)>500||Math.abs(p.angularVelocity)>500))throw new Error('Physics: state safety envelope');
      if(direct&&actions.length){this.batches.push({tick,actions});this.actionCount+=actions.length;this.replayBytes+=bytes;}
      return {tick:this.ticks,poses:this.current.map(clonePose),contacts:this.contacts(preStep),joints:this.joints()};
    }catch(e){this.invalid=true;throw e;}
  }
  sensorOverlaps(sensorId:string):readonly string[]{
    requireOpen(!this.disposed&&!this.invalid);
    if(this.specs.get(sensorId)?.sensor!==true)throw new Error('Physics: sensor id');
    const sensor=this.collider(sensorId),ids=new Set<string>();
    this.world.intersectionPairsWith(sensor,other=>{
      const id=this.colliderIds.get(other.handle);
      if(id!==undefined&&id!==sensorId&&this.world.intersectionPair(sensor,other))ids.add(id);
    });
    return [...ids].sort(order);
  }
  poses(alpha=1):readonly BodyPose<2>[]{
    requireOpen(!this.disposed&&!this.invalid);if(!Number.isFinite(alpha))throw new Error('Physics: alpha');
    const t=Math.max(0,Math.min(1,alpha));
    return this.current.map((p,i)=>{const a=this.previous[i]??p;return {...clonePose(p),
      position:{x:a.position.x+(p.position.x-a.position.x)*t,y:a.position.y+(p.position.y-a.position.y)*t},
      rotation:a.rotation+adjustAngle(p.rotation-a.rotation)*t,
    };});
  }
  replay():PhysicsReplay<2>{requireOpen(!this.disposed&&!this.invalid);if(this.recording!=='direct')throw new Error('Physics: replay owned by profile');return {identity:this.identity,ticks:this.ticks,batches:copy(this.batches)};}
  private captureCheckpoint():Checkpoint{return {snapshot:this.world.takeSnapshot(),tick:this.ticks,batches:copy(this.batches),previous:copy(this.previous),current:copy(this.current),actionCount:this.actionCount,replayBytes:this.replayBytes,forces:[...this.forceBodies],jointSpecs:copy(this.jointSpecs),jointHandles:[...this.jointHandles]};}
  checkpoint():object{requireOpen(!this.disposed&&!this.invalid);const token=Object.freeze({});if(this.checkpoints.size>=4){const oldest=this.checkpoints.keys().next().value;if(oldest)this.checkpoints.delete(oldest);}this.checkpoints.set(token,this.captureCheckpoint());return token;}
  private restore(c:Checkpoint):void{
    requireOpen(!this.disposed);
    const w=this.m.World.restoreSnapshot(c.snapshot),q=new this.m.EventQueue(true);
    this.world.free();this.queue.free();this.world=w;this.queue=q;
    this.ticks=c.tick;this.batches=copy(c.batches);this.previous=copy(c.previous);this.current=copy(c.current);
    this.jointSpecs=copy(c.jointSpecs);this.jointHandles.clear();for(const [id,handle] of c.jointHandles)this.jointHandles.set(id,handle);
    this.actionCount=c.actionCount;this.replayBytes=c.replayBytes;this.forceBodies.clear();for(const id of c.forces)this.forceBodies.add(id);this.invalid=false;
  }
  restoreCheckpoint(token:object):void{const c=this.checkpoints.get(token);if(!c)throw new Error('Physics: checkpoint token not owned');this.restore(c);}
  reset():void{this.restore(this.initial);this.checkpoints.clear();}
  dispose():void{if(this.disposed)return;this.disposed=true;this.checkpoints.clear();this.queue.free();this.world.free();}
}

/** One shared lazy backend instance for production profiles. Importing it does not fetch or initialize WASM. */
export const physicsBackend2d= createRapier2dBackend();
