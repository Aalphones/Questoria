import {afterNextRender, computed, DestroyRef, Directive, effect, inject, input, signal} from '@angular/core';
import {StagePause} from '../../features/episode/stage-pause';
import {motionTransform, resolveMotion, sampleMotion, type MotionCatalog, type MotionRecipe} from './motion';

/** Asset-local, presentation-only motion. Apply to a plain decorative image or
 * inner visual element, not a clickable container, hit box, or existing transform. */
@Directive({selector:'[qstMotion]',host:{
  '[style.transform]':'transform()', '[style.opacity]':'opacity()', '[style.filter]':'filter()', '[style.--motion-foil-x]':'foilX()', '[style.--motion-foil-y]':'foilY()',
}})
export class MotionPresenter {
  readonly qstMotion=input<string|undefined>();
  readonly motionCatalog=input<MotionCatalog|undefined>();
  private readonly pause=inject(StagePause,{optional:true});
  private readonly ready=signal(false);
  private readonly hidden=signal(false);
  private readonly destroy=inject(DestroyRef);
  private readonly reduced=signal(false);
  private readonly recipe=computed(()=>resolveMotion(this.qstMotion(),this.motionCatalog()));
  private readonly elapsed=signal(0);
  private previous:MotionRecipe|undefined;
  private readonly pose=computed(()=>sampleMotion(this.recipe(),this.elapsed(),this.reduced()));
  protected readonly transform=computed(()=>this.recipe()&&!this.reduced()?motionTransform(this.pose()):null);
  protected readonly opacity=computed(()=>this.recipe()&&!this.reduced()?this.pose().opacity:null);
  protected readonly foilX=computed(()=>this.recipe()&&!this.reduced()?this.pose().foilX+'%':null);
  protected readonly foilY=computed(()=>this.recipe()&&!this.reduced()?this.pose().foilY+'%':null);
  protected readonly filter=computed(()=>this.recipe()&&!this.reduced()?'brightness('+this.pose().brightness+')':null);

  constructor(){
    afterNextRender(()=>{
      const mq=matchMedia('(prefers-reduced-motion: reduce)');
      const reduce=()=>this.reduced.set(mq.matches);
      const visibility=()=>this.hidden.set(document.hidden);
      mq.addEventListener('change',reduce);
      document.addEventListener('visibilitychange',visibility);
      reduce();visibility();this.ready.set(true);
      this.destroy.onDestroy(()=>{mq.removeEventListener('change',reduce);document.removeEventListener('visibilitychange',visibility);});
    });
    effect(cleanup=>{
      const recipe=this.recipe(),paused=this.pause?.isOpen()??false;
      if(recipe!==this.previous){this.previous=recipe;this.elapsed.set(0);}
      if(!this.ready()||this.reduced()||!recipe||paused||this.hidden())return;
      const total=recipe.iterations==='infinite'?Infinity:recipe.duration_ms*recipe.iterations+(recipe.delay_ms??0);
      let stamp=performance.now(),frame=0;
      const tick=(now:number)=>{
        const dt=Math.max(0,Math.min(50,now-stamp));stamp=now;
        if(!document.hidden)this.elapsed.update(v=>Math.min(total,v+dt));
        if(this.elapsed()<total)frame=requestAnimationFrame(tick);
      };
      frame=requestAnimationFrame(tick);
      cleanup(()=>cancelAnimationFrame(frame));
    });
  }
}
