import type { DialogConfig, DialogueLine, StorybookStageObject } from '../../../models/content.types';
import type { MotionCatalog } from '../../../services/motion/motion';
import { multiplaneCamera, projectMultiplane, sceneCameraFrame } from '../storybook/cinema-camera';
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
function speakerAt(config:DialogConfig,index:number,position:DialogueLine['position'],standard:boolean):Speaker|null {
  const lines=config.lines;
  let at=Math.min(index,lines.length-1);
  while(at>=0&&lines[at]?.position!==position)at--;
  // Keep the explicit cinematic first-shot reveal behaviour. Old/default
  // dialog entries still reveal a character when its first line occurs.
  if(at<0&&(standard||config.presentation==='cinematic'))at=lines.findIndex(line=>line.position===position);
  const line=lines[at];
  if(!line)return null;
  const own=lines.slice(0,at+1).filter(other=>other.position===position&&other.name===line.name).reverse();
  const latest=<K extends 'sprite_scale'|'flip_x'|'offset_x'|'offset_y'>(key:K)=>own.find(other=>other[key]!==undefined)?.[key];
  return {line,scale:bounded(finite(latest('sprite_scale'),1),.05,3),flip:latest('flip_x')??false,offsetX:finite(latest('offset_x'),0),offsetY:finite(latest('offset_y'),0)};
}

/** Captions stay in their own rows. The feet anchor to the free part of
 * the contained source frame, with authored shifts/lift applied before
 * clamping the complete sprite box. All poses remain source-relative. */
export function dialogActors(config:DialogConfig,index:number,frame:DialogSceneFrame,captionTop:number,speaking:boolean,reduced:boolean,standard=false):readonly DialogActor[]{
  if(frame.width<=0||frame.height<=0)return [];
  const left=speakerAt(config,index,'left',standard),right=speakerAt(config,index,'right',standard);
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

/** Default portrait staging must be safe for existing baked illustrations:
 * real transparent silhouette, not merely a transparent hole or one pixel. */
export function hasPortraitAlpha(rgba:Uint8ClampedArray,width:number,height:number):boolean {
  if(width<8||height<8||rgba.length!==width*height*4)return false;
  const area=width*height,seen=new Uint8Array(area),queue:number[]=[];
  let solid=0,corners=0,minX=width,maxX=0,minY=height,maxY=0;
  const alpha=(p:number)=>rgba[p*4+3];
  for(let i=0;i<area;i++)if(alpha(i)>=224){solid++;const x=i%width,y=Math.floor(i/width);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
  for(const p of [0,width-1,area-width,area-1])if(alpha(p)<32)corners++;
  const add=(p:number)=>{if(!seen[p]&&alpha(p)<32){seen[p]=1;queue.push(p);}};
  for(let x=0;x<width;x++){add(x);add((height-1)*width+x);}
  for(let y=1;y<height-1;y++){add(y*width);add(y*width+width-1);}
  for(const p of queue){
    const x=p%width;
    if(x>0)add(p-1);if(x+1<width)add(p+1);if(p>=width)add(p-width);if(p+width<area)add(p+width);
  }
  if(corners<2||queue.length<area*.12||solid<area*.08)return false;
  // An opaque rectangle with transparent padding is still a baked image.
  let recessed=0;for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++)if(seen[y*width+x])recessed++;
  return recessed>=(maxX-minX+1)*(maxY-minY+1)*.08;
}

export function dialogStandard(config:DialogConfig,portraitsTransparent:boolean):boolean {
  if(config.scene_preset==='illustrated')return false;
  return config.scene?.viewport===true||portraitsTransparent;
}
const calmStart={x:.5,y:.5,zoom:1};
const calmEnd={x:.515,y:.493,zoom:1.035};
export const dialogCameraDuration=(config:DialogConfig)=>config.scene?.duration_ms??(config.scene?.camera?6000:8000);
/** Same Multiplan projection as film and Wimmelbild; a restrained default
 * camera avoids requiring a bespoke recipe on every two-character dialogue. */
export function dialogCamera(config:DialogConfig,elapsed:number,reduced:boolean){
  const camera=config.scene?.camera??{start:calmStart,end:calmEnd};
  return multiplaneCamera(camera.start,camera.end,Math.min(1,elapsed/dialogCameraDuration(config)),reduced);
}
/** Baked backdrop moves only as one decorative plane. Authored sky with
 * independent layers remains fixed at depth zero; foreground never drifts. */
export function dialogBackdropTransform(config:DialogConfig,elapsed:number,reduced:boolean):string {
  if(reduced||config.scene?.layers?.length)return 'none';
  const p=projectMultiplane(50,50,.25,dialogCamera(config,elapsed,false));
  const scale=p.scale+.04,margin=(scale-1)*50;
  return 'translate3d('+bounded(p.x-50,-margin,margin)+'%,'+bounded(p.y-50,-margin,margin)+'%,0) scale('+scale+')';
}
