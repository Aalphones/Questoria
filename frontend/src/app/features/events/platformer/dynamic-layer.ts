import type {PhysicsSample} from '../../../services/physics/contact-feedback';
import type { BodyPose, BodySpec, ContactEvent, JointState, PhysicsBackend, PhysicsWorld, PhysicsAction } from '../../../services/physics/physics-types';
import { physicsBackend2d } from '../../../services/physics/rapier-backend';
import { isFree, type Body, type VerticalMove } from './body';
import type { Terrain } from './terrain';
import type { PlatformerState } from './physics';
import type { Level } from './level';
import { platformerSpec, PlatformerPhysicsProfile, TILE_METERS } from './dynamic-profile';
import { decodePlatformerReplay, MAX_PLATFORMER_TICKS, MAX_PUSHES, Push } from './dynamic-replay';

export interface DynamicView {
  readonly props: readonly { spec: BodySpec<2>; pose: BodyPose<2>; sprite?: string; active: boolean; highlighted:boolean }[];
  readonly joints: readonly JointState<2>[];
  readonly contacts: readonly ContactEvent<2>[];
  readonly canExit: boolean;
}
interface Point { x:number; y:number }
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
export class PlatformerDynamicLayer {
  private pushes:Push[]=[];
  private pending:Push|undefined;
  private active=new Set<string>();
  private contacts:readonly ContactEvent<2>[]=[];
  private lit:Point[]=[];
  private hintUntil=0;
  private joints:readonly JointState<2>[]=[];
  private saved!: { token:object; pushes:Push[]; active:Set<string>; joints:readonly JointState<2>[] };
  private constructor(private readonly world:PhysicsWorld<2>, private readonly profile:PlatformerPhysicsProfile, private readonly art:(id:string)=>string|null, private readonly hash:string) {this.checkpoint();}
  static async create(profile:PlatformerPhysicsProfile,level:Level,art:(id:string)=>string|null,replay?:unknown,backend:PhysicsBackend<2>=physicsBackend2d):Promise<PlatformerDynamicLayer>{
    const world=await backend.create(platformerSpec(profile,level),'profile');
    let hash:string;
    try{
      const data=JSON.stringify([world.identity,profile.version,[...profile.exit_sensors].sort(),level.start,level.doors,level.checkpoints]);
      const digest=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(data));
      hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
    }catch(error){world.dispose();throw error;}
    const layer=new PlatformerDynamicLayer(world,profile,art,hash);
    try {
      if(replay!==undefined){
        const r=decodePlatformerReplay(replay);
        if(r.hash!==layer.hash)throw new Error('Physics checkpoint belongs to another configuration');
        let i=0;
        for(let tick=0;tick<r.ticks;tick++){
          const push=r.pushes[i]?.[0]===tick?r.pushes[i++]:undefined;
          layer.advance(push);
        }
        layer.checkpoint();
      }
      return layer;
    } catch(e){layer.dispose();throw e;}
  }
  get canExit():boolean{return this.profile.exit_sensors.every(id=>this.active.has(id));}
  get exhausted():boolean{return this.world.tick>=MAX_PLATFORMER_TICKS||this.pushes.length>=MAX_PUSHES;}
  get newlyLit():readonly Point[]{return this.lit;}
  hintPoints():readonly Point[]{
    this.hintUntil=this.world.tick+180;
    return this.world.poses().filter(p=>this.profile.exit_sensors.includes(p.id)&&!this.active.has(p.id))
      .map(p=>({x:p.position.x/TILE_METERS,y:p.position.y/TILE_METERS}));
  }
  private request(spec:BodySpec<2>,pose:BodyPose<2>,axis:-1|1|2,strength:number,point:Point):void{
    if(spec.kind!=='dynamic'||this.pending||this.world.tick%3!==0||this.exhausted)return;
    point=clampedContact(spec,pose,point);
    this.pending=[this.world.tick,spec.id,axis,Math.round(Math.max(1,Math.min(100,strength))),Math.round(point.x*1000),Math.round(point.y*1000)];
  }
  /** Preserve the character controller and adapt only its solid contact with actual prop geometry. */
  resolve(previous:PlatformerState,body:Body,vertical:VerticalMove,terrain:Terrain):VerticalMove{
    const scale=TILE_METERS, half=body.shape.halfWidth*scale, height=body.shape.height*scale;
    const poses=this.world.poses();
    const oldPoses=this.world.poses(0);
    let supportedBy:string|undefined;
    if(previous.isGrounded&&body.velocityY>=0){
      for(const pose of poses){
        const spec=this.profile.world.bodies.find(b=>b.id===pose.id&&!b.sensor);
        const old=oldPoses.find(p=>p.id===pose.id);
        if(!spec||!old)continue;
        if(Math.abs(topAt(spec,old,previous.x*scale,half)-previous.y*scale)>.045)continue;
        const carry=(pose.position.x-old.position.x)/scale;
        if(Math.abs(carry)<.3&&isFree(terrain,body.x+carry,body.y,body.shape)){
          body.x+=carry;supportedBy=pose.id;
        }
        break;
      }
    }
    for(const pose of poses){
      const spec=this.profile.world.bodies.find(b=>b.id===pose.id);
      if(!spec||spec.sensor)continue;
      const feet=body.y*scale, oldFeet=previous.y*scale, x=body.x*scale, oldX=previous.x*scale;
      const sample=[x-half*.85,x,x+half*.85];
      const spans=sample.map(v=>section(spec,pose,v,true)).filter((v):v is readonly [number,number]=>v!==null);
      const top=Math.min(...spans.map(v=>v[0])), bottom=Math.max(...spans.map(v=>v[1]));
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
  advance(replayed?:Push):void{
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
      if(other)for(const id of e.pair)if(this.profile.exit_sensors.includes(id)&&!this.active.has(id)){
        this.active.add(id);
        const pose=frame.poses.find(p=>p.id===id);
        if(pose)this.lit.push({x:pose.position.x/TILE_METERS,y:pose.position.y/TILE_METERS});
      }
    }
  }
  checkpoint():void{this.saved={token:this.world.checkpoint(),pushes:[...this.pushes],active:new Set(this.active),joints:this.joints};}
  restore():void{this.world.restoreCheckpoint(this.saved.token);this.pushes=[...this.saved.pushes];this.active=new Set(this.saved.active);this.joints=this.saved.joints;this.contacts=[];this.lit=[];this.hintUntil=0;this.pending=undefined;}
  reset():void{this.world.reset();this.pushes=[];this.active.clear();this.contacts=[];this.lit=[];this.hintUntil=0;this.joints=[];this.pending=undefined;this.checkpoint();}
  save():string{return JSON.stringify({version:1,hash:this.hash,ticks:this.world.tick,pushes:this.pushes});}
  rollingSamples():PhysicsSample[]{
    const poses=this.world.poses(),result:PhysicsSample[]=[];
    for(const c of this.contacts){
      if(c.sensor||c.phase!=='contact'||c.load<3)continue;
      for(const id of c.pair){
        const body=this.profile.world.bodies.find(b=>b.id===id&&b.kind==='dynamic');
        const pose=poses.find(p=>p.id===id&&!p.sleeping);
        if(!body||!pose)continue;
        if(c.slip>.7)result.push({key:'slip/'+id,kind:'slide',material:body.material,speed:Math.hypot(pose.velocity.x,pose.velocity.y),load:c.load,slip:c.slip,point:c.point});
        if(body.shape.kind==='circle')result.push({key:'roll/'+id,kind:'roll',material:body.material,speed:Math.min(Math.hypot(pose.velocity.x,pose.velocity.y),Math.abs(pose.angularVelocity)*body.shape.radius),load:c.load,point:c.point});
      }
    }
    return result;
  }
  jointMaterial(id:string):string{const joint=this.profile.world.joints.find(j=>j.id===id);return this.profile.world.bodies.find(b=>b.id===joint?.b)?.material??'neutral';}
  contactFrame():{tick:number;contacts:readonly ContactEvent<2>[];joints:readonly JointState<2>[]}{return {tick:this.world.tick,contacts:this.contacts,joints:this.joints};}
  frame(alpha:number):DynamicView{
    const props=this.world.poses(alpha).flatMap(pose=>{
      const spec=this.profile.world.bodies.find(b=>b.id===pose.id),a=this.profile.art.find(a=>a.body===pose.id);
      if(!spec||!a)return [];
      const active=this.active.has(pose.id);
      return [{spec,pose,active,highlighted:!active&&this.hintUntil>this.world.tick&&this.profile.exit_sensors.includes(pose.id),sprite:this.art(active&&a.reaction?a.reaction:a.sprite)??undefined}];
    });
    return {props,joints:this.joints,contacts:this.contacts,canExit:this.canExit};
  }
  dispose():void{this.world.dispose();}
}
