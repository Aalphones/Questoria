import type { Cell } from '../../../services/strategy-core/grid';

interface Handlers {tap(point:Cell):void;pan(x:number,y:number):void;zoom(factor:number,anchor:Cell):void;}
/** Pointer-based local map navigation. A missing capture and a release outside
 * the map are normal, not a second tap or a stuck gesture. */
export class StrategyGestures {
  private readonly pointers=new Map<number,Cell>();
  private origin:Cell={x:0,y:0};
  private dragged=false;
  private view:HTMLElement|null=null;
  constructor(private readonly handlers:Handlers){}
  attach(view:HTMLElement):()=>void{
    this.view=view;
    const abort=new AbortController(),options={signal:abort.signal,passive:false};
    view.addEventListener('pointerdown',this.down,options);
    view.addEventListener('lostpointercapture',this.cancel,options);
    view.addEventListener('wheel',this.wheel,options);
    window.addEventListener('pointermove',this.move,options);
    window.addEventListener('pointerup',this.up,options);
    window.addEventListener('pointercancel',this.cancel,options);
    window.addEventListener('blur',this.reset,options);
    window.addEventListener('resize',this.reset,options);
    document.addEventListener('visibilitychange',this.visibility,options);
    return ()=>{this.reset();abort.abort();this.view=null;};
  }
  private point(event:MouseEvent):Cell{
    const r=this.view?.getBoundingClientRect();
    return {x:event.clientX-(r?.left??0),y:event.clientY-(r?.top??0)};
  }
  private readonly down=(event:PointerEvent):void=>{
    if(event.button!==0||this.pointers.has(event.pointerId)||this.pointers.size>=2)return;
    const p=this.point(event);
    if(this.pointers.size===0){this.origin=p;this.dragged=false;}else this.dragged=true;
    this.pointers.set(event.pointerId,p);
    if(event.pointerType!=='mouse'&&event.cancelable)event.preventDefault();
    try{this.view?.setPointerCapture(event.pointerId);}catch{/* Window fallback. */}
  };
  private readonly move=(event:PointerEvent):void=>{
    const prior=this.pointers.get(event.pointerId);
    if(!prior)return;
    if(event.pointerType!=='mouse'&&event.cancelable)event.preventDefault();
    const p=this.point(event),other=[...this.pointers].find(([id])=>id!==event.pointerId)?.[1];
    this.pointers.set(event.pointerId,p);
    if(other){
      this.dragged=true;
      const before=Math.hypot(prior.x-other.x,prior.y-other.y),after=Math.hypot(p.x-other.x,p.y-other.y);
      if(before>0&&after>0)this.handlers.zoom(after/before,{x:(prior.x+other.x)/2,y:(prior.y+other.y)/2});
      this.handlers.pan((p.x-prior.x)/2,(p.y-prior.y)/2);
    }else if(this.dragged||Math.hypot(p.x-this.origin.x,p.y-this.origin.y)>9){
      this.dragged=true;this.handlers.pan(p.x-prior.x,p.y-prior.y);
    }
  };
  private readonly up=(event:PointerEvent):void=>{
    if(!this.pointers.has(event.pointerId))return;
    const point=this.point(event),rect=this.view?.getBoundingClientRect();
    const tap=!this.dragged&&this.pointers.size===1&&Math.hypot(point.x-this.origin.x,point.y-this.origin.y)<=9&&
      !!rect&&point.x>=0&&point.y>=0&&point.x<rect.width&&point.y<rect.height;
    this.release(event.pointerId);
    if(tap)this.handlers.tap(point);
  };
  private readonly cancel=(event:PointerEvent):void=>{if(this.pointers.has(event.pointerId)){this.dragged=true;this.release(event.pointerId);}};
  private readonly visibility=():void=>{if(document.hidden)this.reset();};
  private readonly wheel=(event:WheelEvent):void=>{event.preventDefault();this.handlers.zoom(event.deltaY<0?1.12:1/1.12,this.point(event));};
  private release(id:number):void{
    this.pointers.delete(id);
    if(this.view?.hasPointerCapture(id))try{this.view.releasePointerCapture(id);}catch{/* already released */}
  }
  readonly reset=():void=>{this.dragged=true;for(const id of [...this.pointers.keys()])this.release(id);};
}
