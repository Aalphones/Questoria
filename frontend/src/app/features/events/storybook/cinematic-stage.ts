import type { StorybookPage, StorybookStageObject, StorybookStageKey, SceneFrame, SceneDecoration } from '../../../models/content.types';
import {projectMultiplane,type MultiplaneCamera} from './cinema-camera';
import { motionId, resolveMotion, sampleMotion, motionTransform, type MotionCatalog } from '../../../services/motion/motion';

const range=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const integer=(v:unknown,min:number,max:number)=>range(v,min,max)&&Number.isInteger(v);
const media=(v:unknown):v is string=>typeof v==='string'&&v.length<=180&&/^[\w-][\w.-]*\.(?:png|webp|jpe?g|avif)$/.test(v)&&!v.includes('..');
const audio=(v:unknown):v is string=>typeof v==='string'&&v.length<=180&&/^[\w-][\w.-]*\.(?:mp3|ogg|wav|m4a)$/.test(v)&&!v.includes('..');
const has=(v:object,fields:readonly string[])=>Object.keys(v).every(k=>fields.includes(k));
const object=(v:unknown):boolean=>!!v&&typeof v==='object'&&!Array.isArray(v);
const easing=['linear','ease_in','ease_out','ease_in_out'];
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const ease=(t:number,e:StorybookStageKey['easing'])=>e==='ease_in'?t*t:e==='ease_out'?1-(1-t)*(1-t):e==='ease_in_out'?t*t*(3-2*t):t;

/** Release contract is duplicated in VariantRules for server-side rejection. */
export function validStagePage(page:StorybookPage,cinematic:boolean):boolean {
  const stage=page.stage;
  if(stage===undefined)return !page.segments?.some(s=>s.at_ms!==undefined);
  const duration=page.duration_ms;
  if(!cinematic||!integer(duration,500,120000)||page.layers!==undefined||!object(stage)||!has(stage,['background_asset_id','objects','cues','viewport'])||stage.viewport!==undefined&&typeof stage.viewport!=='boolean'||stage.background_asset_id!==undefined&&!media(stage.background_asset_id)||!Array.isArray(stage.objects)||stage.objects.length<1||stage.objects.length>12)return false;
  const ids=new Set<string>();let mediaCount=0;
  for(const actor of stage.objects){
    if(!object(actor)||!has(actor,['id','sprite','x','y','width','height','z','depth','anchor','motion_id','frames','start_ms','end_ms','keys','fit','object_position'])||typeof actor.id!=='string'||!/^\w[\w-]{0,63}$/.test(actor.id)||ids.has(actor.id)||!media(actor.sprite)||!range(actor.x,-50,150)||!range(actor.y,-50,150)||!range(actor.width,1,stage.viewport&&actor.z<0?160:100)||!range(actor.height,1,stage.viewport&&actor.z<0?160:100)||!validSceneryFit(actor,!!stage.viewport&&actor.z<0)||!integer(actor.z,-100,100)||actor.depth!==undefined&&!range(actor.depth,stage.viewport?0:-1,1)||actor.anchor!==undefined&&(!object(actor.anchor)||!has(actor.anchor,['x','y'])||!range(actor.anchor.x,0,1)||!range(actor.anchor.y,0,1))||actor.motion_id!==undefined&&!motionId(actor.motion_id))return false;
    ids.add(actor.id);
    const start=actor.start_ms??0,end=actor.end_ms??duration!;
    if(!integer(start,0,duration!)||!integer(end,start+80,duration!)||!Array.isArray(actor.keys)||actor.keys.length<1||actor.keys.length>12)return false;
    if(actor.frames!==undefined&&(!Array.isArray(actor.frames)||actor.frames.length<1||actor.frames.length>32||actor.frames.some((f:SceneFrame)=>!object(f)||!has(f,['sprite','duration_ms'])||!media(f.sprite)||!integer(f.duration_ms,50,5000))))return false;
    mediaCount+=1+(actor.frames?.length??0);
    let last=start-80,previousOpacity=1;
    for(const key of actor.keys){
      if(!object(key)||!has(key,['at_ms','x','y','scale','rotation','opacity','easing','sprite'])||!integer(key.at_ms,start,end)||key.at_ms-last<80||!range(key.x,-50,150)||!range(key.y,-50,150)||key.scale!==undefined&&!range(key.scale,.25,3)||key.rotation!==undefined&&!range(key.rotation,-360,360)||key.opacity!==undefined&&!range(key.opacity,0,1)||key.easing!==undefined&&!easing.includes(key.easing)||key.sprite!==undefined&&!media(key.sprite))return false;
      if(key.opacity!==undefined&&key.opacity!==previousOpacity&&last>=start&&key.at_ms-last<170)return false;
      previousOpacity=key.opacity??previousOpacity;last=key.at_ms;
      if(key.sprite!==undefined)mediaCount++;
    }
  }
  if(mediaCount>144)return false;
  if(stage.cues!==undefined&&(!Array.isArray(stage.cues)||stage.cues.length>24||stage.cues.some(c=>!object(c)||!has(c,['at_ms','sound_asset_id'])||!integer(c.at_ms,0,duration!-500)||!audio(c.sound_asset_id))))return false;
  let prior=0;
  for(const segment of page.segments){if(segment.at_ms!==undefined){if(!integer(segment.at_ms,prior,duration!))return false;prior=segment.at_ms;}}
  return true;
}

function validSceneryFit(layer:{fit?:unknown;object_position?:unknown},scenic:boolean):boolean {
  return (layer.fit===undefined||scenic&&(layer.fit==='contain'||layer.fit==='cover'))&&(layer.object_position===undefined||scenic&&['center','center top','center bottom'].includes(layer.object_position as string));
}

