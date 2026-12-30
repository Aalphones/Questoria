/** Pointer drag for horizontally scrollable card/skill trays and dedicated reorder handles.
 * A tap remains a native click. Directional trays keep their native scroll gestures;
 * dedicated free-drag cards can opt into mouse and pointer-driven movement.
 * Only one pointer can commit a move. A second touch cancels, leaving pinch zoom to the browser.
 */
export interface DragGhost { readonly x:number; readonly y:number; readonly label:string }
export type DragDirection = 'up'|'left'|'free';
export function movement(dx:number,dy:number,direction:DragDirection):'wait'|'drag'|'scroll' {
  if(Math.hypot(dx,dy)<12)return 'wait';
  if(direction==='free')return 'drag';
  // A vertical drawer uses the same arbitration, rotated ninety degrees.
  const along=direction==='up'?dy:dx, across=direction==='up'?dx:dy;
  if(Math.abs(across)>=Math.abs(along)*1.15||along>10)return 'scroll';
  return along< -10&&Math.abs(along)>=Math.abs(across)*1.15?'drag':'wait';
}
interface Session<T> {
  readonly id:number;readonly source:HTMLElement;readonly value:T;readonly label:string;
  readonly x:number;readonly y:number;readonly direction:DragDirection;active:boolean;
}
export class MobileBoardDrag<T> {
  private session:Session<T>|null=null;
  private swallowed:{source:HTMLElement;until:number}|null=null;
  constructor(private readonly host:HTMLElement,private readonly ghost:(value:DragGhost|null)=>void,
    private readonly choose:(value:T)=>boolean,private readonly commit:(value:T,target:Element)=>void,
    private readonly direction:DragDirection='up',private readonly allowMouse=false){}
  resetClick(event:PointerEvent):void { if(event.isPrimary&&!this.session)this.swallowed=null; }
  start(event:PointerEvent,value:T,label:string,direction=this.direction):void {
    this.resetClick(event);
    if((event.pointerType==='mouse'&&!this.allowMouse)||!event.isPrimary){
      if(this.session&&event.pointerType!=='mouse')this.cancel();
      return;
    }
    const source=event.currentTarget;
    if(!(source instanceof HTMLElement)||this.session||event.button!==0)return;
    const doc=this.host.ownerDocument;
    this.session={id:event.pointerId,source,value,label,x:event.clientX,y:event.clientY,direction:event.pointerType==='mouse'?'free':direction,active:false};
    // Document listeners also cover engines where pointer capture is unavailable or fails.
    doc.addEventListener('pointermove',this.move,{capture:true,passive:false});
    doc.addEventListener('pointerup',this.end,true);
    doc.addEventListener('pointercancel',this.abort,true);
    doc.addEventListener('pointerdown',this.otherPointer,true);
    source.addEventListener('lostpointercapture',this.abort);
    doc.addEventListener('visibilitychange',this.visibility);
    doc.defaultView?.addEventListener('blur',this.cancel);
    try{source.setPointerCapture(event.pointerId)}catch{/* document fallback */}
  }
  click(event:MouseEvent,includeOtherTargets=false):boolean {
    const s=this.swallowed;
    // Keyboard/controller/synthetic clicks must remain usable.
    if(event.detail!==0&&s&&(event.currentTarget===s.source||includeOtherTargets)&&performance.now()<s.until){
      this.swallowed=null;event.preventDefault();event.stopPropagation();return false;
    }
    return true;
  }
  private otherPointer=(event:PointerEvent)=>{
    if(this.session&&this.session.id!==event.pointerId)this.cancel();
  };
  private move=(event:PointerEvent)=>{
    const s=this.session;if(!s||s.id!==event.pointerId)return;
    if(!s.active){
      const choice=movement(event.clientX-s.x,event.clientY-s.y,s.direction);
      if(choice==='scroll'){this.swallowed={source:s.source,until:performance.now()+350};this.clear();return}
      if(choice!=='drag')return;
      if(!this.choose(s.value)){this.cancel();return}
      s.active=true;
    }
    if(event.cancelable)event.preventDefault();
    this.ghost({x:event.clientX,y:event.clientY,label:s.label});
  };
  private end=(event:PointerEvent)=>{
    const s=this.session;if(!s||s.id!==event.pointerId)return;
    if(!s.active){this.clear();return}
    const target=this.host.ownerDocument.elementFromPoint(event.clientX,event.clientY);
    // Clear capture before committing: rendering a move may remove the drag source.
    this.cancel();
    if(target&&this.host.contains(target))this.commit(s.value,target);
  };
  private abort=(event:PointerEvent)=>{if(this.session?.id===event.pointerId)this.cancel()};
  private visibility=()=>{if(this.host.ownerDocument.hidden)this.cancel()};
  cancel=()=>{
    if(this.session?.active)this.swallowed={source:this.session.source,until:performance.now()+350};
    this.clear();
  };
  private clear(){
    const s=this.session;if(!s)return;
    this.session=null;
    const doc=this.host.ownerDocument;
    doc.removeEventListener('pointermove',this.move,true);doc.removeEventListener('pointerup',this.end,true);
    doc.removeEventListener('pointercancel',this.abort,true);doc.removeEventListener('pointerdown',this.otherPointer,true);
    s.source.removeEventListener('lostpointercapture',this.abort);
    doc.removeEventListener('visibilitychange',this.visibility);doc.defaultView?.removeEventListener('blur',this.cancel);
    try{if(s.source.hasPointerCapture(s.id))s.source.releasePointerCapture(s.id)}catch{/* capture already gone */}
    this.ghost(null);
  }
  destroy(){this.cancel();this.swallowed=null}
}
