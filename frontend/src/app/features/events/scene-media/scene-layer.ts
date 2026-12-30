import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import type { SceneLayer, ScenePoint } from '../../../models/content.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';

@Component({
  selector: 'qst-scene-layer',
  template: `<img alt="" draggable="false" [src]="url()" [style.left.%]="position()?.x ?? layer().x"
    [style.top.%]="position()?.y ?? layer().y" [style.width.%]="layer().width" [style.height.%]="layer().height"
    [style.transform]="motion()?.transform ?? null" [style.opacity]="motion()?.opacity ?? null"
    [style.filter]="motion()?.filter ?? null">`,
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
  private readonly content = inject(ContentService);
  protected readonly url = signal('');
  constructor() {
    effect((cleanup) => {
      const layer = this.layer(), context = this.context();
      this.activation();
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
