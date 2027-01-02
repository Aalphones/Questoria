import type { DialogConfig, DialogueLine, StorybookStageObject } from '../../../models/content.types';
import type { MotionCatalog } from '../../../services/motion/motion';
import { sceneCameraFrame } from '../storybook/cinema-camera';
import { sampleStageActor, stageOrder } from '../storybook/cinematic-stage';

export interface DialogSceneSize {width:number;height:number}
export interface DialogSceneFrame extends DialogSceneSize {x:number;y:number}
export interface DialogActor extends StorybookStageObject {
  readonly id:'left'|'right';
  readonly name:string;
  readonly flipped:boolean;
  readonly speaking:boolean;
}
const finite=(value:unknown,fallback:number)=>typeof value==='number'&&Number.isFinite(value)?value:fallback;
const bounded=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));

/** The same contain camera used in Wimmelbild and the film stage.
 * Without a source plate, the entire viewport is a valid transparent stage. */
export function dialogSceneFrame(view:DialogSceneSize,natural:DialogSceneSize|null,viewport=false):DialogSceneFrame {
  if(view.width<=0||view.height<=0)return {width:0,height:0,x:0,y:0};
  return sceneCameraFrame(view.width,view.height,natural?.width||view.width,natural?.height||view.height,viewport);
}
interface Speaker {
  line:DialogueLine;
  scale:number;
  flip:boolean;
  offsetX:number;
  offsetY:number;
}
/** Legacy two-sided staging is normalized only here, then rendered by the
 * same actor sampler and layer component as every timed scene. */
function speakerAt(config:DialogConfig,index:number,position:DialogueLine['position']):Speaker|null {
  const lines=config.lines;
  let at=Math.min(index,lines.length-1);
  while(at>=0&&lines[at]?.position!==position)at--;
  // Keep the explicit cinematic first-shot reveal behaviour. Old/default
  // dialog entries still reveal a character when its first line occurs.
  if(at<0&&config.presentation==='cinematic')at=lines.findIndex(line=>line.position===position);
  const line=lines[at];
  if(!line)return null;
  const own=lines.slice(0,at+1).filter(other=>other.position===position&&other.name===line.name).reverse();
  const latest=<K extends 'sprite_scale'|'flip_x'|'offset_x'|'offset_y'>(key:K)=>own.find(other=>other[key]!==undefined)?.[key];
  return {line,scale:bounded(finite(latest('sprite_scale'),1),.05,3),flip:latest('flip_x')??false,offsetX:finite(latest('offset_x'),0),offsetY:finite(latest('offset_y'),0)};
}

/** Captions stay in their own rows. The feet anchor to the free part of
 * the contained source frame, with authored shifts/lift applied before
 * clamping the complete sprite box. All poses remain source-relative. */
export function dialogActors(config:DialogConfig,index:number,frame:DialogSceneFrame,captionTop:number,speaking:boolean,reduced:boolean):readonly DialogActor[]{
  if(frame.width<=0||frame.height<=0)return [];
  const left=speakerAt(config,index,'left'),right=speakerAt(config,index,'right');
  const current=config.lines[index];
  if(!current)return [];
  const available=bounded(captionTop-frame.y,0,frame.height);
  // Very short landscape shots can have the caption cover much of the
  // source. Keep a minimum view of the upper artwork rather than clip the head.
  const playingHeight=Math.max(Math.min(frame.height,48),available);
  const hUnit=playingHeight/frame.height*100;
  const solo=!(left&&right);
  const actors:DialogActor[]=[];
  for(const [side,speaker] of [['left',left],['right',right]] as const){
    if(!speaker)continue;
    const active=current.position===side;
    const baseWidth=solo?94:45;
    // The existing library's wobble can rotate by 5°, pulse by 8%, and
    // float by 8%. Keep the complete transformed box inside the actual
    // fitted image, rather than clipping the edge of a speaking character.
    const height=Math.min(hUnit*.83,hUnit*.83*speaker.scale);
    const rotationMargin=height*frame.height/frame.width*.09;
    const maxWidth=solo?(98-2*rotationMargin)/1.08:(48-rotationMargin)/1.04;
    const width=Math.max(1,Math.min(solo?88:44,baseWidth*speaker.scale,maxWidth));
    const xMargin=rotationMargin+width*.04+1;
    const floor=hUnit-Math.max(4,width*frame.width/frame.height*.045+1);
    const normalLift=Math.min(frame.width*baseWidth/100,playingHeight)*speaker.offsetY/100/frame.height*100;
    const lift=bounded(normalLift,0,Math.max(0,floor-height));
    const shift=2+baseWidth*(1-speaker.scale)/2+speaker.offsetX;
    const x=bounded(solo?50+speaker.offsetX:side==='left'?shift+width/2:100-shift-width/2,width/2+xMargin,100-width/2-xMargin);
    const y=Math.max(height,floor-lift);
    const talking=active&&speaking&&!reduced;
    const reaction=speaker.line.motion??'nod';
    const motion_id=talking?(reaction==='bright'?'builtin_pulse':reaction==='thoughtful'?'builtin_float':reaction==='nod'?'builtin_wobble':undefined):undefined;
    const transition=current.transition??'slide';
    const startX=active&&transition==='slide'&&!reduced?bounded(x+(side==='left'?-1.5:1.5),width/2+xMargin,100-width/2-xMargin):x;
    const startOpacity=active&&transition==='fade'&&!reduced ? .72 : 1;
    actors.push({id:side,sprite:speaker.line.sprite,name:speaker.line.name,flipped:speaker.flip,speaking:active,x,y,width,height,z:active?2:1,anchor:{x:.5,y:1},motion_id,
      keys:[{at_ms:0,x:startX,y,opacity:startOpacity},{at_ms:260,x,y,opacity:1,easing:'ease_out'}]});
  }
  // Sorting is the scene-core stable order, not a second dialog renderer.
  return stageOrder(actors) as readonly DialogActor[];
}
export function dialogActorPose(actor:DialogActor,elapsed:number,reduced:boolean,catalog?:MotionCatalog) {
  const clock=reduced?260:Math.max(0,elapsed);
  const pose=sampleStageActor(actor,clock,Math.max(clock,260),reduced,{x:0,y:0},catalog);
  return {...pose,motion:{...pose.motion,transform:pose.motion.transform+(actor.flipped?' scaleX(-1)':''),opacity:pose.motion.opacity,filter:(pose.motion.filter==='none'?'':pose.motion.filter+' ')+(actor.speaking?'brightness(1)':'brightness(.83) saturate(.85)')}};
}
