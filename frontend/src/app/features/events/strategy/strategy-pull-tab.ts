import {Directive,HostListener,input,output} from '@angular/core';
export type PullDirection='left'|'right'|'down';
export function deliberatePull(direction:PullDirection,dx:number,dy:number):boolean{
  const along=direction==='down'?dy:direction==='left'?-dx:dx,cross=direction==='down'?dx:dy;
  return along>=26&&along>=Math.abs(cross)*1.25;
}
/** Only the visible handle, not a screen edge, receives the swipe. A native
 * keyboard/click activation remains equivalent to pulling the tab. */
@Directive({selector:'button[qstPullTab]',standalone:true,host:{'[style.touch-action]':'"none"'}})
export class StrategyPullTab{
  readonly direction=input.required<PullDirection>({alias:'qstPullTab'});
  readonly pulled=output<void>();
  private start:{id:number;x:number;y:number}|null=null;
  private suppress=false;
  @HostListener('pointerdown',['$event']) down(event:PointerEvent):void{
    if(!event.isPrimary||event.button!==0)return;
    this.suppress=false;this.start={id:event.pointerId,x:event.clientX,y:event.clientY};
    try{(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);}catch{/* Click remains available. */}
  }
  @HostListener('pointerup',['$event']) up(event:PointerEvent):void{
    if(this.start?.id!==event.pointerId)return;const start=this.start;this.start=null;
    if(deliberatePull(this.direction(),event.clientX-start.x,event.clientY-start.y)){
      this.suppress=true;event.preventDefault();this.pulled.emit();
    }
  }
  @HostListener('pointercancel') @HostListener('lostpointercapture') cancel():void{this.start=null;}
  @HostListener('click',['$event']) click(event:MouseEvent):void{
    if(this.suppress&&event.detail>0){this.suppress=false;event.preventDefault();return;}
    this.suppress=false;this.pulled.emit();
  }
}
