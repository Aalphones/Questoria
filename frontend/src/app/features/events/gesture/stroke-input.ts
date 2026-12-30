import type { GesturePoint } from '../../../models/gesture.types';

const MAX_POINTS = 1024;
const MIN_SAMPLE_DISTANCE = .0015;

/** SVG's viewBox fits its square into the measured box ("meet"), including letterboxing. */
export function drawingPoint(clientX:number,clientY:number,rect:Pick<DOMRect,'left'|'top'|'width'|'height'>):GesturePoint {
  const size=Math.max(1,Math.min(rect.width,rect.height));
  const clamp=(n:number):number=>Math.max(0,Math.min(1,n));
  return [
    clamp((clientX-rect.left-(rect.width-size)/2)/size),
    clamp((clientY-rect.top-(rect.height-size)/2)/size),
  ];
}

/** Only the visible square can start a trace. SVG may have letterbox margins. */
export function insideDrawingSquare(clientX:number,clientY:number,rect:Pick<DOMRect,'left'|'top'|'width'|'height'>,slop=6):boolean {
  const size=Math.min(rect.width,rect.height);
  if(size<=0)return false;
  const left=rect.left+(rect.width-size)/2,top=rect.top+(rect.height-size)/2;
  return clientX>=left-slop && clientX<=left+size+slop && clientY>=top-slop && clientY<=top+size+slop;
}

/** Coalesced hardware samples retained, subpixel duplicates discarded; endpoint preserved. */
export function appendStroke(existing:readonly GesturePoint[], samples:readonly GesturePoint[]):GesturePoint[] {
  let points=[...existing];
  for(const sample of samples) {
    const previous=points.at(-1);
    if (!previous || Math.hypot(previous[0]-sample[0],previous[1]-sample[1])>=MIN_SAMPLE_DISTANCE) points.push(sample);
  }
  while(points.length>MAX_POINTS) {
    const last=points.at(-1)!;
    points=points.filter((_,index)=>index%2===0);
    if(points.at(-1)!==last) points.push(last);
  }
  return points;
}
