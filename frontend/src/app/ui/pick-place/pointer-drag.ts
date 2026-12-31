/** Shared by the card and workbench drag gestures; never persists a pointer. */
export interface DragPoint { readonly x:number; readonly y:number; }
export function startPointer(event:PointerEvent):boolean {
  return event.isPrimary && event.button===0;
}
export function ownsPointer(id:number|null|undefined,event:Pick<PointerEvent,'pointerId'>):boolean {
  return id!==null && id!==undefined && id===event.pointerId;
}
export function capturePointer(element:HTMLElement,id:number):boolean {
  try { element.setPointerCapture(id); return true; }
  catch { return false; } // Pointer already cancelled (e.g. OS gesture).
}
/** Only the pointer owner may release/cancel an in-progress gesture. */
export function releasePointer(element:HTMLElement,id:number):void {
  try { if(element.hasPointerCapture(id)) element.releasePointerCapture(id); }
  catch { /* OS/browser already cancelled. */ }
}
export function touchSlop(pointerType:string):number {
  return pointerType==='touch' ? 12 : 7;
}
/** Use painted, currently visible elements, not a stale/offscreen DOM rectangle. */
export function pointedElement<T extends HTMLElement>(doc:Document,x:number,y:number,selector:string,root:HTMLElement):T|null {
  for(const candidate of doc.elementsFromPoint(x,y)) {
    const target=candidate.closest<T>(selector);
    if(target && root.contains(target) && !target.matches(':disabled,[aria-disabled="true"]')) return target;
  }
  return null;
}
interface ScrollOrigin { readonly el:HTMLElement; readonly left:number; readonly top:number; }

/** Signed edge velocity, with a gentle ramp and an explicit inside/near-edge band. */
export function edgeVelocity(point:number,start:number,end:number,band=42):number {
  if(end-start<8) return 0;
  const edge=Math.min(band,(end-start)/3);
  if(point < start-edge || point > end+edge) return 0;
  if(point<start+edge) return -Math.min(1,(start+edge-point)/edge)*12;
  if(point>end-edge) return Math.min(1,(point-end+edge)/edge)*12;
  return 0;
}

/** One animation-frame loop per active drag. Supports nested x/y scrolling.
 * The cumulative scroll delta keeps a translated source under the finger;
 * hover hit testing happens again after scroll even if the finger is stationary.
 */
export class EdgeDragScroll {
  private origins:readonly ScrollOrigin[]=[];
  private point:DragPoint|null=null;
  private frame:number|null=null;
  private refresh:((p:DragPoint)=>void)|null=null;
  private view:Window|null=null;

  begin(source:HTMLElement,refresh:(p:DragPoint)=>void):void {
    this.stop();
    this.view=source.ownerDocument.defaultView;
    const entries:ScrollOrigin[]=[];
    for(let el=source.parentElement; el; el=el.parentElement){
      const style=this.view?.getComputedStyle(el);
      if(!style) continue;
      if(/auto|scroll/.test(style.overflowX+' '+style.overflowY))
        entries.push({el,left:el.scrollLeft,top:el.scrollTop});
    }
    this.origins=entries;
    this.refresh=refresh;
  }
  get delta():DragPoint {
    return this.origins.reduce((p,{el,left,top})=>({x:p.x+el.scrollLeft-left,y:p.y+el.scrollTop-top}),{x:0,y:0});
  }
  move(point:DragPoint):void {
    this.point=point;
    if(this.frame===null&&this.view) this.frame=this.view.requestAnimationFrame(()=>this.tick());
  }
  stop():void {
    if(this.frame!==null)this.view?.cancelAnimationFrame(this.frame);
    this.frame=null;this.origins=[];this.point=null;this.refresh=null;this.view=null;
  }
  private tick():void {
    this.frame=null;
    const p=this.point,w=this.view;
    if(!p||!w)return;
    let xMoved=false,yMoved=false;
    for(const {el} of this.origins){
      if(!el.isConnected)continue;
      const rect=el.getBoundingClientRect();
      let left=Math.max(0,rect.left),top=Math.max(0,rect.top),right=Math.min(w.innerWidth,rect.right),bottom=Math.min(w.innerHeight,rect.bottom);
      // Ancestors with an overflow clip narrow the visible edge region.
      for(let outer=el.parentElement;outer;outer=outer.parentElement){
        const style=w.getComputedStyle(outer),r=outer.getBoundingClientRect();
        if(/auto|scroll|hidden|clip/.test(style.overflowX)){left=Math.max(left,r.left);right=Math.min(right,r.right);}
        if(/auto|scroll|hidden|clip/.test(style.overflowY)){top=Math.max(top,r.top);bottom=Math.min(bottom,r.bottom);}
      }
      const style=w.getComputedStyle(el);
      const oldX=el.scrollLeft,oldY=el.scrollTop;
      if(!xMoved&&el.scrollWidth>el.clientWidth&&/auto|scroll/.test(style.overflowX)&&p.y>=top-42&&p.y<=bottom+42)
        el.scrollLeft+=edgeVelocity(p.x,left,right);
      if(!yMoved&&el.scrollHeight>el.clientHeight&&/auto|scroll/.test(style.overflowY)&&p.x>=left-42&&p.x<=right+42)
        el.scrollTop+=edgeVelocity(p.y,top,bottom);
      xMoved||=el.scrollLeft!==oldX;yMoved||=el.scrollTop!==oldY;
      if(xMoved&&yMoved)break;
    }
    if(xMoved||yMoved)this.refresh?.(p);
    if((xMoved||yMoved)&&this.view&&this.point)this.frame=this.view.requestAnimationFrame(()=>this.tick());
  }
}

