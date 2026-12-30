import { SolvedTransition } from '../../../ui/solved-transition/solved-transition';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import type { DataValue } from '../../../models/dynamic-data.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { GameSound } from '../../../services/game-sound.service';
import { pulseHaptic } from '../../../services/haptics';
import { NarrationService } from '../../../services/narration.service';
import { EpisodeRun } from '../../episode/episode-run';
import { StagePause } from '../../episode/stage-pause';
import { PointerInput, inRect, touchSlop } from '../assembly/pointer-input';
import { lifted,scrollRail } from '../assembly/palette-drag';
import { BoardNavigation } from '../assembly/board-navigation';
import { dressSnap, equip, goalMet, orderedGarments, restoreOutfit, type DressSlot, type DressUpConfig, type Garment } from './dress-up.rules';

@Component({
  selector:'qst-dress-up',imports:[SolvedTransition],templateUrl:'./dress-up.html',styleUrl:'./dress-up.scss',
  changeDetection:ChangeDetectionStrategy.OnPush,host:{class:'episode-stage-fill'},
})
export class DressUp {
  readonly config=input.required<DressUpConfig>();
  readonly context=input.required<EventContext>();
  private readonly content=inject(ContentService);
  private readonly sound=inject(GameSound);
  private readonly narration=inject(NarrationService);
  private readonly run=inject(EpisodeRun);
  private readonly pause=inject(StagePause);
  private readonly finish=this.run.bindFinish();
  private readonly destroy=inject(DestroyRef);
  private readonly pointer=new PointerInput();
  private readonly stage=viewChild.required<ElementRef<HTMLElement>>('stage');
  private readonly stored=signal<DataValue>(null);
  protected readonly worn=computed(()=>restoreOutfit(this.config(),this.stored()));
  protected readonly equipped=computed(()=>orderedGarments(this.config(),this.worn()));
  protected readonly selected=signal<string|null>(null);
  protected readonly selectedItem=computed(()=>this.config().items.find(i=>i.id===this.selected()));
  protected readonly category=signal('');
  protected readonly categories=computed(()=>[...new Set(this.config().items.map(i=>i.category??i.slots[0]))]);
  protected readonly tray=computed(()=>this.config().items.filter(i=>!this.category()||(i.category??i.slots[0])===this.category()));
  protected readonly canFinish=computed(()=>goalMet(this.config(),this.worn()));
  protected readonly goals=computed(()=>this.config().items.filter(i=>this.config().goal?.required_items?.includes(i.id)));
  protected readonly goalSlots=computed(()=>this.config().slots.filter(s=>this.config().goal?.required_slots?.includes(s.id)));
  protected readonly hint=signal(false);
  protected readonly snap=signal<string|null>(null);
  protected readonly ghost=signal<{x:number;y:number;w:number;h:number}|null>(null);
  protected readonly inserted=signal<string|null>(null);
  private done=false;
  private returningTimer?:ReturnType<typeof setTimeout>;
  private drag:{item:Garment;x:number;y:number;touch:boolean;lifted:boolean}|null=null;
  private swallow=false;
  constructor(){
    const host=inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    this.run.trackInteraction({dressUpItems:this.stored});
    effect(()=>{if(this.pause.isOpen())this.cancel();});
    afterNextRender(()=>{
      const detach=new BoardNavigation(host).attach();
      this.destroy.onDestroy(detach);
      if(this.narration.mode()==='listen'&&this.config().question)this.speak();
    });
    const hide=()=>{if(document.hidden)this.cancel();};
    document.addEventListener('visibilitychange',hide);
    this.destroy.onDestroy(()=>{document.removeEventListener('visibilitychange',hide);this.cancel();clearTimeout(this.returningTimer);this.narration.stop();});
  }
  protected url(name:string):string{return this.content.assetUrl(this.context(),name);}
  protected speak():void {const c=this.config();if(c.question)this.narration.speak(c.question,c.question_audio_path?this.url(c.question_audio_path):undefined);}
  protected filled(slot:string):boolean{return this.equipped().some(i=>i.slots.includes(slot));}
  protected select(item:Garment,event?:MouseEvent):void{
    if(this.swallow){this.swallow=false;if(event&&event.detail>0)return;}
    if(this.pause.isOpen()||this.done)return;
    this.selected.set(item.id);
  }
  protected chooseSlot(slot:DressSlot):void {
    const item=this.selectedItem();
    if(item?.slots.includes(slot.id))this.place(item);
  }
  private place(item:Garment):void {
    if(this.pause.isOpen()||this.done)return;
    const before=this.worn(),after=equip(this.config(),before,item.id);
    if(before!==after){this.stored.set([...after]);this.inserted.set(item.id);
      clearTimeout(this.returningTimer);this.returningTimer=setTimeout(()=>this.inserted.set(null),350);
      this.sound.play('collect');pulseHaptic(18);}
    this.selected.set(null);
  }
  protected remove(id:string):void {if(this.pause.isOpen()||this.done)return;this.stored.set(this.worn().filter(i=>i!==id));this.selected.set(null);pulseHaptic(10);}
  protected reset():void {if(this.pause.isOpen()||this.done)return;this.cancel();this.selected.set(null);this.stored.set([...restoreOutfit(this.config(),null)]);}
  protected scrollClothes=scrollRail;
  protected start(event:PointerEvent,item:Garment):void{
    this.swallow=false;
    if(this.pause.isOpen()||this.done||!this.pointer.start(event))return;
    if(event.cancelable)event.preventDefault();
    this.drag={item,x:event.clientX,y:event.clientY,touch:event.pointerType==='touch',lifted:false};
    this.selected.set(item.id);
  }
  protected move(event:PointerEvent):void {
    const drag=this.drag;
    if(!drag||!this.pointer.owns(event)||this.pause.isOpen())return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(!drag.lifted){
      if(!lifted(dx,dy))return;
      drag.lifted=true;this.selected.set(drag.item.id);
    }
    const rect=this.stage().nativeElement.getBoundingClientRect();
    const x=(event.clientX-rect.left)/rect.width,y=(event.clientY-rect.top)/rect.height;
    const target=inRect(event.clientX,event.clientY,rect)?dressSnap(this.config(),drag.item,x,y,drag.touch?touchSlop(Math.min(rect.width,rect.height)):.015):undefined;
    this.snap.set(target?.id??null);
    const scale=Math.min(1,180/Math.max(rect.width*drag.item.w,rect.height*drag.item.h));
    this.ghost.set({x:event.clientX,y:event.clientY-(drag.touch?18:0),w:Math.max(28,rect.width*drag.item.w*scale),h:Math.max(28,rect.height*drag.item.h*scale)});
  }
  protected release(event:PointerEvent):void {
    if(!this.pointer.owns(event)||!this.drag)return;
    this.move(event);
    const drag=this.drag,lifted=drag.lifted,target=this.snap();
    this.cancel();
    if(lifted){this.swallow=true;if(target)this.place(drag.item);else this.selected.set(drag.item.id);}
  }
  protected interrupt(event:PointerEvent):void {if(this.pointer.owns(event))this.cancel();}
  private cancel():void{this.drag=null;this.pointer.release();this.ghost.set(null);this.snap.set(null);}
  protected end():void{
    if(this.done||this.pause.isOpen()||!this.canFinish())return;
    this.done=true;this.cancel();this.narration.stop();
    this.sound.play('gate_right');pulseHaptic(24);this.finish({kind:'story'});
  }
}
