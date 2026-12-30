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

/** Contain without distorting the authored search coordinates. */
export function fitScene(view:SceneSize,aspect:number):SceneSize {
  const width=Math.max(0,Math.min(view.width,view.height*aspect));
  return {width,height:width/aspect};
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
