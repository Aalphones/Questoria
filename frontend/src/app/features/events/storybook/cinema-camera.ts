import {resolveMotion,sampleMotion,motionTransform,type MotionCatalog} from '../../../services/motion/motion';
import type { StorybookCameraPoint, StorybookCameraPreset, StorybookLayer, StorybookPage, ScenePoint } from '../../../models/content.types';

const CENTER: StorybookCameraPoint = { x: .5, y: .5, zoom: 1 };
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Show every source pixel even while gently panning/zooming a narrative
 * image. The maximum authored zoom fills the contained frame; smaller
 * moments retain up to 14% breathing room. No gameplay geometry uses this. */
export function cinemaCamera(width:number,height:number,iw:number,ih:number,
  start:StorybookCameraPoint=CENTER,end:StorybookCameraPoint=start,progress=0) {
  const t=clamp(progress,0,1),smooth=t*t*(3-2*t);
  const a=clamp(start.zoom,1,3),b=clamp(end.zoom,1,3);
  const relative=Math.max(.86,(a+(b-a)*smooth)/Math.max(a,b));
  const scale=Math.min(width/Math.max(1,iw),height/Math.max(1,ih))*relative;
  const w=Math.min(width,iw*scale),h=Math.min(height,ih*scale);
  const x=clamp(start.x+(end.x-start.x)*smooth,0,1),y=clamp(start.y+(end.y-start.y)*smooth,0,1);
  return {width:w,height:h,x:clamp(width/2-w*x,0,width-w),y:clamp(height/2-h*y,0,height-h)};
}

/** Common source-registered frame or independent viewport stage. The
 * decorative cover draws separately, never defines the interactive hit map. */
export function sceneCameraFrame(width:number,height:number,iw:number,ih:number,viewport=false,
  start:StorybookCameraPoint=CENTER,end:StorybookCameraPoint=start,progress=0) {
  return viewport?{width:Math.max(0,width),height:Math.max(0,height),x:0,y:0}:cinemaCamera(width,height,iw,ih,start,end,progress);
}

export interface MultiplaneCamera {
  x:number;y:number;zoom:number;
  /** True when a player-controlled world already has the outer zoom/pan transform. */
  attached?:boolean;
  multiplan:true;
}
/** Authored camera progresses using the same smooth time as the film camera.
 * Far depth zero is fixed; near depth one receives full pan and zoom. */
export function multiplaneCamera(start:StorybookCameraPoint,end:StorybookCameraPoint,progress:number,reduced=false):MultiplaneCamera {
  if(reduced)return {x:0,y:0,zoom:1,multiplan:true};
  const t=clamp(progress,0,1),smooth=t*t*(3-2*t);
  return {x:start.x-.5+(end.x-start.x)*smooth,y:start.y-.5+(end.y-start.y)*smooth,zoom:start.zoom+(end.zoom-start.zoom)*smooth,multiplan:true};
}
/** Single depth projection shared by authored cutscenes, dialogue and
 * the player-controlled Wimmel camera. For an already-transformed outer
 * world, inverse projection makes near (=hit geometry) exactly unchanged,
 * and far layers stay screen-fixed through a zoom or pan. */
export function projectMultiplane(x:number,y:number,depth:number,camera:MultiplaneCamera) {
  const d=clamp(depth,0,1),z=Math.max(.25,camera.zoom),s=1+(z-1)*d;
  return camera.attached
    ? {x:50+(x-50)*s/z-camera.x*100*(1-d)/z,y:50+(y-50)*s/z-camera.y*100*(1-d)/z,scale:s/z}
    : {x:50+(x-50)*s-camera.x*100*d,y:50+(y-50)*s-camera.y*100*d,scale:s};
}


const point = (x: number, y: number, zoom: number): StorybookCameraPoint => ({x,y,zoom});
const CAMERA_PRESETS: Record<StorybookCameraPreset, {start:StorybookCameraPoint;end:StorybookCameraPoint}> = {
  static: {start:CENTER,end:CENTER},
  slow_pan_left: {start:point(.60,.5,1.22),end:point(.40,.5,1.22)},
  slow_pan_right: {start:point(.40,.5,1.22),end:point(.60,.5,1.22)},
  slow_pan_up: {start:point(.5,.60,1.22),end:point(.5,.40,1.22)},
  slow_pan_down: {start:point(.5,.40,1.22),end:point(.5,.60,1.22)},
  gentle_zoom_in: {start:CENTER,end:point(.5,.5,1.3)},
  gentle_zoom_out: {start:point(.5,.5,1.3),end:CENTER},
};

/** Explicit authored focus always wins. Unknown/missing preset safely falls back to static. */
export function shotCamera(page: Pick<StorybookPage,'camera'|'camera_preset'>, reduced=false) {
  const chosen=page.camera??CAMERA_PRESETS[page.camera_preset??'static']??CAMERA_PRESETS.static;
  return reduced ? {start:chosen.start,end:chosen.start} : chosen;
}

/** A lone illustration is a page, not a moving stage. Keep it centered and
 * fully visible; authored camera motion still applies to actual layered scenes. */
export function storySceneCamera(page: Pick<StorybookPage,'camera'|'camera_preset'|'stage'|'layers'>, reduced=false) {
  return reduced || (!page.stage && !page.layers?.length)
    ? {start:CENTER,end:CENTER} : shotCamera(page);
}

/** Motion local to the anchored sprite, not the screen. No scaling, frame resets or flicker.
 * One-shot entrance settles to the authored anchor. Looping motion shares the shot clock. */
