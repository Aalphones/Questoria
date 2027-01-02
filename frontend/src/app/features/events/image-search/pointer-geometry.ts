import { sceneCameraFrame } from '../storybook/cinema-camera';
export interface ViewPoint {x:number;y:number;}

/** Transform so the same world point stays under the midpoint as both fingers
 * move. The two midpoints may differ even when their separation is constant. */
export function panAtFocalPoint(pan:ViewPoint,before:number,after:number,oldCenter:ViewPoint,newCenter:ViewPoint):ViewPoint {
  const scale=after/Math.max(.001,before);
  return {x:newCenter.x-(oldCenter.x-pan.x)*scale,y:newCenter.y-(oldCenter.y-pan.y)*scale};
}

export function isPointerTap(start:ViewPoint,end:ViewPoint,hadDrag:boolean,single:boolean,cancelled:boolean,slop=9):boolean {
  return !hadDrag && single && !cancelled && Math.hypot(end.x-start.x,end.y-start.y)<=slop;
}

export interface SceneSize {width:number;height:number;}
export interface SceneRect extends SceneSize {left:number;top:number;}

/** Real image dimensions take precedence over a legacy authored/default aspect.
 * Search targets are authored in source-image percentages, never viewport percentages. */
export function sceneAspect(natural:SceneSize|null,authored?:number,fallback=16/9):number {
  if(natural&&Number.isFinite(natural.width)&&Number.isFinite(natural.height)&&natural.width>0&&natural.height>0)return natural.width/natural.height;
  return typeof authored==='number'&&Number.isFinite(authored)&&authored>0?authored:fallback;
}

/** Contain without distorting the authored search coordinates. */
export function fitScene(view:SceneSize,aspect:number,viewport=false):SceneSize {
  if(!Number.isFinite(aspect)||aspect<=0||!Number.isFinite(view.width)||!Number.isFinite(view.height)||view.width<=0||view.height<=0)return {width:0,height:0};
  const frame=sceneCameraFrame(view.width,view.height,aspect*1000,1000,viewport);
  return {width:frame.width,height:frame.height};
}

/** Cover zoom is optional; the overview remains exactly 1. */
export function coverZoom(view:SceneSize,aspect:number,maxZoom:number):number {
  const fit=fitScene(view,aspect);
  if(!fit.width || !fit.height)return 1;
  return Math.max(1,Math.min(maxZoom,Math.max(view.width/fit.width,view.height/fit.height)));
}

/** A fitting axis stays centered; the other can pan exactly to either scene edge. */
export function clampScenePan(pan:ViewPoint,view:SceneSize,aspect:number,zoom:number):ViewPoint {
  const fit=fitScene(view,aspect);
  const x=Math.max(0,(fit.width*zoom-view.width)/2),y=Math.max(0,(fit.height*zoom-view.height)/2);
  return {x:Math.min(x,Math.max(-x,pan.x)),y:Math.min(y,Math.max(-y,pan.y))};
}

/** Full fitted world rectangle, including explicit player zoom and pan. */
export function fittedSceneRect(view:SceneRect,aspect:number,zoom=1,pan:ViewPoint={x:0,y:0}):SceneRect {
  const size=fitScene(view,aspect),width=size.width*zoom,height=size.height*zoom;
  return {left:view.left+(view.width-width)/2+pan.x,top:view.top+(view.height-height)/2+pan.y,width,height};
}
/** A click in the blurred letterbox is not a missed target. */
export function scenePercent(rect:SceneRect,x:number,y:number):ViewPoint|null {
  if(rect.width<=0||rect.height<=0||x<rect.left||y<rect.top||x>rect.left+rect.width||y>rect.top+rect.height)return null;
  return {x:(x-rect.left)/rect.width*100,y:(y-rect.top)/rect.height*100};
}
export function sceneScreenPoint(rect:SceneRect,percent:ViewPoint):ViewPoint {
  return {x:rect.left+rect.width*percent.x/100,y:rect.top+rect.height*percent.y/100};
}
/** At most the natural collision area or ~44px diameter, without a giant
 * invisible target on unusually small/dense scenes. */
export function touchRadiusPercent(renderedWidth:number):number {
  return Math.min(12,2200/Math.max(1,renderedWidth));
}