/** Shared authored scenery contract. Only viewport backdrop planes may
 * intentionally overscan; positive foreground covers stay centered/fixed. */
export function validSceneDecoration(l:SceneDecoration,viewport:boolean,behindOnly=false):boolean {
  if(!object(l)||!has(l,['id','sprite','x','y','width','height','z','anchor','depth','motion_id','frames','fit','object_position'])||typeof l.id!=='string'||!/^\w[\w-]{0,63}$/.test(l.id)||!media(l.sprite)||!integer(l.z,-32,32)||l.z===0||(behindOnly&&l.z>0))return false;
  const scenic=viewport&&l.z<0;
  if(!validSceneryFit(l,scenic))return false;
  if(!range(l.x,scenic?-50:0,scenic?150:100)||!range(l.y,scenic?-50:0,scenic?150:100)||!range(l.width,1,scenic?160:100)||!range(l.height,1,scenic?160:100))return false;
  if(l.motion_id!==undefined&&(!motionId(l.motion_id)||l.z>0))return false;
  if(l.anchor!==undefined&&(!scenic||!object(l.anchor)||!has(l.anchor,['x','y'])||!range(l.anchor.x,0,1)||!range(l.anchor.y,0,1)))return false;
  if(l.depth!==undefined&&(!viewport||!range(l.depth,0,1)||l.z>0&&l.depth!==1))return false;
  if(l.frames!==undefined&&(!Array.isArray(l.frames)||l.frames.length<1||l.frames.length>80||l.frames.some(f=>!object(f)||!has(f,['sprite','duration_ms'])||!media(f.sprite)||!integer(f.duration_ms,30,5000))))return false;
  const anchor=l.anchor??{x:.5,y:.5};
  const left=l.x-anchor.x*l.width,right=left+l.width,top=l.y-anchor.y*l.height,bottom=top+l.height;
  return scenic?left<100&&right>0&&top<100&&bottom>0:left>=0&&right<=100&&top>=0&&bottom<=100;
}

/** Stable z-sort, with declaration order as the tie break. */
export function stageOrder(actors:readonly StorybookStageObject[]):readonly StorybookStageObject[]{return [...actors].sort((a,b)=>a.z-b.z);}
/** Static or recipe-animated scenery uses the same actor sampler. */
export function sceneDecorActors(layers:readonly SceneDecoration[]):readonly StorybookStageObject[]{
  return stageOrder(layers.map(layer=>({...layer,keys:[]})));
}
interface Pose {x:number;y:number;scale:number;rotation:number;opacity:number;sprite?:string;at:number}
function pose(actor:StorybookStageObject,key:StorybookStageKey,previous:Pose):Pose{
  return {x:key.x,y:key.y,scale:key.scale??previous.scale,rotation:key.rotation??previous.rotation,opacity:key.opacity??previous.opacity,sprite:key.sprite??previous.sprite,at:key.at_ms};
}
/** Deterministic absolute pose. Reduced motion uses a held key pose: content still changes. */
export function sampleStageActor(actor:StorybookStageObject,elapsed:number,shotDuration:number,reduced=false,pan:{x:number;y:number}|MultiplaneCamera={x:0,y:0},catalog?:MotionCatalog){
  const start=actor.start_ms??0,end=actor.end_ms??shotDuration;
  const visible=elapsed>=start&&(actor.end_ms===undefined||elapsed<=end);
  const t=clamp(elapsed,start,end);
  let current:Pose={x:actor.x,y:actor.y,scale:1,rotation:0,opacity:1,at:start};
  for(const key of actor.keys){
    const next=pose(actor,key,current);
    if(t<next.at){
      if(!reduced){const f=ease(clamp((t-current.at)/Math.max(1,next.at-current.at),0,1),key.easing);current={...current,x:current.x+(next.x-current.x)*f,y:current.y+(next.y-current.y)*f,scale:current.scale+(next.scale-current.scale)*f,rotation:current.rotation+(next.rotation-current.rotation)*f,opacity:current.opacity+(next.opacity-current.opacity)*f};}
      break;
    }
    current=next;
  }
  const depth=reduced?0:actor.depth??0,anchor=actor.anchor??{x:.5,y:.5};
  const motion=sampleMotion(resolveMotion(actor.motion_id,catalog),t-start,reduced);
  const projected='multiplan' in pan
    ? projectMultiplane(current.x,current.y,actor.depth??1,reduced?{...pan,x:0,y:0,zoom:1}:pan)
    : {x:current.x-clamp(pan.x*depth*100,-15,15),y:current.y-clamp(pan.y*depth*100,-15,15),scale:1};
  const position={x:projected.x,y:projected.y};
  const transform=`translate(${-anchor.x*100}%,${-anchor.y*100}%) rotate(${current.rotation}deg) scale(${current.scale*projected.scale}) ${motionTransform(motion)}`;
  return {visible,position,sprite:current.sprite,clock:t-start,anchor,motion:{transform,opacity:visible?current.opacity*motion.opacity:0,filter:motion.brightness===1?'none':`brightness(${motion.brightness})`}};
}
/** All crossed authored cues exactly once per forward traversal. */
export function stageCues(page:StorybookPage,previous:number,next:number){
  if(next<=previous)return [];
  return (page.stage?.cues??[]).map((cue,index)=>({at:cue.at_ms,id:cue.sound_asset_id,index})).filter(c=>previous<c.at&&c.at<=next).sort((a,b)=>a.at-b.at||a.index-b.index);
}
