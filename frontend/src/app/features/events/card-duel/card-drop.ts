import type { Move } from './card-duel.rules';

export type DuelDropTarget =
  | { kind: 'charge' }
  | { kind: 'discard' }
  | { kind: 'row'; row: string }
  | { kind: 'unit'; uid: string; row?: string; own: boolean };
export type DuelDropDecision =
  | { kind: 'move'; move: Move }
  | { kind: 'target'; row: string }
  | { kind: 'seal' };

/** No implicit action when a drop is illegal or underdetermined. The caller rechecks
 * the existing engine's legal moves at pointer-up, and can request the remaining choice. */
export function resolveCardDrop(moves: readonly Move[], index: number, target: DuelDropTarget): DuelDropDecision | null {
  const plays = moves.filter((m): m is Extract<Move,{kind:'play'}> => m.kind==='play' && m.index===index);
  const commit = (move: Move): DuelDropDecision => ({kind:'move',move});
  if(target.kind==='charge'){
    const charge=moves.find(m=>m.kind==='charge'&&m.index===index);
    return charge ? commit(charge) : null;
  }
  if(target.kind==='discard'){
    if(plays.length===1)return commit(plays[0]);
    return plays.length>1 ? {kind:'seal'} : null;
  }
  if(target.kind==='row'){
    const options=plays.filter(m=>m.row===target.row);
    if(options.length===1&&!options[0].target)return commit(options[0]);
    // A row selection alone does not silently pick even the only targeted unit.
    return options.length ? {kind:'target',row:target.row} : null;
  }
  const exact=plays.filter(m=>m.target===target.uid);
  const sameRow=exact.find(m=>target.row===m.row);
  if(sameRow)return commit(sameRow);
  if(exact.length===1)return commit(exact[0]);
  // One explicit target with several possible placement rows is ambiguous.
  if(exact.length>1)return null;
  // Dropping a non-targeting card on one's own occupied zone is still a valid placement.
  // Never do this on an opposing card, nor substitute another target.
  if(target.own&&target.row){
    const plain=plays.filter(m=>m.row===target.row&&!m.target);
    if(plain.length===1)return commit(plain[0]);
  }
  return null;
}

export function targetFromElement(hit: Element): DuelDropTarget | null {
  if(hit.closest('[data-duel-charge]'))return {kind:'charge'};
  if(hit.closest('[data-duel-discard]'))return {kind:'discard'};
  const unit=hit.closest<HTMLElement>('[data-duel-unit]');
  if(unit?.dataset['duelUnit'])return {kind:'unit',uid:unit.dataset['duelUnit'],row:unit.dataset['duelRow'],own:unit.dataset['duelSide']==='0'};
  const zone=hit.closest<HTMLElement>('[data-duel-zone]');
  return zone?.dataset['duelZone'] ? {kind:'row',row:zone.dataset['duelZone']} : null;
}

/** Along the hand tray = browse; perpendicular toward board = play. Small taps never scroll. */
export function handSwipe(startX:number,startY:number,x:number,y:number,vertical:boolean,overflow:boolean):boolean{
  const dx=Math.abs(x-startX),dy=Math.abs(y-startY);return overflow&&(vertical?dy>=10&&dy>dx*1.35:dx>=10&&dx>dy*1.35);
}

export interface HandDragSource {readonly index:number; readonly id:string}
export interface HandDragGhost {readonly source:HandDragSource; readonly x:number; readonly y:number; readonly decision:DuelDropDecision|null}
interface Session {readonly id:number;readonly element:HTMLElement;readonly source:HandDragSource;readonly x:number;readonly y:number;active:boolean;scrolling:boolean;lastX:number;lastY:number;tray:HTMLElement|null}

/** A card is a dedicated drag handle; scrolling is performed by independent tray controls.
 * One pointer can act. Taps remain clicks. A drag release must not create another click. */
