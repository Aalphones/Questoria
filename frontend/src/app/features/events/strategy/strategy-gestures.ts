import type { Cell } from '../../../services/strategy-core/grid';
import { localPoint, pinchStep, pointDistance } from '../../../services/strategy-core/viewport-geometry';

export interface PointerInput {mouse:boolean;shift:boolean;}
export interface Marquee {from:Cell;to:Cell;extend:boolean;}
interface Handlers {
  tap(point:Cell,input:PointerInput):void;pan(x:number,y:number):void;zoom(factor:number,anchor:Cell):void;
  order?(point:Cell):void;marquee?(box:Marquee|null,complete:boolean):void;touchMarquee?():boolean;paintMode?():boolean;paint?(segment:{from:Cell;to:Cell}|null,complete:boolean):void;brush?(segment:{from:Cell;to:Cell}|null,complete:boolean):void;mode?(mouse:boolean):void;
}
type Drag='pan'|'select'|'order'|'paint';
/** Mouse selects; touch pans unless rectangle selection was explicitly armed.
 * Pins and window fallback make lost capture, blur and releases outside safe. */
export class StrategyGestures {
  private readonly pointers=new Map<number,Cell>();
  private origin:Cell={x:0,y:0};private dragged=false;private drag:Drag='pan';private mouse=false;private extend=false;
  private view:HTMLElement|null=null;
  constructor(private readonly handlers:Handlers){}
  attach(view:HTMLElement):()=>void{
    this.view=view;
    const abort=new AbortController(),options={signal:abort.signal,passive:false};
    view.addEventListener('pointerdown',this.down,options);view.addEventListener('lostpointercapture',this.cancel,options);
    view.addEventListener('contextmenu',this.context,options);view.addEventListener('wheel',this.wheel,options);
    window.addEventListener('pointermove',this.move,options);window.addEventListener('pointerup',this.up,options);
    window.addEventListener('pointercancel',this.cancel,options);window.addEventListener('blur',this.reset,options);window.addEventListener('resize',this.reset,options);
    document.addEventListener('visibilitychange',this.visibility,options);
    return ()=>{this.reset();abort.abort();this.view=null;};
  }
  private point(event:MouseEvent):Cell{const r=this.view?.getBoundingClientRect();return localPoint({x:event.clientX,y:event.clientY},{x:r?.left??0,y:r?.top??0});}
  private within(p:Cell):boolean{const r=this.view?.getBoundingClientRect();return !!r&&p.x>=0&&p.y>=0&&p.x<r.width&&p.y<r.height;}
  private bounded(p:Cell):Cell{const r=this.view?.getBoundingClientRect();return r?{x:Math.max(0,Math.min(r.width,p.x)),y:Math.max(0,Math.min(r.height,p.y))}:p;}
  private readonly down=(event:PointerEvent):void=>{
    const mouse=event.pointerType==='mouse';
    if(this.pointers.has(event.pointerId)||this.pointers.size>=2||(!mouse&&event.button!==0)||(mouse&&![0,1,2].includes(event.button)))return;
    if(this.pointers.size&& (mouse||this.mouse))return;
    const p=this.point(event);
    if(this.pointers.size===0){
      this.origin=p;this.dragged=false;this.mouse=mouse;this.extend=!!event.shiftKey;
      this.drag=event.button===0&&this.handlers.paintMode?.()?'paint':mouse?(event.button===2?'order':event.button===1?'pan':'select'):(this.handlers.touchMarquee?.()?'select':'pan');
      if(this.drag==='paint')this.handlers.paint?.({from:p,to:p},false);
      if(!mouse&&this.drag==='select')this.handlers.brush?.({from:p,to:p},false);
      this.handlers.mode?.(mouse);
    }else{
      this.dragged=true;this.drag='pan';this.handlers.marquee?.(null,false);this.handlers.brush?.(null,false);this.handlers.paint?.(null,false);
    }
    this.pointers.set(event.pointerId,p);
    if(event.cancelable)event.preventDefault();
    try{this.view?.setPointerCapture(event.pointerId);}catch{/* Window fallback. */}
  };
  private readonly move=(event:PointerEvent):void=>{
    const prior=this.pointers.get(event.pointerId);if(!prior)return;if(event.cancelable)event.preventDefault();
    const p=this.point(event),other=[...this.pointers].find(([id])=>id!==event.pointerId)?.[1];this.pointers.set(event.pointerId,p);
    if(other){
      this.dragged=true;const step=pinchStep(prior,p,other);
      if(step.factor!==1)this.handlers.zoom(step.factor,step.anchor);
      this.handlers.pan(step.delta.x,step.delta.y);
    }else if(this.dragged||pointDistance(p,this.origin)>(this.mouse?5:9)){
      this.dragged=true;
      if(this.drag==='paint'){if(this.within(p))this.handlers.paint?.({from:prior,to:p},false);}
      else if(this.drag==='select'){if(!this.mouse&&this.handlers.brush)this.handlers.brush({from:prior,to:this.bounded(p)},false);else this.handlers.marquee?.({from:this.origin,to:this.bounded(p),extend:this.extend},false);}
      else if(this.drag==='pan')this.handlers.pan(p.x-prior.x,p.y-prior.y);
    }
  };
  private readonly up=(event:PointerEvent):void=>{
    if(!this.pointers.has(event.pointerId))return;const prior=this.pointers.get(event.pointerId)!,p=this.point(event),single=this.pointers.size===1;
    const tap=!this.dragged&&single&&pointDistance(p,this.origin)<=(this.mouse?5:9)&&this.within(p);
    const selected=this.drag==='select'&&single&&(this.dragged||pointDistance(p,this.origin)>(this.mouse?5:9));
    this.release(event.pointerId);
    if(this.drag==='paint'&&single){if(this.dragged&&this.within(p)){this.handlers.paint?.({from:prior,to:p},true);}else{this.handlers.paint?.(null,false);if(tap)this.handlers.tap(p,{mouse:this.mouse,shift:this.extend});}return;}
    if(selected){if(!this.mouse&&this.handlers.brush)this.handlers.brush({from:prior,to:this.bounded(p)},true);else this.handlers.marquee?.({from:this.origin,to:this.bounded(p),extend:this.extend},true);this.handlers.marquee?.(null,false);this.handlers.brush?.(null,false);}
    else if(tap&&this.drag==='order')this.handlers.order?.(p);
    else if(tap&&!(this.mouse&&event.button===1)){this.handlers.brush?.(null,false);this.handlers.tap(p,{mouse:this.mouse,shift:this.extend});}
  };
  private readonly context=(event:Event):void=>event.preventDefault();
  private readonly cancel=(event:PointerEvent):void=>{if(this.pointers.has(event.pointerId))this.reset();};
  private readonly visibility=():void=>{if(document.hidden)this.reset();};
  private readonly wheel=(event:WheelEvent):void=>{event.preventDefault();if(event.deltaY)this.handlers.zoom(event.deltaY<0?1.12:1/1.12,this.point(event));};
  private release(id:number):void{this.pointers.delete(id);if(this.view?.hasPointerCapture(id))try{this.view.releasePointerCapture(id);}catch{/* already released */}}
  readonly reset=():void=>{this.dragged=true;for(const id of [...this.pointers.keys()])this.release(id);this.handlers.marquee?.(null,false);this.handlers.brush?.(null,false);this.handlers.paint?.(null,false);};
}
