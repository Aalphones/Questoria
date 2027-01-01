import type {PhysicsAction,PhysicsFrame,PhysicsSpec} from '../../../services/physics/physics-types';
import type {HillConfig,HillInput} from './hill.rules';
import {hillRigidTerrain,hillRigidGround} from './hill-rigid';
export const HILL_MOUNT_PROFILE='hill-mount-v1' as const;
export const MOUNT_START=1.5, UPPER=.58,LOWER=.50,HOOF=.22;
export const MOUNT_LEGS=['hind_far','fore_far','hind_near','fore_near'] as const;
export type MountLeg=typeof MOUNT_LEGS[number];
export interface MountSegment {readonly x:number;readonly y:number;readonly angle:number;}
export interface MountLegFrame {readonly id:MountLeg;readonly upper:MountSegment;readonly lower:MountSegment;readonly hoof:MountSegment;readonly grounded:boolean;readonly load:number;readonly slip:number;readonly impulse:number;}
export interface MountFrame {readonly legs:readonly MountLegFrame[];readonly gait:number;readonly grounded:boolean;}
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const wrap=(v:number)=>Math.atan2(Math.sin(v),Math.cos(v));
const hip=(id:MountLeg)=>id.startsWith('hind')?-.73:.73;
const phaseOffset=(id:MountLeg)=>id==='hind_far'||id==='fore_near'?0:.5;
export function mountSpec(c:HillConfig):PhysicsSpec<2>{
 const y=hillRigidGround(c,MOUNT_START)+1.4;
 const bodies:PhysicsSpec<2>['bodies'][number][]=[
  {id:'chassis',kind:'dynamic',position:{x:MOUNT_START,y},rotation:0,shape:{kind:'box',half:{x:1.04,y:.28}},material:'body',mass:{value:12,center:{x:0,y:-.09},inertia:7.5},angularDamping:1.1,linearDamping:.12,collision:{membership:1,mask:8}},
  {id:'terrain',kind:'static',position:{x:0,y:0},rotation:0,shape:{kind:'polyline',vertices:[...hillRigidTerrain(c)].reverse(),oneSided:true},material:'ground',collision:{membership:8,mask:3}}
 ];
 const joints:PhysicsSpec<2>['joints'][number][]=[];
 for(const id of MOUNT_LEGS){
  const x=MOUNT_START+hip(id);
  bodies.push({id:id+'_upper',kind:'dynamic',position:{x,y:y-.10-UPPER/2},rotation:0,shape:{kind:'capsule',radius:.105,halfHeight:.20},material:'body',mass:{value:.75,center:{x:0,y:0},inertia:.025},collision:{membership:4,mask:0},angularDamping:.15});
  bodies.push({id:id+'_lower',kind:'dynamic',position:{x,y:y-.10-UPPER-LOWER/2},rotation:0,shape:{kind:'capsule',radius:.085,halfHeight:.16},material:'body',mass:{value:.55,center:{x:0,y:0},inertia:.016},collision:{membership:4,mask:0},angularDamping:.15});
  bodies.push({id:id+'_hoof',kind:'dynamic',position:{x,y:y-.10-UPPER-LOWER-HOOF/2},rotation:0,shape:{kind:'box',half:{x:.14,y:HOOF/2}},material:'hoof',mass:{value:.28,center:{x:0,y:0},inertia:.008},collision:{membership:2,mask:8},ccd:true,angularDamping:.12});
  const motor={speed:0,factor:25,maxForce:100};
  joints.push({id:id+'_hip',kind:'hinge',a:'chassis',b:id+'_upper',anchorA:{x:hip(id),y:-.10},anchorB:{x:0,y:UPPER/2},limits:[-1.10,1.10],motor});
  joints.push({id:id+'_knee',kind:'hinge',a:id+'_upper',b:id+'_lower',anchorA:{x:0,y:-UPPER/2},anchorB:{x:0,y:LOWER/2},limits:[-1.25,1.25],motor});
  joints.push({id:id+'_ankle',kind:'hinge',a:id+'_lower',b:id+'_hoof',anchorA:{x:0,y:-LOWER/2},anchorB:{x:0,y:HOOF/2},limits:[-1.25,1.25],motor});
 }
 return {version:1,dimension:2,gravity:{x:0,y:-9.81},materials:[{id:'ground',density:1,friction:1,restitution:0},{id:'body',density:1,friction:.25,restitution:0},{id:'hoof',density:1,friction:1.6,restitution:.04}],bodies,joints};
}
export function mountFrame(frame:PhysicsFrame<2>,gait:number,previous?:MountFrame):MountFrame{
 const legs=MOUNT_LEGS.map(id=>{
  const seg=(suffix:string)=>{const p=frame.poses.find(p=>p.id===id+'_'+suffix)!;return {x:p.position.x,y:p.position.y,angle:p.rotation};};
  const hoof=seg('hoof'),contact=frame.contacts.filter(e=>e.phase==='contact'&&e.pair.includes(id+'_hoof')&&e.pair.includes('terrain')),ended=frame.contacts.some(e=>e.phase==='end'&&e.pair.includes(id+'_hoof'));
  const prev=previous?.legs.find(l=>l.id===id),load=contact.reduce((n,e)=>n+e.load,0),resting=frame.poses.find(p=>p.id===id+'_hoof')!.sleeping&&prev?.grounded&&!ended;
  const measured=load|| (resting?prev?.load??0:0),grounded=measured>.05;
  return {id,upper:seg('upper'),lower:seg('lower'),hoof,grounded,load:measured,slip:contact.reduce((n,e)=>Math.max(n,e.slip),0),impulse:grounded&&!prev?.grounded?contact.reduce((n,e)=>n+e.normalImpulse,0):0};
 });
 return {legs,gait,grounded:legs.some(l=>l.grounded)};
}
export function mountActions(c:HillConfig,frame:PhysicsFrame<2>,input:HillInput,gait:number,prior?:MountFrame):PhysicsAction<2>[]{
 const p=frame.poses.find(p=>p.id==='chassis')!;
 const moving=(input.gas||input.nitro)&&!input.brake;
 const targetSpeed=input.nitro?6.5:5.0,speed=p.velocity.x;
 const grade=Math.atan2(hillRigidGround(c,p.position.x+1)-hillRigidGround(c,p.position.x-1),2);
 const out:PhysicsAction<2>[]=[];
 const grounded=prior?.legs.filter(l=>l.grounded).length??0;
 const clearance=p.position.y-hillRigidGround(c,p.position.x);
 const support=grounded?clamp(150+(1.34-clearance)*480-p.velocity.y*55,0,480)/grounded:0;
 // Bounded postural muscular correction, not a velocity override.
 out.push({kind:'angularImpulse',body:'chassis',value:clamp((clamp(grade,-.6,.6)-wrap(p.rotation))*2.8-p.angularVelocity*.23,-1.7,1.7)});
 for(const id of MOUNT_LEGS){
  const u=frame.poses.find(q=>q.id===id+'_upper')!,l=frame.poses.find(q=>q.id===id+'_lower')!,f=frame.poses.find(q=>q.id===id+'_hoof')!;
  const phase=(gait+phaseOffset(id))%1,stance=phase<.62;
  const sweep=stance?.76-phase/.62*1.52:-.76+(phase-.62)/.38*1.52;
  const tuck=stance?-.10:-.72*Math.sin(Math.PI*(phase-.62)/.38);
  const a=moving?sweep:0,b=moving?tuck*1.35:0;
  const command=(name:string,target:number,actual:number,maxForce:number)=>out.push({kind:'motor',joint:id+'_'+name,speed:clamp(wrap(target-actual)*25,-25,25),factor:70,maxForce});
  command('hip',a,wrap(u.rotation-p.rotation),550);
  command('knee',b,wrap(l.rotation-u.rotation),480);
  command('ankle',clamp(grade,-.5,.5)-l.rotation,wrap(f.rotation-l.rotation),150);
  const contact=prior?.legs.find(q=>q.id===id);
  if(moving&&!stance){
   const desiredX=p.position.x+hip(id)+sweep*.95,desiredY=hillRigidGround(c,desiredX)+HOOF/2+.24*Math.sin(Math.PI*(phase-.62)/.38);
   const fx=clamp((desiredX-f.position.x)*130+(p.velocity.x-f.velocity.x)*12,-90,90),fy=clamp((desiredY-f.position.y)*230-f.velocity.y*14,-100,100);
   out.push({kind:'force',body:id+'_hoof',vector:{x:fx,y:fy}});
   out.push({kind:'force',body:'chassis',vector:{x:-fx,y:-fy},point:{x:p.position.x+hip(id),y:p.position.y-.10}});
  }
  // A bounded assisted stance effort exists only with real measured ground contact;
  // apply equal and opposite force at the actual hoof/torso joint to retain physical load transfer.
  if(contact?.grounded&&(!moving||stance)){
   const raw=moving?(stance?clamp((targetSpeed-speed)*65,0,200):0):input.brake?clamp(-speed*25,-85,85):clamp(-speed*8,-30,30);
   const effort=clamp(raw,-(contact.load+support)*1.1,(contact.load+support)*1.1);
   if(Math.abs(effort)>.01||support>0){
    out.push({kind:'force',body:'chassis',vector:{x:effort,y:support},point:{x:p.position.x+hip(id),y:p.position.y-.10}});
    out.push({kind:'force',body:id+'_hoof',vector:{x:-effort,y:-support}});
   }
  }
 }
 return out;
}
