/** Shared thumb-relative analog movement, without touching other pointer sources. */
export class FloatingStick {
  activeId: number | null = null;
  private origin = {x:0,y:0};
  private radius = 44;
  private x = 0;
  private y = 0;

  begin(surface:HTMLElement,event:PointerEvent):boolean {
    if(this.activeId!==null)return false;
    const rect=surface.getBoundingClientRect();
    this.activeId=event.pointerId;
    this.origin={x:event.clientX,y:event.clientY};
    this.radius=Math.max(26,Math.min(62,rect.height*.35,rect.width*.23));
    surface.style.setProperty('--stick-x',Math.max(0,Math.min(rect.width,event.clientX-rect.left))+'px');
    surface.style.setProperty('--stick-y',Math.max(0,Math.min(rect.height,event.clientY-rect.top))+'px');
    surface.setAttribute('data-stick-active','');
    this.move(surface,event);
    return true;
  }

  move(surface:HTMLElement,event:PointerEvent):void {
    if(this.activeId!==event.pointerId)return;
    const dx=event.clientX-this.origin.x,dy=event.clientY-this.origin.y;
    const distance=Math.hypot(dx,dy),scale=distance>this.radius?this.radius/distance:1;
    surface.style.setProperty('--stick-dx',dx*scale+'px');
    surface.style.setProperty('--stick-dy',dy*scale+'px');
    const magnitude=Math.min(1,distance/this.radius);
    const strength=Math.max(0,(magnitude-.17)/.83);
    this.x=distance?dx/distance*strength:0;
    this.y=distance?dy/distance*strength:0;
  }

  axes():Readonly<{x:number;y:number}> {return {x:this.x,y:this.y};}

  end(surface:HTMLElement,id:number):void {
    if(this.activeId!==id)return;
    this.activeId=null;
    this.x=0;this.y=0;
    surface.removeAttribute('data-stick-active');
    for(const key of ['--stick-x','--stick-y','--stick-dx','--stick-dy'])surface.style.removeProperty(key);
  }
}
