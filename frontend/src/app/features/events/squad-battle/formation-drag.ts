import { signal } from '@angular/core';
import { capturePointer, pointedElement, releasePointer, startPointer, touchSlop } from '../../../ui/pick-place/pointer-drag';

export type FormationTarget=number|'bench';
/** The team is a compact array, not a second inventory. Empty slots are visual affordances. */
export function formationDrop(team:readonly string[],size:number,owned:Readonly<Record<string,number>>,id:string,target:FormationTarget):string[]|null {
  if(!owned[id]||size<1||team.length>size||new Set(team).size!==team.length)return null;
  const from=team.indexOf(id),next=[...team];
  if(target==='bench'){
    if(from<0||team.length<=1)return null;
    next.splice(from,1);return next;
  }
  if(!Number.isInteger(target)||target<0||target>=size||from===target)return null;
  if(from>=0){
    if(target<team.length)[next[from],next[target]]=[next[target],next[from]];
    else { if(from===team.length-1)return null;next.splice(from,1);next.push(id); }
  } else if(target<team.length) next[target]=id;
  else if(team.length<size)next.push(id);
  else return null;
  return next;
}
interface Gesture {id:string;pointer:number;source:HTMLElement;x:number;y:number;lifted:boolean}
interface DragState {id:string;x:number;y:number}
interface FormationOptions {
  readonly canStart:(id:string)=>boolean;
  readonly canDrop:(id:string,target:FormationTarget)=>boolean;
  readonly drop:(id:string,target:FormationTarget)=>void;
}
/** Pointer capture and fresh painted target hit testing; a drag never invokes the source tap. */
export class FormationDrag {
  readonly ghost=signal<DragState|null>(null);
  readonly hover=signal<FormationTarget|null>(null);
  private gesture:Gesture|null=null;
  private swallowed:{source:HTMLElement;until:number}|null=null;
  constructor(private readonly root:HTMLElement,private readonly options:FormationOptions){}
  attach():()=>void{
    const click=(event:MouseEvent)=>{
      if(event.detail===0||!this.swallowed)return;
      if(Date.now()>this.swallowed.until){this.swallowed=null;return;}
      if(event.target instanceof Node&&this.swallowed.source.contains(event.target)){
        this.swallowed=null;event.preventDefault();event.stopImmediatePropagation();
      }
    };
    const hide=()=>{if(this.root.ownerDocument.hidden)this.cancel();};
    const blur=()=>this.cancel();
    this.root.addEventListener('click',click,true);
    this.root.ownerDocument.addEventListener('visibilitychange',hide);
    this.root.ownerDocument.defaultView?.addEventListener('blur',blur);
    return ()=>{this.cancel();this.root.removeEventListener('click',click,true);this.root.ownerDocument.removeEventListener('visibilitychange',hide);this.root.ownerDocument.defaultView?.removeEventListener('blur',blur);};
  }
  start(event:PointerEvent,id:string):void{
    if(this.gesture||!startPointer(event)||!this.options.canStart(id)||!(event.currentTarget instanceof HTMLElement))return;
    this.swallowed=null;
    const source=event.currentTarget;
    if(!capturePointer(source,event.pointerId))return;
    this.gesture={id,pointer:event.pointerId,source,x:event.clientX,y:event.clientY,lifted:false};
  }
  move(event:PointerEvent):void{
    const g=this.gesture;
    if(!g||g.pointer!==event.pointerId)return;
    if(!this.options.canStart(g.id)){this.cancel();return;}
    if(!g.lifted){
      if(Math.hypot(event.clientX-g.x,event.clientY-g.y)<touchSlop(event.pointerType))return;
      g.lifted=true;
    }
    const x=event.clientX,y=event.clientY;
    this.ghost.set({id:g.id,x,y});
    const slot=pointedElement<HTMLElement>(this.root.ownerDocument,x,y,'[data-formation-slot]',this.root);
    const bench=pointedElement<HTMLElement>(this.root.ownerDocument,x,y,'[data-formation-bench]',this.root);
    const target:FormationTarget|null=slot?Number(slot.dataset['formationSlot']):bench?'bench':null;
    this.hover.set(target!==null&&this.options.canDrop(g.id,target)?target:null);
  }
  end(event:PointerEvent):void{
    const g=this.gesture;if(!g||g.pointer!==event.pointerId)return;
    this.move(event);
    if(this.gesture!==g)return;
    const target=this.hover();
    if(g.lifted){this.swallowed={source:g.source,until:Date.now()+350};event.preventDefault();}
    this.cancel();
    if(g.lifted&&target!==null&&this.options.canDrop(g.id,target))this.options.drop(g.id,target);
  }
  interrupt(event:PointerEvent):void{if(this.gesture?.pointer===event.pointerId)this.cancel();}
  cancel():void{
    const g=this.gesture;this.gesture=null;this.ghost.set(null);this.hover.set(null);
    if(g)releasePointer(g.source,g.pointer);
  }
}