/** Maps a visible rail to discrete tick centers, regardless of native slider skin. */
export function railIndex(x:number,left:number,width:number,count:number):number {
  if(count<=1||width<=0)return 0;
  return Math.max(0,Math.min(count-1,Math.floor((x-left)/width*count)));
}

/** Treat scrolling/clipping containers as layout only: keep the actual drag
 * image in the top-level viewport, without participating in hit testing.
 * Pointer capture stays on the original (stable) button. */
export class FingerDragPreview {
  private image:HTMLElement|null=null;
  private offset:DragPoint={x:0,y:0};
  begin(source:HTMLElement, point:DragPoint):void {
    this.stop();
    const doc=source.ownerDocument;
    const art=source.querySelector<HTMLImageElement>('[data-drag-art] img');
    if(art?.complete&&art.naturalWidth>0&&art.naturalHeight>0){
      const bounds=art.getBoundingClientRect();
      const fit=Math.min(bounds.width/art.naturalWidth,bounds.height/art.naturalHeight);
      const width=Math.max(1,art.naturalWidth*fit),height=Math.max(1,art.naturalHeight*fit);
      const ghost=doc.createElement('img');ghost.src=art.currentSrc||art.src;ghost.alt='';ghost.draggable=false;
      ghost.setAttribute('aria-hidden','true');ghost.setAttribute('data-pick-drag-art','');ghost.inert=true;
      Object.assign(ghost.style,{position:'fixed',margin:'0',inset:'auto',zIndex:'2147483000',width:width+'px',height:height+'px',
        maxWidth:'none',maxHeight:'none',pointerEvents:'none',touchAction:'none',objectFit:'contain',background:'none',border:'0',
        boxShadow:'none',filter:'drop-shadow(0 5px 5px #0005)',opacity:'1',userSelect:'none'});
      // Hold the visible object at the same relative grab point. Tapping the
      // invisible hit area instead starts it centered under the pointer.
      const left=bounds.left+(bounds.width-width)/2,top=bounds.top+(bounds.height-height)/2;
      this.offset={x:point.x>=left&&point.x<=left+width?left-point.x:-width/2,
        y:point.y>=top&&point.y<=top+height?top-point.y:-height/2};
      (doc.fullscreenElement??doc.body).append(ghost);this.image=ghost;this.move(point);return;
    }
    const rect=source.getBoundingClientRect();
    const ghost=source.cloneNode(true) as HTMLElement;
    const style=doc.defaultView?.getComputedStyle(source);
    if(style) for(const key of style) {
      if(key.startsWith('--')) ghost.style.setProperty(key,style.getPropertyValue(key));
    }
    ghost.removeAttribute('id');
    ghost.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
    ghost.querySelectorAll('[data-drag-hide]').forEach(node=>node.remove());
    ghost.setAttribute('aria-hidden','true');
    ghost.inert=true;
    Object.assign(ghost.style,{
      position:'fixed',margin:'0',inset:'auto',zIndex:'2147483000',width:rect.width+'px',height:rect.height+'px',
      minWidth:'0',minHeight:'0',maxWidth:'none',maxHeight:'none',boxSizing:'border-box',pointerEvents:'none',
      touchAction:'none',transform:'none',translate:'none',scale:'1',opacity:'1',transition:'none',
      boxShadow:'0 6px 16px #0005',font:style?.font??'',
    });
    this.offset={x:rect.left-point.x,y:rect.top-point.y};
    (doc.fullscreenElement??doc.body).append(ghost);
    this.image=ghost;this.move(point);
  }
  move(point:DragPoint):void {
    if(!this.image)return;
    this.image.style.left=(point.x+this.offset.x)+'px';
    this.image.style.top=(point.y+this.offset.y)+'px';
  }
  stop():void {this.image?.remove();this.image=null;}
}
