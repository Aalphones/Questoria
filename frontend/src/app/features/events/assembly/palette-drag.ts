/** Draggable cards own their pointer from DOWN. A small, direction-independent lift
 * threshold distinguishes a tap from dragging; native scrolling only starts on
 * the rail itself, never on a card. Scroll arrows give an explicit alternative. */
export function lifted(dx:number,dy:number):boolean {return Math.hypot(dx,dy)>=6;}
export function scrollRail(rail:HTMLElement,direction:number):void {
  const horizontal=(rail.scrollWidth-rail.clientWidth)>(rail.scrollHeight-rail.clientHeight)&&rail.scrollWidth>rail.clientWidth+2;
  const amount=Math.max(44,(horizontal?rail.clientWidth:rail.clientHeight)*.75);
  rail.scrollBy({left:horizontal?amount*direction:0,top:horizontal?0:amount*direction,behavior:'smooth'});
}
