import { ReadAloudButton } from '../../../ui/read-aloud-button/read-aloud-button';
import { SolvedTransition } from '../../../ui/solved-transition/solved-transition';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import type { DataValue } from '../../../models/dynamic-data.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { GameSound } from '../../../services/game-sound.service';
import { pulseHaptic } from '../../../services/haptics';
import { InputModeService } from '../../../services/input-mode.service';
import { NarrationService } from '../../../services/narration.service';
import { EpisodeRun } from '../../episode/episode-run';
import { StagePause } from '../../episode/stage-pause';
import { PointerInput, inRect, touchSlop } from '../assembly/pointer-input';
import { MotionPresenter } from '../../../services/motion/motion-presenter';
import { resolveMotion } from '../../../services/motion/motion';
import { BoardNavigation } from '../assembly/board-navigation';
import { dressFigureFrame,wardrobeIntent,dressSnap, equip, goalMet, orderedGarments, restoreOutfit, type DressSlot, type DressUpConfig, type Garment } from './dress-up.rules';

@Component({
  selector:'qst-dress-up',imports:[SolvedTransition,MotionPresenter,ReadAloudButton],templateUrl:'./dress-up.html',styleUrl:'./dress-up.scss',
  changeDetection:ChangeDetectionStrategy.OnPush,host:{class:'episode-stage-fill'},
})
export class DressUp {
  readonly config=input.required<DressUpConfig>();
  readonly context=input.required<EventContext>();
  private readonly content=inject(ContentService);
  private readonly sound=inject(GameSound);
  private readonly inputMode=inject(InputModeService);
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
  protected readonly visibleClothing=computed(()=>Math.max(1,Math.min(6,this.tray().length)));
  protected readonly canFinish=computed(()=>goalMet(this.config(),this.worn()));
  protected readonly goals=computed(()=>this.config().items.filter(i=>this.config().goal?.required_items?.includes(i.id)));
  protected readonly goalSlots=computed(()=>this.config().slots.filter(s=>this.config().goal?.required_slots?.includes(s.id)));
  protected readonly hint=signal(false);
  protected readonly snap=signal<string|null>(null);
  protected readonly ghost=signal<{x:number;y:number;w:number;h:number}|null>(null);
  protected readonly inserted=signal<string|null>(null);
  protected readonly arrival=signal({x:0,y:0});
  protected readonly reduced=signal(false);
  protected readonly reactionMotion=signal<string|undefined>(undefined);
  private readonly frameTime=signal(0);
  private readonly reactionStart=signal<number|null>(null);
  private readonly loaded=signal<ReadonlySet<string>>(new Set());
  private readonly visible=signal(true);
  private readonly ready=signal(false);
  protected readonly bodySprite=computed(()=>{
    const figure=this.config().figure,reaction=this.reactionStart(),frame=dressFigureFrame(figure,this.frameTime(),reaction===null?null:this.frameTime()-reaction,this.reduced());
    return this.loaded().has(frame)?frame:figure.sprite;
  });
  private readonly rail=viewChild.required<ElementRef<HTMLElement>>('clothesRail');
  private done=false;
  private returningTimer?:ReturnType<typeof setTimeout>;
  private drag:{item:Garment;x:number;y:number;touch:boolean;mode:'pending'|'swipe'|'drag';scroll:number}|null=null;
  private swallow=false;
  constructor(){
    const host=inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    this.run.trackInteraction({dressUpItems:this.stored});
    effect(()=>{if(this.pause.isOpen())this.cancel();});
    effect(cleanup=>{
      const figure=this.config().figure;
      const assets=new Set([figure.sprite,...(figure.rest_frames??[]),...(figure.blink_frames??[]),...(figure.react_frames??[])]);
      if(!this.ready())return;
      let active=true;
      const images=[...assets].map(id=>{const img=new Image();img.onload=()=>{if(active)this.loaded.update(old=>new Set([...old,id]));};img.src=this.url(id);return img;});
      cleanup(()=>{active=false;images.forEach(img=>img.onload=null);});
    });
    effect(cleanup=>{
      const f=this.config().figure;
      if(!this.ready()||this.pause.isOpen()||!this.visible()||this.reduced()||!(f.rest_frames?.length||f.blink_frames?.length||f.react_frames?.length))return;
      let last=performance.now();const tick=setInterval(()=>{const now=performance.now();this.frameTime.update(t=>t+Math.min(150,now-last));last=now;},80);
      cleanup(()=>clearInterval(tick));
    });
    afterNextRender(()=>{
      const mq=matchMedia('(prefers-reduced-motion: reduce)');
      const reduce=()=>this.reduced.set(mq.matches);
      reduce();mq.addEventListener('change',reduce);this.ready.set(true);
      this.destroy.onDestroy(()=>mq.removeEventListener('change',reduce));
      const detach=new BoardNavigation(host,false,{blocked:()=>this.pause.isOpen(),cancel:()=>{if(!this.drag&&!this.selected())return false;this.cancel();this.selected.set(null);return true;}}).attach();
      this.destroy.onDestroy(detach);
      if(this.narration.mode()==='listen'&&this.config().question)this.speak();
    });
    const hide=()=>{this.visible.set(!document.hidden);if(document.hidden)this.cancel();};
    document.addEventListener('visibilitychange',hide);
    this.destroy.onDestroy(()=>{document.removeEventListener('visibilitychange',hide);this.cancel();clearTimeout(this.returningTimer);this.narration.stop();});
  }
  protected url(name:string):string{return this.content.assetUrl(this.context(),name);}
  protected speak():void {const c=this.config();if(c.question)this.narration.speak(c.question,c.question_audio_path?this.url(c.question_audio_path):undefined);}
  protected categoryIcon(name:string):string {
    const item=this.config().items.find(i=>(i.category??i.slots[0])===name);
    return item?.thumbnail?.sprite??item?.sprite??'';
  }
  protected selectCategory(name:string):void {this.cancel();this.category.set(name);this.selected.set(null);this.rail().nativeElement.scrollLeft=0;}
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
  private place(item:Garment,from?:{x:number;y:number}):void {
    if(this.pause.isOpen()||this.done)return;
    const before=this.worn(),after=equip(this.config(),before,item.id);
    if(before!==after){
      const rect=this.stage().nativeElement.getBoundingClientRect();
      this.arrival.set(from?{x:from.x-(rect.left+item.x*rect.width),y:from.y-(rect.top+item.y*rect.height)}:{x:0,y:12});
      this.stored.set([...after]);this.inserted.set(item.id);
      this.reactionStart.set(this.frameTime());this.reactionMotion.set(undefined);
      const motion=this.config().figure.motion_id??(this.config().figure.react_frames?.length?undefined:'builtin_wobble');
      // Optional registered reaction affects entire dressed pose, never individual limbs.
      this.reactionMotion.set(motion);
      const recipe=resolveMotion(motion,this.context().motionCatalog);
      clearTimeout(this.returningTimer);
      this.returningTimer=setTimeout(()=>{this.inserted.set(null);this.reactionMotion.set(undefined);},Math.max(400,recipe?.duration_ms??0));
      this.sound.play('collect');this.pulse(18);}
    this.selected.set(null);
  }
  private pulse(ms:number):void{pulseHaptic(ms,this.inputMode.mode()==='gamepad'?this.inputMode.gamepad():undefined);}
  protected remove(id:string):void {if(this.pause.isOpen()||this.done||!this.worn().includes(id))return;this.stored.set(this.worn().filter(i=>i!==id));this.selected.set(null);this.sound.play('tap');this.pulse(10);}
  protected reset():void {if(this.pause.isOpen()||this.done)return;this.cancel();this.selected.set(null);this.stored.set([...restoreOutfit(this.config(),null)]);}
  protected start(event:PointerEvent,item:Garment):void{
    this.swallow=false;
    if(this.pause.isOpen()||this.done||!this.pointer.start(event))return;
    if(event.pointerType!=='touch'&&event.cancelable)event.preventDefault();
    this.reactionMotion.set(undefined);
    this.drag={item,x:event.clientX,y:event.clientY,touch:event.pointerType==='touch',mode:'pending',scroll:this.rail().nativeElement.scrollLeft};
  }
  protected move(event:PointerEvent):void {
    const drag=this.drag;
    if(!drag||!this.pointer.owns(event)||this.pause.isOpen())return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(drag.mode==='pending'){
      const intent=wardrobeIntent(dx,dy);if(!intent)return;
      drag.mode=intent;
      if(intent==='drag')this.selected.set(drag.item.id);
    }
    if(drag.mode==='swipe'){
      // Touch scrolling is native, including momentum and browser cancellation.
      if(!drag.touch)this.rail().nativeElement.scrollLeft=drag.scroll-dx;
      return;
    }
    const rect=this.stage().nativeElement.getBoundingClientRect();
    const x=(event.clientX-rect.left)/rect.width,y=(event.clientY-rect.top)/rect.height;
    const target=inRect(event.clientX,event.clientY,rect)?dressSnap(this.config(),drag.item,x,y,drag.touch?touchSlop(Math.min(rect.width,rect.height)):.015):undefined;
    this.snap.set(target?.id??null);
    // Display the actual garment, not a synthetic target rectangle. On a
    // valid body target the preview matches the final authored anchor exactly.
    const w=rect.width*drag.item.w,h=rect.height*drag.item.h;
    const scale=Math.max(1,28/Math.max(1,w,h));
    // Full-canvas overlays may carry a small garment at a very different
    // location from the canvas center. Keep its actual body anchor under
    // the finger rather than dragging empty transparent space.
    const anchor=this.config().slots.find(slot=>drag.item.slots.includes(slot.id));
    const offsetX=anchor?(anchor.x-drag.item.x)*rect.width*scale:0;
    const offsetY=anchor?(anchor.y-drag.item.y)*rect.height*scale:0;
    this.ghost.set(target
      ?{x:rect.left+drag.item.x*rect.width,y:rect.top+drag.item.y*rect.height,w,h}
      :{x:event.clientX-offsetX,y:event.clientY-(drag.touch?18:0)-offsetY,w:w*scale,h:h*scale});
  }
  protected release(event:PointerEvent):void {
    if(!this.pointer.owns(event)||!this.drag)return;
    this.move(event);
    const drag=this.drag,mode=drag.mode,target=this.snap(),from=this.ghost();
    this.cancel();
    if(mode!=='pending'){this.swallow=true;if(mode==='drag'){if(target)this.place(drag.item,from??undefined);else this.selected.set(drag.item.id);}}
  }
  protected interrupt(event:PointerEvent):void {if(this.pointer.owns(event)){this.swallow=this.drag?.mode!=='pending';this.cancel();}}
  private cancel():void{this.drag=null;this.pointer.release();this.ghost.set(null);this.snap.set(null);}
  protected end():void{
    if(this.done||this.pause.isOpen()||!this.canFinish())return;
    this.done=true;this.cancel();this.narration.stop();
    this.sound.play('gate_right');this.pulse(24);this.finish({kind:'story'});
  }
}
