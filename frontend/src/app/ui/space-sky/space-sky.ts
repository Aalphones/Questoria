import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, viewChild } from '@angular/core';

import { drawSpace } from './space-sky.draw';

/** Weltraum hinter Galaxie und Kapitelpfad: Sterne und Nebel aus festen Zufallszahlen, ohne Bilddatei. */
@Component({
  selector: 'qst-space-sky',
  template: '<canvas #canvas class="space-sky" aria-hidden="true"></canvas>',
  styleUrl: './space-sky.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpaceSky {
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    afterNextRender((): void => {
      const canvas = this.canvas().nativeElement;
      const observer = new ResizeObserver((): void => drawSpace(canvas));

      observer.observe(canvas);
      this.destroyRef.onDestroy((): void => observer.disconnect());
    });
  }
}
