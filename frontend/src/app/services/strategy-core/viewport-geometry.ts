/** Shared screen-space camera math. Both maps keep an anchor under the fingers;
 * their world projection, zoom limits and map bounds remain separate. */
export interface ViewPoint { readonly x:number; readonly y:number; }
export function pointDistance(a:ViewPoint,b:ViewPoint):number {
  return Math.hypot(a.x-b.x,a.y-b.y);
}
export function localPoint(client:ViewPoint,origin:ViewPoint):ViewPoint {
  return {x:client.x-origin.x,y:client.y-origin.y};
}
/** In centered screen-offset coordinates, change scale around one fixed point. */
export function anchoredOffset(offset:ViewPoint,anchor:ViewPoint,ratio:number):ViewPoint {
  return {x:(offset.x-anchor.x)*ratio+anchor.x,y:(offset.y-anchor.y)*ratio+anchor.y};
}
/** Zoom about the OLD midpoint, then translate by midpoint displacement. Using
 * the new midpoint for both operations drifts under a moving pinch. */
export function pinchStep(previous:ViewPoint,next:ViewPoint,other:ViewPoint):{factor:number;anchor:ViewPoint;delta:ViewPoint} {
  const before=pointDistance(previous,other),after=pointDistance(next,other);
  return {factor:before>0&&after>0?after/before:1,
    anchor:{x:(previous.x+other.x)/2,y:(previous.y+other.y)/2},
    delta:{x:(next.x-previous.x)/2,y:(next.y-previous.y)/2}};
}
