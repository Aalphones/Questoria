import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import type { SceneLayer, ScenePoint } from '../../../models/content.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';

@Component({
  selector: 'qst-scene-layer',
  template: `<img alt="" draggable="false" [src]="url()" [style.left.%]="position()?.x ?? layer().x"
    [style.top.%]="position()?.y ?? layer().y" [style.width.%]="layer().width" [style.height.%]="layer().height">`,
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
  private readonly content = inject(ContentService);
  protected readonly url = signal('');
  constructor() {
    effect((cleanup) => {
      const layer = this.layer(), context = this.context();
      this.activation();
      const frames = this.active() ? layer.frames ?? [] : [];
      const loop = this.loop();
      const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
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
