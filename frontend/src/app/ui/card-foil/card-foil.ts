import {ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal} from '@angular/core';
import {DOCUMENT} from '@angular/common';
import {MotionPresenter} from '../../services/motion/motion-presenter';
import {resolveMotion} from '../../services/motion/motion';

export const CARD_FOIL_OPEN='builtin_card_foil';
export const CARD_FOIL_IDLE='builtin_card_foil_idle';

/** Self-contained reflected image surface. The two motion-library recipes are
 * numeric and reusable; this component interprets their foil light coordinates.
 * It never changes ownership, gameplay, selection or the artwork. */
@Component({
  selector:'qst-card-foil',imports:[MotionPresenter],templateUrl:'./card-foil.html',
  styleUrl:'./card-foil.scss',changeDetection:ChangeDetectionStrategy.OnPush,
})
export class CardFoil {
  readonly src=input.required<string>();
  readonly active=input(true);
  readonly imageLoad=output<void>();
  readonly imageError=output<void>();
  private readonly doc=inject(DOCUMENT);
  protected readonly loaded=signal(false);
  protected readonly failed=signal(false);
  protected readonly touching=signal(false);
  protected readonly recipe=signal<string|undefined>(undefined);
  private timer:ReturnType<typeof setTimeout>|null=null;

  constructor(){
    effect(()=>{this.src();this.loaded.set(false);this.failed.set(false);this.touching.set(false);this.clearTimer();this.recipe.set(undefined);});
    effect(()=>{
      const available=this.active()&&this.loaded()&&!this.failed();
      this.clearTimer();
      this.recipe.set(available?CARD_FOIL_OPEN:undefined);
      if(available)this.timer=setTimeout(()=>{this.recipe.set(CARD_FOIL_IDLE);this.timer=null;},resolveMotion(CARD_FOIL_OPEN)?.duration_ms??1800);
    });
    inject(DestroyRef).onDestroy(()=>this.clearTimer());
  }
  private clearTimer():void{if(this.timer!==null)clearTimeout(this.timer);this.timer=null;}

  protected markLoaded():void{this.loaded.set(true);this.imageLoad.emit();}
  protected markFailed():void{this.failed.set(true);this.imageError.emit();}

  protected tilt(event:PointerEvent):void{
    if(!this.active()||!this.loaded()||this.failed()||!event.isPrimary||
      (event.pointerType==='touch'&&event.buttons===0)||this.doc.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const target=event.currentTarget as HTMLElement,rect=target.getBoundingClientRect();
    const x=Math.max(-1,Math.min(1,(event.clientX-rect.left)/Math.max(1,rect.width)*2-1));
    const y=Math.max(-1,Math.min(1,(event.clientY-rect.top)/Math.max(1,rect.height)*2-1));
    target.style.setProperty('--tilt-x',(-y*8)+'deg');
    target.style.setProperty('--tilt-y',(x*10)+'deg');
    target.style.setProperty('--pointer-foil-x',((x+1)*50)+'%');
    target.style.setProperty('--pointer-foil-y',((y+1)*50)+'%');
    target.style.setProperty('--foil-angle',(115+x*30-y*15)+'deg');
    this.touching.set(true);
    // Interaction takes over immediately; releasing resumes the gentle idle.
    this.clearTimer();this.recipe.set(CARD_FOIL_IDLE);
  }
  protected untilt(event:PointerEvent):void{
    if(!event.isPrimary)return;
    const target=event.currentTarget as HTMLElement;
    this.touching.set(false);
    for(const key of ['--tilt-x','--tilt-y','--pointer-foil-x','--pointer-foil-y','--foil-angle'])target.style.removeProperty(key);
  }
}
