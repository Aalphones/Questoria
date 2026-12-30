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
