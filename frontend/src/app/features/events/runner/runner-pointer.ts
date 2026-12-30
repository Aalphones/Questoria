import type { Command } from './runner.rules';

type CaptureTarget=Pick<HTMLElement,'setPointerCapture'> & Partial<Pick<HTMLElement,'hasPointerCapture'|'releasePointerCapture'>>;
interface Track {x:number;y:number;used:boolean;target:CaptureTarget;}
type Pointer=Pick<PointerEvent,'pointerId'|'clientX'|'clientY'|'button'>;

/** Capture is an optimisation, never a precondition for a swipe.
 * The runner listens for move/release/cancel on its owning window. */
export class RunnerPointers {
  private readonly pointers=new Map<number,Track>();
  begin(event:Pointer,target:CaptureTarget):boolean {
    if(event.button!==0 || this.pointers.size>=2 || this.pointers.has(event.pointerId))return false;
    this.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY,used:false,target});
    try{target.setPointerCapture(event.pointerId);}catch{/* Window fallback. */}
    return true;
  }
  owns(id:number):boolean{return this.pointers.has(id);}
  move(event:Pointer):Command|null {
    const p=this.pointers.get(event.pointerId);
    if(!p||p.used)return null;
    const dx=event.clientX-p.x,dy=event.clientY-p.y;
    if(Math.max(Math.abs(dx),Math.abs(dy))<18)return null;
    p.used=true;
    return Math.abs(dx)>=Math.abs(dy)?(dx>0?'right':'left'):(dy<0?'up':'down');
  }
  finish(event:Pointer):Command|null {
    const p=this.pointers.get(event.pointerId);
    if(!p)return null;
    const command=this.move(event);
    this.cancel(event.pointerId);
    return command ?? (p.used?null:'action');
  }
  cancel(id:number):void{
    const track=this.pointers.get(id);
    this.pointers.delete(id);
    if(track?.target.hasPointerCapture?.(id)){
      try{track.target.releasePointerCapture?.(id);}catch{/* Already released. */}
    }
  }
  clear():void{for(const id of [...this.pointers.keys()])this.cancel(id);}
}