export function layerMotion(layer: StorybookLayer, elapsed: number, reduced=false, parallax={x:0,y:0}, catalog?:MotionCatalog) {
  const preset=layer.motion_preset??'static';
  const flight=flightPose(layer,elapsed,reduced);
  const depth=reduced ? 0 : clamp(layer.parallax_depth??0,-1,1);
  // A near plane drifts farther opposite the camera pan, without altering its size.
  const dx=clamp(-parallax.x*depth*10000/Math.max(1,layer.width),-45,45);
  const dy=clamp(-parallax.y*depth*10000/Math.max(1,layer.height),-45,45);
  const neutral={transform:'translate(-50%, -50%)'+(depth?' translate('+dx+'%, '+dy+'%)':''),opacity:1,filter:'none'};
  const recipe=resolveMotion(layer.motion_id,catalog),pose=sampleMotion(recipe,elapsed,reduced);
  const applyMotion=(base:typeof neutral)=>recipe?{...base,transform:base.transform+' '+motionTransform(pose),opacity:base.opacity*pose.opacity,filter:'brightness('+pose.brightness+')'}:base;
  if(flight){
    const fx=(flight.x-layer.x)*100/Math.max(1,layer.width);
    const fy=(flight.y-layer.y)*100/Math.max(1,layer.height);
    return applyMotion({...neutral,transform:neutral.transform+' translate('+fx+'%, '+fy+'%)',opacity:flight.opacity});
  }
  if(recipe)return applyMotion(neutral);
  if(reduced||preset==='static')return neutral;
  const entrance=preset.startsWith('slide_in_')||preset==='fade_in';
  const duration=Math.max(200,layer.motion_ms??(entrance?1100:preset==='bob'?1400:3600));
  const time=Math.max(0,elapsed-(layer.motion_delay_ms??0));
  const fraction=Math.min(1,time/duration);
  const smooth=fraction*fraction*(3-2*fraction);
  const phase=time/duration*Math.PI*2;
  switch(preset){
    case 'float': return {...neutral,transform:neutral.transform+' translateY('+(-7*Math.sin(phase))+'%)'};
    case 'bob': return {...neutral,transform:neutral.transform+' translateY('+(-5*(1-Math.cos(phase)))+'%)'};
    case 'sway': return {...neutral,transform:neutral.transform+' rotate('+(3.5*Math.sin(phase))+'deg)'};
    case 'slide_in_left': case 'slide_in_right':
      return {...neutral,transform:neutral.transform+' translateX('+((preset==='slide_in_left'?-1:1)*85*(1-smooth))+'%)',opacity:smooth};
    case 'fade_in':return {...neutral,opacity:smooth};
    case 'gentle_glow':return {...neutral,filter:'brightness('+(1+.11*(1-Math.cos(phase)))+')'};
    default:return neutral;
  }
}

/** Normalized pan from the actual contained frame, excluding movement impossible on this screen. */
export function parallaxPan(width:number,height:number,initial:ReturnType<typeof cinemaCamera>,current:ReturnType<typeof cinemaCamera>) {
  return {
    x:(width/2-current.x)/Math.max(1,current.width)-(width/2-initial.x)/Math.max(1,initial.width),
    y:(height/2-current.y)/Math.max(1,current.height)-(height/2-initial.y)/Math.max(1,initial.height),
  };
}


/** Author-directed animation of a fictional scene sprite. Coordinates are picture percentages. */
export function flightTiming(layer:StorybookLayer) {
  if(layer.motion_preset!=='fly_path'||!layer.flight)return null;
  const start=Math.max(0,layer.motion_delay_ms??0);
  const arrival=start+Math.max(200,layer.motion_ms??1600);
  const end=arrival+(layer.flight.impact ? layer.flight.impact.duration_ms??850 : 0);
  return {start,arrival,end};
}
export function flightPose(layer:StorybookLayer, elapsed:number, reduced=false) {
  const flight=layer.flight, timing=flightTiming(layer);
  if(!flight||!timing)return null;
  const from=flight.from??{x:layer.x,y:layer.y}, to=flight.to;
  const u=reduced ? 1 : clamp((elapsed-timing.start)/(timing.arrival-timing.start),0,1);
  const axis=(key:keyof ScenePoint)=>flight.control
    ? (1-u)*(1-u)*from[key]+2*(1-u)*u*flight.control[key]+u*u*to[key]
    : from[key]+u*(to[key]-from[key]);
  const opacity=elapsed<timing.start ? 0 : (flight.vanish_on_arrival&&elapsed>=timing.arrival ? 0 : 1);
  return {x:axis('x'),y:axis('y'),opacity};
}
/** A cue is emitted only when forward time crosses its authored instant. */
export function crossesCue(previous:number,next:number,cue:number):boolean {
  return previous<cue&&next>=cue&&next>previous;
}
export function flightImpact(layer:StorybookLayer, elapsed:number, reduced=false, parallax={x:0,y:0}) {
  const timing=flightTiming(layer), flight=layer.flight, impact=flight?.impact;
  if(!timing||!flight||!impact||elapsed<timing.arrival||elapsed>=timing.end)return null;
  const progress=clamp((elapsed-timing.arrival)/Math.max(1,timing.end-timing.arrival),0,1);
  const depth=reduced ? 0 : clamp(layer.parallax_depth??0,-1,1);
  const dx=clamp(-parallax.x*depth*10000/Math.max(1,layer.width),-45,45)*layer.width/100;
  const dy=clamp(-parallax.y*depth*10000/Math.max(1,layer.height),-45,45)*layer.height/100;
  return {x:flight.to.x+dx,y:flight.to.y+dy,effect:impact.effect,
    size:Math.min(42,Math.max(8,layer.width*1.35)),progress:reduced?.5:progress,opacity:reduced?.65:Math.sin(Math.PI*progress)};
}