export class CardHandDrag {
  private session:Session|null=null;
  private guardUntil=0;
  private readonly doc:Document;
  constructor(private readonly host:HTMLElement,
    private readonly ghost:(value:HandDragGhost|null)=>void,
    private readonly begin:(source:HandDragSource)=>boolean,
    private readonly resolve:(source:HandDragSource,hit:Element)=>DuelDropDecision|null,
    private readonly commit:(source:HandDragSource,decision:DuelDropDecision)=>void,
    private readonly reject:()=>void){
    this.doc=host.ownerDocument;
    this.doc.addEventListener('click',this.suppressClick,true);
    this.doc.addEventListener('pointerdown',this.resetGuard,true);
  }
  start(event:PointerEvent,source:HandDragSource):void{
    if(!event.isPrimary||event.button!==0||this.session)return;
    const element=event.currentTarget;if(!(element instanceof HTMLElement))return;
    this.session={id:event.pointerId,element,source,x:event.clientX,y:event.clientY,active:false,scrolling:false,lastX:event.clientX,lastY:event.clientY,tray:element.closest<HTMLElement>('.hand')};
    this.doc.addEventListener('pointermove',this.move,{capture:true,passive:false});
    this.doc.addEventListener('pointerup',this.end,true);
    this.doc.addEventListener('pointercancel',this.abort,true);
    this.doc.addEventListener('pointerdown',this.other,true);
    element.addEventListener('lostpointercapture',this.abort);
    this.doc.addEventListener('visibilitychange',this.visibility);
    this.doc.defaultView?.addEventListener('blur',this.cancel);
    try{element.setPointerCapture(event.pointerId)}catch{/* document listeners are the fallback */}
  }
  private resetGuard=()=>{this.guardUntil=0;};
  private suppressClick=(event:MouseEvent)=>{
    // A real subsequent pointerdown clears the guard, keyboard/controller clicks use detail=0.
    const pointerClick=event.detail!==0||('pointerType' in event&&typeof event.pointerType==='string'&&event.pointerType!=='');
    if(pointerClick&&performance.now()<this.guardUntil&&event.target instanceof Node&&this.host.contains(event.target)){
      this.guardUntil=0;event.preventDefault();event.stopImmediatePropagation();
    }
  };
  private other=(event:PointerEvent)=>{if(this.session&&event.pointerId!==this.session.id)this.cancel();};
  private visibility=()=>{if(this.doc.hidden)this.cancel();};
  private abort=(event:PointerEvent)=>{if(this.session?.id===event.pointerId)this.cancel();};
  private hit(s:Session,event:PointerEvent):DuelDropDecision|null{
    const hit=this.doc.elementFromPoint(event.clientX,event.clientY);
    return hit&&this.host.contains(hit)?this.resolve(s.source,hit):null;
  }
  private move=(event:PointerEvent)=>{
    const s=this.session;if(!s||event.pointerId!==s.id)return;
    if(s.scrolling){if(event.cancelable)event.preventDefault();this.scroll(s,event);return;}
    if(!s.active){
      if(Math.hypot(event.clientX-s.x,event.clientY-s.y)<(event.pointerType==='mouse'?6:10))return;
      if(event.pointerType!=='mouse'&&s.tray){
        const box=s.tray.getBoundingClientRect(),vertical=(s.tray.scrollHeight-s.tray.clientHeight)>(s.tray.scrollWidth-s.tray.clientWidth);
        const inside=event.clientX>=box.left&&event.clientX<=box.right&&event.clientY>=box.top&&event.clientY<=box.bottom;
        if(inside&&handSwipe(s.x,s.y,event.clientX,event.clientY,vertical,vertical?s.tray.scrollHeight>s.tray.clientHeight:s.tray.scrollWidth>s.tray.clientWidth)){
          s.scrolling=true;if(event.cancelable)event.preventDefault();this.scroll(s,event);return;
        }
      }
      if(!this.begin(s.source)){this.guardUntil=performance.now()+450;this.clear();return;}s.active=true;
    }
    if(event.cancelable)event.preventDefault();
    this.ghost({source:s.source,x:event.clientX,y:event.clientY,decision:this.hit(s,event)});
  };
  private scroll(s:Session,event:PointerEvent):void{
    const tray=s.tray;if(!tray)return;
    if(tray.scrollHeight-tray.clientHeight>tray.scrollWidth-tray.clientWidth)tray.scrollTop+=s.lastY-event.clientY;
    else tray.scrollLeft+=s.lastX-event.clientX;
    s.lastX=event.clientX;s.lastY=event.clientY;
  }
  private end=(event:PointerEvent)=>{
    const s=this.session;if(!s||s.id!==event.pointerId)return;
    if(s.scrolling){this.guardUntil=performance.now()+450;if(event.cancelable)event.preventDefault();this.clear();return;}
    if(!s.active){this.clear();return;}
    const decision=this.hit(s,event);
    if(event.cancelable)event.preventDefault();
    this.guardUntil=performance.now()+450;
    // Release capture and clear listeners before committing; the hand may rerender.
    this.clear();
    if(decision)this.commit(s.source,decision);else this.reject();
  };
  cancel=()=>{
    if(this.session){this.guardUntil=performance.now()+450;if(this.session.active)this.reject();}
    this.clear();
  };
  private clear(){
    const s=this.session;if(!s)return;this.session=null;
    this.doc.removeEventListener('pointermove',this.move,true);this.doc.removeEventListener('pointerup',this.end,true);
    this.doc.removeEventListener('pointercancel',this.abort,true);this.doc.removeEventListener('pointerdown',this.other,true);
    s.element.removeEventListener('lostpointercapture',this.abort);
    this.doc.removeEventListener('visibilitychange',this.visibility);this.doc.defaultView?.removeEventListener('blur',this.cancel);
    try{if(s.element.hasPointerCapture(s.id))s.element.releasePointerCapture(s.id)}catch{/* capture already gone */}
    this.ghost(null);
  }
  destroy(){this.cancel();this.doc.removeEventListener('click',this.suppressClick,true);this.doc.removeEventListener('pointerdown',this.resetGuard,true);}
}
