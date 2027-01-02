import {resolveMotion,sampleMotion,motionTransform} from '../../../services/motion/motion';
import { ChangeDetectionStrategy, Component, effect, inject, input, signal, computed, untracked } from '@angular/core';
import type { SceneLayer, ScenePoint } from '../../../models/content.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';

@Component({
  selector: 'qst-scene-layer',
  template: `<img alt="" draggable="false" [src]="url()" [style.left.%]="position()?.x ?? layer().x"
    [style.top.%]="position()?.y ?? layer().y" [style.width.%]="layer().width" [style.height.%]="layer().height"
    [style.transform]="displayMotion()?.transform ?? null" [style.opacity]="displayMotion()?.opacity ?? null"
    [style.filter]="displayMotion()?.filter ?? null" [style.z-index]="zOrder() ?? null"
    [style.transform-origin]="anchor() ? anchor()!.x*100+'% '+anchor()!.y*100+'%' : null" [style.object-fit]="layer().fit ?? null" [style.object-position]="layer().object_position ?? objectPosition()">`,
  styles: [`:host{display:contents} img{position:absolute;object-fit:contain;pointer-events:none;transform:translate(-50%,-50%)}`],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SceneLayerView {
  readonly layer = input.required<SceneLayer>();
  readonly context = input.required<EventContext>();
  readonly position = input<ScenePoint>();
  readonly active = input(false);
  readonly loop = input(false);
  readonly activation = input(0);
  /** Optional absolute shot clock. Existing scene timers are unchanged without it. */
  readonly clock = input<number>();
  readonly motion = input<{transform:string;opacity:number;filter:string}>();
  readonly zOrder = input<number>();
  readonly anchor = input<ScenePoint>();
  readonly spriteOverride = input<string>();
  readonly objectPosition=input('center');
  private readonly content = inject(ContentService);
  protected readonly url = signal('');
  private readonly elapsed=signal(0);
  private readonly recipe=computed(()=>resolveMotion(this.layer().motion_id,this.context().motionCatalog));
  private readonly reduced=signal(typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
  protected readonly displayMotion=computed(()=>{
    const explicit=this.motion();if(explicit)return explicit;const r=this.recipe();if(!r)return undefined;
    const p=sampleMotion(r,this.clock()??this.elapsed(),this.reduced());return {transform:'translate(-50%, -50%) '+motionTransform(p),opacity:p.opacity,filter:'brightness('+p.brightness+')'};
  });
  constructor() {
    effect(()=>{this.layer();this.recipe();this.activation();this.elapsed.set(0);});
    effect(cleanup=>{
      if(!this.recipe()||!this.active()||this.motion()!==undefined||this.clock()!==undefined||this.reduced())return;
      const recipe=this.recipe()!,end=recipe.iterations==='infinite'?Infinity:recipe.duration_ms*recipe.iterations+(recipe.delay_ms??0);
      if(untracked(()=>this.elapsed())>=end)return;
      let previous=performance.now(),frame=0;const tick=(now:number)=>{this.elapsed.update(t=>Math.min(end,t+Math.min(100,Math.max(0,now-previous))));previous=now;if(this.elapsed()<end)frame=requestAnimationFrame(tick);};
      frame=requestAnimationFrame(tick);cleanup(()=>cancelAnimationFrame(frame));
    });

    effect((cleanup) => {
      const layer = this.layer(), context = this.context();
      this.activation();
      const override=this.spriteOverride();
      if(override){this.url.set(this.content.assetUrl(context,override));return;}
      const frames = this.active() ? layer.frames ?? [] : [];
      const loop = this.loop();
      const elapsed=this.clock();
      const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if(elapsed!==undefined && frames.length && !reduce) {
        const length=frames.reduce((sum,frame)=>sum+frame.duration_ms,0);
        let phase=loop ? Math.max(0,elapsed)%Math.max(1,length) : Math.min(Math.max(0,elapsed),Math.max(0,length-1));
        const frame=frames.find(f=>{phase-=f.duration_ms;return phase<0;})??frames[frames.length-1];
        this.url.set(this.content.assetUrl(context,frame.sprite));
        return;
      }
      let timer: ReturnType<typeof setTimeout>;
      let i = 0;
      const next = (): void => {
        if (frames.length === 0 || reduce) {
          this.url.set(this.content.assetUrl(context, layer.sprite));
          return;
        }
        const frame = frames[i];
        this.url.set(this.content.assetUrl(context, frame.sprite));
        if (i < frames.length - 1 || loop) {
          timer = setTimeout(() => { i = (i + 1) % frames.length; next(); }, frame.duration_ms);
        }
      };
      next();
      cleanup(() => clearTimeout(timer));
    });
  }
}
